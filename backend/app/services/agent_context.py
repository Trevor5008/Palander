from __future__ import annotations

from datetime import date, datetime, timedelta, time
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.config import settings
from app.constants.domains import BLOCK_KIND_SLEEP, CANONICAL_DOMAIN_SLUGS
from app.models.domain import Domain
from app.models.energy_log import EnergyLog
from app.models.event import Event
from app.models.objective import Objective
from app.schemas.agent_context import (
    AgentContextSnapshot,
    BundledTaskSnapshot,
    ContextDomainItem,
    ContextEventItem,
    ContextLimitsInfo,
    ContextObjectiveItem,
    ContextTaskItem,
    DomainActivityItem,
    DomainRecentLoadSnapshot,
    LatestEnergySnapshot,
    RunwayWindowItem,
    SleepContextSnapshot,
    WorkspaceTaskBucket,
)
from app.services.event_linked_tasks import tasks_by_event_id
from app.schemas.task import TaskRead
from app.services.domain_telemetry import build_domain_activity_list
from app.services.events_list import list_events_in_range
from app.services.tasks_list import list_tasks_in_range, tasks_for_daily_workspace

MAX_OBJECTIVES = 40
MAX_EVENTS = 80
MAX_TASKS = 80
MAX_WINDOWS = 25
RUNWAY_DAY_START_HOUR = 7
RUNWAY_DAY_END_HOUR = 22
MIN_RUNWAY_MINS = 30

_BUCKET_SORT_ORDER: dict[WorkspaceTaskBucket, int] = {
    "overdue": 0,
    "today": 1,
    "upcoming": 2,
}


def _task_read_to_context_item(
    task: TaskRead, bucket: WorkspaceTaskBucket
) -> ContextTaskItem:
    return ContextTaskItem(
        id=task.id,
        name=task.name,
        planned_for=task.planned_for,
        due_at=task.due_at,
        domain_id=task.domain_id,
        objective_id=task.objective_id,
        estimated_duration_minutes=task.estimated_duration_minutes,
        energy_level=task.energy_level,
        workspace_bucket=bucket,
        is_recurring=task.is_recurring,
        occurrence_date=task.occurrence_date,
        event_id=task.event_id,
    )


def _merge_workspace_tasks(
    today_reads: list[TaskRead],
    overdue_reads: list[TaskRead],
    horizon_reads: list[TaskRead],
) -> list[ContextTaskItem]:
    """Merge daily today/overdue tasks with horizon tasks (same semantics as Daily workspace)."""
    today_keys = {(t.id, t.occurrence_date) for t in today_reads}
    overdue_keys = {(t.id, t.occurrence_date) for t in overdue_reads}

    def _task_key(task: TaskRead) -> tuple[int, date | None]:
        return (task.id, task.occurrence_date)

    by_key: dict[tuple[int, date | None], TaskRead] = {}
    for task in horizon_reads:
        by_key[_task_key(task)] = task
    for task in overdue_reads:
        by_key.setdefault(_task_key(task), task)
    for task in today_reads:
        by_key[_task_key(task)] = task

    items: list[ContextTaskItem] = []
    for key, task in by_key.items():
        if task.status != "active":
            continue
        if key in today_keys:
            bucket: WorkspaceTaskBucket = "today"
        elif key in overdue_keys:
            bucket = "overdue"
        else:
            bucket = "upcoming"
        items.append(_task_read_to_context_item(task, bucket))

    items.sort(
        key=lambda t: (
            _BUCKET_SORT_ORDER[t.workspace_bucket],
            t.planned_for,
            t.due_at,
            t.id,
        )
    )
    return items


def _is_timed_event(start_at: datetime, end_at: datetime) -> bool:
    if start_at.hour == 0 and start_at.minute == 0 and end_at.hour == 23 and end_at.minute >= 59:
        return False
    return True


def _to_local_naive(dt: datetime, tz: ZoneInfo) -> datetime:
    if dt.tzinfo is None:
        return dt
    return dt.astimezone(tz).replace(tzinfo=None)


def _compute_sleep_snapshot(db: Session, user_id: int, now: datetime, tz: ZoneInfo) -> SleepContextSnapshot:
    compare_now = _to_local_naive(now, tz)
    range_start = compare_now - timedelta(days=30)
    expanded = list_events_in_range(db, user_id, range_start, compare_now)

    last_end_local: datetime | None = None
    last_end_at: datetime | None = None
    for ev in expanded:
        if ev.block_kind != BLOCK_KIND_SLEEP:
            continue
        end_local = _to_local_naive(ev.end_at, tz)
        if end_local > compare_now:
            continue
        if last_end_local is None or end_local > last_end_local:
            last_end_local = end_local
            last_end_at = ev.end_at

    if last_end_local is None or last_end_at is None:
        return SleepContextSnapshot()
    hours = (compare_now - last_end_local).total_seconds() / 3600.0
    return SleepContextSnapshot(last_sleep_end_at=last_end_at, hours_since_sleep=round(hours, 2))


def _merge_intervals(intervals: list[tuple[datetime, datetime]]) -> list[tuple[datetime, datetime]]:
    if not intervals:
        return []
    sorted_iv = sorted(intervals, key=lambda x: x[0])
    merged: list[tuple[datetime, datetime]] = [sorted_iv[0]]
    for start, end in sorted_iv[1:]:
        last_start, last_end = merged[-1]
        if start <= last_end:
            merged[-1] = (last_start, max(last_end, end))
        else:
            merged.append((start, end))
    return merged


def _compute_free_runway_windows(
    events: list[ContextEventItem],
    tasks: list[ContextTaskItem],
    horizon_start: date,
    horizon_end: date,
    tz: ZoneInfo,
) -> list[RunwayWindowItem]:
    windows: list[RunwayWindowItem] = []
    day = horizon_start
    while day <= horizon_end:
        day_start = datetime.combine(day, time(RUNWAY_DAY_START_HOUR, 0))
        day_end = datetime.combine(day, time(RUNWAY_DAY_END_HOUR, 0))

        busy: list[tuple[datetime, datetime]] = []
        for ev in events:
            if not _is_timed_event(ev.start_at, ev.end_at):
                continue
            start = _to_local_naive(ev.start_at, tz) - timedelta(minutes=ev.buffer_before_mins)
            end = _to_local_naive(ev.end_at, tz) + timedelta(minutes=ev.buffer_after_mins)
            if end <= day_start or start >= day_end:
                continue
            busy.append((max(start, day_start), min(end, day_end)))

        for task in tasks:
            if task.event_id is not None:
                continue
            if task.estimated_duration_minutes is None or task.estimated_duration_minutes <= 0:
                continue
            due_local = _to_local_naive(task.due_at, tz)
            if due_local.date() != day:
                continue
            end = due_local
            start = end - timedelta(minutes=task.estimated_duration_minutes)
            if end <= day_start or start >= day_end:
                continue
            busy.append((max(start, day_start), min(end, day_end)))

        busy = _merge_intervals(busy)
        cursor = day_start
        for b_start, b_end in busy:
            if b_start > cursor:
                gap_mins = int((b_start - cursor).total_seconds() // 60)
                if gap_mins >= MIN_RUNWAY_MINS:
                    windows.append(
                        RunwayWindowItem(
                            start_at=cursor,
                            end_at=b_start,
                            duration_mins=gap_mins,
                        )
                    )
            cursor = max(cursor, b_end)
        if day_end > cursor:
            gap_mins = int((day_end - cursor).total_seconds() // 60)
            if gap_mins >= MIN_RUNWAY_MINS:
                windows.append(
                    RunwayWindowItem(
                        start_at=cursor,
                        end_at=day_end,
                        duration_mins=gap_mins,
                    )
                )
        day += timedelta(days=1)

    windows.sort(key=lambda w: (w.start_at, w.duration_mins))
    return windows


def _event_local_date(start_at: datetime, tz: ZoneInfo) -> date:
    return _to_local_naive(start_at, tz).date()


def _days_from_focus(item_date: date, focus_date: date) -> int:
    return abs((item_date - focus_date).days)


def _prioritize_events(
    items: list[ContextEventItem], focus_date: date, tz: ZoneInfo, cap: int
) -> tuple[list[ContextEventItem], bool]:
    if len(items) <= cap:
        return items, False
    items.sort(
        key=lambda e: (
            _days_from_focus(_event_local_date(e.start_at, tz), focus_date),
            e.start_at,
            e.id,
        )
    )
    return items[:cap], True


def _prioritize_tasks(items: list[ContextTaskItem], focus_date: date, cap: int) -> tuple[list[ContextTaskItem], bool]:
    if len(items) <= cap:
        return items, False
    items.sort(
        key=lambda t: (
            _days_from_focus(t.planned_for, focus_date),
            _BUCKET_SORT_ORDER[t.workspace_bucket],
            t.due_at,
            t.id,
        )
    )
    return items[:cap], True


def assemble_agent_context(
    db: Session,
    user_id: int,
    *,
    now: datetime | None = None,
    focus_date: date | None = None,
) -> AgentContextSnapshot:
    tz_name = settings.agent_context_timezone
    tz = ZoneInfo(tz_name)
    if now is None:
        now = datetime.now(tz)
    assembled_at = now.astimezone(tz) if now.tzinfo else now.replace(tzinfo=tz)
    calendar_today = assembled_at.date()
    anchor = focus_date if focus_date is not None else calendar_today
    lookback = max(0, settings.agent_context_lookback_days)
    forward_days = max(1, settings.agent_context_horizon_days)
    horizon_start = anchor - timedelta(days=lookback)
    horizon_end = anchor + timedelta(days=forward_days - 1)

    range_start = datetime.combine(horizon_start, time.min)
    range_end = datetime.combine(horizon_end, time(23, 59, 59))

    domains = (
        db.query(Domain)
        .filter(Domain.user_id == user_id, Domain.name.in_(CANONICAL_DOMAIN_SLUGS))
        .order_by(Domain.name)
        .all()
    )
    domain_items = [ContextDomainItem(id=d.id, name=d.name) for d in domains]

    objectives_rows = (
        db.query(Objective)
        .filter(
            Objective.user_id == user_id,
            Objective.status.in_(("active", "paused")),
        )
        .order_by(Objective.title, Objective.id)
        .all()
    )
    objectives_truncated = len(objectives_rows) > MAX_OBJECTIVES
    objectives_rows = objectives_rows[:MAX_OBJECTIVES]
    objective_items = [
        ContextObjectiveItem(
            id=o.id,
            title=o.title,
            status=o.status,
            domain_id=o.domain_id,
            target_date=o.target_date,
            target_hours=o.target_hours,
        )
        for o in objectives_rows
    ]

    event_reads = list_events_in_range(db, user_id, range_start, range_end)
    event_ids = {e.id for e in event_reads}
    buffer_by_id: dict[int, Event] = {}
    if event_ids:
        for row in db.query(Event).filter(Event.id.in_(event_ids)):
            buffer_by_id[row.id] = row

    linked_by_event = tasks_by_event_id(db, user_id, list(event_ids))

    def _linked_snapshots(event_id: int) -> list[BundledTaskSnapshot]:
        return [
            BundledTaskSnapshot(
                id=row.id,
                name=row.name,
                status=row.status,
                objective_id=row.objective_id,
                estimated_duration_minutes=row.estimated_duration_minutes,
            )
            for row in linked_by_event.get(event_id, [])
            if row.status != "cancelled"
        ]

    event_items_all: list[ContextEventItem] = []
    for ev in event_reads:
        if not _is_timed_event(ev.start_at, ev.end_at):
            continue
        meta = buffer_by_id.get(ev.id)
        event_items_all.append(
            ContextEventItem(
                id=ev.id,
                title=ev.title,
                start_at=ev.start_at,
                end_at=ev.end_at,
                domain_id=ev.domain_id,
                block_kind=meta.block_kind if meta else ev.block_kind,
                buffer_before_mins=meta.buffer_before_mins if meta else 0,
                buffer_after_mins=meta.buffer_after_mins if meta else 0,
                objective_ids=list(ev.objective_ids),
                occurrence_start_at=ev.occurrence_start_at,
                linked_tasks=_linked_snapshots(ev.id),
            )
        )
    event_items, events_truncated = _prioritize_events(
        event_items_all, anchor, tz, MAX_EVENTS
    )

    horizon_task_reads = list_tasks_in_range(db, user_id, horizon_start, horizon_end)
    today_reads, overdue_reads, _ = tasks_for_daily_workspace(db, user_id, anchor)
    merged_tasks = _merge_workspace_tasks(today_reads, overdue_reads, horizon_task_reads)
    task_items, tasks_truncated = _prioritize_tasks(merged_tasks, anchor, MAX_TASKS)

    energy_row = (
        db.query(EnergyLog)
        .filter(EnergyLog.user_id == user_id)
        .order_by(EnergyLog.logged_at.desc(), EnergyLog.id.desc())
        .first()
    )
    latest_energy: LatestEnergySnapshot | None = None
    if energy_row is not None:
        latest_energy = LatestEnergySnapshot(
            tier=energy_row.tier,
            logged_at=energy_row.logged_at,
            tags=list(energy_row.tags or []),
        )

    runway_all = _compute_free_runway_windows(
        event_items, task_items, horizon_start, horizon_end, tz
    )
    windows_truncated = len(runway_all) > MAX_WINDOWS
    runway = runway_all[:MAX_WINDOWS]

    telemetry = build_domain_activity_list(db, user_id, today=calendar_today, now=now)
    domain_activity = [
        DomainActivityItem(
            domain_id=item.domain_id,
            domain_name=item.domain_name,
            days_since_last_activity=item.days_since_last_completed_activity,
            recent_load=DomainRecentLoadSnapshot(
                tasks_completed=item.recent_load.tasks_completed,
                completed_task_minutes=item.recent_load.completed_task_minutes,
                scheduled_event_minutes=item.recent_load.scheduled_event_minutes,
            ),
            neglected=item.neglected,
        )
        for item in telemetry.items
    ]

    return AgentContextSnapshot(
        assembled_at=assembled_at,
        calendar_today=calendar_today,
        focus_date=anchor,
        horizon_start=horizon_start,
        horizon_end=horizon_end,
        timezone=tz_name,
        domains=domain_items,
        objectives=objective_items,
        events=event_items,
        tasks=task_items,
        latest_energy=latest_energy,
        sleep=_compute_sleep_snapshot(db, user_id, now, tz),
        free_runway_windows=runway,
        domain_activity=domain_activity,
        limits=ContextLimitsInfo(
            objectives_cap=MAX_OBJECTIVES,
            events_cap=MAX_EVENTS,
            tasks_cap=MAX_TASKS,
            windows_cap=MAX_WINDOWS,
            objectives_truncated=objectives_truncated,
            events_truncated=events_truncated,
            tasks_truncated=tasks_truncated,
            windows_truncated=windows_truncated,
        ),
    )