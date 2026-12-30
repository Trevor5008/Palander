"""Tasks bundled inside a timed event container (`tasks.event_id`)."""

from __future__ import annotations

from datetime import date

from sqlalchemy.orm import Session

from app.models.event import Event
from app.models.task import Task
from app.schemas.task import TaskRead
from app.schemas.task_serializers import task_to_read
from app.services.tasks_list import expand_series_to_reads


def linked_tasks_for_event(
    db: Session,
    user_id: int,
    event: Event,
    *,
    note_date: date | None = None,
) -> list[TaskRead]:
    rows = (
        db.query(Task)
        .filter(Task.user_id == user_id, Task.event_id == event.id)
        .order_by(Task.name.asc(), Task.id.asc())
        .all()
    )
    anchor = note_date if note_date is not None else event.start_at.date()
    reads: list[TaskRead] = []
    for task in rows:
        if task.status == "cancelled":
            continue
        if not task.is_recurring:
            reads.append(task_to_read(task))
            continue
        reads.extend(
            expand_series_to_reads(
                db,
                task,
                anchor,
                anchor,
                workspace_date=anchor,
            )
        )
    return reads


def tasks_by_event_id(
    db: Session,
    user_id: int,
    event_ids: list[int],
) -> dict[int, list[Task]]:
    if not event_ids:
        return {}
    rows = (
        db.query(Task)
        .filter(Task.user_id == user_id, Task.event_id.in_(event_ids))
        .order_by(Task.name.asc(), Task.id.asc())
        .all()
    )
    by_id: dict[int, list[Task]] = {eid: [] for eid in event_ids}
    for row in rows:
        if row.event_id is None:
            continue
        by_id.setdefault(row.event_id, []).append(row)
    return by_id