"""E08: dependency engine over a plain adjacency list."""

import pytest

from app.engines.e08_dependencies import (
    decision_question,
    decision_values,
    dependents,
    impact_flags,
    irrelevant_after,
    known_decisions,
    normalise_value,
    parse_map,
    prerequisites,
)

SMALL = parse_map(
    {
        "online": {"condition": "pay == online", "affects": ["gateway", "refunds"]},
        "in_person": {"condition": "pay == in_person", "affects": ["pickup", "refunds"]},
        "pages": {"label": "Pages", "affects": ["design", "timeline"]},
    }
)


def test_dependents_and_prerequisites() -> None:
    assert dependents("pay", SMALL) == ["gateway", "refunds", "pickup"]
    assert dependents("pages", SMALL) == ["design", "timeline"]
    assert prerequisites("gateway", SMALL) == ["pay"]
    assert prerequisites("timeline", SMALL) == ["pages"]
    assert dependents("unknown", SMALL) == []


def test_irrelevant_after_keeps_what_the_chosen_value_still_needs() -> None:
    assert irrelevant_after("pay", "In person", SMALL) == {"gateway"}  # refunds still needed
    assert irrelevant_after("pay", "online", SMALL) == {"pickup"}


def test_unknown_or_custom_value_hides_nothing() -> None:
    assert irrelevant_after("pay", "bank transfer", SMALL) == set()


def test_impact_flags_never_delete_only_list() -> None:
    assert impact_flags("pay", SMALL) == dependents("pay", SMALL)


def test_values_and_normalisation() -> None:
    assert decision_values("pay", SMALL) == ["online", "in_person"]
    assert normalise_value(" Pay in-Person ") == "pay_in_person"


def test_bad_condition_is_rejected() -> None:
    with pytest.raises(ValueError):
        parse_map({"x": {"condition": "pay = online", "affects": ["a"]}})


def test_real_map_payment_example_from_claude_md() -> None:
    assert {"gateway_selection", "digital_refund_policy", "payment_confirmation"} <= set(
        irrelevant_after("payment_model", "In person")
    )
    assert "pickup_process" not in irrelevant_after("payment_model", "In person")
    assert prerequisites("gateway_selection") == ["payment_model"]
    assert decision_question("payment_model")
    assert "payment_model" in known_decisions()


def test_single_value_decision_is_yes_no() -> None:
    from app.engines.e08_dependencies import is_yes_no, resolve_value

    assert is_yes_no("booking") and not is_yes_no("payment_model")
    assert resolve_value("booking", True) == "yes"
    assert resolve_value("ordering", "yes") == "online"
    assert resolve_value("booking", "maybe later") is None


def test_answering_no_to_yes_no_decision_drops_its_dependents() -> None:
    assert irrelevant_after("booking", False) == {
        "availability_rules",
        "booking_confirmation",
        "cancellation_policy",
    }
    assert irrelevant_after("booking", True) == set()
