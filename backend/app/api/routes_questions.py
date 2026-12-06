"""Questions for a session.

GET  /api/sessions/{id}/questions               ranked queue (top 5), all questions, blockers
POST /api/sessions/{id}/questions/{qid}/answer  answer, or "Not decided yet"
POST /api/sessions/{id}/questions               add / edit / remove / defer a question
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.api.routes_analyze import get_store
from app.api.routes_review import NOT_FOUND, ReviewResult, apply_change
from app.engines import e04_ranking as e04
from app.engines import e07_decisions as e07
from app.models.question import Question
from app.models.session import ProjectSession
from app.orchestrator.state_machine import blockers
from app.store.session_store import SessionStore

router = APIRouter(prefix="/api")


class QuestionQueue(BaseModel):
    queue: list[Question]  # what to ask next: open first, then deferred
    questions: list[Question]  # every question, ranked, including hidden/answered/removed
    blockers: list[str]


class AnswerBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    value: str | bool | int | float | None = None
    not_decided: bool = False  # "Not decided yet"
    custom: bool = False  # free text outside the offered options


class QuestionOp(BaseModel):
    model_config = ConfigDict(extra="forbid")

    op: Literal["add", "edit", "remove", "defer"]
    question_id: str | None = Field(default=None, pattern=r"^Q-\d{3,}$")
    question: e07.QuestionDraft | None = None  # for "add"
    changes: e07.QuestionChanges | None = None  # for "edit"


@router.get("/sessions/{session_id}/questions", response_model=QuestionQueue)
def get_questions(
    session_id: str, sessions: Annotated[SessionStore, Depends(get_store)]
) -> QuestionQueue:
    session = sessions.get(session_id)
    if session is None:
        raise HTTPException(404, NOT_FOUND)
    return QuestionQueue(
        queue=e04.queue(session.questions),
        questions=e04.rank(session.questions),
        blockers=blockers(session),
    )


@router.post("/sessions/{session_id}/questions/{question_id}/answer", response_model=ReviewResult)
def answer_question(
    session_id: str,
    question_id: str,
    body: AnswerBody,
    sessions: Annotated[SessionStore, Depends(get_store)],
) -> ReviewResult:
    return apply_change(
        sessions,
        session_id,
        lambda s: e07.answer(
            s, question_id, body.value, not_decided=body.not_decided, custom=body.custom
        ),
    )


@router.post("/sessions/{session_id}/questions", response_model=ReviewResult)
def change_questions(
    session_id: str, body: QuestionOp, sessions: Annotated[SessionStore, Depends(get_store)]
) -> ReviewResult:
    qid = body.question_id
    if body.op == "add":
        draft = body.question
        if draft is None:
            raise HTTPException(422, "Adding a question needs `question`.")
        return apply_change(sessions, session_id, lambda s: e07.add_question(s, draft))
    if qid is None:
        raise HTTPException(422, f"`{body.op}` needs `question_id`.")
    if body.op == "edit":
        changes = body.changes
        if changes is None:
            raise HTTPException(422, "An edit needs `changes`.")
        return apply_change(sessions, session_id, lambda s: e07.edit_question(s, qid, changes))

    def change(s: ProjectSession) -> e07.Outcome:
        if body.op == "remove":
            return e07.remove_question(s, qid)
        return e07.defer_question(s, qid)

    return apply_change(sessions, session_id, change)
