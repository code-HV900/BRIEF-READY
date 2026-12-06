# AI & external-service disclosure

Required by the event's submission-integrity rules. Keep this file up to date.

## AI tools used during development

| Date | Tool | What it produced | Reviewed by |
|---|---|---|---|
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 0 scaffold: folder structure, config, health route, stub modules, scripts, docs skeleton. Created inside the build window. | V Harshith |

## AI APIs used by the product (planned, not integrated yet)

| Provider | Role | Status |
|---|---|---|
| Google Gemini API (free tier) | Primary LLM | Planned (Phase 2) |
| Groq API (free tier) | Fallback LLM | Planned (Phase 2) |
| FixtureProvider (saved responses) | Offline demo / tests | Planned (Phase 2). Clearly labelled in the UI |

## Libraries

FastAPI, Uvicorn, Pydantic v2, python-dotenv, Jinja2, PyYAML. Dev: pytest, httpx, ruff, black, mypy.

## Templates / pre-existing code

None. No templates or earlier code were reused.
