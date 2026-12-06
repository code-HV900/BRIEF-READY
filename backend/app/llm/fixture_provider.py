"""Fixture provider: saved responses for the offline demo and for tests.

Results from this provider carry `from_fixture=True`, and the UI must label them as saved responses
(CLAUDE.md §2 rule 10). A fixture only answers the exact request it was saved for. Any other
input raises ProviderUnavailable, so the provider never returns evidence for the wrong text.

Fixture file format (JSON, one per task + request):
    {
      "task": "extract",
      "input_sha256": "<sha256 of the exact original request text>",
      "label": "Saved demo response: <what it is>",
      "response": { ...data matching the task's schema... }
    }
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from app.llm.base import LLMProvider, LLMRequest, ProviderUnavailable

FIXTURE_MODEL = "saved-responses"


def input_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def make_fixture(task: str, untrusted_input: str, response: Any, label: str) -> dict[str, Any]:
    """Build a fixture record (use it to save a reviewed live response as a fixture)."""
    return {
        "task": task,
        "input_sha256": input_hash(untrusted_input),
        "label": label,
        "response": response,
    }


class FixtureProvider(LLMProvider):
    name = "fixture"
    model = FIXTURE_MODEL
    is_fixture = True

    def __init__(self, directory: Path) -> None:
        self.directory = directory

    def is_configured(self) -> bool:
        return self.directory.is_dir()

    def generate(self, request: LLMRequest) -> str:
        wanted = input_hash(request.untrusted_input)
        for path in sorted(self.directory.glob("*.json")):
            try:
                record = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            if record.get("task") == request.task and record.get("input_sha256") == wanted:
                return json.dumps(record["response"])
        raise ProviderUnavailable(f"no saved response for task '{request.task}' and this request")
