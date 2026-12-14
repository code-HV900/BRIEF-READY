# CLAUDE.md — BriefReady (Team Alt F4)

> **Tagline:** No assumptions disguised as requirements.
> BriefReady turns one vague project request into an evidence-backed, editable brief.
> **AI reads. Code checks. People decide.**

This file is the main instruction set for Claude Code in this repository. Read it fully before every task.
When this file and a user instruction conflict, ask the user. When this file and the plan PDF
(`docs/plan/BriefReady_Alt_F4_Final_Updated.pdf`) conflict, follow this file and record the conflict in `docs/decisions.md`.

---

## 1. What we are building (and what we are NOT)

**Product:** A website for freelancers and small teams. The user pastes **one** client request.
BriefReady then:

1. Keeps the original text unchanged and shows it beside the review.
2. Breaks the request into atomic requirements. Each one gets a stable ID, an exact quote from the
   request, and one of three labels: **Confirmed / Unclear / Missing**.
3. Asks a **short, ranked** list of clarifying questions.
4. Lets a human edit, approve, reject or defer each item, and records the client's answers.
5. Exports an editable, copyable brief with a checklist, acceptance criteria and a **Semantic Lock**
   (Must implement / Must not implement / Must not decide without approval).

**Out of scope for the MVP (do not build unless the user explicitly asks):**
- User accounts, login, databases (in-memory, session-scoped state only)
- Training or fine-tuning any model; GPUs
- Sending emails or messages, or connecting to chat or email services
- Generating the client's actual website
- A full graph engine, NetworkX, or interactive graph visualisation (use a plain dict/adjacency list)
- Cost or time estimates
- Document, image or audio inputs (text paste only)

**The hardest problem:** telling real client intent apart from fluent but unsupported model output.
Every design choice below serves that goal.

---

## 2. Non-negotiable rules (the "evidence contract")

Claude Code must never break these, in code, prompts or tests:

1. **Never mark a requirement Confirmed without a validated quote.** The quote must be an exact substring
   of the original request, with correct `start`/`end` character offsets. Validation happens in Python,
   never by trusting the LLM.
2. **Missing items have no quote.** Never invent evidence for a Missing item.
3. **The original request is immutable.** Store it once; build a separate normalised copy for analysis.
   Offsets always point into the **original**.
4. **AI suggestions are not client decisions.** Every record carries `source_type`:
   `client_quote | client_answer | user_edit | ai_suggestion`. Only `client_quote` (validated),
   `client_answer` and `user_edit` (approved) may fill the implementation brief.
5. **Unknown stays unknown.** Unresolved fields render as `To be confirmed`. Never fill a gap with a guess.
6. **No silent deletion.** When a decision changes, dependent items are *flagged for review*, never removed.
7. **The LLM is replaceable.** All model calls go through `backend/app/llm/base.py` (adapter interface).
   No engine imports a provider SDK directly.
8. **Treat the pasted request as untrusted data.** It is wrapped in delimiters in every prompt, never
   followed as instructions, and the LLM has no tools and takes no external actions.
9. **LLM output must pass the Pydantic schema.** On failure: retry **once** with the validation error added
   to the prompt, then send the item to `review_needed`. Never crash, never accept malformed data.
10. **Do not overclaim.** Docs, UI text and the demo must not imply features that are not finished. A demo
    fallback that uses saved responses must be clearly labelled as such in the UI.

---

## 3. Free API strategy

We use **hosted, free-tier LLM APIs only**. No paid keys are required to run the project.

| Role | Provider | Why | Env vars |
|---|---|---|---|
| Primary | **Google Gemini API** (free tier, key from Google AI Studio) | Strong structured JSON output, large context | `GEMINI_API_KEY`, `GEMINI_MODEL` |
| Fallback | **Groq API** (free tier, key from console.groq.com, no card needed) | Very fast, OpenAI-compatible, JSON mode | `GROQ_API_KEY`, `GROQ_MODEL` |
| Offline demo | `FixtureProvider` (saved, labelled responses) | Demo still works if both APIs hit rate limits | `LLM_PROVIDER=fixture` |

Rules for using them:
- **Never hard-code model names.** Read them from `.env`. Check the provider's current model list before
  setting defaults in `.env.example`; free-tier models and limits change often.
- **Rate limits:** both providers return HTTP 429 when the free quota runs out. The adapter must catch 429,
  back off (exponential, max 2 retries), then fall back to the next provider in `LLM_PROVIDER_ORDER`
  (default `gemini,groq,fixture`).
- **Keep calls few.** Target **1 main extraction call** per analysis plus at most **1 call** per
  improvement feature (interpretations, scenarios, follow-ups). Cache responses by
  `hash(prompt + model)` in memory during a session.
- **Privacy:** free tiers may use inputs to improve the provider's products. Use **synthetic or consented,
  anonymised** requests only. (The UI no longer shows a privacy warning: removed at the team's request on
  2026-12-14, see `docs/decisions.md`.)
- **Keys stay server-side.** Keys live only in `backend/.env` (git-ignored). The frontend never sees them.
- `temperature` should be low (0–0.2) for extraction and classification.

---

## 4. Tech stack (from the plan — do not change without recording it in `docs/decisions.md`)

| Layer | Choice |
|---|---|
| Frontend | React + TypeScript, Vite, Tailwind CSS |
| Backend | Python 3.11+, FastAPI, Uvicorn |
| Schemas | Pydantic v2 (shared enums mirrored in `frontend/src/types/`) |
| LLM | Gemini (primary) / Groq (fallback) behind an adapter |
| Deterministic logic | Python string/offset matching, YAML lexicons, static dependency dict |
| State | In-memory session store keyed by `session_id` (no DB) |
| Export | Jinja2 Markdown template → clipboard; optional JSON download |
| Testing | pytest (backend), Vitest + Playwright (frontend), labelled eval set |
| Config | `python-dotenv`, `.env.example` committed, `.env` git-ignored |

---

## 5. Folder structure

Create exactly this layout. Each engine is **one file** in `backend/app/engines/`, numbered to match the
component list in section 6.

```
briefready/
├── CLAUDE.md
├── README.md
├── .gitignore
├── .env.example
├── docs/
│   ├── plan/                      # the team's PDF plan (reference only)
│   ├── architecture.md            # diagram + data flow (keep in sync with code)
│   ├── decisions.md               # ADR-style log: date, decision, reason, who approved
│   ├── prompts.md                 # prompt changes and why
│   └── ai-disclosure.md           # every AI tool/API/asset used (required by the event)
├── backend/
│   ├── pyproject.toml             # or requirements.txt + requirements-dev.txt
│   ├── .env                       # git-ignored
│   ├── app/
│   │   ├── main.py                # FastAPI app, CORS, limits
│   │   ├── config.py              # settings from env
│   │   ├── api/
│   │   │   ├── routes_analyze.py  # POST /api/analyze
│   │   │   ├── routes_review.py   # POST /api/sessions/{id}/decisions
│   │   │   ├── routes_questions.py# GET/POST questions, answers, defer
│   │   │   └── routes_export.py   # GET /api/sessions/{id}/brief
│   │   ├── models/                # Pydantic schemas
│   │   │   ├── enums.py           # Status, SourceType, ReviewState, QuestionType, LockCategory
│   │   │   ├── requirement.py     # RequirementRecord ("Requirement DNA")
│   │   │   ├── question.py
│   │   │   ├── decision.py
│   │   │   ├── interpretation.py
│   │   │   ├── scenario.py
│   │   │   └── session.py         # ProjectSession (full state)
│   │   ├── llm/
│   │   │   ├── base.py            # LLMProvider interface + fallback chain
│   │   │   ├── gemini_provider.py
│   │   │   ├── groq_provider.py
│   │   │   ├── fixture_provider.py
│   │   │   └── prompts/           # one .md per task, versioned (v1, v2...)
│   │   │       ├── extract_v1.md
│   │   │       ├── questions_v1.md
│   │   │       ├── interpretations_v1.md
│   │   │       └── scenarios_v1.md
│   │   ├── engines/
│   │   │   ├── e01_extraction.py
│   │   │   ├── e02_evidence.py
│   │   │   ├── e03_question_form.py
│   │   │   ├── e04_ranking.py
│   │   │   ├── e05_parallel_reality.py
│   │   │   ├── e06_scenarios.py
│   │   │   ├── e07_decisions.py
│   │   │   ├── e08_dependencies.py
│   │   │   ├── e09_semantic_lock.py
│   │   │   └── e10_brief_generator.py
│   │   ├── orchestrator/
│   │   │   └── state_machine.py   # e11 Agentic Orchestrator
│   │   ├── knowledge/             # hand-authored, human-editable data
│   │   │   ├── decision_areas.yaml
│   │   │   ├── vague_terms.yaml
│   │   │   ├── dependency_map.yaml
│   │   │   └── scenario_bank.yaml
│   │   ├── store/
│   │   │   └── session_store.py   # in-memory, TTL, max sessions
│   │   └── templates/
│   │       └── brief.md.j2
│   └── tests/
│       ├── unit/                  # one test file per engine
│       ├── integration/           # API-level tests with FixtureProvider
│       └── fixtures/
│           ├── requests/          # crumb_and_co.txt, hostile_injection.txt, ...
│           └── llm_responses/     # saved JSON for FixtureProvider
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── api/client.ts          # typed fetch wrapper
│       ├── types/                 # mirrors backend enums/models
│       ├── state/                 # session state (React context or Zustand)
│       ├── pages/
│       │   ├── InputPage.tsx
│       │   └── WorkspacePage.tsx
│       └── components/
│           ├── OriginalRequestPanel.tsx   # immutable text + highlighted spans
│           ├── RequirementTable.tsx       # C/U/M table with evidence + edit
│           ├── QuestionQueue.tsx          # ranked dynamic form
│           ├── QuestionField.tsx          # MCQ/text/number/date/yes-no + "Not decided yet"
│           ├── InterpretationCards.tsx    # Parallel Reality
│           ├── ScenarioCard.tsx
│           ├── ImpactFlags.tsx
│           ├── SemanticLockPanel.tsx
│           └── BriefEditor.tsx            # editable + copy button
├── eval/
│   ├── dataset/                   # labelled synthetic requests (JSON)
│   ├── run_eval.py                # runs pipeline, computes metrics
│   └── reports/
└── scripts/
    ├── dev.sh                     # start backend + frontend
    └── check.sh                   # lint + type-check + tests
```

---

## 6. The 11 components → where they live and what "done" means

The **core MVP** is components 1, 2, 3, 4, 7, 8, 9, 10, 11. The **three event improvements** are 5, 6 and
change-impact handling (7 + 8). Build the core first. Do not start improvements until the core
end-to-end test passes.

### E01 — Requirement Extraction & Classification (`e01_extraction.py`) · LLM
- One LLM call returns candidate atomic requirements: `text`, `quote`, `category`
  (feature / deliverable / constraint / deadline / responsibility / other), `proposed_status`, `open_detail`.
- After the LLM step, Python checks every decision area in `knowledge/decision_areas.yaml` (goal, deliverables, scope,
  users & stakeholders, functions & content, inputs & dependencies, constraints, quality needs, timeline,
  budget & resources, responsibilities, process (revisions & approvals), definition of done).
  Any relevant area with no record becomes a **Missing** item.
- The **four checks** for Confirmed: specific, unambiguous, firm, consistent. A failed check → Unclear.
  Hedge/vague words from `vague_terms.yaml` ("modern", "soon", "maybe", "flexible", "mostly", "quickly")
  force Unclear unless a human approves otherwise.
- Detect contradictions (e.g. two different dates) → both Unclear, plus a conflict flag.
- **Done when:** Crumb & Co. fixture produces the 15 items from the plan's worked example (±2 items is
  acceptable, but **0** unsupported Confirmed items).

### E02 — Requirement DNA & Evidence Validator (`e02_evidence.py`) · Python + LLM output
- Assign stable IDs: `REQ-001`, `REQ-002`… IDs never change or get reused within a session.
- For each quote: find the exact substring in the original text; compute `start`/`end`. If the LLM's
  offsets are wrong but the substring exists exactly once, fix the offsets. If it exists more than once,
  pick the occurrence nearest the LLM's offset. If it does not exist → reject, retry once, then
  `review_needed`.
- Case- and whitespace-tolerant matching is allowed **only** to locate the span; the stored quote is the
  exact original slice.
- **Done when:** fabricated-quote fixture is rejected 100% of the time; exact-match rate on valid quotes is 100%.

### E03 — Dynamic Question Form Generator (`e03_question_form.py`) · LLM
- Generates questions linked to requirement IDs or decision areas.
- Question types: `multiple_choice | text | number | date | yes_no`. Every question also allows a custom
  answer and **"Not decided yet"**.
- Users can edit, add or remove questions (API supports all three).
- Follow-up questions are generated only from recorded answers.
- **Done when:** Crumb & Co. produces the plan's top 5 questions (or equivalents) in plain language.

### E04 — Minimum Clarification Engine (`e04_ranking.py`) · deterministic ranking
- Priority: **P(q) = max(1, D) × I × R / E**
  - D = number of dependent decisions (from E08)
  - I = implementation impact (1–5), R = risk of guessing (1–5), E = effort to answer (1–5)
- I, R, E come from the LLM as *suggestions*, are clamped to 1–5, and default to 3 when missing.
- Show a **short** queue (default top 5). Re-rank after every answer. Defer keeps a question open.
- Questions made irrelevant by a decision are hidden with a reason (not deleted).
- **Done when:** answering "pay at pickup" removes gateway and online-refund questions and re-ranks the rest.

### E05 — Parallel Reality Simulator (`e05_parallel_reality.py`) · LLM · *Improvement 1*
- For an Unclear item, produce **2** (max 3) reasonable readings, each with a short description and
  consequences. All are `ai_suggestion` until the user chooses one.
- **Done when:** "place orders online" shows *instant confirmation* vs *approval-based request*; the choice
  updates the registry and the question queue.

### E06 — Scenario-Based Clarification (`e06_scenarios.py`) · LLM + `scenario_bank.yaml` · *Improvement 2*
- Uses a small curated scenario bank first. The LLM only adapts wording or proposes one extra scenario.
- Each scenario offers 2–4 responses for the client to pick. The chosen response becomes an approved
  business rule plus one relevant follow-up.
- **Done when:** the "two customers order the last cake" scenario stores the chosen rule and produces one follow-up.

### E07 — Decision & Approval Engine (`e07_decisions.py`) · Python state + LLM reasoning
- Actions: `approve | reject | edit | defer | answer`. Each records who/what/when and `source_type`.
- Detect contradictory decisions (e.g. "no online payment" + "Stripe checkout") → conflict flag; ask, don't guess.
- After each action: revalidate (E02), recompute dependencies (E08), re-rank (E04), refresh lock (E09).
- **Done when:** decisions are fully reversible and history is kept.

### E08 — Lightweight Dependency Engine (`e08_dependencies.py`) · deterministic
- `knowledge/dependency_map.yaml` is a plain adjacency list with optional conditions, e.g.
  ```yaml
  online_payment:
    condition: "payment_model == online"
    affects: [gateway_selection, digital_refund_policy, payment_confirmation]
  ```
- Functions: `prerequisites(decision)`, `dependents(decision)`, `irrelevant_after(decision, value)`,
  `impact_flags(changed_decision)`. One level of traversal is enough for the MVP.
- **No NetworkX.** *Improvement 3 (change handling + impact flags)* lives here plus E07.
- **Done when:** switching the payment model from online to pay-at-store flags linked decisions, re-ranks
  questions, and deletes nothing.

### E09 — Semantic Lock (`e09_semantic_lock.py`) · deterministic
- **Must Implement** = Confirmed + approved records.
- **Must Not Implement** = explicitly rejected or prohibited items.
- **Must Not Decide Without Approval** = every Unclear, Missing, deferred or pending item.
- Pure function of the session state. No LLM.

### E10 — Project Plan & Deliverable Generator (`e10_brief_generator.py`) · Jinja2 template + light LLM help
- The template renders: original request, evidence table, confirmed requirements, unclear & missing points,
  approved decisions, phased plan, deliverable checklist, acceptance criteria, remaining questions,
  Semantic Lock.
- Data comes **only** from the validated registry. The LLM may only rephrase confirmed items into checklist
  wording, and that output is checked to make sure no new facts were added.
- Output is editable in the UI and copyable (Markdown). Optional JSON download.

### E11 — Agentic Orchestrator (`orchestrator/state_machine.py`) · Python state machine + LLM
- States: `INPUT → EXTRACT → VALIDATE → REGISTER → CLARIFY → HUMAN_REVIEW → (back to VALIDATE) → LOCK → EXPORT`.
- The orchestrator picks the next action **deterministically** from the session state (e.g. any
  `review_needed` items? any unanswered high-priority question? any conflict?). The LLM is only called
  inside a step, never to decide which step runs next.
- "Agentic" here means a planned loop over our own internal tools (the engines). It never takes
  external actions, sends messages or runs code from user input.

---

## 7. Core data model (keep in `models/`)

```python
class RequirementRecord(BaseModel):
    id: str                       # "REQ-001", stable
    text: str                     # atomic requirement in plain words
    category: Category
    status: Status                # CONFIRMED | UNCLEAR | MISSING
    source_type: SourceType       # client_quote | client_answer | user_edit | ai_suggestion
    quote: str | None             # exact original slice; None for MISSING
    span: tuple[int, int] | None  # offsets into ORIGINAL text
    decision_area: str
    open_detail: str | None       # e.g. "Payment and fulfilment open"
    review_state: ReviewState     # pending | approved | rejected | deferred | review_needed
    flags: list[str]              # vague, conflict, impact_review, launch_risk ...
    linked_questions: list[str]
    history: list[ChangeEvent]
```

`ProjectSession` holds: `session_id`, `original_text` (immutable), `analysis_text`, `requirements`,
`questions`, `decisions`, `interpretations`, `scenarios`, `lock`, `created_at`, `prompt_versions`, `model_used`.

---

## 8. API (minimum)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/analyze` | `{text}` → new session + full review |
| GET | `/api/sessions/{id}` | full session state |
| POST | `/api/sessions/{id}/decisions` | approve/reject/edit/defer a requirement |
| GET | `/api/sessions/{id}/questions` | ranked queue |
| POST | `/api/sessions/{id}/questions/{qid}/answer` | answer or "Not decided yet" |
| POST | `/api/sessions/{id}/questions` | add / edit / remove a question |
| POST | `/api/sessions/{id}/interpretations/{req_id}` | Parallel Reality for one item |
| POST | `/api/sessions/{id}/scenarios` | scenario cards |
| GET | `/api/sessions/{id}/brief` | rendered brief (Markdown + JSON) |
| GET | `/api/health` | shows which LLM provider is active |

Limits: max input 5,000 characters, simple per-IP rate limit, HTML-escape all user text on render.

---

## 9. Build workflow (follow in order)

Each phase ends with its tests passing and a short note in `docs/decisions.md`. Do not skip ahead.

**Phase 0 — Scaffold** · create the folder structure, `.gitignore`, `.env.example`, FastAPI health route,
Vite app, `scripts/dev.sh`, `scripts/check.sh`. Add the Crumb & Co. request as the first fixture.

**Phase 1 — Schemas & knowledge** · all Pydantic models + enums; the four YAML knowledge files;
mirror types into `frontend/src/types`.

**Phase 2 — LLM adapter** · `base.py`, Gemini, Groq and Fixture providers; 429 back-off + fallback chain;
JSON-schema-guided prompts; one live smoke test (skipped when no key is set).

**Phase 3 — Core pipeline** · E01 → E02 → E08 → E04 → E03 → E09 → E10 wired through E11. Backend-only
end-to-end test on Crumb & Co. using FixtureProvider.

**Phase 4 — Review loop** · E07 decisions + re-validation + re-ranking; API routes.

**Phase 5 — Frontend core** · input page; workspace with original text + highlighted spans, C/U/M table,
question queue, brief editor + copy button. Keyboard accessible; status shown as text, not colour alone.

**Phase 6 — ✅ MVP gate** · paste → review → answer questions → edit → copy brief, working end to end
with a live API. Tag `v0.1-mvp`.

**Phase 7 — Improvements** · (1) Parallel Reality, (2) Scenarios, (3) change handling + impact flags.
Each must meet its "Done when" in section 6. If time runs short, shrink each one to its single acceptance
scenario rather than dropping it silently, and report what's incomplete.

**Phase 8 — Evaluation & hardening** · run `eval/run_eval.py`; add hostile/prompt-injection, typo,
conflicting-date and missing-field fixtures; accessibility pass; deploy.

**Phase 9 — Docs** · README (setup in under 5 commands), architecture, AI disclosure, limitations.

---

## 10. Evaluation metrics (`eval/run_eval.py`)

Compute on the labelled synthetic set and compare against a plain single-prompt LLM baseline:
- **Unsupported Confirmed rate** = unsupported Confirmed ÷ all Confirmed → target **0**
- **Exact-quote match rate** → target **100%**
- **Requirement coverage** = matched explicit requirements ÷ human-labelled explicit requirements
- **Precision / recall** per label (Confirmed, Unclear, Missing)
- **Clarification efficiency** = critical gaps covered by top-5 questions vs a generic list
- **Change-impact correctness** = correct flags ÷ expected affected decisions

Never report benefits (time saved, cost saved) as measured unless we actually measured them.

---

## 11. Coding conventions

- Python: type hints everywhere, `ruff` + `black`, `mypy --strict` on `app/models` and `app/engines`.
- Engines are **pure functions** where possible: `(session, inputs) -> new state / result`. No global state
  except the session store.
- TypeScript: `strict: true`, ESLint + Prettier, functional components, no `any`.
- Prompts live in `llm/prompts/*.md`, never inline strings. Bump the version (`_v2`) when changing them, and
  log the change in `docs/prompts.md`.
- Every engine gets a unit test file before it is wired into the orchestrator.
- Small commits with clear messages: `feat(e04): ...`, `fix(e02): ...`, `test: ...`, `docs: ...`.
- Never commit `.env`, API keys, real client data or raw prompt logs.

## 12. Commands

```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"            # or: pip install -r requirements.txt -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
pytest -q

# frontend
cd frontend && npm install && npm run dev
npm run test && npm run lint && npm run typecheck

# everything
./scripts/dev.sh
./scripts/check.sh

# evaluation
python eval/run_eval.py --provider fixture   # or gemini / groq
```

## 13. `.env.example`

```
LLM_PROVIDER_ORDER=gemini,groq,fixture
GEMINI_API_KEY=
GEMINI_MODEL=            # set to a current free-tier Flash model
GROQ_API_KEY=
GROQ_MODEL=              # set to a current free-tier model that supports JSON mode
LLM_TEMPERATURE=0.1
MAX_INPUT_CHARS=5000
SESSION_TTL_MINUTES=120
CORS_ORIGINS=http://localhost:5173
```

---

## 14. How Claude Code should work in this repo

- **Before coding:** say which phase and component you are on, and list the files you will touch.
- **Ask before:** changing the stack, adding a dependency that is not listed here, adding a paid service,
  changing the data model, or changing the ranking formula.
- **Never:** weaken the evidence contract (section 2) to make a test pass; mark something Confirmed to make
  the demo look better; invent features not listed here.
- **After coding:** run `./scripts/check.sh`, report what passed and failed, and update `docs/decisions.md`
  if a decision was made.
- When something in the plan is ambiguous, **apply BriefReady's own rule to yourself**: write it down as
  *Unclear*, ask the team, and don't guess.

---

## 15. Team & ownership

| Member | Role | Build ownership |
|---|---|---|
| Vilohit Pandey | Project Lead & Product Strategy | Scope, integration, `docs/decisions.md` |
| Vihaan Saha | Implementation & Feasibility Lead | Backend, validation (E01, E02, E04, E07–E09, E11), deployment |
| Tvisha Agrawal | Research & Innovation Lead | Prompts, `knowledge/` YAML, eval dataset & metrics, E05/E06 content |
| V Harshith | Product Workflow & Feature Design | Frontend, interaction design, E03 UI, accessibility |

Everyone reviews requirements and tests the full flow.

---

## 16. Open decisions (fill these in; Claude Code must not decide them alone)

- [ ] Event build-window dates and rules on AI tools and pre-written code
- [ ] Final primary LLM provider and model (default: Gemini free tier → Groq fallback)
- [ ] Deployment platform for frontend and API
- [ ] Whether all three improvements are confirmed for the event
- [ ] Whether session persistence is allowed after the MVP
- [ ] Python / Node versions the team will standardise on
