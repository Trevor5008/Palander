from __future__ import annotations

import json
import logging
from typing import Protocol

from pydantic import ValidationError

from app.config import settings
from app.schemas.agent_chat import ChatTurn
from app.schemas.agent_context import AgentContextSnapshot
from app.schemas.schedule_diff import ScheduleDiffBatch

logger = logging.getLogger(__name__)

_SYSTEM_INSTRUCTION = """You are Pal, Palander's planning assistant. You help the user adjust objectives, calendar events, and tasks.

You receive a JSON snapshot of their current domains, objectives, schedule, tasks, energy, free runway windows, and per-domain activity.

Respond with valid JSON only (no markdown fences), matching:
{
  "reply": "concise, helpful conversational message",
  "operations": [ ... ]
}

Each item in operations must be one of:
- Objective CREATE: {"entity": "objective", "op": "CREATE", "client_ref": "obj-1", "data": {"title": "...", "domain_id": <int from context.domains>, "status": "active", "target_date": "YYYY-MM-DDTHH:MM:SS" or null, "target_hours": <number or null>}}
- Objective UPDATE: {"entity": "objective", "op": "UPDATE", "id": <int>, "data": {...}}
- Objective DELETE: {"entity": "objective", "op": "DELETE", "id": <int>}
- Event CREATE: {"entity": "event", "op": "CREATE", "client_ref": "ev-1", "data": {"title": "...", "start_at": "ISO8601", "end_at": "ISO8601", "domain_id": <int>, "buffer_before_mins": 0, "buffer_after_mins": 0, "objective_ids": []}}
- Event UPDATE/DELETE: {"entity": "event", "op": "UPDATE"|"DELETE", "id": <int>, "data": {...} (for UPDATE)}
- Task CREATE: {"entity": "task", "op": "CREATE", "client_ref": "task-1", "data": {"name": "...", "planned_for": "YYYY-MM-DD", "due_at": "YYYY-MM-DDTHH:MM:SS", "domain_id": <int>, "objective_id": <int or client_ref or null>, "estimated_duration_minutes": <int or null>, "energy_level": "low"|"medium"|"high"|null}} (planned_for and due_at are required and never null; use "<planned_for>T23:59:59" if no time is specified)
- Task UPDATE/DELETE: {"entity": "task", "op": "UPDATE"|"DELETE", "id": <int>, "data": {...} (for UPDATE)}

Use exact domain_id and existing entity ids from context (do not invent ids). For UPDATE, include only the fields being changed in data (omit unchanged fields rather than setting them to null). Use unique client_ref strings to link CREATE rows within the same batch. Return an empty operations array when only asking clarifying questions or chatting.
"""


class GeminiChatClient(Protocol):
    async def propose(
        self,
        snapshot: AgentContextSnapshot,
        history: list[ChatTurn],
        message: str,
    ) -> tuple[str, ScheduleDiffBatch | None, list[str]]: ...


class GeminiAgentChatClient:
    def __init__(self, api_key: str, model: str):
        from google import genai

        self._client = genai.Client(api_key=api_key)
        self._model = model

    async def propose(
        self,
        snapshot: AgentContextSnapshot,
        history: list[ChatTurn],
        message: str,
    ) -> tuple[str, ScheduleDiffBatch | None, list[str]]:
        from google.genai import types

        history_block = [
            {"role": turn.role, "content": turn.content}
            for turn in history[-10:]
        ]
        user_payload = {
            "context": snapshot.model_dump(mode="json"),
            "history": history_block,
            "message": message,
        }

        try:
            response = await self._client.aio.models.generate_content(
                model=self._model,
                contents=json.dumps(user_payload, default=str),
                config=types.GenerateContentConfig(
                    system_instruction=_SYSTEM_INSTRUCTION,
                    temperature=0,
                    response_mime_type="application/json",
                ),
            )
        except Exception as exc:
            logger.warning("gemini_agent_chat failed: %s", type(exc).__name__)
            raise

        raw_text = response.text or ""
        try:
            data = json.loads(raw_text)
        except json.JSONDecodeError:
            return "", None, [f"Gemini returned non-JSON: {raw_text[:200]}"]

        reply = str(data.get("reply", "")).strip()
        operations = data.get("operations", [])
        if not isinstance(operations, list):
            return reply, None, ["operations must be an array"]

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

        try:
            batch = ScheduleDiffBatch.model_validate({"operations": operations})
        except ValidationError as exc:
            return reply, None, [str(exc)]

        return reply, batch, []


def get_gemini_chat_client() -> GeminiAgentChatClient | None:
    if not settings.gemini_api_key or not settings.agent_chat_model:
        return None
    return GeminiAgentChatClient(settings.gemini_api_key, settings.agent_chat_model)


async def propose_schedule_changes(
    snapshot: AgentContextSnapshot,
    history: list[ChatTurn],
    message: str,
    *,
    client: GeminiAgentChatClient | None = None,
) -> tuple[str, ScheduleDiffBatch | None, list[str]]:
    chat = client if client is not None else get_gemini_chat_client()
    if chat is None:
        raise RuntimeError("Gemini is not configured")
    return await chat.propose(snapshot, history, message)