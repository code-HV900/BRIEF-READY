"""E10: project plan & deliverable generator.

Renders templates/brief.md.j2 from the validated registry ONLY. Unresolved fields read
"To be confirmed". Items fill the brief only from evidence that rule 4 allows: a validated
client quote, a client answer, or an approved user edit. No LLM is used here yet: the optional
"rephrase into checklist wording" step is not built, so the checklist keeps the registry text.

The output is Markdown text, not HTML. The UI must escape it when rendering (CLAUDE.md §8).
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader, StrictUndefined

from app.engines.e01_extraction import load_areas
from app.engines.e04_ranking import rank
from app.engines.e07_decisions import answer_label
from app.engines.e09_semantic_lock import build_lock
from app.models.enums import Category, QuestionState, ReviewState, SourceType, Status
from app.models.requirement import RequirementRecord
from app.models.session import ProjectSession

TEMPLATES = Path(__file__).resolve().parent.parent / "templates"
TBC = "To be confirmed"
SUMMARY_AREAS = [
    "goal",
    "deliverables",
    "scope",
    "users_and_stakeholders",
    "timeline",
    "budget_and_resources",
    "responsibilities",
    "definition_of_done",
]

_env = Environment(
    loader=FileSystemLoader(TEMPLATES),
    autoescape=False,  # Markdown output; escaped by the UI on render
    undefined=StrictUndefined,
    trim_blocks=True,
    lstrip_blocks=True,
    keep_trailing_newline=True,
)


def md_cell(value: object) -> str:
    """Make text safe inside a Markdown table cell."""
    return str(value).replace("\\", "\\\\").replace("|", "\\|").replace("\n", " ").strip()


def md_quote(text: str) -> str:
    return "\n".join(f"> {line}" if line else ">" for line in text.splitlines())


_env.filters["cell"] = md_cell
_env.filters["blockquote"] = md_quote


@dataclass(frozen=True)
class Brief:
    markdown: str
    data: dict[str, Any]


def usable(r: RequirementRecord) -> bool:
    """May this item fill the implementation brief? (rule 4)"""
    if r.status is not Status.CONFIRMED or r.review_state is ReviewState.REJECTED:
        return False
    if r.source_type is SourceType.USER_EDIT:
        return r.review_state is ReviewState.APPROVED
    return r.source_type in (SourceType.CLIENT_QUOTE, SourceType.CLIENT_ANSWER)


def evidence_of(r: RequirementRecord) -> str:
    if r.quote:
        return f'"{r.quote}"'
    if r.source_type is SourceType.CLIENT_ANSWER and r.linked_questions:
        return "Client answer to " + ", ".join(r.linked_questions)
    return "None"


def brief_data(session: ProjectSession) -> dict[str, Any]:
    reqs = session.requirements
    confirmed = [r for r in reqs if usable(r)]
    areas = {a.key: a.label for a in load_areas()}

    fields = {}
    for key in SUMMARY_AREAS:
        texts = [r.text.strip().rstrip(".") for r in confirmed if r.decision_area == key]
        unique = list(dict.fromkeys(texts))  # items settled by one answer read the same
        fields[areas.get(key, key)] = "; ".join(unique) if unique else TBC

    open_points = [
        r
        for r in reqs
        if r.status in (Status.UNCLEAR, Status.MISSING)
        and r.review_state is not ReviewState.REJECTED
    ]
    answered = [q for q in session.questions if q.state is QuestionState.ANSWERED and q.answer]
    remaining = [
        q
        for q in rank(session.questions)
        if q.state in (QuestionState.OPEN, QuestionState.DEFERRED)
    ]
    checklist = [
        r.text
        for r in confirmed
        if r.category in (Category.DELIVERABLE, Category.FEATURE)
        and r.review_state is ReviewState.APPROVED
    ]
    done_items = [r.text for r in confirmed if r.decision_area == "definition_of_done"]
    lock = session.lock or build_lock(reqs, session.scenarios)

    return {
        "session_id": session.session_id,
        "used_saved_responses": session.used_saved_responses,
        "notices": session.notices,
        "fields": fields,
        "confirmed": [
            {"id": r.id, "text": r.text, "evidence": evidence_of(r), "review": r.review_state.value}
            for r in confirmed
        ],
        "open_points": [
            {"id": r.id, "status": r.status.value, "text": r.text, "detail": r.open_detail or ""}
            for r in open_points
        ],
        "evidence_table": [
            {
                "id": r.id,
                "status": r.status.value,
                "text": r.text,
                "evidence": evidence_of(r),
                "review": r.review_state.value,
            }
            for r in reqs
        ],
        "decisions": [
            {
                "question": q.text,
                "answer": answer_label(q.answer),
            }
            for q in answered
        ],
        "rules": [
            {"title": s.title, "rule": r.rule, "id": s.id}
            for s in session.scenarios
            for r in s.responses
            if r.id == s.chosen_response_id
        ],
        "readings": [
            {"id": i.requirement_id, "label": o.label, "description": o.description}
            for i in session.interpretations
            for o in i.options
            if o.id == i.chosen_option_id
        ],
        "checklist": checklist,
        "acceptance_criteria": done_items,
        # Suggested answers are listed as AI suggestions, never as decisions (rules 4 and 5).
        "remaining_questions": [
            {
                "id": q.id,
                "text": q.text,
                "explanation": q.explanation,
                "suggested_answer": q.suggested_answer,
            }
            for q in remaining
        ],
        "lock": lock.model_dump(mode="json"),
        "tbc": TBC,
    }


def render_brief(session: ProjectSession) -> Brief:
    data = brief_data(session)
    markdown = _env.get_template("brief.md.j2").render(original=session.original_text, **data)
    return Brief(markdown=markdown, data=data)
