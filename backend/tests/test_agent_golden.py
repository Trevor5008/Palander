"""Offline golden evaluation for Pal model JSON (no Gemini network calls)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from app.agent_chat.response import parse_agent_model_payload, parse_agent_model_text
from app.services.schedule_diff import preview_schedule_diff

GOLDEN_DIR = Path(__file__).parent / "fixtures" / "agent_golden"


def _load_golden_cases() -> list[tuple[str, dict[str, Any]]]:
    cases: list[tuple[str, dict[str, Any]]] = []
    for path in sorted(GOLDEN_DIR.glob("*.json")):
        data = json.loads(path.read_text())
        cases.append((data["id"], data))
    return cases


def _parse_fixture(case: dict[str, Any]) -> tuple[str, Any, list[str]]:
    if "raw_text" in case:
        return parse_agent_model_text(case["raw_text"])
    return parse_agent_model_payload(case["model_response"])


def _op_matches_expect(op, spec: dict[str, Any]) -> bool:
    if op.entity != spec["entity"] or op.op != spec["op"]:
        return False
    if "task_status" in spec:
        if op.entity != "task" or op.op != "UPDATE":
            return False
        data = getattr(op, "data", None)
        status = getattr(data, "status", None) if data is not None else None
        return status == spec["task_status"]
    return True


def _event_create_titles(batch) -> list[str]:
    if batch is None:
        return []
    titles: list[str] = []
    for op in batch.operations:
        if op.entity == "event" and op.op == "CREATE":
            title = getattr(op.data, "title", "") or ""
            titles.append(str(title))
    return titles


def _first_task_create_due_at(batch) -> str | None:
    if batch is None:
        return None
    for op in batch.operations:
        if op.entity == "task" and op.op == "CREATE":
            due = op.data.due_at
            return due.isoformat(sep="T", timespec="seconds") if hasattr(due, "isoformat") else str(due)
    return None


def _assert_expect(
    expect: dict[str, Any],
    reply: str,
    batch,
    errors: list[str],
) -> None:
    if expect.get("parse_errors_empty"):
        assert errors == []
    if expect.get("parse_errors_nonempty"):
        assert len(errors) > 0
    if expect.get("batch_null"):
        assert batch is None
    if "operation_count" in expect:
        assert batch is not None
        assert len(batch.operations) == expect["operation_count"]
    if "first_operation" in expect:
        assert batch is not None
        fo = expect["first_operation"]
        op0 = batch.operations[0]
        assert op0.entity == fo["entity"]
        assert op0.op == fo["op"]
    if "first_task_due_at" in expect:
        due = _first_task_create_due_at(batch)
        assert due is not None
        assert due == expect["first_task_due_at"]
    if "reply_contains" in expect:
        assert expect["reply_contains"].lower() in reply.lower()
    if "reply_min_length" in expect:
        assert len(reply) >= expect["reply_min_length"]
    if "error_contains" in expect:
        joined = " ".join(errors)
        assert expect["error_contains"] in joined
    if "includes_operations" in expect:
        assert batch is not None
        for spec in expect["includes_operations"]:
            assert any(_op_matches_expect(op, spec) for op in batch.operations), (
                f"expected op matching {spec}"
            )
    if "event_create_count" in expect:
        assert batch is not None
        count = sum(1 for op in batch.operations if op.entity == "event" and op.op == "CREATE")
        assert count == expect["event_create_count"]
    if "event_title_substrings" in expect:
        titles = " ".join(_event_create_titles(batch)).lower()
        for needle in expect["event_title_substrings"]:
            assert needle.lower() in titles, f"expected title substring {needle!r} in {titles!r}"


@pytest.mark.agent_golden
@pytest.mark.parametrize("case_id,case", _load_golden_cases(), ids=[c[0] for c in _load_golden_cases()])
def test_agent_golden_parse(case_id: str, case: dict[str, Any]) -> None:
    reply, batch, errors = _parse_fixture(case)
    _assert_expect(case["expect"], reply, batch, errors)


@pytest.mark.agent_golden
def test_agent_golden_count_at_least_15() -> None:
    assert len(_load_golden_cases()) >= 15


@pytest.mark.agent_golden
def test_multi_op_preview_valid(db_session, seed_user, seed_domain):
    """Integration-style golden: parsed batch previews clean against seeded domain."""
    path = GOLDEN_DIR / "011_multi_op_linked_refs.json"
    case = json.loads(path.read_text())
    _reply, batch, errors = parse_agent_model_payload(case["model_response"])
    assert not errors
    assert batch is not None

    payload = json.loads(json.dumps(case["model_response"]))
    for op in payload["operations"]:
        if "data" in op and "domain_id" in op["data"]:
            op["data"]["domain_id"] = seed_domain.id
    from app.schemas.schedule_diff import ScheduleDiffBatch

    remapped = ScheduleDiffBatch.model_validate(payload)
    preview = preview_schedule_diff(db_session, seed_user.id, remapped)
    assert preview.valid is True