# Frontend (not set up yet)

Deferred until Node.js LTS is installed and the team starts Phase 5 (see `docs/decisions.md`).

Planned stack: React + TypeScript (strict), Vite, Tailwind CSS, Vitest + Playwright.

Planned layout (CLAUDE.md §5):

```
src/
  main.tsx, App.tsx
  api/client.ts            # typed fetch wrapper
  types/                   # mirrors backend enums/models
  state/                   # session state
  pages/                   # InputPage, WorkspacePage
  components/              # OriginalRequestPanel, RequirementTable, QuestionQueue, QuestionField,
                           # InterpretationCards, ScenarioCard, ImpactFlags, SemanticLockPanel, BriefEditor
```

To start: install Node LTS, then scaffold Vite (React + TS) inside this folder.
