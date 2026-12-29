"""Complete matching task instances when an event is logged or created."""

from __future__ import annotations

import re
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.config import settings
from app.models.event import Event
from app.models.task import Task
from app.schemas.schedule_diff import EventCreateOp, ScheduleDiffBatch, TaskUpdateOp
from app.schemas.task import TaskUpdate
from app.services.task_recurrence_edit import patch_task_with_scope
from app.services.tasks_list import tasks_for_daily_workspace

_LABEL_RE = re.compile(r"[^a-z0-9]+")


def normalize_label(value: str) -> str:
    return _LABEL_RE.sub("", value.casefold())


def titles_match(event_title: str, task_name: str) -> bool:
    return normalize_label(event_title) == normalize_label(task_name)


def event_local_date(event: Event) -> date:
    return local_date_from_start(event.start_at, event.timezone)


def local_date_from_start(start_at: datetime, timezone_name: str | None) -> date:
    tz_name = timezone_name or settings.agent_context_timezone
    tz = ZoneInfo(tz_name)
    if start_at.tzinfo is None:
        return start_at.date()
    return start_at.astimezone(tz).date()


def _task_matches_event(
    *,
    task_read_domain_id: int,
    task_name: str,
    series_event_id: int | None,
    event: Event,
) -> bool:
    if series_event_id == event.id:
        return True
    if task_read_domain_id != event.domain_id:
        return False
    return titles_match(event.title, task_name)


def _complete_task_read(
    db: Session,
    series: Task,
    event: Event,
    *,
    occurrence_date: date | None,
) -> None:
    body = TaskUpdate(status="completed")
    if series.is_recurring:
        if occurrence_date is None:
            return
        patch_task_with_scope(
            db,
            series,
            body,
            scope="occurrence",
            occurrence_date=occurrence_date,
        )
    else:
        patch_task_with_scope(
            db,
            series,
            body,
            scope="series",
            occurrence_date=None,
        )
    series.event_id = event.id


def complete_tasks_for_event(db: Session, user_id: int, event: Event) -> int:
    """Auto-complete when exactly one active task instance matches. Returns count completed (0 or 1)."""
    note_date = event_local_date(event)
    today_reads, overdue_reads, _ = tasks_for_daily_workspace(db, user_id, note_date)
    candidates: list[tuple[Task, date | None]] = []
    for read in (*today_reads, *overdue_reads):
        if read.status != "active":
            continue
        series = db.query(Task).filter(Task.id == read.id, Task.user_id == user_id).first()
        if series is None:
            continue
        if not _task_matches_event(
            task_read_domain_id=read.domain_id,
            task_name=read.name,
            series_event_id=series.event_id,
            event=event,
        ):
            continue
        occ_date = read.occurrence_date if series.is_recurring else None
        candidates.append((series, occ_date))

    if len(candidates) != 1:
        return 0

    series, occurrence_date = candidates[0]
    _complete_task_read(db, series, event, occurrence_date=occurrence_date)
    return 1


def active_occurrence_date_for_series(
    db: Session, user_id: int, task: Task, note_date: date
) -> date | None:
    if not task.is_recurring:
        return None
    today_reads, overdue_reads, _ = tasks_for_daily_workspace(db, user_id, note_date)
    for read in (*today_reads, *overdue_reads):
        if read.id != task.id or read.status != "active":
            continue
        if read.occurrence_date is not None:
            return read.occurrence_date
    return None


def normalize_recurring_task_completion_ops(
    db: Session, user_id: int, batch: ScheduleDiffBatch
) -> None:
    """Infer occurrence scope for recurring task completions missing occurrence_date."""
    event_creates: list[EventCreateOp] = [
        op for op in batch.operations if isinstance(op, EventCreateOp)
    ]

    for op in batch.operations:
        if not isinstance(op, TaskUpdateOp):
            continue
        if op.data.status != "completed":
            continue
        if op.scope == "occurrence" and op.occurrence_date is not None:
            continue

        task = (
            db.query(Task).filter(Task.id == op.id, Task.user_id == user_id).first()
        )
        if task is None or not task.is_recurring:
            continue

        occurrence_date: date | None = op.occurrence_date
        if occurrence_date is None:
            for ev_op in event_creates:
                if ev_op.data.domain_id != task.domain_id:
                    continue
                if not titles_match(ev_op.data.title, task.name):
                    continue
                occurrence_date = local_date_from_start(
                    ev_op.data.start_at, ev_op.data.timezone
                )
                break

        if occurrence_date is None:
            occurrence_date = active_occurrence_date_for_series(
                db,
                user_id,
                task,
                date.today(),
            )

        if occurrence_date is not None:
            op.scope = "occurrence"
            op.occurrence_date = occurrence_date