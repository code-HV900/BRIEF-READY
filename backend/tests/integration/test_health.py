from fastapi.testclient import TestClient

from app.main import app


def test_health_returns_ok_without_claiming_a_provider() -> None:
    response = TestClient(app).get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert isinstance(body["llm_provider_order"], list)
    assert body["active_provider"] is None
