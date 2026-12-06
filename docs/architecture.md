# Architecture

> Status: E01, E02, E03, E04, E08, E09, E10 and E11 are built (Phase 3). E05, E06 and E07 are planned. Keep this file in sync with the code.

## Flow (E11 orchestrator state machine)

```
INPUT → EXTRACT → VALIDATE → REGISTER → CLARIFY → HUMAN_REVIEW ─┐
                     ▲                                          │
                     └──────────────────────────────────────────┘
                                                      → LOCK → EXPORT
```

The next step is always chosen deterministically from session state. The LLM is called only inside a step.

## Components

| # | Engine | File | Kind |
|---|---|---|---|
| E01 | Requirement extraction & classification | `backend/app/engines/e01_extraction.py` | LLM + Python checks |
| E02 | Requirement DNA & evidence validator | `e02_evidence.py` | Python |
| E03 | Dynamic question form | `e03_question_form.py` | LLM |
| E04 | Minimum clarification ranking | `e04_ranking.py` | Deterministic |
| E05 | Parallel Reality (improvement 1) | `e05_parallel_reality.py` | LLM |
| E06 | Scenario clarification (improvement 2) | `e06_scenarios.py` | LLM + YAML bank |
| E07 | Decisions & approvals | `e07_decisions.py` | Python state |
| E08 | Dependency engine (improvement 3 with E07) | `e08_dependencies.py` | Deterministic |
| E09 | Semantic Lock | `e09_semantic_lock.py` | Deterministic |
| E10 | Brief generator | `e10_brief_generator.py` | Jinja2 |
| E11 | Orchestrator | `backend/app/orchestrator/state_machine.py` | Python state machine |

LLM access goes only through `backend/app/llm/base.py` (Gemini → Groq → Fixture fallback chain).
