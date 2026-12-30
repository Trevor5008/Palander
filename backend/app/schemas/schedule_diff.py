from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.models.task import ENERGY_LEVELS, OVERDUE_POLICIES
from app.recurrence.rrule_build import validate_rrule_scope
from app.schemas.objective import OBJECTIVE_STATUSES

DiffOperation = Literal["CREATE", "UPDATE", "DELETE"]
DiffEntity = Literal["objective", "event", "task"]
RecurrenceScope = Literal["series", "occurrence", "future"]
EntityRef = int | str

MAX_DIFF_OPERATIONS = 100


class ObjectiveDiffCreate(BaseModel):
    title: str = Field(..., max_length=255)
    target_date: datetime | None = None
    target_hours: Decimal | None = None
    status: str = Field(default="active", max_length=32)
    domain_id: int

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("title must not be empty")
        return stripped

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        if value not in OBJECTIVE_STATUSES:
            raise ValueError(f"status must be one of: {', '.join(sorted(OBJECTIVE_STATUSES))}")
        return value


class ObjectiveDiffUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(None, max_length=255)
    target_date: datetime | None = None
    target_hours: Decimal | None = None
    status: str | None = Field(None, max_length=32)
    domain_id: int | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        if value is None:
            return value
        stripped = value.strip()
        if not stripped:
            raise ValueError("title must not be empty")
        return stripped

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if value not in OBJECTIVE_STATUSES:
            raise ValueError(f"status must be one of: {', '.join(sorted(OBJECTIVE_STATUSES))}")
        return value


class EventDiffCreate(BaseModel):
    title: str = Field(..., max_length=255)
    start_at: datetime
    end_at: datetime
    is_recurring: bool = False
    rrule: str | None = Field(None, max_length=255)
    timezone: str | None = Field(None, max_length=64)
    recurrence_until: datetime | None = None
    buffer_before_mins: int = Field(default=0, ge=0)
    buffer_after_mins: int = Field(default=0, ge=0)
    block_kind: str | None = Field(None, max_length=32)
    domain_id: int
    objective_ids: list[EntityRef] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("title must not be empty")
        return stripped

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return value
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("timezone must be a valid IANA name") from exc
        return value

    @field_validator("block_kind")
    @classmethod
    def validate_block_kind(cls, value: str | None) -> str | None:
        from app.constants.domains import ALLOWED_BLOCK_KINDS

        if value is None:
            return value
        if value not in ALLOWED_BLOCK_KINDS:
            raise ValueError(f"block_kind must be one of: {', '.join(sorted(ALLOWED_BLOCK_KINDS))}")
        return value

    @model_validator(mode="after")
    def validate_recurrence(self) -> "EventDiffCreate":
        if self.end_at < self.start_at:
            raise ValueError("end_at must be on or after start_at")
        if not self.is_recurring:
            return self
        if not self.rrule:
            raise ValueError("rrule is required when is_recurring is true")
        if not self.timezone:
            raise ValueError("timezone is required when is_recurring is true")
        if self.recurrence_until is None:
            raise ValueError("recurrence_until is required when is_recurring is true")
        if self.recurrence_until < self.start_at:
            raise ValueError("recurrence_until must be on or after start_at")
        validate_rrule_scope(self.rrule, self.timezone)
        return self


class EventDiffUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(None, max_length=255)
    start_at: datetime | None = None
    end_at: datetime | None = None
    is_recurring: bool | None = None
    rrule: str | None = Field(None, max_length=255)
    timezone: str | None = Field(None, max_length=64)
    recurrence_until: datetime | None = None
    buffer_before_mins: int | None = Field(None, ge=0)
    buffer_after_mins: int | None = Field(None, ge=0)
    block_kind: str | None = Field(None, max_length=32)
    domain_id: int | None = None
    objective_ids: list[EntityRef] | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        if value is None:
            return value
        stripped = value.strip()
        if not stripped:
            raise ValueError("title must not be empty")
        return stripped

    @field_validator("block_kind")
    @classmethod
    def validate_block_kind(cls, value: str | None) -> str | None:
        from app.constants.domains import ALLOWED_BLOCK_KINDS

        if value is None:
            return value
        if value not in ALLOWED_BLOCK_KINDS:
            raise ValueError(f"block_kind must be one of: {', '.join(sorted(ALLOWED_BLOCK_KINDS))}")
        return value

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return value
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("timezone must be a valid IANA name") from exc
        return value


class TaskDiffCreate(BaseModel):
    name: str = Field(..., max_length=255)
    planned_for: date
    due_at: datetime
    status: str = Field(default="active", max_length=32)
    is_recurring: bool = False
    rrule: str | None = Field(None, max_length=255)
    timezone: str | None = Field(None, max_length=64)
    recurrence_until: datetime | None = None
    estimated_duration_minutes: int | None = Field(None, gt=0, le=24 * 60)
    overdue_policy: str = Field(default="keep_overdue", max_length=32)
    energy_level: str | None = Field(None, max_length=16)
    domain_id: int
    event_id: EntityRef | None = None
    objective_id: EntityRef | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("name must not be empty")
        return stripped

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        if value not in frozenset({"active", "completed", "cancelled"}):
            raise ValueError("status must be one of: active, cancelled, completed")
        return value

    @field_validator("energy_level")
    @classmethod
    def validate_energy_level(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if value not in ENERGY_LEVELS:
            raise ValueError(f"energy_level must be one of: {', '.join(sorted(ENERGY_LEVELS))}")
        return value

    @field_validator("overdue_policy")
    @classmethod
    def validate_overdue_policy(cls, value: str) -> str:
        if value not in OVERDUE_POLICIES:
            raise ValueError(f"overdue_policy must be one of: {', '.join(sorted(OVERDUE_POLICIES))}")
        return value

    @model_validator(mode="after")
    def validate_recurrence(self) -> "TaskDiffCreate":
        if not self.is_recurring:
            return self
        if not self.rrule:
            raise ValueError("rrule is required when is_recurring is true")
        if not self.timezone:
            raise ValueError("timezone is required when is_recurring is true")
        if self.recurrence_until is None:
            raise ValueError("recurrence_until is required when is_recurring is true")
        validate_rrule_scope(self.rrule, self.timezone)
        return self


class TaskDiffUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(None, max_length=255)
    planned_for: date | None = None
    due_at: datetime | None = None
    status: str | None = Field(None, max_length=32)
    is_recurring: bool | None = None
    rrule: str | None = Field(None, max_length=255)
    timezone: str | None = Field(None, max_length=64)
    recurrence_until: datetime | None = None
    estimated_duration_minutes: int | None = Field(None, gt=0, le=24 * 60)
    overdue_policy: str | None = Field(None, max_length=32)
    energy_level: str | None = Field(None, max_length=16)
    domain_id: int | None = None
    event_id: EntityRef | None = None
    objective_id: EntityRef | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return value
        stripped = value.strip()
        if not stripped:
            raise ValueError("name must not be empty")
        return stripped

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if value not in frozenset({"active", "completed", "cancelled"}):
            raise ValueError("status must be one of: active, cancelled, completed")
        return value

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return value
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("timezone must be a valid IANA name") from exc
        return value

    @field_validator("overdue_policy")
    @classmethod
    def validate_overdue_policy(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if value not in OVERDUE_POLICIES:
            raise ValueError(f"overdue_policy must be one of: {', '.join(sorted(OVERDUE_POLICIES))}")
        return value

    @field_validator("energy_level")
    @classmethod
    def validate_energy_level(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if value not in ENERGY_LEVELS:
            raise ValueError(f"energy_level must be one of: {', '.join(sorted(ENERGY_LEVELS))}")
        return value


class ObjectiveCreateOp(BaseModel):
    entity: Literal["objective"] = "objective"
    op: Literal["CREATE"] = "CREATE"
    client_ref: str = Field(..., min_length=1, max_length=64)
    data: ObjectiveDiffCreate


class ObjectiveUpdateOp(BaseModel):
    entity: Literal["objective"] = "objective"
    op: Literal["UPDATE"] = "UPDATE"
    id: int
    data: ObjectiveDiffUpdate


class ObjectiveDeleteOp(BaseModel):
    entity: Literal["objective"] = "objective"
    op: Literal["DELETE"] = "DELETE"
    id: int


class EventCreateOp(BaseModel):
    entity: Literal["event"] = "event"
    op: Literal["CREATE"] = "CREATE"
    client_ref: str = Field(..., min_length=1, max_length=64)
    data: EventDiffCreate


class EventUpdateOp(BaseModel):
    entity: Literal["event"] = "event"
    op: Literal["UPDATE"] = "UPDATE"
    id: int
    data: EventDiffUpdate
    scope: RecurrenceScope = "series"
    occurrence_start_at: datetime | None = None


class EventDeleteOp(BaseModel):
    entity: Literal["event"] = "event"
    op: Literal["DELETE"] = "DELETE"
    id: int
    scope: RecurrenceScope = "series"
    occurrence_start_at: datetime | None = None


class TaskCreateOp(BaseModel):
    entity: Literal["task"] = "task"
    op: Literal["CREATE"] = "CREATE"
    client_ref: str = Field(..., min_length=1, max_length=64)
    data: TaskDiffCreate


class TaskUpdateOp(BaseModel):
    entity: Literal["task"] = "task"
    op: Literal["UPDATE"] = "UPDATE"
    id: int
    data: TaskDiffUpdate
    scope: RecurrenceScope = "series"
    occurrence_date: date | None = None


class TaskDeleteOp(BaseModel):
    entity: Literal["task"] = "task"
    op: Literal["DELETE"] = "DELETE"
    id: int
    scope: RecurrenceScope = "series"
    occurrence_date: date | None = None


DiffOp = (
    ObjectiveCreateOp
    | ObjectiveUpdateOp
    | ObjectiveDeleteOp
    | EventCreateOp
    | EventUpdateOp
    | EventDeleteOp
    | TaskCreateOp
    | TaskUpdateOp
    | TaskDeleteOp
)

_OP_BY_KEY: dict[tuple[str, str], type[BaseModel]] = {
    ("objective", "CREATE"): ObjectiveCreateOp,
    ("objective", "UPDATE"): ObjectiveUpdateOp,
    ("objective", "DELETE"): ObjectiveDeleteOp,
    ("event", "CREATE"): EventCreateOp,
    ("event", "UPDATE"): EventUpdateOp,
    ("event", "DELETE"): EventDeleteOp,
    ("task", "CREATE"): TaskCreateOp,
    ("task", "UPDATE"): TaskUpdateOp,
    ("task", "DELETE"): TaskDeleteOp,
}


def parse_diff_operation(raw: dict[str, Any] | DiffOp) -> DiffOp:
    if not isinstance(raw, dict):
        return raw
    entity = raw.get("entity")
    op = raw.get("op")
    model = _OP_BY_KEY.get((entity, op))
    if model is None:
        raise ValueError(f"Unknown diff operation entity={entity!r} op={op!r}")
    return model.model_validate(raw)  # type: ignore[return-value]


class ScheduleDiffBatch(BaseModel):
    operations: list[DiffOp] = Field(..., max_length=MAX_DIFF_OPERATIONS)

    @field_validator("operations", mode="before")
    @classmethod
    def coerce_operations(cls, value: list[Any]) -> list[Any]:
        if not isinstance(value, list):
            return value
        return [parse_diff_operation(item) if isinstance(item, dict) else item for item in value]


class DiffPreviewItem(BaseModel):
    item_index: int
    entity: DiffEntity
    op: DiffOperation
    client_ref: str | None = None
    valid: bool
    errors: list[str] = Field(default_factory=list)
    before: dict[str, Any] | None = None
    after: dict[str, Any] | None = None


class ScheduleCollisionWarning(BaseModel):
    operation_index: int
    existing_event_id: int
    existing_event_title: str
    overlap_start: datetime
    overlap_end: datetime


class ScheduleDiffPreview(BaseModel):
    valid: bool
    items: list[DiffPreviewItem]
    batch_errors: list[str] = Field(default_factory=list)
    collision_warnings: list[ScheduleCollisionWarning] = Field(default_factory=list)


class ScheduleDiffCommitResult(BaseModel):
    committed: bool
    client_ref_map: dict[str, int] = Field(default_factory=dict)
    errors: list[str] = Field(default_factory=list)