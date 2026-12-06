"""E07: decisions, answers, reversibility and the derived state after every action."""

import pytest

from app.engines import e04_ranking as e04
from app.engines import e07_decisions as e07
from app.models.enums import DecisionAction, QuestionState, QuestionType, ReviewState, SourceType
from app.models.enums import Status as St
from app.models.question import Question
from app.models.requirement import RequirementRecord
from app.models.session import ProjectSession
from app.orchestrator.state_machine import after_human_change, analyze, blockers
from tests.helpers import SAMPLE_TEXT, fixture_chain

A = DecisionAction
QS = QuestionState

# Sample session (saved Gemini responses): Q-011 payment_model (Online / In person) is linked to
# REQ-012; Q-002 gateway_selection depends on it. Q-001 (launch date) links the two sides of
# conflict CNF-001: REQ-008 "ideally by March 3" and REQ-011 "March 10 at the latest".


@pytest.fixture(scope="module")
def base() -> ProjectSession:
    return analyze(SAMPLE_TEXT, fixture_chain(), "s1", 5000)


def req(s: ProjectSession, rid: str) -> RequirementRecord:
    return next(r for r in s.requirements if r.id == rid)


def q(s: ProjectSession, qid: str) -> Question:
    return next(x for x in s.questions if x.id == qid)


# --- requirement decisions ---


def test_approve_confirmed_item_records_decision_and_history(base: ProjectSession) -> None:
    out = e07.decide(base, "REQ-005", A.APPROVE, note="ok")
    r = req(out.session, "REQ-005")
    assert r.review_state is ReviewState.APPROVED
    assert r.history[-1].action == "approve" and r.history[-1].note == "ok"
    d = out.session.decisions[-1]
    assert (d.id, d.action, d.target_id, d.source_type) == (
        out.decision_id,
        A.APPROVE,
        "REQ-005",
        SourceType.USER_EDIT,
    )
    assert any(e.item_id == "REQ-005" for e in out.session.lock.must_implement)  # type: ignore[union-attr]


def test_approving_vague_item_confirms_the_clients_wording(base: ProjectSession) -> None:
    r = req(e07.decide(base, "REQ-002", A.APPROVE).session, "REQ-002")
    assert r.status is St.CONFIRMED and r.quote == "modern website"


def test_cannot_approve_without_evidence(base: ProjectSession) -> None:
    with pytest.raises(e07.NotAllowed, match="no evidence"):
        e07.decide(base, "REQ-015", A.APPROVE)  # Missing: budget


def test_cannot_approve_side_of_open_conflict(base: ProjectSession) -> None:
    with pytest.raises(e07.NotAllowed, match="CNF-001"):
        e07.decide(base, "REQ-008", A.APPROVE)


def test_rejecting_one_side_settles_the_conflict(base: ProjectSession) -> None:
    out = e07.decide(base, "REQ-008", A.REJECT)
    assert out.session.conflicts[0].resolved
    assert out.session.conflicts[0].resolution_decision_id == out.decision_id
    assert "conflict" not in req(out.session, "REQ-011").flags
    assert any(e.item_id == "REQ-008" for e in out.session.lock.must_not_implement)  # type: ignore[union-attr]


def test_defer_and_double_action_refused(base: ProjectSession) -> None:
    s = e07.decide(base, "REQ-007", A.DEFER).session
    assert req(s, "REQ-007").review_state is ReviewState.DEFERRED
    with pytest.raises(e07.NotAllowed):
        e07.decide(s, "REQ-007", A.DEFER)


def test_unknown_target(base: ProjectSession) -> None:
    with pytest.raises(e07.UnknownTarget):
        e07.decide(base, "REQ-999", A.APPROVE)


# --- edit + re-validation (E02) ---


def test_edit_with_fabricated_quote_is_refused(base: ProjectSession) -> None:
    with pytest.raises(e07.InvalidChange, match="not in the original request"):
        e07.decide(
            base, "REQ-015", A.EDIT, changes=e07.RequirementChanges(quote="budget is $5,000")
        )


def test_edit_quote_is_relocated_to_exact_original_slice(base: ProjectSession) -> None:
    changes = e07.RequirementChanges(quote="A   MENU PAGE")  # case/space-tolerant locate only
    r = req(e07.decide(base, "REQ-005", A.EDIT, changes=changes).session, "REQ-005")
    assert r.quote == "a menu page" and r.span is not None
    assert SAMPLE_TEXT[r.span[0] : r.span[1]] == "a menu page"
    assert r.review_state is ReviewState.PENDING


def test_edit_text_marks_user_edit_and_needs_approval_again(base: ProjectSession) -> None:
    s = e07.decide(base, "REQ-005", A.APPROVE).session
    changes = e07.RequirementChanges(text="A menu page with prices")
    r = req(e07.decide(s, "REQ-005", A.EDIT, changes=changes).session, "REQ-005")
    assert r.source_type is SourceType.USER_EDIT and r.review_state is ReviewState.PENDING
    assert r.status is St.CONFIRMED  # evidence (the quote) is unchanged


def test_removing_the_quote_removes_confirmed(base: ProjectSession) -> None:
    changes = e07.RequirementChanges(quote="")
    r = req(e07.decide(base, "REQ-005", A.EDIT, changes=changes).session, "REQ-005")
    assert r.status is St.UNCLEAR and r.quote is None


def test_adding_quote_to_missing_item_makes_it_unclear_not_confirmed(base: ProjectSession) -> None:
    changes = e07.RequirementChanges(quote="Our nephew will send the photos.")
    r = req(e07.decide(base, "REQ-016", A.EDIT, changes=changes).session, "REQ-016")
    assert r.status is St.UNCLEAR and r.review_state is ReviewState.PENDING


def test_edit_with_vague_quote_stays_unclear(base: ProjectSession) -> None:
    changes = e07.RequirementChanges(quote="modern website")
    r = req(e07.decide(base, "REQ-005", A.EDIT, changes=changes).session, "REQ-005")
    assert r.status is St.UNCLEAR and "vague" in r.flags


def test_empty_edit_refused(base: ProjectSession) -> None:
    with pytest.raises(e07.InvalidChange):
        e07.decide(base, "REQ-005", A.EDIT, changes=e07.RequirementChanges())


# --- answers ---


def test_pay_in_person_hides_gateway_question_with_reason(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-011", "in person").session  # case-insensitive option match
    assert q(s, "Q-011").answer.value == "In person"  # type: ignore[union-attr]
    gateway = q(s, "Q-002")
    assert gateway.state is QS.HIDDEN and "Q-011" in (gateway.hidden_reason or "")
    assert "Q-002" not in [x.id for x in e04.queue(s.questions)]
    assert len(s.questions) == len(base.questions)  # nothing deleted


def test_answer_confirms_linked_item_as_client_answer(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-011", "In person").session
    r = req(s, "REQ-012")
    assert r.status is St.CONFIRMED and r.source_type is SourceType.CLIENT_ANSWER
    assert r.review_state is ReviewState.APPROVED and "In person" in r.text
    assert r.history[-1].action == "confirmed_by_answer"


def test_switching_answer_unhides_and_flags_dependents(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-011", "Online").session
    assert q(s, "Q-002").state is QS.OPEN
    s = e07.answer(s, "Q-002", "Stripe").session
    assert req(s, "REQ-012").status is St.CONFIRMED
    s = e07.answer(s, "Q-011", "In person").session
    assert q(s, "Q-002").state is QS.HIDDEN and q(s, "Q-002").answer is not None  # kept
    r = req(s, "REQ-012")
    assert "impact_review" in r.flags and r.review_state is ReviewState.REVIEW_NEEDED
    assert "Stripe" not in r.text and "In person" in r.text
    assert any("REQ-012" in b for b in blockers(s))
    approved = req(e07.decide(s, "REQ-012", A.APPROVE).session, "REQ-012")
    assert "impact_review" not in approved.flags


def test_not_decided_keeps_question_in_queue_and_item_open(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-005", None, not_decided=True).session
    assert q(s, "Q-005").state is QS.DEFERRED
    assert "Q-005" in [x.id for x in e04.queue(s.questions, size=50)]
    assert req(s, "REQ-015").status is St.MISSING


def test_answer_settles_conflict_for_both_sides(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-001", "2026-03-10").session
    assert s.conflicts[0].resolved
    for rid in ("REQ-008", "REQ-011"):
        r = req(s, rid)
        assert r.status is St.CONFIRMED and "2026-03-10" in r.text and "conflict" not in r.flags


def test_answer_type_is_checked(base: ProjectSession) -> None:
    with pytest.raises(e07.InvalidChange):
        e07.answer(base, "Q-011", "Cash on Tuesdays")  # not an option, not custom
    with pytest.raises(e07.InvalidChange):
        e07.answer(base, "Q-001", "next spring")  # date question
    s = e07.answer(base, "Q-011", "Cash on Tuesdays", custom=True).session
    assert q(s, "Q-002").state is QS.OPEN  # custom value: unknown stays unknown, hide nothing


def test_same_answer_twice_refused(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-011", "Online").session
    with pytest.raises(e07.NotAllowed):
        e07.answer(s, "Q-011", "online")


def test_hidden_question_cannot_be_answered(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-011", "In person").session
    with pytest.raises(e07.NotAllowed, match="hidden"):
        e07.answer(s, "Q-002", "Stripe")


# --- reversibility ---


def test_revert_answer_restores_everything_and_keeps_history(base: ProjectSession) -> None:
    out = e07.answer(base, "Q-011", "In person")
    back = e07.revert(out.session, out.decision_id)
    s = back.session
    assert q(s, "Q-011").state is QS.OPEN and q(s, "Q-011").answer is None
    assert q(s, "Q-002").state is QS.OPEN
    r = req(s, "REQ-012")
    assert r.status is St.MISSING and r.text == req(base, "REQ-012").text
    assert [e.action for e in r.history][-2:] == ["confirmed_by_answer", "unconfirmed"]
    assert s.decisions[-1].reverts == out.decision_id
    with pytest.raises(e07.NotAllowed, match="already reverted"):
        e07.revert(s, out.decision_id)


def test_revert_requires_latest_first(base: ProjectSession) -> None:
    first = e07.decide(base, "REQ-005", A.APPROVE)
    second = e07.decide(first.session, "REQ-005", A.REJECT)
    with pytest.raises(e07.NotAllowed, match=second.decision_id):
        e07.revert(second.session, first.decision_id)
    s = e07.revert(second.session, second.decision_id).session
    assert req(s, "REQ-005").review_state is ReviewState.APPROVED
    s = e07.revert(s, first.decision_id).session
    assert req(s, "REQ-005").review_state is ReviewState.PENDING


def test_revert_of_a_revert_refused(base: ProjectSession) -> None:
    out = e07.decide(base, "REQ-005", A.APPROVE)
    back = e07.revert(out.session, out.decision_id)
    with pytest.raises(e07.NotAllowed):
        e07.revert(back.session, back.decision_id)


# --- question management ---


def test_add_edit_defer_remove_question(base: ProjectSession) -> None:
    draft = e07.QuestionDraft(
        text="Do you need gluten-free labels?",
        type=QuestionType.YES_NO,
        linked_requirements=["REQ-005"],
    )
    out = e07.add_question(base, draft)
    new = q(out.session, "Q-012")
    assert new.source_type is SourceType.USER_EDIT
    assert "Q-012" in req(out.session, "REQ-005").linked_questions
    s = e07.edit_question(out.session, "Q-012", e07.QuestionChanges(text="Gluten-free labels?"))
    s2 = e07.defer_question(s.session, "Q-012").session
    assert q(s2, "Q-012").state is QS.DEFERRED
    s3 = e07.remove_question(s2, "Q-012").session
    assert q(s3, "Q-012").state is QS.REMOVED  # kept, not deleted
    restored = e07.revert(s3, s3.decisions[-1].id).session
    assert q(restored, "Q-012").state is QS.DEFERRED


def test_yes_no_answer_coerced(base: ProjectSession) -> None:
    draft = e07.QuestionDraft(text="Gluten-free?", type=QuestionType.YES_NO, decision_area="scope")
    s = e07.add_question(base, draft).session
    s = e07.answer(s, "Q-012", "yes").session
    assert q(s, "Q-012").answer.value is True  # type: ignore[union-attr]


def test_answered_question_type_cannot_change(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-011", "Online").session
    with pytest.raises(e07.NotAllowed):
        e07.edit_question(s, "Q-011", e07.QuestionChanges(type=QuestionType.TEXT))


def test_new_open_question_on_answered_item_reopens_it(base: ProjectSession) -> None:
    s = e07.answer(base, "Q-011", "In person").session
    draft = e07.QuestionDraft(text="Cash or card at pickup?", linked_requirements=["REQ-012"])
    s = e07.add_question(s, draft).session
    assert req(s, "REQ-012").status is St.MISSING  # not every linked question is answered


def test_add_question_with_unknown_link_refused(base: ProjectSession) -> None:
    with pytest.raises(e07.InvalidChange):
        e07.add_question(base, e07.QuestionDraft(text="?", linked_requirements=["REQ-999"]))


# --- follow-ups come only from recorded answers ---


def _ordering_session() -> ProjectSession:
    text = "We sell cakes."
    s = ProjectSession(
        session_id="f",
        original_text=text,
        analysis_text=text,
        requirements=[
            RequirementRecord(
                id="REQ-001",
                text="Sell cakes",
                category="feature",
                status=St.CONFIRMED,
                source_type=SourceType.CLIENT_QUOTE,
                quote="sell cakes",
                span=(3, 13),
                decision_area="functions_and_content",
            )
        ],
        questions=[
            Question(
                id="Q-001",
                text="Should customers order online?",
                type=QuestionType.MULTIPLE_CHOICE,
                options=["Online", "In store only"],
                decision_area="functions_and_content",
                decision_key="ordering",
            )
        ],
    )
    return e07.refresh(s)


def test_answer_adds_follow_up_and_revert_removes_it() -> None:
    out = e07.answer(_ordering_session(), "Q-001", "Online")
    follow = q(out.session, "Q-002")
    assert follow.decision_key == "payment_model" and follow.parent_question_id == "Q-001"
    assert follow.options == ["Online", "In person"]
    back = e07.revert(out.session, out.decision_id).session
    assert q(back, "Q-002").state is QS.REMOVED


def test_no_follow_up_for_value_without_dependents() -> None:
    s = e07.answer(_ordering_session(), "Q-001", "In store only").session
    assert [x.id for x in s.questions] == ["Q-001"]


# --- orchestrator after a human change ---


def test_after_human_change_locks_only_when_nothing_blocks(base: ProjectSession) -> None:
    assert after_human_change(base).state.value == "HUMAN_REVIEW"
    s = base
    for r in base.requirements:
        if r.review_state is ReviewState.PENDING:
            s = e07.decide(s, r.id, A.REJECT).session
    for x in base.questions:
        if q(s, x.id).state is QS.OPEN:
            s = e07.remove_question(s, x.id).session
    done = after_human_change(s)
    assert blockers(done) == [] and done.state.value == "EXPORT"
