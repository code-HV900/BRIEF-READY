# BriefReady — Team Alt F4

> No assumptions disguised as requirements.

BriefReady turns one vague project request into an evidence-backed, editable brief.
**AI reads. Code checks. People decide.**

## Status

**Phase 5: core MVP flow works end to end** (paste → review → answer → edit/approve → copy brief), in the
browser and through the API, with a live Gemini key or offline on saved responses (clearly labelled).
Evaluation: `eval/run_eval.py` compares the pipeline with a plain single-prompt baseline on 6 synthetic,
hand-labelled requests (labels are drafts that still need team review).
**Phase 7 improvements built:** Parallel Reality (possible meanings of an item), scenario cards (the client
picks what should happen; the answer becomes a business rule), and contradiction flags between answers and the request.
Each is reversible and covered by tests. E05 only partly meets its example; see `docs/decisions.md`.
**Phase 8:** live evaluation, hardening (prompt-injection isolation, limits, security headers) and an
automated accessibility scan are done. Deployment is packaged for a free Hugging Face Space (see below).
See `docs/decisions.md` for details and known limitations.

## Setup

Needs Python 3.11+ and Node.js LTS.

```bash
cd backend && python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
cp ../.env.example .env                 # add your free-tier keys (or LLM_PROVIDER_ORDER=fixture)
cd ../frontend && npm install
cd .. && ./scripts/dev.sh               # API :8000, app http://localhost:5173
```

Checks (lint, types, unit, API and browser tests): `./scripts/check.sh`.
Evaluation: `backend/.venv/bin/python eval/run_eval.py --provider fixture` (or `gemini`; add `--record` to
save the live responses as fixtures).

## Docs

- `CLAUDE.md`: the build rules and evidence contract
- `docs/architecture.md`, `docs/decisions.md`, `docs/prompts.md`, `docs/ai-disclosure.md`

**Privacy:** the planned LLM providers are on free tiers, and free tiers may use inputs to improve their products.
Use synthetic or anonymised requests only.

## Deploy (Hugging Face Space, free)

1. Create a write token at huggingface.co/settings/tokens and add `HF_TOKEN=...` to `backend/.env`.
2. `backend/.venv/bin/pip install -e "backend[deploy]"`
3. `backend/.venv/bin/python scripts/deploy_hf.py` (private) or add `--public`.

The script stores the LLM keys as Space secrets and uploads only files git would commit, never `.env`.
The Space builds the `Dockerfile`: one container serving the API and the app.
