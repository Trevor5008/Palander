from datetime import date, datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, Field

EnergyBand = Literal["low", "medium", "high"]
WorkspaceTaskBucket = Literal["today", "overdue", "upcoming"]


class ContextDomainItem(BaseModel):
    id: int
    name: str


class ContextObjectiveItem(BaseModel):
    id: int
    title: str
    status: str
    domain_id: int
    target_date: date | None = None
    target_hours: Decimal | None = None


class BundledTaskSnapshot(BaseModel):
    id: int
    name: str
    status: str
    objective_id: int | None = None
    estimated_duration_minutes: int | None = None


class ContextEventItem(BaseModel):
    id: int
    title: str
    start_at: datetime
    end_at: datetime
    domain_id: int
    block_kind: str | None = None
    buffer_before_mins: int = 0
    buffer_after_mins: int = 0
    objective_ids: list[int] = Field(default_factory=list)
    occurrence_start_at: datetime | None = None
    linked_tasks: list[BundledTaskSnapshot] = Field(default_factory=list)


class SleepContextSnapshot(BaseModel):
    last_sleep_end_at: datetime | None = None
    hours_since_sleep: float | None = None


class ContextTaskItem(BaseModel):
    """id is the series row id for recurring tasks; use occurrence_date with scope occurrence on UPDATE."""

    id: int
    name: str
    planned_for: date
    due_at: datetime
    domain_id: int
    objective_id: int | None = None
    estimated_duration_minutes: int | None = None
    energy_level: str | None = None
    workspace_bucket: WorkspaceTaskBucket
    is_recurring: bool = False
    occurrence_date: date | None = None
    event_id: int | None = None


class LatestEnergySnapshot(BaseModel):
    tier: EnergyBand
    logged_at: datetime
    tags: list[Any] = Field(default_factory=list)


class RunwayWindowItem(BaseModel):
    start_at: datetime
    end_at: datetime
    duration_mins: int


class DomainRecentLoadSnapshot(BaseModel):
    tasks_completed: int = 0
    completed_task_minutes: int = 0
    scheduled_event_minutes: int = 0


class DomainActivityItem(BaseModel):
    domain_id: int
    domain_name: str
    days_since_last_activity: int | None = None
    recent_load: DomainRecentLoadSnapshot | None = None
    neglected: bool = False


class ContextRetrievedChunk(BaseModel):
    document_id: int
    document_title: str
    source_filename: str | None = None
    chunk_index: int
    content: str
    score: float
    page_number: int | None = None


class ContextLimitsInfo(BaseModel):
    objectives_cap: int
    events_cap: int
    tasks_cap: int
    windows_cap: int
    objectives_truncated: bool = False
    events_truncated: bool = False
    tasks_truncated: bool = False
    windows_truncated: bool = False


class AgentContextSnapshot(BaseModel):
    assembled_at: datetime
    calendar_today: date
    focus_date: date
    horizon_start: date
    horizon_end: date
    timezone: str
    domains: list[ContextDomainItem]
    objectives: list[ContextObjectiveItem]
    events: list[ContextEventItem]
    tasks: list[ContextTaskItem]
    latest_energy: LatestEnergySnapshot | None = None
    sleep: SleepContextSnapshot | None = None
    free_runway_windows: list[RunwayWindowItem]
    domain_activity: list[DomainActivityItem]
    limits: ContextLimitsInfo
    retrieved_chunks: list[ContextRetrievedChunk] = Field(default_factory=list)