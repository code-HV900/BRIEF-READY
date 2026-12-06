from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.llm.base import LLMChain
from app.llm.fixture_provider import FixtureProvider


def test_health_with_no_provider_claims_none(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main, "llm_chain", LLMChain([]))
    body = TestClient(main.app).get("/api/health").json()
    assert body["status"] == "ok"
    assert body["active_provider"] is None
    assert body["fixture_mode"] is False


def test_health_reports_fixture_mode(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setattr(main, "llm_chain", LLMChain([FixtureProvider(tmp_path)]))
    body = TestClient(main.app).get("/api/health").json()
    assert body["active_provider"] == "fixture"
    assert body["fixture_mode"] is True
    assert body["configured_providers"] == ["fixture"]
