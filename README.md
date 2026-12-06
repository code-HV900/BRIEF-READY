# BriefReady — Team Alt F4

> No assumptions disguised as requirements.

BriefReady turns one vague project request into an evidence-backed, editable brief.
**AI reads. Code checks. People decide.**

## Status

**Phase 5: core MVP flow works end to end** (paste → review → answer → edit/approve → copy brief), in the
browser and through the API, with a live Gemini key or offline on saved responses (clearly labelled).
Evaluation: `eval/run_eval.py` compares the pipeline with a plain single-prompt baseline on 6 synthetic,
hand-labelled requests (labels are drafts that still need team review).
**Not built yet:** the three improvements (Parallel Reality, Scenarios, contradiction detection beyond the
dependency map: Phase 7) and deployment. See `docs/decisions.md` for details and known limitations.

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
