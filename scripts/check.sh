#!/usr/bin/env bash
# Lint, type-check and test everything. Exits non-zero on the first failure.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
# Node may be installed per-user (no sudo) in ~/.local/node; use it when it is not on PATH.
if ! command -v npm >/dev/null 2>&1 && [[ -x "$HOME/.local/node/bin/npm" ]]; then
  export PATH="$HOME/.local/node/bin:$PATH"
fi
BIN="$BACKEND/.venv/bin"

if [[ ! -x "$BIN/pytest" ]]; then
  echo "Backend venv missing. Run: cd backend && python3 -m venv .venv && .venv/bin/pip install -e '.[dev]'"
  exit 1
fi

cd "$BACKEND"
echo "== ruff ==";   "$BIN/ruff" check --config pyproject.toml app tests ../eval ../scripts
echo "== black ==";  "$BIN/black" --config pyproject.toml --check --quiet app tests ../eval ../scripts
echo "== mypy ==";   "$BIN/mypy" app
echo "== pytest =="; "$BIN/pytest" -q

if [[ -f "$FRONTEND/package.json" ]] && command -v npm >/dev/null 2>&1; then
  cd "$FRONTEND"
  echo "== frontend =="
  [[ -d node_modules ]] || npm install
  npm run lint && npm run typecheck && npm run test
  if [[ -d "$HOME/Library/Caches/ms-playwright" || -d "$HOME/.cache/ms-playwright" ]]; then
    echo "== e2e =="; npm run e2e
  else
    echo "[check] e2e skipped: run 'npx playwright install chromium' in frontend/ to enable it."
  fi
else
  echo "[check] Frontend skipped: not set up yet (no package.json) or npm not installed."
fi

echo "All checks passed."
