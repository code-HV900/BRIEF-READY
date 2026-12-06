"""POST /api/analyze and GET /api/sessions/{id}."""

import threading
import time
from collections import defaultdict, deque
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.config import settings
from app.llm.base import LLMChain, default_chain
from app.models.session import ProjectSession
from app.orchestrator.state_machine import AnalysisUnavailable, InputRejected, analyze
from app.store.session_store import SessionStore, store

router = APIRouter(prefix="/api")

# Per client IP, on /api/analyze only (the call that uses LLM quota).
RATE_LIMIT_PER_MINUTE = 10


class AnalyzeBody(BaseModel):
    text: str = Field(min_length=1)


class RateLimiter:
    """Simple per-IP sliding window. In-memory, single process (MVP)."""

    def __init__(self, limit: int, window_seconds: float = 60.0) -> None:
        self.limit = limit
        self.window = window_seconds
        self._hits: defaultdict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] > self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                return False
            hits.append(now)
            return True


limiter = RateLimiter(RATE_LIMIT_PER_MINUTE)


def get_store() -> SessionStore:
    return store


def get_limiter() -> RateLimiter:
    return limiter


@router.post("/analyze", response_model=ProjectSession)
def analyze_request(
    body: AnalyzeBody,
    request: Request,
    chain: Annotated[LLMChain, Depends(default_chain)],
    sessions: Annotated[SessionStore, Depends(get_store)],
    rate: Annotated[RateLimiter, Depends(get_limiter)],
) -> ProjectSession:
    client = request.client.host if request.client else "unknown"
    if not rate.allow(client):
        raise HTTPException(429, "Too many analyses from this address. Try again in a minute.")
    try:
        session = analyze(body.text, chain, sessions.new_id(), settings.max_input_chars)
    except InputRejected as exc:
        raise HTTPException(422, str(exc)) from exc
    except AnalysisUnavailable as exc:
        raise HTTPException(
            503, f"The AI analysis is unavailable right now ({exc}). Nothing was generated."
        ) from exc
    sessions.save(session)
    return session


@router.get("/sessions/{session_id}", response_model=ProjectSession)
def get_session(
    session_id: str, sessions: Annotated[SessionStore, Depends(get_store)]
) -> ProjectSession:
    session = sessions.get(session_id)
    if session is None:
        raise HTTPException(404, "Session not found (it may have expired).")
    return session
