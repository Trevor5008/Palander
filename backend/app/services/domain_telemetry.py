from __future__ import annotations

from datetime import date, datetime, time, timedelta

from sqlalchemy.orm import Session

from app.constants.domains import (
    BLOCK_KIND_SLEEP,
    domain_excludes_neglect,
    event_counts_toward_domain_budget,
)
from app.constants.telemetry import DOMAIN_NEGLECT_DAYS, DOMAIN_RECENT_LOAD_DAYS
from app.models.domain import Domain
from app.models.event import Event
from app.models.task import Task
from app.schemas.domain_telemetry import (
    DomainActivityListRead,
    DomainActivityTelemetry,
    DomainRecentLoad,
)
from app.services.events_list import list_events_in_range


def _naive(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.replace(tzinfo=None)
    return dt


def _event_minutes_in_range(
    events: list,
    domain_id: int,
    range_start: datetime,
    range_end: datetime,
) -> int:
    total = 0.0
    for ev in events:
        if ev.domain_id != domain_id:
            continue
        if not event_counts_toward_domain_budget(ev):
            continue
        start = _naive(ev.start_at)
        end = _naive(ev.end_at)
        clip_start = max(start, range_start)
        clip_end = min(end, range_end)
        if clip_end > clip_start:
            total += (clip_end - clip_start).total_seconds() / 60.0
    return int(total)


def _last_completed_activity_at(
    db: Session,
    user_id: int,
    domain_id: int,
    now: datetime,
) -> datetime | None:
    latest: datetime | None = None
    now_naive = _naive(now)

    for task in (
        db.query(Task)
        .filter(
            Task.user_id == user_id,
            Task.domain_id == domain_id,
            Task.status == "completed",
            Task.completed_at.isnot(None),
        )
        .all()
    ):
        assert task.completed_at is not None
        touch = _naive(task.completed_at)
        if latest is None or touch > latest:
            latest = touch

    for ev in db.query(Event).filter(
        Event.user_id == user_id,
        Event.domain_id == domain_id,
        (Event.block_kind.is_(None)) | (Event.block_kind != BLOCK_KIND_SLEEP),
    ):
        end = _naive(ev.end_at)
        if end > now_naive:
            continue
        if latest is None or end > latest:
            latest = end

    return latest


def _days_since(last_at: datetime | None, today: date) -> int | None:
    if last_at is None:
        return None
    return max(0, (today - last_at.date()).days)


def _is_neglected(days_since: int | None) -> bool:
    if days_since is None:
        return True
    return days_since >= DOMAIN_NEGLECT_DAYS


def build_domain_activity_list(
    db: Session,
    user_id: int,
    *,
    today: date | None = None,
    now: datetime | None = None,
) -> DomainActivityListRead:
    if today is None:
        today = date.today()
    if now is None:
        now = datetime.combine(today, time.max)

    load_start_date = today - timedelta(days=DOMAIN_RECENT_LOAD_DAYS - 1)
    range_start = datetime(load_start_date.year, load_start_date.month, load_start_date.day)
    range_end = datetime(today.year, today.month, today.day, 23, 59, 59, 999999)
    events = list_events_in_range(db, user_id, range_start, range_end)

    domains = db.query(Domain).filter(Domain.user_id == user_id).order_by(Domain.name).all()
    items: list[DomainActivityTelemetry] = []

    for domain in domains:
        last_at = _last_completed_activity_at(db, user_id, domain.id, now)
        days_since = _days_since(last_at, today)

        completed_tasks = (
            db.query(Task)
            .filter(
                Task.user_id == user_id,
                Task.domain_id == domain.id,
                Task.status == "completed",
                Task.completed_at.isnot(None),
                Task.completed_at >= range_start,
                Task.completed_at <= range_end,
            )
            .all()
        )
        recent_load = DomainRecentLoad(
            tasks_completed=len(completed_tasks),
            completed_task_minutes=sum(t.estimated_duration_minutes or 0 for t in completed_tasks),
            scheduled_event_minutes=_event_minutes_in_range(
                events, domain.id, range_start, range_end
            ),
        )

        neglected = False if domain_excludes_neglect(domain) else _is_neglected(days_since)
        items.append(
            DomainActivityTelemetry(
                domain_id=domain.id,
                domain_name=domain.name,
                days_since_last_completed_activity=days_since,
                recent_load=recent_load,
                neglected=neglected,
            )
        )

    return DomainActivityListRead(items=items)