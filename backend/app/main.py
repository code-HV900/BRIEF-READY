"""FastAPI entry point. Phase 0: only the health route is live."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings

app = FastAPI(title="BriefReady API", version="0.0.1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# TODO(phase 3/4): include routers from app.api.routes_* and add the input-size and rate limits.


@app.get("/api/health")
def health() -> dict[str, object]:
    # active_provider stays None until the LLM adapter exists (Phase 2).
    # Never claim what isn't built.
    return {
        "status": "ok",
        "llm_provider_order": settings.llm_provider_order,
        "active_provider": None,
    }
