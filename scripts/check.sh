#!/usr/bin/env bash
# Lint, type-check and test everything. Exits non-zero on the first failure.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
BIN="$BACKEND/.venv/bin"

if [[ ! -x "$BIN/pytest" ]]; then
  echo "Backend venv missing. Run: cd backend && python3 -m venv .venv && .venv/bin/pip install -e '.[dev]'"
  exit 1
fi

cd "$BACKEND"
echo "== ruff ==";   "$BIN/ruff" check app tests
echo "== black ==";  "$BIN/black" --check --quiet app tests
echo "== mypy ==";   "$BIN/mypy" app
echo "== pytest =="; "$BIN/pytest" -q

if [[ -f "$FRONTEND/package.json" ]] && command -v npm >/dev/null 2>&1; then
  cd "$FRONTEND"
  echo "== frontend =="; npm run lint && npm run typecheck && npm run test
else
  echo "[check] Frontend skipped: not set up yet (no package.json) or npm not installed."
fi

echo "All checks passed."
