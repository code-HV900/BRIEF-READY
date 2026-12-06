"""Phase 4 API: decisions, answers, question changes and revert (FixtureProvider, no network)."""

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.routes_analyze import RateLimiter, get_limiter, get_store
from app.llm.base import default_chain
from app.main import app
from app.store.session_store import SessionStore
from tests.helpers import SAMPLE_TEXT, fixture_chain


@pytest.fixture
def client() -> Iterator[TestClient]:
    store = SessionStore()
    app.dependency_overrides[default_chain] = fixture_chain
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_limiter] = lambda: RateLimiter(100)
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def sid(client: TestClient) -> str:
    res = client.post("/api/analyze", json={"text": SAMPLE_TEXT})
    assert res.status_code == 200, res.text
    return str(res.json()["session_id"])


def by_id(items: list[dict[str, Any]], item_id: str) -> dict[str, Any]:
    return next(i for i in items if i["id"] == item_id)


def test_get_questions_returns_short_ranked_queue(client: TestClient, sid: str) -> None:
    body = client.get(f"/api/sessions/{sid}/questions").json()
    assert len(body["queue"]) == 5 and body["queue"][0]["id"] == "Q-011"
    priorities = [q["priority"] for q in body["queue"]]
    assert priorities == sorted(priorities, reverse=True)
    assert any("Q-011" in b for b in body["blockers"])


def test_answer_pay_in_person_hides_gateway_and_reranks(client: TestClient, sid: str) -> None:
    res = client.post(f"/api/sessions/{sid}/questions/Q-011/answer", json={"value": "In person"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["decision_id"] == "DEC-001"
    queue_ids = [q["id"] for q in body["queue"]]
    assert "Q-011" not in queue_ids and "Q-002" not in queue_ids
    gateway = by_id(body["session"]["questions"], "Q-002")
    assert gateway["state"] == "hidden" and gateway["hidden_reason"]
    item = by_id(body["session"]["requirements"], "REQ-012")
    assert item["status"] == "confirmed" and item["source_type"] == "client_answer"
    # the stored session is the new one
    stored = client.get(f"/api/sessions/{sid}").json()
    assert by_id(stored["questions"], "Q-002")["state"] == "hidden"


def test_not_decided_yet(client: TestClient, sid: str) -> None:
    res = client.post(f"/api/sessions/{sid}/questions/Q-005/answer", json={"not_decided": True})
    assert res.status_code == 200
    assert by_id(res.json()["session"]["questions"], "Q-005")["state"] == "deferred"


def test_decision_approve_reject_and_revert(client: TestClient, sid: str) -> None:
    url = f"/api/sessions/{sid}/decisions"
    ok = client.post(url, json={"action": "approve", "target_id": "REQ-005"})
    assert ok.status_code == 200
    assert by_id(ok.json()["session"]["requirements"], "REQ-005")["review_state"] == "approved"
    dec = ok.json()["decision_id"]
    back = client.post(f"{url}/{dec}/revert")
    assert back.status_code == 200
    assert by_id(back.json()["session"]["requirements"], "REQ-005")["review_state"] == "pending"
    assert back.json()["session"]["decisions"][-1]["reverts"] == dec


def test_edit_with_fabricated_quote_is_422_and_nothing_stored(client: TestClient, sid: str) -> None:
    before = client.get(f"/api/sessions/{sid}").json()
    res = client.post(
        f"/api/sessions/{sid}/decisions",
        json={"action": "edit", "target_id": "REQ-015", "changes": {"quote": "budget is $5k"}},
    )
    assert res.status_code == 422 and "not in the original request" in res.json()["detail"]
    assert client.get(f"/api/sessions/{sid}").json() == before


def test_refusals_map_to_409_and_404(client: TestClient, sid: str) -> None:
    url = f"/api/sessions/{sid}/decisions"
    no_evidence = client.post(url, json={"action": "approve", "target_id": "REQ-015"})
    assert no_evidence.status_code == 409
    assert client.post(url, json={"action": "approve", "target_id": "REQ-999"}).status_code == 404
    approve = {"action": "approve", "target_id": "REQ-001"}
    assert client.post("/api/sessions/nope/decisions", json=approve).status_code == 404
    assert client.post(url, json={"action": "answer", "target_id": "REQ-001"}).status_code == 422
    assert client.post(url, json={"action": "edit", "target_id": "REQ-001"}).status_code == 422
    assert client.get("/api/sessions/nope/questions").status_code == 404


def test_question_ops(client: TestClient, sid: str) -> None:
    url = f"/api/sessions/{sid}/questions"
    added = client.post(
        url,
        json={
            "op": "add",
            "question": {"text": "Gluten-free labels?", "type": "yes_no", "decision_area": "scope"},
        },
    )
    assert added.status_code == 200, added.text
    new = by_id(added.json()["session"]["questions"], "Q-012")
    assert new["source_type"] == "user_edit"

    edited = client.post(
        url, json={"op": "edit", "question_id": "Q-012", "changes": {"text": "GF labels?"}}
    )
    assert by_id(edited.json()["session"]["questions"], "Q-012")["text"] == "GF labels?"
    deferred = client.post(url, json={"op": "defer", "question_id": "Q-012"})
    assert by_id(deferred.json()["session"]["questions"], "Q-012")["state"] == "deferred"
    removed = client.post(url, json={"op": "remove", "question_id": "Q-012"})
    assert by_id(removed.json()["session"]["questions"], "Q-012")["state"] == "removed"
    assert client.post(url, json={"op": "remove"}).status_code == 422
    assert client.post(url, json={"op": "add"}).status_code == 422


def test_brief_reflects_answers(client: TestClient, sid: str) -> None:
    client.post(f"/api/sessions/{sid}/questions/Q-001/answer", json={"value": "2026-03-10"})
    md = client.get(f"/api/sessions/{sid}/brief").json()["markdown"]
    assert "2026-03-10" in md
