from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.schedule_diff import ScheduleDiffBatch, ScheduleDiffPreview

StagedBatchStatus = Literal["staged", "applied", "dismissed"]


class StagedDiffBatchCreate(BaseModel):
    batch: ScheduleDiffBatch
    source_reply: str | None = Field(default=None, max_length=8000)
    source: str | None = Field(default=None, max_length=64)


class StagedDiffBatchStatusUpdate(BaseModel):
    status: Literal["applied", "dismissed"]


class StagedDiffBatchRead(BaseModel):
    id: UUID
    status: StagedBatchStatus
    batch: ScheduleDiffBatch
    preview: ScheduleDiffPreview | None
    source_reply: str | None
    source: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class StagedDiffBatchListResponse(BaseModel):
    items: list[StagedDiffBatchRead]