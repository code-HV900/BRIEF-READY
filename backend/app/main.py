"""FastAPI entry point.

Phase 2: the health route reports the LLM chain. Analysis routes come in Phase 3.
"""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.llm.base import build_chain

app = FastAPI(title="BriefReady API", version="0.0.1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# Building the chain makes no network calls: provider clients are created lazily.
llm_chain = build_chain(settings)

# TODO(phase 3/4): include routers from app.api.routes_* and add the input-size and rate limits.


@app.get("/api/health")
def health() -> dict[str, object]:
    active = llm_chain.active_provider()
    return {
        "status": "ok",
        "llm_provider_order": settings.llm_provider_order,
        "configured_providers": [p.name for p in llm_chain.configured()],
        # "Active" means first configured provider in order; it may still fall back at call time.
        "active_provider": active,
        "fixture_mode": active == "fixture",
    }
