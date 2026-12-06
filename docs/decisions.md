# Decisions log (ADR-style)

Format: date · decision · reason · approved by

---

### 2026-12-06 · Phase 0 scaffold created
- **Decision:** Created the folder layout from CLAUDE.md §5, backend config, `GET /api/health`, `scripts/dev.sh`,
  `scripts/check.sh` and empty stubs for every engine and module.
- **Reason:** Phase 0 of the build workflow.
- **Approved by:** V Harshith

### 2026-12-06 · Frontend setup deferred
- **Decision:** `frontend/` holds only the planned folder layout. No Vite app or `package.json` yet.
- **Reason:** Node.js isn't installed on the dev machine yet, and the team will build the frontend later.
- **Approved by:** V Harshith

### 2026-12-06 · Crumb & Co. treated as illustrative
- **Decision:** The Crumb & Co. worked example in the plan is illustrative, for the judges. Its "Done when"
  targets (15 items, top-5 questions) are not hard acceptance tests until the team adds a real labelled fixture.
- **Reason:** The plan PDF isn't in the repo, and the team confirmed the example is only a demonstration.
- **Approved by:** V Harshith

### 2026-12-06 · Python version
- **Decision:** `requires-python = ">=3.11"`. The local dev machine runs Python 3.14.
- **Reason:** CLAUDE.md asks for 3.11+. The final team-wide version is still an **open decision** (CLAUDE.md §16).
- **Approved by:** pending team

### 2026-12-06 · Phase 1: schemas and knowledge
- **Decision:** Wrote the Pydantic models in `backend/app/models/` with the RequirementRecord fields from CLAUDE.md §7.
  The schemas enforce the structural evidence contract:
  - Confirmed needs a quote and span, and is never `ai_suggestion`.
  - Missing never has a quote.
  - A quote and its span come together, and their lengths match.
  - `ProjectSession` checks every quote is the exact slice of `original_text`.
  - `original_text` is frozen.
  - Answers can't come from the AI.
  - I/R/E scores are clamped to 1–5 and default to 3.

  LLM output schemas (`ExtractionOutput`, `QuestionsOutput`) ignore extra keys but reject bad enums.
- **Additions beyond §7 (please review):**
  - `ProjectSession.state` (orchestrator state, needed by E11).
  - `ProjectSession.conflicts` (a `Conflict` list linking the items that contradict each other, needed by E01/E07).
  - `QuestionState` and `Actor` enums.
  - `ChangeEvent` field shape (§7 named the type but not its fields).
- **Open, recorded as Unclear:** when a client *answer* settles an Unclear item, does the item become
  Confirmed? Rule 1 says Confirmed needs a validated quote, and an answer has no quote in the original. For now the
  schema keeps it strict (Confirmed means a quote exists), and answers live on the `Question` and `Decision` records.
  The team decides before E07 is built.
- **Knowledge files:** first drafts of all four YAML files. Owner Tvisha Agrawal to review. "could" was left out of
  the hedge list because "Could you build…" would make whole requests vague.
- **TS mirror:** `frontend/src/types/`. `tests/unit/test_ts_mirror.py` fails if it drifts from the Python models.
- **Approved by:** V Harshith (requested Phase 1)

### 2026-12-06 · Phase 2: LLM adapter
- **Decision:** Added the official SDKs `google-genai` and `groq` as runtime dependencies. Their built-in retries
  are switched off so `llm/base.py` owns back-off and fallback.
- **Decision:** HTTP 500/502/503/504 and timeouts are treated like 429: back off (max 2 retries), then fall back.
  **Reason:** live testing on 2026-12-06 returned 503 "high demand" and 504 from Gemini, not only 429.
- **Decision:** `GEMINI_MODEL=gemini-3.5-flash-lite` in the local `.env` only. **Reason:** `gemini-2.5-flash`
  returned 404 "no longer available to new users", and the error named 3.5-flash-lite as the replacement.
  `.env.example` stays blank, because free-tier models change often. The final model is still an **open decision** (§16).
- **Decision:** A schema failure retries once on the same provider, then returns `data=None` → `review_needed`.
  It does **not** fall back to the next provider (rule 9 says retry once, then review).
- **Decision:** FixtureProvider answers only the exact request it was saved for (matched by sha256). Every
  result carries `from_fixture` so the UI can label saved responses (rule 10).
- **Decision:** Added three shared prompt files: `system_v1.md` (untrusted-data guard), `schema_retry_v1.md`
  and `json_instruction_v1.md` (Groq JSON mode).
- **Decision:** New env vars `LLM_TIMEOUT_SECONDS`, `LLM_BACKOFF_SECONDS` and optional `FIXTURE_DIR`.
- **Decision:** The live smoke test (`pytest -m live`) skips when no key is set, and also when the provider is only
  busy (429/5xx after retries). A bad key or model still fails.
- **Finding:** in a schema check, Gemini labelled "We need a modern website" as Confirmed. This shows why E01's
  Python vague-term check must override the LLM's proposed status.
- **Approved by:** V Harshith (chose official SDKs; supplied the Gemini key)

### 2026-12-06 · `httpx` added as a dev dependency
- **Decision:** Added `httpx` to the dev extras.
- **Reason:** FastAPI's `TestClient` needs it for API tests. Test-only, not used at runtime.
- **Approved by:** V Harshith (as part of the approved Phase 0 plan)
