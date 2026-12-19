"""Parse Pal model JSON (reply + schedule diff operations) without calling Gemini."""

from __future__ import annotations

import json
from typing import Any

from pydantic import ValidationError

from app.schemas.schedule_diff import ScheduleDiffBatch

_NON_JSON_SNIPPET_LEN = 200


def _apply_task_create_defaults(operations: list[Any]) -> None:
    for op_item in operations:
        if (
            isinstance(op_item, dict)
            and op_item.get("entity") == "task"
            and op_item.get("op") == "CREATE"
            and isinstance(op_item.get("data"), dict)
        ):
            task_data = op_item["data"]
            if task_data.get("due_at") is None and isinstance(task_data.get("planned_for"), str):
                task_data["due_at"] = f"{task_data['planned_for']}T23:59:59"


def parse_agent_model_payload(
    data: dict[str, Any],
) -> tuple[str, ScheduleDiffBatch | None, list[str]]:
    reply = str(data.get("reply", "")).strip()
    operations = data.get("operations", [])
    if not isinstance(operations, list):
        return reply, None, ["operations must be an array"]

    _apply_task_create_defaults(operations)

    try:
        batch = ScheduleDiffBatch.model_validate({"operations": operations})
    except ValidationError as exc:
        return reply, None, [str(exc)]

    return reply, batch, []


def parse_agent_model_text(
    raw_text: str,
) -> tuple[str, ScheduleDiffBatch | None, list[str]]:
    try:
        data = json.loads(raw_text)
    except json.JSONDecodeError:
        snippet = raw_text[:_NON_JSON_SNIPPET_LEN]
        return "", None, [f"Gemini returned non-JSON: {snippet}"]

    if not isinstance(data, dict):
        return "", None, ["model response must be a JSON object"]

    return parse_agent_model_payload(data)