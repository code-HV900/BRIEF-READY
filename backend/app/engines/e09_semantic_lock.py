"""E09: Semantic Lock. A pure function of the requirement registry. No LLM.

- Must implement: Confirmed + approved, from evidence that may fill the brief (rule 4).
- Must not implement: rejected items.
- Must not decide without approval: everything else (Unclear, Missing, deferred, pending,
  review_needed). Nothing is guessed into the other lists.
"""

from collections.abc import Iterable

from app.models.enums import LockCategory, ReviewState, SourceType, Status
from app.models.requirement import RequirementRecord
from app.models.session import LockEntry, SemanticLock

BRIEF_SOURCES = frozenset({SourceType.CLIENT_QUOTE, SourceType.CLIENT_ANSWER, SourceType.USER_EDIT})


def _pending_reason(r: RequirementRecord) -> str:
    if r.review_state is ReviewState.REVIEW_NEEDED:
        return "Needs review: evidence could not be verified."
    if r.review_state is ReviewState.DEFERRED:
        return "Deferred: still open."
    if r.status is Status.MISSING:
        return "Missing: the request does not settle this."
    if r.status is Status.UNCLEAR:
        return f"Unclear: {r.open_detail}" if r.open_detail else "Unclear wording."
    return "Confirmed by the request, awaiting approval."


def build_lock(requirements: Iterable[RequirementRecord]) -> SemanticLock:
    lock = SemanticLock()
    for r in requirements:
        if r.review_state is ReviewState.REJECTED:
            lock.must_not_implement.append(
                LockEntry(
                    item_id=r.id,
                    text=r.text,
                    category=LockCategory.MUST_NOT_IMPLEMENT,
                    reason="Rejected during review.",
                )
            )
        elif (
            r.status is Status.CONFIRMED
            and r.review_state is ReviewState.APPROVED
            and r.source_type in BRIEF_SOURCES
        ):
            lock.must_implement.append(
                LockEntry(
                    item_id=r.id,
                    text=r.text,
                    category=LockCategory.MUST_IMPLEMENT,
                    reason="Confirmed and approved.",
                )
            )
        else:
            lock.must_not_decide_without_approval.append(
                LockEntry(
                    item_id=r.id,
                    text=r.text,
                    category=LockCategory.MUST_NOT_DECIDE_WITHOUT_APPROVAL,
                    reason=_pending_reason(r),
                )
            )
    return lock
