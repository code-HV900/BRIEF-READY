"""Record live LLM responses for one request as labelled fixtures (FixtureProvider format).

Usage (from the repo root):
    backend/.venv/bin/python scripts/record_fixture.py REQUEST.txt OUT_DIR NAME [--provider gemini]

It runs the real pipeline on the request with ONE live provider (no fallback, so it never
records saved responses as if they were live), then writes the last response per task to
OUT_DIR/NAME_<task>.json. Review the result before committing it. Only synthetic requests.
"""

from __future__ import annotations

import argparse
import dataclasses
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.config import settings  # noqa: E402
from app.llm.base import LLMChain, build_chain  # noqa: E402
from app.llm.fixture_provider import RecordingProvider, save_recording  # noqa: E402
from app.orchestrator.state_machine import analyze  # noqa: E402


def recording_chain(provider: str) -> tuple[LLMChain, RecordingProvider]:
    live = build_chain(dataclasses.replace(settings, llm_provider_order=[provider]))
    [inner] = live.providers
    if not inner.is_configured():
        raise SystemExit(f"{provider} is not configured (key/model missing in backend/.env).")
    recorder = RecordingProvider(inner)
    return LLMChain([recorder], backoff_seconds=settings.llm_backoff_seconds), recorder


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("request", type=Path)
    parser.add_argument("out_dir", type=Path)
    parser.add_argument("name")
    parser.add_argument("--provider", choices=["gemini", "groq"], default="gemini")
    args = parser.parse_args()

    text = args.request.read_text(encoding="utf-8")
    chain, recorder = recording_chain(args.provider)
    session = analyze(text, chain, "record", settings.max_input_chars)
    label = (
        f"Saved demo response: live {recorder.name}/{recorder.model} output for "
        f"{args.request.name}, recorded {date.today().isoformat()}"
    )
    for path in save_recording(recorder, args.out_dir, args.name, label):
        print(f"wrote {path}")
    counts = {
        s: sum(r.status.value == s for r in session.requirements)
        for s in ("confirmed", "unclear", "missing")
    }
    print(f"items: {counts}, questions: {len(session.questions)}, notices: {session.notices}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
