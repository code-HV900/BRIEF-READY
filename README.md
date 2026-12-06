# BriefReady — Team Alt F4

> No assumptions disguised as requirements.

BriefReady turns one vague project request into an evidence-backed, editable brief.
**AI reads. Code checks. People decide.**

## Status

**Phase 3: backend core pipeline.** `POST /api/analyze` runs extraction, evidence validation,
dependency-aware question ranking, the Semantic Lock and the Markdown brief (`GET /api/sessions/{id}/brief`).
**Not built yet:** the review loop (approve, reject, edit, answer: Phase 4), the frontend (Phase 5) and the three
improvements (Phase 7). See `docs/decisions.md` for details and known limitations.

## Setup (backend)

```bash
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
cp ../.env.example .env            # then add your free-tier keys
uvicorn app.main:app --reload --port 8000   # GET http://localhost:8000/api/health
```

Checks: `./scripts/check.sh` · Dev server: `./scripts/dev.sh`

## Docs

- `CLAUDE.md`: the build rules and evidence contract
- `docs/architecture.md`, `docs/decisions.md`, `docs/prompts.md`, `docs/ai-disclosure.md`

**Privacy:** the planned LLM providers are on free tiers, and free tiers may use inputs to improve their products.
Use synthetic or anonymised requests only.
