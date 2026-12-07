"""Fixes from a review of a generated brief (online clothing store, 2026-12-07):

1. An answer that uses the opposite of the request's wording ("modern" vs "classic") is a
   conflict to resolve, not a silent replacement. Both are kept.
2. Every Unclear or Missing item gets a question; an online store gets its standard questions.
3. The checklist lists the store parts the client agreed to; parts not agreed are listed apart,
   marked "not confirmed".
4. The brief keeps "in the request" and "sign-off" apart.
5. Requirement texts carry answers, not raw questions; each item appears once in the brief.
"""

import pytest

from app.engines import e03_question_form as e03
from app.engines import e07_decisions as e07
from app.engines.e08_dependencies import opposite_terms
from app.engines.e10_brief_generator import brief_data, render_brief
from app.models.enums import QuestionType, ReviewState, SourceType, Status
from app.models.question import Question
from app.models.session import ProjectSession
from app.orchestrator.state_machine import analyze
from tests.helpers import cand, scripted_chain

STORE = (
    "We're a small clothing label and we want an online store. "
    "The website should look modern and professional."
)


def store_session(questions: list[dict[str, object]] | None = None) -> ProjectSession:
    chain, _ = scripted_chain(
        {
            "extract": {
                "requirements": [
                    cand(
                        text="An online store",
                        quote="an online store",
                        category="deliverable",
                        decision_area="deliverables",
                    ),
                    cand(
                        text="The website should look modern and professional",
                        quote="look modern and professional",
                        category="constraint",
                        proposed_status="unclear",
                        decision_area="quality_needs",
                    ),
                ]
            },
            "questions": {
                "questions": (
                    questions
                    if questions is not None
                    else [
                        {
                            "text": "What visual style do you prefer?",
                            "type": "text",
                            "decision_area": "quality_needs",
                            "linked_requirements": ["REQ-002"],
                        }
                    ]
                )
            },
        }
    )
    return analyze(STORE, chain, "s1", 5000)


def qid(s: ProjectSession, word: str) -> str:
    return next(q.id for q in s.questions if word in q.text.lower())


def item(s: ProjectSession, rid: str) -> object:
    return next(r for r in s.requirements if r.id == rid)


# --- 1. opposite wording -------------------------------------------------------------------


@pytest.mark.parametrize(
    ("request_text", "answer", "expected"),
    [
        ("modern and professional", "Elegant and classic", ("modern", "classic")),
        ("modern and professional", "elegant and classsic", ("modern", "classic")),  # typo
        ("modern and professional", "Playful and fun", ("professional", "playful")),
        ("modern", "Modern but with a classic touch", None),  # repeats the request: clarifies
        ("modern", "Not classic at all", None),  # negated
        ("modern", "Elegant", None),  # different, not opposite
        ("a fun site", "funny", None),  # short words: no typo matching
    ],
)
def test_opposite_terms(request_text: str, answer: str, expected: object) -> None:
    assert opposite_terms(request_text, answer) == expected


def test_opposite_answer_is_a_conflict_and_keeps_both() -> None:
    s = store_session()
    out = e07.answer(s, qid(s, "style"), "Elegant and classic", custom=True).session
    r = next(r for r in out.requirements if r.id == "REQ-002")
    assert "modern and professional" in r.text and "Elegant and classic" in r.text  # both kept
    assert "conflict" in r.flags
    [c] = [c for c in out.conflicts if not c.resolved]
    assert '"modern"' in c.description and '"classic"' in c.description
    assert all(e.item_id != "REQ-002" for e in out.lock.must_implement)  # ask, don't guess
    md = render_brief(out).markdown
    assert "## Conflicts to resolve" in md and c.id in md
    assert "Conflict: needs a decision" in md


def test_dismissing_the_conflict_lets_the_answer_stand() -> None:
    s = store_session()
    out = e07.answer(s, qid(s, "style"), "Elegant and classic", custom=True).session
    cid = next(c.id for c in out.conflicts if not c.resolved)
    out = e07.dismiss_conflict(out, cid, "The client wants a classic look").session
    assert "conflict" not in next(r for r in out.requirements if r.id == "REQ-002").flags
    assert any(e.item_id == "REQ-002" for e in out.lock.must_implement)


def test_agreeing_answer_is_no_conflict() -> None:
    s = store_session()
    out = e07.answer(s, qid(s, "style"), "Modern, lots of white space", custom=True).session
    assert all(c.resolved for c in out.conflicts)


# --- 2. coverage and project types ---------------------------------------------------------


def test_every_open_item_gets_a_question() -> None:
    s = store_session(questions=[])  # the AI asks nothing at all
    linked = {rid for q in s.questions for rid in q.linked_requirements}
    open_ids = {r.id for r in s.requirements if r.status in (Status.UNCLEAR, Status.MISSING)}
    assert open_ids and open_ids <= linked


def test_missing_item_joins_a_same_area_question() -> None:
    s = store_session()
    records = s.requirements
    scope = next(r for r in records if r.decision_area == "scope")
    q = Question(
        id="Q-900",
        text="How many pages?",
        type=QuestionType.TEXT,
        linked_requirements=["REQ-001"],
        decision_area="scope",
        source_type=SourceType.AI_SUGGESTION,
    )
    out = e03.cover_open_items([scope], [q])
    assert out[0].linked_requirements == ["REQ-001", scope.id] and len(out) == 1


def test_online_store_gets_its_standard_questions() -> None:
    s = store_session()
    keys = {q.decision_key for q in s.questions}
    assert {"shopping_cart", "delivery", "returns_policy", "order_management"} <= keys
    pay = next(q for q in s.questions if q.decision_key == "payment_model")
    assert pay.suggested_answer == "Online"  # not "In person" for an online store
    assert "online" in (pay.explanation or "").lower()


def test_type_questions_skip_topics_already_asked() -> None:
    asked = [
        Question(
            id="Q-001",
            text="Will you ship orders by courier?",
            type=QuestionType.YES_NO,
            decision_area="functions_and_content",
            source_type=SourceType.AI_SUGGESTION,
        )
    ]
    keys = {q.decision_key for q in e03.type_questions(STORE, asked, ["Q-001"])}
    assert "delivery" not in keys and "shopping_cart" in keys


def test_other_projects_get_no_store_questions() -> None:
    assert e03.detect_project_types("A website for our bakery with a menu page.") == []
    assert e03.type_questions("A website for our bakery.", []) == []


def test_yes_no_question_must_be_answerable_with_yes_or_no() -> None:
    s = store_session(
        questions=[
            {
                "text": "Who will update the content later?",
                "type": "yes_no",
                "decision_area": "responsibilities",
                "decision_key": "content_updates",
            },
            {
                "text": "Who designs the logo?",
                "type": "yes_no",
                "decision_area": "responsibilities",
            },
        ]
    )
    content = next(q for q in s.questions if q.decision_key == "content_updates")
    assert content.type is QuestionType.YES_NO and content.text.startswith("Will you")
    logo = next(q for q in s.questions if "logo" in q.text)
    assert logo.type is QuestionType.TEXT


# --- 3. checklist ---------------------------------------------------------------------------


def test_checklist_lists_agreed_parts_and_marks_the_rest_unconfirmed() -> None:
    s = store_session()
    cart = next(q.id for q in s.questions if q.decision_key == "shopping_cart")
    stock = next(q.id for q in s.questions if q.decision_key == "stock_tracking")
    delivery = next(q.id for q in s.questions if q.decision_key == "delivery")
    s = e07.answer(s, cart, True).session
    s = e07.answer(s, stock, False).session
    s = e07.answer(s, delivery, "Pickup only").session
    data = brief_data(s)
    assert f"Shopping cart and checkout (client answer to {cart})" in data["checklist"]
    assert any(x.startswith("Delivery options: Pickup only") for x in data["checklist"])
    assert any(x.startswith("Stock tracking") for x in data["not_included"])
    unconfirmed = {p["label"] for p in data["to_confirm"]}
    assert "Order management (see new orders and update their status)" in unconfirmed
    assert not any("Shopping cart" in label for label in unconfirmed)
    md = render_brief(s).markdown
    assert "### Usually part of an online store: not confirmed yet" in md
    assert "### Not included (the client said no)" in md


# --- 4. status vs sign-off ------------------------------------------------------------------


def test_brief_keeps_request_status_and_sign_off_apart() -> None:
    s = store_session()
    rows = {r["id"]: r for r in brief_data(s)["requirements"]}
    assert rows["REQ-001"]["stage"] == "Stated in the request"
    assert rows["REQ-001"]["sign_off"] == "Not signed off yet"
    s = e07.decide(s, "REQ-001", e07.A.APPROVE).session
    assert brief_data(s)["requirements"][0]["sign_off"] == "Approved"
    md = render_brief(s).markdown
    assert "| In the request | Sign-off |" in md and "awaiting approval" not in md


# --- 5. presentation ------------------------------------------------------------------------


def test_answered_items_read_as_answers_not_questions() -> None:
    s = store_session()
    budget = next(
        q
        for q in s.questions
        if any(
            item(s, i).decision_area == "budget_and_resources"  # type: ignore[attr-defined]
            for i in q.linked_requirements
        )
    )
    s = e07.answer(s, budget.id, "  under   $2,000 ", custom=True).session
    r = next(r for r in s.requirements if budget.id in r.linked_questions)
    assert r.text == "Budget & resources: Under $2,000."
    assert budget.text not in r.text  # no raw question in the requirement
    assert r.review_state is ReviewState.APPROVED


def test_each_requirement_appears_once_and_gaps_stay_listed() -> None:
    s = store_session()
    md = render_brief(s).markdown
    assert "## Evidence table" not in md and "## Confirmed requirements" not in md
    body = md.split("## Requirements", 1)[1].split("## Decisions", 1)[0]
    assert body.count("| REQ-001 |") == 1
    # remove every question linked to an open item: the item is still listed as a question
    scope = next(r for r in s.requirements if r.decision_area == "scope")
    for q in [q for q in s.questions if scope.id in q.linked_requirements]:
        s = e07.remove_question(s, q.id).session
    data = brief_data(s)
    assert any(u["id"] == scope.id for u in data["unasked"])
    assert "still missing" in render_brief(s).markdown


def test_past_dates_are_never_suggested() -> None:
    s = store_session(
        questions=[
            {
                "text": "When should it launch?",
                "type": "date",
                "decision_area": "timeline",
                "suggested_answer": "2024-06-01",
            },
            {
                "text": "When is the soft launch?",
                "type": "date",
                "decision_area": "timeline",
                "suggested_answer": "2999-06-01",
            },
        ]
    )
    launch = next(q for q in s.questions if q.text == "When should it launch?")
    soft = next(q for q in s.questions if "soft" in q.text)
    assert launch.suggested_answer is None and soft.suggested_answer == "2999-06-01"


def test_a_part_asked_by_the_ai_counts_as_asked() -> None:
    s = store_session(
        questions=[
            {
                "text": "Will you ship orders by courier or offer pickup?",
                "type": "text",
                "decision_area": "functions_and_content",
            }
        ]
    )
    asked = next(q for q in s.questions if "courier" in q.text)
    assert not any(q.decision_key == "delivery" for q in s.questions)  # not asked twice
    parts = {p["label"]: p["where"] for p in brief_data(s)["to_confirm"]}
    assert parts["Delivery options"] == f"ask {asked.id}"
    s = e07.answer(s, asked.id, "Courier only", custom=True).session
    assert (
        f"Delivery options: Courier only (client answer to {asked.id})"
        in brief_data(s)["checklist"]
    )


def test_a_deliverables_question_is_not_a_delivery_question() -> None:
    s = store_session(
        questions=[
            {
                "text": "What should we deliver at the end of the project?",
                "type": "text",
                "decision_area": "deliverables",
            }
        ]
    )
    delivery = next(q for q in s.questions if q.decision_key == "delivery")  # still asked
    parts = {p["label"]: p["where"] for p in brief_data(s)["to_confirm"]}
    assert parts["Delivery options"] == f"ask {delivery.id}"


@pytest.mark.parametrize(
    "text",
    [
        "How much will you pay for this project?",
        "Do you have stock photos?",
        "What size should the first version be?",
        "Do you want more return visitors?",
    ],
)
def test_unrelated_questions_do_not_cover_store_parts(text: str) -> None:
    asked = [
        Question(
            id="Q-001",
            text=text,
            type=QuestionType.TEXT,
            decision_area="goal",
            source_type=SourceType.AI_SUGGESTION,
        )
    ]
    added = {q.decision_key for q in e03.type_questions(STORE, asked, ["Q-001"])}
    assert {"payment_model", "stock_tracking", "product_variants", "returns_policy"} <= added
