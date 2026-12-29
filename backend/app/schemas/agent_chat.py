from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.agent_context import AgentContextSnapshot
from app.schemas.schedule_diff import ScheduleDiffBatch, ScheduleDiffPreview


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=4000)


class AgentChatRequest(BaseModel):
    message: str = Field(..., max_length=4000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)
    document_ids: list[int] = Field(default_factory=list, max_length=20)
    focus_date: date | None = None


class AgentChatResponse(BaseModel):
    reply: str
    context: AgentContextSnapshot
    proposed_batch: ScheduleDiffBatch | None = None
    preview: ScheduleDiffPreview | None = None
    staged_batch_id: UUID | None = None
    llm_parse_errors: list[str] = Field(default_factory=list)