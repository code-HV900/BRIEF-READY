# AI & external-service disclosure

Required by the event's submission-integrity rules. Keep this file up to date.

## AI tools used during development

| Date | Tool | What it produced | Reviewed by |
|---|---|---|---|
| 2026-12-12 | Claude Code (Anthropic, Claude Opus 5.5) | Frontend rebuilt to the team's approved design (landing, analysing, review, brief screens; SVG shapes taken from the design files), CSP change for Google Fonts, tests | V Harshith |
| 2026-12-12 | Claude Code (Anthropic, Claude Opus 5.5) | Guided flow, follow-up loop (`answer_checks.yaml`, `followup_v1.md`), E12 what-if engine, refined suggestions (`questions_v5.md`, trade-off notes in the knowledge YAML as drafts for Tvisha to review), Motion animations, tests | V Harshith |
| 2026-12-08 | Claude Code (Anthropic, Claude Opus 5.5) | Second pass on the brief review: conflicts in remaining questions, no repeated answers, typo hints, third-person options, `questions_v4.md`, tests | V Harshith |
| 2026-12-07 | Claude Code (Anthropic, Claude Opus 5.5) | Fixes from the brief review: opposite-wording conflicts, question coverage, online-store project type (`opposite_terms.yaml`, `project_types.yaml`, drafts for Tvisha to review), brief restructure, tests | V Harshith |
| 2026-12-07 | Claude Code (Anthropic, Claude Opus 5.5) | UI redesign (grouped questions, suggested answers, Submit dialog with Markdown/PDF, help section), `questions_v3.md`, beginner question wording and suggestions in the knowledge YAML, hand-written explanations and suggestions in the saved question responses, tests | V Harshith |
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 9 docs: README rewrite, limitations, this file, architecture update | V Harshith |
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 8: v2 prompts (injection isolation), hardening, axe-core accessibility tests, Dockerfile and deploy script, Groq reasoning-effort setting; live eval runs on Gemini and Groq | V Harshith |
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 7: E05 readings, E06 scenarios, contradiction handling, frontend for all three | V Harshith |
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 6 MVP gate check (live end-to-end run) | V Harshith |
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 5 frontend (React app, tests, Playwright e2e); eval runner, eval dataset labels (draft, need human review), fixture re-recording; Phase 4 review loop | V Harshith |
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 3 core pipeline engines, prompts, tests | V Harshith |
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 1 schemas + knowledge drafts; Phase 2 LLM adapter and tests | V Harshith |
| 2026-12-06 | Claude Code (Anthropic, Claude Opus 5.5) | Phase 0 scaffold: folder structure, config, health route, stub modules, scripts, docs skeleton. Created inside the build window. | V Harshith |

## AI APIs used by the product

| Provider | Role | Status |
|---|---|---|
| Google Gemini API (free tier) | Primary LLM | Integrated (Phase 2) via `google-genai` SDK. Used for all saved responses and the main live eval. The key shared in chat was deleted on 2026-12-06. Its replacement (new "AQ." format) is rejected by Google with 401, so the app currently falls back to Groq |
| Groq API (free tier) | Fallback LLM | Integrated (Phase 2) via `groq` SDK. Live-tested 2026-12-06 with `openai/gpt-oss-120b` (`GROQ_REASONING_EFFORT=low`). Free-tier rate limits and one injection failure are recorded in the README |
| FixtureProvider (saved responses) | Offline demo / tests | Built. Holds real gemini-3.5-flash-lite responses for the synthetic bakery request (tests; includes Phase 7 readings and scenario wording) and the six synthetic eval cases (`eval/fixtures/`), all recorded 2026-12-06. Sessions using it set `used_saved_responses` |

## Libraries

Backend: FastAPI, Uvicorn, Pydantic v2, python-dotenv, Jinja2, PyYAML, google-genai, groq. Dev: pytest, httpx, ruff, black, mypy.

Frontend: React 19, Vite 8, TypeScript 6, Tailwind CSS 4, Motion (animations, added 2026-12-12). Fonts from Google Fonts: Inter, JetBrains Mono, Syne, Caveat, Comic Neue (added 2026-12-12, open licences). Dev: Vitest, Testing Library, jsdom, Playwright (Chromium), ESLint + typescript-eslint, Prettier. Node.js LTS v26.14.0 was installed per-user in `~/.local/node` (official nodejs.org build, checksum verified).

## Templates / pre-existing code

None. No templates or earlier code were reused.

## Hosting and tools added in Phase 8

- Render (free web service, Docker) for the demo deployment. LLM keys are stored as Render environment secrets.
- GitHub (code hosting, needed by Render).
- `@axe-core/playwright` (automated accessibility checks in tests).
- Hugging Face Spaces was tried first and dropped: Docker Spaces need a paid plan.
