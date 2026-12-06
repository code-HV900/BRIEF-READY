from app.models.session import ProjectSession
from app.store.session_store import SessionStore


def s(sid: str) -> ProjectSession:
    return ProjectSession(session_id=sid, original_text="x", analysis_text="x")


def test_save_get_and_ttl() -> None:
    now = [0.0]
    store = SessionStore(ttl_minutes=1, clock=lambda: now[0])
    store.save(s("a"))
    assert store.get("a") is not None
    now[0] = 61
    assert store.get("a") is None


def test_max_sessions_evicts_least_recent() -> None:
    store = SessionStore(max_sessions=2)
    store.save(s("a"))
    store.save(s("b"))
    store.get("a")
    store.save(s("c"))
    assert store.get("b") is None and store.get("a") is not None and len(store) == 2
