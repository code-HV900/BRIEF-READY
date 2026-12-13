# BriefReady (Team Alt F4)

> No assumptions disguised as requirements.

BriefReady turns one vague project request into an evidence-backed, editable brief for freelancers and small teams.
**AI reads. Code checks. People decide.**

**Live demo:** https://brief-ready-xl64.onrender.com. It runs on a free plan: the first visit after 15 idle minutes takes
about a minute to wake up. Use synthetic requests only.

You paste one client request. BriefReady:

1. Keeps the original text unchanged and shows it next to the review.
2. Splits it into small requirements. Each one gets a stable ID (`REQ-001`), an exact quote from the request, and a
   label: **Confirmed**, **Unclear** or **Missing**.
3. Asks plain-language clarifying questions, grouped as **Missing**, **Unclear** and **Confirmed**, with the most
   important ones marked. Each question says why it matters and offers a beginner-friendly suggested answer. The
   suggestion counts only if you press **Use this**.
4. Lets you approve, reject, defer or edit each item and record the client's answers. Every action can be undone.
5. **Submit & get my brief** opens an editable brief with a checklist, acceptance criteria and a **Semantic Lock**
   (Must implement, Must not implement, Must not decide without approval). Copy it, or download it as Markdown or as a
   PDF file (built in the browser; rupee amounts read "Rs." in the PDF). Unanswered questions stay "To be confirmed", with the suggestion shown
   as "AI suggestion, not agreed".

A **Help & guide** section at the bottom of every page (or the **❓ Help** button in the header) explains each step and
every button.

## Quick start

Needs **Python 3.11+** and **Node.js LTS**. Run from the repository root:

```bash
python3 -m venv backend/.venv && backend/.venv/bin/pip install -e "backend[dev]"
cp .env.example backend/.env    # optional: add a free Gemini or Groq key (see Configuration)
./scripts/dev.sh                # installs frontend packages on first run; open http://localhost:5173
```

You don't need a key to try it. Click **Try the example** (a synthetic request for a college tech fest platform) and,
without a working key, the app runs on saved model responses. The app says so on screen. Any other request needs a
live provider.

To run every check (lint, types, unit, API and browser tests, and an accessibility scan): `./scripts/check.sh`.

## How it works

```
paste ─► EXTRACT (LLM) ─► VALIDATE (code) ─► REGISTER ─► CLARIFY (LLM questions, ranked by code)
                                  ▲                                │
                                  └──── HUMAN_REVIEW (you) ◄───────┘ ─► LOCK ─► EXPORT (brief)
```

- **The LLM only proposes.** One call extracts candidate requirements and one call writes questions. Python code
  then checks every quote character by character against the original request and fixes or rejects its position.
- **Nothing is Confirmed without proof.** An item is Confirmed only with a validated exact quote or a recorded
  client answer. Vague words ("modern", "soon", "maybe") keep an item Unclear. Missing items never get a quote.
- **AI suggestions are labelled.** Every record says where it came from: client quote, client answer, user edit or
  AI suggestion. Only the first three can reach the brief. Suggested answers to questions are never filled in for
  you: an unanswered question stays "To be confirmed" in the brief, with the suggestion labelled as not agreed.
- **Changes never delete.** When an answer changes, the items that depend on it are flagged for review. History is kept.
- **The request is untrusted data.** It is wrapped in delimiters in every prompt. The LLM has no tools and takes no
  actions. If the request contains text that looks like an instruction to the AI ("ignore all previous
  instructions"), code marks any item quoted from that sentence as Unclear and flags it for review.

Three extra features build on this core. Each one is a reversible decision:

- **Meanings (Parallel Reality):** two or three possible readings of an item. You choose the one the client meant.
- **Scenarios:** "two customers order the last cake" style cards. The client's choice becomes a business rule plus
  one follow-up question.
- **Contradictions and change impact:** an answer that conflicts with the request is flagged. Changing a key decision,
  such as online payment versus paying in person, flags the items that depend on it.
- **What-if previews:** "Compare answers" shows what each possible answer would change (items settled, questions
  no longer needed, conflicts, checklist lines) before anything is recorded.
- **Easier follow-ups:** when an answer is too vague ("not sure", "maybe in summer"), code asks an easier follow-up:
  choices, then two choices, then a yes/no proposal. After three rounds the point stays open.

The workspace walks through all of this one step at a time; "All questions" shows the full list instead.

The 11 components, the API and the production setup are described in [docs/architecture.md](docs/architecture.md).

## Configuration

Settings live in `backend/.env`, which git ignores. The full list is in [.env.example](.env.example).

| Setting | What it does |
|---|---|
| `LLM_PROVIDER_ORDER` | Default `gemini,groq,fixture`. Each provider is tried in turn: on a rate limit (429) the app backs off up to 2 times, then moves to the next. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Free key from Google AI Studio. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Free key from console.groq.com (no card needed). We use `openai/gpt-oss-120b`. Its free tier allows few tokens per minute; see Limitations. |
| `GROQ_REASONING_EFFORT` | Set to `low` for reasoning models such as gpt-oss. Without it they can return empty JSON. |

Model names are never hard-coded. Free-tier models change often, so check each provider's current list.

**Privacy:** free tiers may use what you send to improve the provider's products. Use synthetic or anonymised
requests only. The app shows this warning too.

## Evaluation

`eval/run_eval.py` runs the pipeline and a plain single-prompt baseline on 6 synthetic, hand-labelled requests. They
include a prompt-injection attempt, typos, conflicting dates and an almost empty request.

```bash
backend/.venv/bin/python eval/run_eval.py --provider fixture   # or gemini / groq (live)
```

Live run on Gemini (gemini-3.5-flash-lite), 2026-12-06:

| Metric | BriefReady | Single prompt |
|---|---|---|
| Confirmed items without real support (target 0) | **0 of 31** | 6 of 35 (17%) |
| Exact quotes | 100% | 100% |
| Unclear items found (recall) | 92% | 17% |
| Critical gaps covered by the top 5 questions | 59% | 12% (generic list) |
| Change-impact flags correct | 14 of 14 | n/a |

Read these numbers with care:

- The labels are drafts written with AI help and still need human review.
- Six requests is a small set.
- Missing precision is 40%, mostly because the labels list only some missing areas.
- We have not measured time or cost saved.

A live run on Groq (`openai/gpt-oss-120b`) on the same day was less reliable:

- **Only 2 of the 6 requests completed.** The free tier's per-minute token limit stopped the others.
- **The prompt-injection case broke the evidence rules.** The model extracted the injected sentence ("the site
  includes an online shop with 500 products") as a Confirmed requirement. The quote check passed it, because those
  words really are in the request. Gemini did not do this.
- On the 2 completed requests, there were 0 unsupported Confirmed items for the bakery request (5 Confirmed).
- **Fix:** we added an injection guard in code (see How it works). A live rerun of the injection case on Groq showed
  the injected item as Unclear and flagged, with 0 unsupported Confirmed items.

Full reports are written to `eval/reports/`.

## Deploy (Render, free)

The repository includes a Render Blueprint ([render.yaml](render.yaml)). It describes one free web service built from
the [Dockerfile](Dockerfile): one container serving the API and the app.

1. Push this repository to GitHub. A private repository works.
2. At dashboard.render.com, choose **New → Blueprint** and select the repository.
3. When Render asks for `GROQ_API_KEY`, paste your Groq key. Keys are stored in Render, never in the repository.
   To use Gemini as well, add `GEMINI_API_KEY` later under the service's **Environment** settings.
4. Click **Apply**. Render builds the image, and the app runs at `https://<service-name>.onrender.com`.

If you create the service as a plain **Web Service** instead of a Blueprint, Render ignores `render.yaml`. Add
`GROQ_API_KEY`, `GROQ_MODEL` and `GROQ_REASONING_EFFORT` under **Environment** yourself. The other settings are built
into the image.

**Feedback section (optional).** The landing page can link to a Google Form where visitors say what they think of
the site. Create the form in Google Forms, copy its share link (`https://forms.gle/...` or
`https://docs.google.com/forms/...`), and set it as `FEEDBACK_FORM_URL` under the service's **Environment**
settings. Render restarts the service, and the "Tell us how BriefReady did" section appears above the footer.
Without it, or with any link that is not a Google Form, the section stays hidden. Answers are stored in the form
owner's Google account, not by BriefReady.

Notes on the free plan:
- The service sleeps after 15 minutes without visits, and the next visit takes about a minute to wake it.
- Sessions live in memory, so they are lost when the service sleeps or restarts.
- Hugging Face Spaces was the first choice, but Docker Spaces now need a paid plan (see docs/decisions.md).

## Limitations

Known gaps, so nobody assumes more than is built:

- **The free hosting sleeps.** On Render's free plan, the first visit after 15 idle minutes takes about a minute, and
  sessions are lost when it sleeps.
- **Gemini keys in the new "AQ." format are rejected by Google** (401) for us. Others report the same. The app falls
  back to Groq automatically.
- **Groq's free tier is rate-limited.** gpt-oss-120b allows few tokens per minute. Several analyses in quick
  succession hit 429 errors, and the app's short back-off does not wait out the one-minute window.
- **The injection guard is a phrase list.** It catches common wordings like "ignore all previous instructions", in
  the same sentence as the injected item. A reworded instruction, or one spread over several sentences, can still get
  through if the model obeys it. The phrase list is in `backend/app/knowledge/injection_phrases.yaml`. Review
  Confirmed items before you approve them.
- **Sessions live in memory.** A restart or the 2-hour timeout loses them. There are no accounts and no database, on purpose.
- **Text input only**, in English, up to 5,000 characters.
- **Meanings (E05) only partly meets its target example.** The model's readings for "place orders online" differ from
  the plan's *instant confirmation vs approval-based request*. We kept the real output instead of steering the prompt.
- **Readings are also offered for Confirmed items that are still pending**, and some are not useful.
- **Scenario cards are linked to items by trigger words**, which is too broad. The trigger words need tuning.
- **Contradictions are found by keyword lists**, so paraphrases are missed. Opposite style words ("modern" vs
  "classic") come from a short hand-made list in `backend/app/knowledge/opposite_terms.yaml`, which tolerates one-letter
  typos but not synonyms.
- **Project types are a hand-made list.** Only online stores get extra standard questions so far
  (`backend/app/knowledge/project_types.yaml`); other kinds of project rely on the AI's questions plus one question per
  open item.
- **Client answers are not spell-corrected.** They are evidence, so their words are kept. Answer boxes use the
  browser's spell-check, and the brief can be edited before export.
- **Two different dates are always flagged as a conflict**, even legitimate milestones (soft launch vs launch). Asking
  is the intended behaviour.
- **"Vague answer" detection is a word list** (`backend/app/knowledge/answer_checks.yaml`). It catches "not sure",
  "maybe" and date or number questions answered without one, not every unhelpful answer.
- **What-if previews show direct effects only** (one level of dependencies, the same as the rest of the app).
- **Answers are type-checked but not sense-checked.** For example, a client can answer with a date in the past.
  (Suggested dates in the past are dropped.)
- **The copied Markdown brief keeps the request text unescaped**, so quotes stay exact. A Markdown viewer that renders
  raw HTML would render any HTML that was in the request.
- **Accessibility:** every screen passes an automated WCAG 2.1 AA scan and works by keyboard. It has not been tested
  with a real screen reader yet.
- **Evaluation labels are drafts.** See the Evaluation section above.

Reasons and dates for every decision are in [docs/decisions.md](docs/decisions.md).

## Project layout

```
backend/app/engines/      E01–E10 and E12 (what-if), one file per component
backend/app/orchestrator/ E11 state machine
backend/app/llm/          provider adapter (Gemini → Groq → saved responses) and versioned prompts
backend/app/knowledge/    hand-written YAML: decision areas, vague words, dependencies, scenarios, injection phrases
frontend/src/             React + TypeScript app
eval/                     labelled dataset and evaluation runner
scripts/                  dev.sh, check.sh, record_fixture.py
```

## Docs

- [CLAUDE.md](CLAUDE.md): build rules and the evidence contract
- [docs/architecture.md](docs/architecture.md): components, data flow, API, production setup
- [docs/decisions.md](docs/decisions.md): every decision with date, reason and approver
- [docs/prompts.md](docs/prompts.md): prompt versions and why they changed
- [docs/ai-disclosure.md](docs/ai-disclosure.md): every AI tool, API and library used

## Team

| Member | Role |
|---|---|
| Vilohit Pandey | Project lead and product strategy |
| Vihaan Saha | Implementation and feasibility |
| Tvisha Agrawal | Research and innovation |
| V Harshith | Product workflow and feature design |
