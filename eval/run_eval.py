"""Evaluation runner (CLAUDE.md §10). Not implemented yet. It never reports metrics it did not compute."""

from __future__ import annotations

import argparse
import sys


def main() -> int:
    parser = argparse.ArgumentParser(description="Run the BriefReady evaluation set.")
    parser.add_argument("--provider", choices=["fixture", "gemini", "groq"], default="fixture")
    parser.parse_args()
    print("run_eval.py is not implemented yet (planned for Phase 8). No metrics were computed.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
