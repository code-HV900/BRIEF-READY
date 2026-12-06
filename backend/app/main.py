"""FastAPI entry point.

Phase 3: analyze, session and brief routes. Review/question routes come in Phase 4.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import routes_analyze, routes_export
from app.config import settings
from app.llm.base import LLMChain, default_chain

app = FastAPI(title="BriefReady API", version="0.0.1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

app.include_router(routes_analyze.router)
app.include_router(routes_export.router)


@app.get("/api/health")
def health(chain: Annotated[LLMChain, Depends(default_chain)]) -> dict[str, object]:
    active = chain.active_provider()
    return {
        "status": "ok",
        "llm_provider_order": settings.llm_provider_order,
        "configured_providers": [p.name for p in chain.configured()],
        # "Active" means first configured provider in order; it may still fall back at call time.
        "active_provider": active,
        "fixture_mode": active == "fixture",
    }
