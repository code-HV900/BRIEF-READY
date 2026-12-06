"""E08: lightweight dependency engine. A plain adjacency list from dependency_map.yaml, no NetworkX.

One level of traversal is enough for the MVP. Nothing here deletes anything: callers use the
results to hide questions (with a reason) or flag items for review.
"""

import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

MAP_PATH = Path(__file__).resolve().parent.parent / "knowledge" / "dependency_map.yaml"
_CONDITION = re.compile(r"^\s*(\w+)\s*==\s*(\w+)\s*$")


@dataclass(frozen=True)
class DepNode:
    key: str
    label: str
    condition: tuple[str, str] | None  # (decision_key, value)
    affects: tuple[str, ...]
    question: str | None = None  # plain question that settles the condition's decision


def normalise_value(value: object) -> str:
    """'Pay in person' -> 'pay_in_person'. Used to compare answers with condition values."""
    if isinstance(value, bool):
        return "yes" if value else "no"
    return re.sub(r"[^a-z0-9]+", "_", str(value).strip().lower()).strip("_")


def parse_map(raw: dict[str, Any]) -> tuple[DepNode, ...]:
    nodes = []
    for key, body in raw.items():
        condition = None
        if body.get("condition"):
            match = _CONDITION.match(body["condition"])
            if not match:
                raise ValueError(f"{key}: bad condition {body['condition']!r}")
            condition = (match.group(1), match.group(2))
        nodes.append(
            DepNode(
                key,
                body.get("label", key),
                condition,
                tuple(body["affects"]),
                body.get("question"),
            )
        )
    return tuple(nodes)


@lru_cache(maxsize=1)
def load_map(path: Path = MAP_PATH) -> tuple[DepNode, ...]:
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    return parse_map(raw)


def _nodes(nodes: tuple[DepNode, ...] | None) -> tuple[DepNode, ...]:
    return load_map() if nodes is None else nodes


def known_decisions(nodes: tuple[DepNode, ...] | None = None) -> dict[str, str]:
    """Every decision key the map knows about -> a label, for prompts and validation."""
    out: dict[str, str] = {}
    for n in _nodes(nodes):
        if n.condition:
            out.setdefault(n.condition[0], n.condition[0].replace("_", " "))
        else:
            out[n.key] = n.label
        for a in n.affects:
            out.setdefault(a, a.replace("_", " "))
    return out


def decision_values(decision: str, nodes: tuple[DepNode, ...] | None = None) -> list[str]:
    """Values a decision can take according to the map's conditions (e.g. payment_model)."""
    values: list[str] = []
    for n in _nodes(nodes):
        if n.condition and n.condition[0] == decision and n.condition[1] not in values:
            values.append(n.condition[1])
    return values


def decision_question(decision: str, nodes: tuple[DepNode, ...] | None = None) -> str | None:
    """The plain question that settles `decision`, if the map provides one."""
    for n in _nodes(nodes):
        if n.condition and n.condition[0] == decision and n.question:
            return n.question
    return None


def dependents(decision: str, nodes: tuple[DepNode, ...] | None = None) -> list[str]:
    out: list[str] = []
    for n in _nodes(nodes):
        if n.key == decision or (n.condition and n.condition[0] == decision):
            out.extend(a for a in n.affects if a not in out)
    return out


def prerequisites(decision: str, nodes: tuple[DepNode, ...] | None = None) -> list[str]:
    out: list[str] = []
    for n in _nodes(nodes):
        if decision in n.affects:
            parent = n.condition[0] if n.condition else n.key
            if parent not in out:
                out.append(parent)
    return out


YES = frozenset({"yes", "true", "y"})
NO = frozenset({"no", "false", "n", "none"})
NO_VALUE = "__no__"  # a yes/no decision answered "no"


def is_yes_no(decision: str, nodes: tuple[DepNode, ...] | None = None) -> bool:
    """A decision with a single condition value (e.g. booking == yes, ordering == online) is
    asked as yes/no: yes means that value, no means none of its dependents apply."""
    return len(decision_values(decision, nodes)) == 1


def resolve_value(
    decision: str, value: object, nodes: tuple[DepNode, ...] | None = None
) -> str | None:
    """Map an answer onto the map's values: a known value, NO_VALUE for a yes/no decision answered
    "no", or None when the answer is unknown/custom (unknown stays unknown)."""
    chosen = normalise_value(value)
    values = decision_values(decision, nodes)
    if chosen in values:
        return chosen
    if len(values) == 1:
        if chosen in YES:
            return values[0]
        if chosen in NO:
            return NO_VALUE
    return None


def irrelevant_after(
    decision: str, value: object, nodes: tuple[DepNode, ...] | None = None
) -> set[str]:
    """Decisions that stop mattering once `decision` takes `value` (e.g. pay in person ->
    gateway_selection; booking = no -> booking rules). Anything also needed by the chosen value
    stays relevant."""
    chosen = resolve_value(decision, value, nodes)
    conditioned = [n for n in _nodes(nodes) if n.condition and n.condition[0] == decision]
    if chosen is None:
        return set()  # unknown or custom value: unknown stays unknown, hide nothing
    dropped = {
        a for n in conditioned if n.condition and n.condition[1] != chosen for a in n.affects
    }
    kept = {a for n in conditioned if n.condition and n.condition[1] == chosen for a in n.affects}
    return dropped - kept


def impact_flags(changed_decision: str, nodes: tuple[DepNode, ...] | None = None) -> list[str]:
    """Decisions to flag for review after `changed_decision` changes. Flags only, never deletes."""
    return dependents(changed_decision, nodes)
