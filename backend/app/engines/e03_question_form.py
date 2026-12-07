"""E03: dynamic question form generator.

One LLM call drafts clarifying questions for Unclear and Missing items. Python then:
- keeps only links to real requirement IDs and known decision areas / decision keys;
- makes the type and options consistent (multiple_choice needs >= 2 options, others have none);
- for decision keys with known values in dependency_map.yaml (e.g. payment_model), forces a
  multiple-choice question whose options match those values, so answers can drive E08/E04;
- drops duplicates and caps the list.

Every question also allows a custom answer and "Not decided yet" (the Answer model supports both).
If the LLM step fails, deterministic fallback questions come from decision_areas.yaml.

Each question can carry a plain "why this matters" (explanation) and a beginner-friendly
suggested answer. Code checks the suggestion fits the question (an offered option, yes/no, a
number...) and drops it otherwise. It stays a suggestion until a person picks it (rule 4).
"""

import json
from collections.abc import Iterable

from pydantic import ValidationError

from app.engines.e01_extraction import find_vague_terms, load_areas, normalise_area
from app.engines.e02_evidence import next_id
from app.engines.e08_dependencies import (
    decision_question,
    decision_suggestion,
    decision_values,
    decision_why,
    known_decisions,
    prerequisites,
)
from app.llm.base import LLMChain, LLMResult, load_prompt, render, wrap_untrusted
from app.models.enums import QuestionType, ReviewState, SourceType, Status
from app.models.question import (
    Question,
    QuestionCandidate,
    QuestionsOutput,
    clean_explanation,
    normalise_suggestion,
)
from app.models.requirement import RequirementRecord

QUESTIONS_PROMPT = ("questions", "v3")
MAX_QUESTIONS = 12


def value_label(value: str) -> str:
    return value.replace("_", " ").capitalize()


def _map_suggestion(key: str | None, qtype: QuestionType, options: list[str]) -> str | None:
    """The dependency map's beginner default for `key`, as the question would phrase it."""
    value = decision_suggestion(key) if key else None
    if value is None:
        return None
    if qtype is QuestionType.YES_NO:
        return normalise_suggestion(qtype, options, "yes" if value == "yes" else "no")
    return normalise_suggestion(qtype, options, value_label(value))


def open_items(records: Iterable[RequirementRecord]) -> list[RequirementRecord]:
    """Items that need the client's input: Unclear or Missing, not rejected."""
    return [
        r
        for r in records
        if r.status in (Status.UNCLEAR, Status.MISSING)
        and r.review_state is not ReviewState.REJECTED
    ]


def _items_for_prompt(records: Iterable[RequirementRecord]) -> str:
    return json.dumps(
        [
            {
                "id": r.id,
                "status": r.status.value,
                "text": r.text,
                "quote": r.quote,
                "open_detail": r.open_detail,
                "decision_area": r.decision_area,
            }
            for r in open_items(records)
        ],
        ensure_ascii=False,
        indent=2,
    )


def _decision_keys_for_prompt() -> str:
    lines = []
    for key, label in known_decisions().items():
        values = decision_values(key)
        notes = []
        if values:
            notes.append(f"options: {', '.join(values)}")
        before = prerequisites(key)
        if before:
            notes.append(f"depends on: {', '.join(before)}")
        suffix = f" ({'; '.join(notes)})" if notes else ""
        lines.append(f"- {key}: {label}{suffix}")
    return "\n".join(lines)


def build_questions_prompt(original: str, records: Iterable[RequirementRecord]) -> str:
    return render(
        load_prompt(*QUESTIONS_PROMPT).text,
        items=wrap_untrusted(_items_for_prompt(records)),  # derived from untrusted text
        decision_keys=_decision_keys_for_prompt(),
        decision_areas="\n".join(f"- {a.key}: {a.label}" for a in load_areas()),
        request=wrap_untrusted(original),
    )


def request_questions(
    chain: LLMChain, original: str, records: Iterable[RequirementRecord]
) -> LLMResult[QuestionsOutput]:
    return chain.run(
        task="questions",
        system=load_prompt("system").text,
        prompt=build_questions_prompt(original, records),
        untrusted_input=original,
        schema=QuestionsOutput,
        temperature=0.2,
    )


def build_questions(
    candidates: Iterable[QuestionCandidate],
    records: Iterable[RequirementRecord],
    existing_ids: Iterable[str] = (),
) -> list[Question]:
    by_id = {r.id: r for r in records}
    ids = list(existing_ids)
    keys = known_decisions()
    seen_text: set[str] = set()
    out: list[Question] = []

    for cand in candidates:
        if len(out) >= MAX_QUESTIONS:
            break
        text = cand.text.strip()
        if not text or text.lower() in seen_text:
            continue
        links = [i for i in dict.fromkeys(cand.linked_requirements) if i in by_id]
        area = normalise_area(cand.decision_area) if cand.decision_area else None
        if area is None and links:
            area = by_id[links[0]].decision_area
        if area is None and not links:
            continue  # unanchored question: not linked to anything we know
        key = cand.decision_key if cand.decision_key in keys else None

        qtype, options = cand.type, [o.strip() for o in cand.options if o.strip()]
        values = decision_values(key) if key else []
        if len(values) >= 2:
            qtype, options = QuestionType.MULTIPLE_CHOICE, [value_label(v) for v in values]
        elif values:  # single-value decision (e.g. booking == yes): ask yes/no
            qtype, options = QuestionType.YES_NO, []
        elif qtype is QuestionType.MULTIPLE_CHOICE and len(set(options)) < 2:
            qtype, options = QuestionType.TEXT, []
        elif qtype is not QuestionType.MULTIPLE_CHOICE:
            options = []
        options = list(dict.fromkeys(options))
        suggested = normalise_suggestion(qtype, options, cand.suggested_answer)
        if suggested is None:
            suggested = _map_suggestion(key, qtype, options)
        explanation = clean_explanation(cand.explanation) or (decision_why(key) if key else None)

        qid = next_id("Q", ids)
        try:
            question = Question(
                id=qid,
                text=text,
                type=qtype,
                options=options,
                linked_requirements=links,
                decision_area=area,
                decision_key=key,
                explanation=explanation,
                suggested_answer=suggested,
                source_type=SourceType.AI_SUGGESTION,
                impact=cand.impact,
                risk=cand.risk,
                effort=cand.effort,
            )
        except ValidationError:
            continue  # rule 9: never crash on a malformed suggestion; drop it
        ids.append(qid)
        seen_text.add(text.lower())
        out.append(question)
    return _add_prerequisites(out, ids)


def _add_prerequisites(questions: list[Question], ids: list[str]) -> list[Question]:
    """Ask earlier decisions first: if a question depends on an open decision that the map can
    phrase (e.g. gateway_selection needs payment_model), add that decision's question too."""
    out = list(questions)
    asked = {q.decision_key for q in out if q.decision_key}
    for q in questions:
        if not q.decision_key:
            continue
        for pre in prerequisites(q.decision_key):
            text, values = decision_question(pre), decision_values(pre)
            if pre in asked or not text or len(values) < 2:
                continue
            qid = next_id("Q", ids)
            ids.append(qid)
            asked.add(pre)
            options = [value_label(v) for v in values]
            out.append(
                Question(
                    id=qid,
                    text=text,
                    type=QuestionType.MULTIPLE_CHOICE,
                    options=options,
                    linked_requirements=q.linked_requirements,
                    decision_area=q.decision_area,
                    decision_key=pre,
                    explanation=clean_explanation(decision_why(pre)),
                    suggested_answer=_map_suggestion(pre, QuestionType.MULTIPLE_CHOICE, options),
                    source_type=SourceType.AI_SUGGESTION,
                    impact=max(q.impact, 4),
                    risk=max(q.risk, 4),
                    effort=1,
                )
            )
    return out


def fallback_questions(
    records: Iterable[RequirementRecord], existing_ids: Iterable[str] = ()
) -> list[Question]:
    """Deterministic questions when the LLM step fails: one per open item, in plain language.

    Missing areas use the beginner-friendly multiple-choice version from decision_areas.yaml
    (options, a short "why" and a suggested default). Unclear items quote the client's words and
    explain what is unclear about them.
    """
    areas = {a.key: a for a in load_areas()}
    ids = list(existing_ids)
    asked_areas: set[str] = set()
    out: list[Question] = []
    for r in open_items(records):
        qtype, options = QuestionType.TEXT, []
        explanation: str | None = None
        suggested: str | None = None
        if r.status is Status.MISSING:
            if r.decision_area in asked_areas or r.decision_area not in areas:
                continue
            asked_areas.add(r.decision_area)
            area = areas[r.decision_area]
            text, explanation = area.question, area.why
            if area.simple_question and len(area.options) >= 2:
                text, qtype, options = (
                    area.simple_question,
                    QuestionType.MULTIPLE_CHOICE,
                    list(area.options),
                )
                suggested = normalise_suggestion(qtype, options, area.suggested)
        elif r.quote:
            text = f'The request says "{r.quote}". What exactly should that mean for this project?'
            vague = find_vague_terms(r.quote)
            explanation = (
                f"{vague[0][1].reason} A concrete example or number makes it clear."
                if vague
                else "The request mentions this, but not in enough detail to build it."
            )
        else:
            text = f"Can you confirm or correct this: {r.text}?"
        qid = next_id("Q", ids)
        ids.append(qid)
        out.append(
            Question(
                id=qid,
                text=text,
                type=qtype,
                options=options,
                linked_requirements=[r.id],
                decision_area=r.decision_area,
                explanation=clean_explanation(explanation),
                suggested_answer=suggested,
                source_type=SourceType.AI_SUGGESTION,
            )
        )
        if len(out) >= MAX_QUESTIONS:
            break
    return out


def link_questions(
    records: Iterable[RequirementRecord], questions: Iterable[Question]
) -> list[RequirementRecord]:
    """Write each question's ID back onto the requirements it is linked to."""
    links: dict[str, list[str]] = {}
    for q in questions:
        for rid in q.linked_requirements:
            links.setdefault(rid, []).append(q.id)
    out = []
    for r in records:
        extra = [q for q in links.get(r.id, []) if q not in r.linked_questions]
        out.append(r.model_copy(update={"linked_questions": [*r.linked_questions, *extra]}))
    return out
