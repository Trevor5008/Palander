from datetime import date, datetime

from pydantic import BaseModel

from app.schemas.task import TaskRead


class DomainCoverageItem(BaseModel):
    domain_id: int
    domain_name: str
    scheduled_event_minutes: int
    planned_task_count: int
    planned_task_minutes: int = 0


class ObjectiveActivityItem(BaseModel):
    objective_id: int
    objective_title: str
    domain_id: int
    planned_task_count: int
    completed_task_count: int
    scheduled_event_count: int = 0
    scheduled_event_minutes: int = 0


class BundledBlockItem(BaseModel):
    event_id: int
    title: str
    start_at: datetime
    end_at: datetime
    domain_id: int
    tasks: list[TaskRead]


class DailyWorkspaceRead(BaseModel):
    date: date
    today: list[TaskRead]
    overdue: list[TaskRead]
    completed: list[TaskRead]
    bundled_blocks: list[BundledBlockItem] = []
    domain_coverage: list[DomainCoverageItem]
    objective_activity: list[ObjectiveActivityItem]
