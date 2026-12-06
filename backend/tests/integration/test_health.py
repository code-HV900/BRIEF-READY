from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.llm.base import LLMChain, default_chain
from app.llm.fixture_provider import FixtureProvider
from app.main import app


@pytest.fixture(autouse=True)
def _reset() -> Iterator[None]:
    yield
    app.dependency_overrides.clear()


def test_health_with_no_provider_claims_none() -> None:
    app.dependency_overrides[default_chain] = lambda: LLMChain([])
    body = TestClient(app).get("/api/health").json()
    assert body["status"] == "ok"
    assert body["active_provider"] is None
    assert body["fixture_mode"] is False


def test_health_reports_fixture_mode(tmp_path: Path) -> None:
    app.dependency_overrides[default_chain] = lambda: LLMChain([FixtureProvider(tmp_path)])
    body = TestClient(app).get("/api/health").json()
    assert body["active_provider"] == "fixture"
    assert body["fixture_mode"] is True
    assert body["configured_providers"] == ["fixture"]
