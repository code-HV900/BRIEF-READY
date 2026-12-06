# BriefReady — Team Alt F4

> No assumptions disguised as requirements.

BriefReady turns one vague project request into an evidence-backed, editable brief.
**AI reads. Code checks. People decide.**

## Status

**Phase 0: scaffold only.** The folder structure, config and a health endpoint exist.
None of the engines (extraction, evidence validation, questions, brief export) are built yet.
The frontend is not set up yet either (see `frontend/README.md`).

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
