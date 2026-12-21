from datetime import datetime

from pydantic import BaseModel, Field


class PlanningDocumentIngestResponse(BaseModel):
    id: int
    title: str
    chunk_count: int


class PlanningDocumentRead(BaseModel):
    id: int
    title: str
    source_filename: str | None = None
    mime_type: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class PlanningDocumentListResponse(BaseModel):
    items: list[PlanningDocumentRead] = Field(default_factory=list)