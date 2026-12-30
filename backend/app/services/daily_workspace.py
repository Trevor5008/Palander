from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session

from app.constants.domains import domain_excludes_neglect, event_counts_toward_domain_budget
from app.models.domain import Domain
from app.models.objective import Objective
from app.schemas.daily_workspace import (
    BundledBlockItem,
    DailyWorkspaceRead,
    DomainCoverageItem,
    ObjectiveActivityItem,
)
from app.schemas.event import EventRead
from app.services.events_list import list_events_in_range
from app.services.tasks_list import tasks_for_daily_workspace


def _day_bounds(note_date: date) -> tuple[datetime, datetime]:
    start = datetime(note_date.year, note_date.month, note_date.day)
    end = start + timedelta(days=1) - timedelta(microseconds=1)
    return start, end


def _event_minutes_for_occurrence(
    start: datetime,
    end: datetime,
    day_start: datetime,
    day_end: datetime,
) -> int:
    if start.tzinfo is not None:
        start = start.replace(tzinfo=None)
    if end.tzinfo is not None:
        end = end.replace(tzinfo=None)
    clip_start = max(start, day_start)
    clip_end = min(end, day_end)
    if clip_end <= clip_start:
        return 0
    return int((clip_end - clip_start).total_seconds() / 60.0)


def _is_timed_event(start_at: datetime, end_at: datetime) -> bool:
    if start_at.hour == 0 and start_at.minute == 0 and end_at.hour == 23 and end_at.minute >= 59:
        return False
    return True


def _standalone_tasks(tasks: list) -> list:
    return [t for t in tasks if t.event_id is None]


def _build_bundled_blocks(
    events: list[EventRead],
    *,
    today_tasks: list,
    overdue_tasks: list,
    completed_tasks: list,
    note_date: date,
) -> list[BundledBlockItem]:
    by_event: dict[int, list] = {}
    for task in (*today_tasks, *overdue_tasks, *completed_tasks):
        if task.event_id is None:
            continue
        if task.planned_for != note_date:
            continue
        by_event.setdefault(task.event_id, []).append(task)

    blocks: list[BundledBlockItem] = []
    for ev in events:
        if not _is_timed_event(ev.start_at, ev.end_at):
            continue
        tasks = by_event.get(ev.id)
        if not tasks:
            continue
        tasks.sort(key=lambda t: (t.status != "active", t.name, t.id))
        blocks.append(
            BundledBlockItem(
                event_id=ev.id,
                title=ev.title,
                start_at=ev.start_at,
                end_at=ev.end_at,
                domain_id=ev.domain_id,
                tasks=tasks,
            )
        )
    blocks.sort(key=lambda b: b.start_at)
    return blocks


def build_daily_workspace(db: Session, user_id: int, note_date: date) -> DailyWorkspaceRead:
    day_start, day_end = _day_bounds(note_date)
    today_tasks, overdue_tasks, completed_tasks = tasks_for_daily_workspace(db, user_id, note_date)
    events = list_events_in_range(db, user_id, day_start, day_end)
    bundled_blocks = _build_bundled_blocks(
        events,
        today_tasks=today_tasks,
        overdue_tasks=overdue_tasks,
        completed_tasks=completed_tasks,
        note_date=note_date,
    )
    flat_today = _standalone_tasks(today_tasks)
    flat_overdue = _standalone_tasks(overdue_tasks)

    domains = db.query(Domain).filter(Domain.user_id == user_id).order_by(Domain.name).all()
    domain_coverage: list[DomainCoverageItem] = []
    for domain in domains:
        event_minutes = 0
        for ev in events:
            if ev.domain_id != domain.id:
                continue
            if not event_counts_toward_domain_budget(ev):
                continue
            event_minutes += _event_minutes_for_occurrence(
                ev.start_at, ev.end_at, day_start, day_end
            )
        domain_today = [t for t in flat_today if t.domain_id == domain.id]
        task_count = len(domain_today)
        task_minutes = sum(t.estimated_duration_minutes or 0 for t in domain_today)
        domain_coverage.append(
            DomainCoverageItem(
                domain_id=domain.id,
                domain_name=domain.name,
                scheduled_event_minutes=event_minutes,
                planned_task_count=task_count,
                planned_task_minutes=task_minutes,
            )
        )

    domain_by_id = {d.id: d for d in domains}
    objectives = (
        db.query(Objective)
        .filter(Objective.user_id == user_id, Objective.status.in_(("active", "paused")))
        .all()
    )
    objective_activity: list[ObjectiveActivityItem] = []
    for objective in objectives:
        objective_domain = domain_by_id.get(objective.domain_id)
        if objective_domain is not None and domain_excludes_neglect(objective_domain):
            continue
        planned_count = sum(
            1
            for t in (*today_tasks, *completed_tasks)
            if t.objective_id == objective.id
        )
        completed_count = sum(1 for t in completed_tasks if t.objective_id == objective.id)
        event_count = 0
        event_minutes = 0
        for ev in events:
            if objective.id not in ev.objective_ids:
                continue
            if not event_counts_toward_domain_budget(ev):
                continue
            event_count += 1
            event_minutes += _event_minutes_for_occurrence(
                ev.start_at, ev.end_at, day_start, day_end
            )
        if planned_count == 0 and completed_count == 0 and event_count == 0:
            continue
        objective_activity.append(
            ObjectiveActivityItem(
                objective_id=objective.id,
                objective_title=objective.title,
                domain_id=objective.domain_id,
                planned_task_count=planned_count,
                completed_task_count=completed_count,
                scheduled_event_count=event_count,
                scheduled_event_minutes=event_minutes,
            )
        )

    return DailyWorkspaceRead(
        date=note_date,
        today=flat_today,
        overdue=flat_overdue,
        completed=completed_tasks,
        bundled_blocks=bundled_blocks,
        domain_coverage=domain_coverage,
        objective_activity=objective_activity,
    )
