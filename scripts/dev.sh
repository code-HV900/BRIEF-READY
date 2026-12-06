#!/usr/bin/env bash
# Start the backend (:8000) and the frontend dev server (:5173, proxies /api to the backend).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
# Node may be installed per-user (no sudo) in ~/.local/node; use it when it is not on PATH.
if ! command -v npm >/dev/null 2>&1 && [[ -x "$HOME/.local/node/bin/npm" ]]; then
  export PATH="$HOME/.local/node/bin:$PATH"
fi

if [[ ! -x "$BACKEND/.venv/bin/uvicorn" ]]; then
  echo "Backend venv missing. Run: cd backend && python3 -m venv .venv && .venv/bin/pip install -e '.[dev]'"
  exit 1
fi

pids=()
cleanup() { for pid in "${pids[@]:-}"; do [[ -n "$pid" ]] && kill "$pid" 2>/dev/null || true; done; }
trap cleanup EXIT INT TERM

(cd "$BACKEND" && "$BACKEND/.venv/bin/uvicorn" app.main:app --reload --port 8000) &
pids+=($!)

if [[ -f "$FRONTEND/package.json" ]] && command -v npm >/dev/null 2>&1; then
  [[ -d "$FRONTEND/node_modules" ]] || (cd "$FRONTEND" && npm install)
  (cd "$FRONTEND" && npm run dev) &
  pids+=($!)
else
  echo "[dev] Frontend skipped: not set up yet (no package.json) or npm not installed."
fi

wait
