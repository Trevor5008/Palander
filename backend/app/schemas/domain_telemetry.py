from pydantic import BaseModel


class DomainRecentLoad(BaseModel):
    tasks_completed: int = 0
    completed_task_minutes: int = 0
    scheduled_event_minutes: int = 0


class DomainActivityTelemetry(BaseModel):
    domain_id: int
    domain_name: str
    days_since_last_completed_activity: int | None = None
    recent_load: DomainRecentLoad
    neglected: bool = False


class DomainActivityListRead(BaseModel):
    items: list[DomainActivityTelemetry]