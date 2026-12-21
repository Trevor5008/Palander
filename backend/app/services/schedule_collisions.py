from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.event import Event
from app.schemas.schedule_diff import (
    EventCreateOp,
    EventDiffCreate,
    EventDiffUpdate,
    EventUpdateOp,
    ScheduleCollisionWarning,
    ScheduleDiffBatch,
)


def _normalize_dt(value: datetime) -> datetime:
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def _intervals_overlap(a_start: datetime, a_end: datetime, b_start: datetime, b_end: datetime) -> bool:
    a_start = _normalize_dt(a_start)
    a_end = _normalize_dt(a_end)
    b_start = _normalize_dt(b_start)
    b_end = _normalize_dt(b_end)
    return a_start < b_end and b_start < a_end


def _timed_range(start_at: datetime, end_at: datetime) -> bool:
    if start_at.hour == 0 and start_at.minute == 0 and end_at.hour == 23 and end_at.minute >= 59:
        return False
    return True


def _event_interval_from_create(data: EventDiffCreate) -> tuple[datetime, datetime] | None:
    if not _timed_range(data.start_at, data.end_at):
        return None
    return data.start_at, data.end_at


def _merge_event_update(existing: Event, data: EventDiffUpdate) -> tuple[datetime, datetime] | None:
    start_at = data.start_at if data.start_at is not None else existing.start_at
    end_at = data.end_at if data.end_at is not None else existing.end_at
    if not _timed_range(start_at, end_at):
        return None
    return start_at, end_at


def _planned_event_intervals(
    db: Session,
    user_id: int,
    batch: ScheduleDiffBatch,
) -> list[tuple[int, datetime, datetime]]:
    """Intervals for proposed event CREATE/UPDATE operations (operation_index, start, end)."""
    planned: list[tuple[int, datetime, datetime]] = []

    for index, op in enumerate(batch.operations):
        if isinstance(op, EventCreateOp):
            interval = _event_interval_from_create(op.data)
            if interval:
                planned.append((index, interval[0], interval[1]))
        elif isinstance(op, EventUpdateOp):
            event = db.query(Event).filter(Event.id == op.id, Event.user_id == user_id).first()
            if event and op.data:
                interval = _merge_event_update(event, op.data)
                if interval:
                    planned.append((index, interval[0], interval[1]))
    return planned


def detect_schedule_collisions(
    db: Session,
    user_id: int,
    batch: ScheduleDiffBatch,
) -> list[ScheduleCollisionWarning]:
    warnings: list[ScheduleCollisionWarning] = []
    planned = _planned_event_intervals(db, user_id, batch)
    if not planned:
        return warnings

    existing_events = db.query(Event).filter(Event.user_id == user_id).all()
    busy: list[tuple[int, str, datetime, datetime]] = []
    for ev in existing_events:
        if _timed_range(ev.start_at, ev.end_at):
            busy.append((ev.id, ev.title, ev.start_at, ev.end_at))

    for op_index, p_start, p_end in planned:
        for event_id, title, e_start, e_end in busy:
            if _intervals_overlap(p_start, p_end, e_start, e_end):
                p0, p1 = _normalize_dt(p_start), _normalize_dt(p_end)
                e0, e1 = _normalize_dt(e_start), _normalize_dt(e_end)
                overlap_start = max(p0, e0)
                overlap_end = min(p1, e1)
                warnings.append(
                    ScheduleCollisionWarning(
                        operation_index=op_index,
                        existing_event_id=event_id,
                        existing_event_title=title,
                        overlap_start=overlap_start,
                        overlap_end=overlap_end,
                    )
                )
    return warnings