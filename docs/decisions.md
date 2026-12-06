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

### 2026-12-06 · `httpx` added as a dev dependency
- **Decision:** Added `httpx` to the dev extras.
- **Reason:** FastAPI's `TestClient` needs it for API tests. Test-only, not used at runtime.
- **Approved by:** V Harshith (as part of the approved Phase 0 plan)
