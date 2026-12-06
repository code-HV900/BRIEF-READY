"""E01: requirement extraction & classification.

One LLM call proposes atomic requirements. After E02 validates the evidence, Python makes the
final call. The LLM's proposed status is only a suggestion and can be lowered, never raised:

- The four checks for Confirmed: specific, unambiguous, firm, consistent. A vague or hedge term
  from vague_terms.yaml in the quote fails them -> Unclear + `vague` flag.
- Contradictions (two different deadline dates) -> both Unclear + `conflict` flag + a Conflict.
- Every relevant decision area from decision_areas.yaml with no record -> a Missing item.
- Candidates whose quote could not be verified, even after one retry -> Unclear, no quote,
  review_needed. Never Confirmed, never given invented evidence.
"""

import json
import re
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from app.engines import e08_dependencies as e08
from app.engines.e02_evidence import RejectedCandidate, ValidatedCandidate, next_id
from app.llm.base import LLMChain, LLMResult, load_prompt, render, wrap_untrusted
from app.models.decision import Conflict
from app.models.enums import Actor, Category, Flag, ReviewState, SourceType, Status
from app.models.requirement import (
    CandidateRequirement,
    ChangeEvent,
    ExtractionOutput,
    RequirementRecord,
)

KNOWLEDGE = Path(__file__).resolve().parent.parent / "knowledge"
EXTRACT_PROMPT = ("extract", "v1")
QUOTE_RETRY_PROMPT = ("quote_retry", "v1")
FLAG_UNVERIFIED = "unverified_quote"
FALLBACK_AREA = "functions_and_content"

AREA_CATEGORY: dict[str, Category] = {
    "deliverables": Category.DELIVERABLE,
    "timeline": Category.DEADLINE,
    "constraints": Category.CONSTRAINT,
    "responsibilities": Category.RESPONSIBILITY,
    "functions_and_content": Category.FEATURE,
}


# --- knowledge ----------------------------------------------------------------


@dataclass(frozen=True)
class DecisionArea:
    key: str
    label: str
    description: str
    relevance: str  # "always" | "triggered"
    triggers: tuple[str, ...]
    missing_text: str
    question: str


@dataclass(frozen=True)
class VagueGroup:
    name: str
    reason: str
    question_hint: str
    terms: tuple[str, ...]


@lru_cache(maxsize=1)
def load_areas() -> tuple[DecisionArea, ...]:
    raw: dict[str, Any] = yaml.safe_load(
        (KNOWLEDGE / "decision_areas.yaml").read_text(encoding="utf-8")
    )
    return tuple(
        DecisionArea(
            key=k,
            label=v["label"],
            description=v["description"],
            relevance=v["relevance"],
            triggers=tuple(v.get("triggers", [])),
            missing_text=v["missing_text"],
            question=v["question"],
        )
        for k, v in raw.items()
    )


@lru_cache(maxsize=1)
def load_vague_groups() -> tuple[VagueGroup, ...]:
    raw: dict[str, Any] = yaml.safe_load(
        (KNOWLEDGE / "vague_terms.yaml").read_text(encoding="utf-8")
    )
    return tuple(
        VagueGroup(k, v["reason"], v["question_hint"], tuple(v["terms"])) for k, v in raw.items()
    )


def _term_pattern(term: str) -> re.Pattern[str]:
    return re.compile(r"(?<!\w)" + re.escape(term) + r"(?!\w)", re.IGNORECASE)


def find_vague_terms(text: str) -> list[tuple[str, VagueGroup]]:
    """Whole-word, case-insensitive matches of vague/hedge terms in `text`."""
    found: list[tuple[str, VagueGroup]] = []
    for group in load_vague_groups():
        for term in group.terms:
            if _term_pattern(term).search(text):
                found.append((term, group))
    return found


def join_sentences(*parts: str | None) -> str:
    """Join text fragments as sentences: 'a needs definition' + 'Vague...' ->
    'A needs definition. Vague...'."""
    out = []
    for part in parts:
        if part and part.strip():
            p = part.strip()
            p = p[0].upper() + p[1:]
            out.append(p if p.endswith((".", "!", "?")) else p + ".")
    return " ".join(out)


def contains_any(text: str, words: Iterable[str]) -> bool:
    return any(_term_pattern(w).search(text) for w in words)


def normalise_area(area: str) -> str | None:
    key = re.sub(r"[^a-z0-9]+", "_", area.strip().lower().replace("&", "and")).strip("_")
    known = {a.key for a in load_areas()}
    return key if key in known else None


# --- LLM step -----------------------------------------------------------------


def _areas_for_prompt() -> str:
    return "\n".join(f"- {a.key}: {a.description}" for a in load_areas())


def build_extract_prompt(original: str) -> str:
    return render(
        load_prompt(*EXTRACT_PROMPT).text,
        decision_areas=_areas_for_prompt(),
        categories=", ".join(c.value for c in Category),
        request=wrap_untrusted(original),
    )


def request_extraction(chain: LLMChain, original: str) -> LLMResult[ExtractionOutput]:
    return chain.run(
        task="extract",
        system=load_prompt("system").text,
        prompt=build_extract_prompt(original),
        untrusted_input=original,
        schema=ExtractionOutput,
        temperature=0.1,
    )


def request_quote_retry(
    chain: LLMChain, original: str, rejected: list[RejectedCandidate]
) -> LLMResult[ExtractionOutput]:
    problems = json.dumps(
        [
            {"text": r.candidate.text, "quote": r.candidate.quote, "problem": r.reason}
            for r in rejected
        ],
        ensure_ascii=False,
        indent=2,
    )
    prompt = render(
        load_prompt(*QUOTE_RETRY_PROMPT).text,
        problems=problems,
        decision_areas=_areas_for_prompt(),
        categories=", ".join(c.value for c in Category),
        request=wrap_untrusted(original),
    )
    return chain.run(
        task="extract_quote_retry",
        system=load_prompt("system").text,
        prompt=prompt,
        untrusted_input=original,
        schema=ExtractionOutput,
        temperature=0.0,
    )


# --- Python classification ----------------------------------------------------


@dataclass
class Registration:
    requirements: list[RequirementRecord] = field(default_factory=list)
    conflicts: list[Conflict] = field(default_factory=list)


def _event(note: str) -> ChangeEvent:
    return ChangeEvent(
        actor=Actor.SYSTEM, action="created", source_type=SourceType.AI_SUGGESTION, note=note
    )


def _classify(cand: CandidateRequirement) -> tuple[Status, list[str], str | None]:
    """Apply the four checks to a quoted candidate. Returns (status, flags, open_detail)."""
    flags: list[str] = []
    detail = cand.open_detail
    status = Status.UNCLEAR if cand.proposed_status is Status.UNCLEAR else Status.CONFIRMED
    vague = find_vague_terms(cand.quote or "")
    if vague:
        status = Status.UNCLEAR
        flags.append(Flag.VAGUE.value)
        terms = ", ".join(f"'{t}'" for t, _ in vague)
        reason = vague[0][1].reason
        note = f"Vague wording: {terms}. {reason}"
        detail = join_sentences(detail, note)
    return status, flags, detail


def build_records(
    original: str,
    analysis_text: str,
    accepted: list[ValidatedCandidate],
    unresolved: list[RejectedCandidate],
    existing_ids: Iterable[str] = (),
) -> Registration:
    ids = list(existing_ids)
    reg = Registration()

    def new_id() -> str:
        rid = next_id("REQ", ids)
        ids.append(rid)
        return rid

    def area_of(cand: CandidateRequirement, flags: list[str]) -> str:
        area = normalise_area(cand.decision_area)
        if area is None:
            flags.append("area_guessed")
            return FALLBACK_AREA
        return area

    for item in accepted:
        cand, span = item.candidate, item.span
        flags: list[str] = []
        area = area_of(cand, flags)
        if span is None:  # Missing, proposed by the LLM
            reg.requirements.append(
                RequirementRecord(
                    id=new_id(),
                    text=cand.text,
                    category=cand.category,
                    status=Status.MISSING,
                    source_type=SourceType.AI_SUGGESTION,
                    decision_area=area,
                    open_detail=cand.open_detail,
                    flags=flags,
                    history=[_event("Missing decision suggested by the AI")],
                )
            )
            continue
        status, extra_flags, detail = _classify(cand)
        reg.requirements.append(
            RequirementRecord(
                id=new_id(),
                text=cand.text,
                category=cand.category,
                status=status,
                source_type=SourceType.CLIENT_QUOTE,
                quote=span.quote,
                span=(span.start, span.end),
                decision_area=area,
                open_detail=detail,
                flags=flags + extra_flags,
                history=[_event("Extracted; quote validated against the original text")],
            )
        )

    for rej in unresolved:
        flags = [FLAG_UNVERIFIED]
        area = area_of(rej.candidate, flags)
        reg.requirements.append(
            RequirementRecord(
                id=new_id(),
                text=rej.candidate.text,
                category=rej.candidate.category,
                status=Status.UNCLEAR,
                source_type=SourceType.AI_SUGGESTION,
                decision_area=area,
                open_detail="The AI's supporting quote could not be found in the request.",
                review_state=ReviewState.REVIEW_NEEDED,
                flags=flags,
                history=[_event(f"Evidence rejected: {rej.reason}")],
            )
        )

    reg.conflicts = _mark_date_conflicts(reg.requirements)
    reg.conflicts += _mark_signal_conflicts(reg.requirements, len(reg.conflicts))
    reg.requirements.extend(_missing_areas(reg.requirements, analysis_text, new_id))
    return reg


# --- contradictions -----------------------------------------------------------

_MONTHS = {
    m: i + 1
    for i, names in enumerate(
        [
            ("january", "jan"),
            ("february", "feb"),
            ("march", "mar"),
            ("april", "apr"),
            ("may",),
            ("june", "jun"),
            ("july", "jul"),
            ("august", "aug"),
            ("september", "sep", "sept"),
            ("october", "oct"),
            ("november", "nov"),
            ("december", "dec"),
        ]
    )
    for m in names
}
_MONTH_RE = "|".join(sorted(_MONTHS, key=len, reverse=True))
_DATE_PATTERNS = [
    re.compile(rf"\b({_MONTH_RE})\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?\b", re.I),  # March 3
    re.compile(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?({_MONTH_RE})\b", re.I),  # 3rd of March
    re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b"),  # 2026-03-03
]


def extract_dates(text: str) -> set[str]:
    """Normalised (month-day) dates mentioned in text, for contradiction checks."""
    found: set[str] = set()
    for m in _DATE_PATTERNS[0].finditer(text):
        found.add(f"{_MONTHS[m.group(1).lower()]:02d}-{int(m.group(2)):02d}")
    for m in _DATE_PATTERNS[1].finditer(text):
        found.add(f"{_MONTHS[m.group(2).lower()]:02d}-{int(m.group(1)):02d}")
    for m in _DATE_PATTERNS[2].finditer(text):
        found.add(f"{m.group(2)}-{m.group(3)}")
    return found


def _mark_date_conflicts(records: list[RequirementRecord]) -> list[Conflict]:
    """Two deadline items that name different dates -> both Unclear + conflict flag.
    Known limitation: legitimate separate milestones are also flagged. The user resolves it."""
    dated = [
        (i, extract_dates(r.quote or ""))
        for i, r in enumerate(records)
        if r.quote and (r.category is Category.DEADLINE or r.decision_area == "timeline")
    ]
    dated = [(i, d) for i, d in dated if d]
    if len({date for _, d in dated for date in d}) < 2:
        return []
    involved = [i for i, _ in dated]
    for i in involved:
        r = records[i]
        flags = r.flags if Flag.CONFLICT.value in r.flags else [*r.flags, Flag.CONFLICT.value]
        note = "Conflicts with another date in the request."
        records[i] = r.model_copy(
            update={
                "status": Status.UNCLEAR,
                "flags": flags,
                "open_detail": join_sentences(r.open_detail, note),
            }
        )
    return [
        Conflict(
            id="CNF-001",
            item_ids=[records[i].id for i in involved],
            description="The request gives different dates for the deadline.",
        )
    ]


def _mark_signal_conflicts(records: list[RequirementRecord], existing: int) -> list[Conflict]:
    """Two quotes that point at different values of one decision (e.g. "no online payment" and
    "Stripe checkout") -> both Unclear + conflict flag. Only the client's own words (quotes) are
    checked, never the AI's paraphrase. Ask, don't guess."""
    hits = [(i, e08.signal_hits(r.quote)) for i, r in enumerate(records) if r.quote]
    conflicts: list[Conflict] = []
    seen: set[tuple[int, int]] = set()
    for a, (i, hits_i) in enumerate(hits):
        for j, hits_j in hits[a + 1 :]:
            clash = next(((x, y) for x in hits_i for y in hits_j if e08.hits_conflict(x, y)), None)
            if clash is None or (i, j) in seen:
                continue
            seen.add((i, j))
            for k in (i, j):
                r = records[k]
                flags = (
                    r.flags if Flag.CONFLICT.value in r.flags else [*r.flags, Flag.CONFLICT.value]
                )
                topic = clash[0].decision.replace("_", " ")
                note = f"Contradicts another part of the request about {topic}."
                records[k] = r.model_copy(
                    update={
                        "status": Status.UNCLEAR,
                        "flags": flags,
                        "open_detail": join_sentences(r.open_detail, note),
                    }
                )
            conflicts.append(
                Conflict(
                    id=f"CNF-{existing + len(conflicts) + 1:03d}",
                    item_ids=[records[i].id, records[j].id],
                    description=(
                        f'The request says "{clash[0].phrase}" and "{clash[1].phrase}", which '
                        f"cannot both hold for {clash[0].decision.replace('_', ' ')}."
                    ),
                )
            )
    return conflicts


# --- missing areas ------------------------------------------------------------


def _missing_areas(
    records: list[RequirementRecord], analysis_text: str, new_id: Callable[[], str]
) -> list[RequirementRecord]:
    covered = {r.decision_area for r in records}
    out: list[RequirementRecord] = []
    for area in load_areas():
        if area.key in covered:
            continue
        if area.relevance == "triggered" and not contains_any(analysis_text, area.triggers):
            continue
        out.append(
            RequirementRecord(
                id=new_id(),
                text=area.missing_text,
                category=AREA_CATEGORY.get(area.key, Category.OTHER),
                status=Status.MISSING,
                source_type=SourceType.AI_SUGGESTION,
                decision_area=area.key,
                open_detail=f"{area.label}: not addressed in the request.",
                history=[_event("No record covers this decision area")],
            )
        )
    return out
