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

_AGENT_RESPONSE_SCHEMA: dict = {
    "type": "object",
    "properties": {
        "reply": {"type": "string"},
        "operations": {
            "type": "array",
            "items": {"type": "object"},
        },
    },
    "required": ["reply", "operations"],
}

_SYSTEM_INSTRUCTION = """You are Palander's planning co-pilot. You help the user adjust objectives, calendar events, and tasks.

You receive a JSON snapshot of their current domains, objectives, schedule, tasks, energy, free runway windows, and per-domain activity.

Respond with JSON only. Include:
- reply: a concise, helpful conversational message.
- operations: an array of schedule diff operations (may be empty).

Each operation must include entity ("objective", "event", or "task"), op ("CREATE", "UPDATE", "DELETE"), and the fields required by that operation.
For CREATE, include a unique client_ref string and a data object.
For UPDATE/DELETE on existing rows, use numeric id from the snapshot.
Use client_ref strings to link CREATE rows within the batch (e.g. task event_id / objective_id).
Respect domain_id and objective linkage rules. Do not invent entity ids that are not in the snapshot unless creating new rows (CREATE).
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
                    response_schema=_AGENT_RESPONSE_SCHEMA,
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