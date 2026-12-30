from datetime import date, datetime

from app.models.event import Event
from app.models.task import Task
from app.services.agent_context import _compute_free_runway_windows, assemble_agent_context
from app.services.daily_workspace import build_daily_workspace
from app.schemas.agent_context import ContextEventItem, ContextTaskItem


def test_daily_workspace_bundled_blocks_and_flat_today(db_session, seed_user, seed_domain):
    day = date(2026, 3, 12)
    event = Event(
        title="Evening block",
        start_at=datetime(2026, 3, 12, 18, 0),
        end_at=datetime(2026, 3, 12, 21, 0),
        domain_id=seed_domain.id,
        user_id=seed_user.id,
    )
    db_session.add(event)
    db_session.flush()
    bundled = Task(
        name="Laundry",
        planned_for=day,
        due_at=datetime(2026, 3, 12, 0, 0),
        status="active",
        domain_id=seed_domain.id,
        user_id=seed_user.id,
        event_id=event.id,
    )
    standalone = Task(
        name="Email",
        planned_for=day,
        due_at=datetime(2026, 3, 12, 10, 0),
        status="active",
        domain_id=seed_domain.id,
        user_id=seed_user.id,
    )
    db_session.add_all([bundled, standalone])
    db_session.commit()

    ws = build_daily_workspace(db_session, seed_user.id, day)
    assert len(ws.bundled_blocks) == 1
    assert ws.bundled_blocks[0].event_id == event.id
    assert {t.name for t in ws.bundled_blocks[0].tasks} == {"Laundry"}
    assert [t.name for t in ws.today] == ["Email"]
    career_row = next(r for r in ws.domain_coverage if r.domain_id == seed_domain.id)
    assert career_row.planned_task_count == 1


def test_assemble_context_linked_tasks_on_event(db_session, seed_user, seed_domain):
    day = date(2026, 3, 12)
    event = Event(
        title="Work block",
        start_at=datetime(2026, 3, 12, 9, 0),
        end_at=datetime(2026, 3, 12, 11, 0),
        domain_id=seed_domain.id,
        user_id=seed_user.id,
    )
    db_session.add(event)
    db_session.flush()
    db_session.add(
        Task(
            name="Deep work",
            planned_for=day,
            due_at=datetime(2026, 3, 12, 0, 0),
            status="active",
            domain_id=seed_domain.id,
            user_id=seed_user.id,
            event_id=event.id,
            estimated_duration_minutes=90,
        )
    )
    db_session.commit()

    snap = assemble_agent_context(
        db_session, seed_user.id, now=datetime(2026, 3, 12, 8, 0), focus_date=day
    )
    block = next(e for e in snap.events if e.title == "Work block")
    assert len(block.linked_tasks) == 1
    assert block.linked_tasks[0].name == "Deep work"
    task_row = next(t for t in snap.tasks if t.name == "Deep work")
    assert task_row.event_id == event.id


def test_runway_ignores_event_linked_task_estimates():
    from zoneinfo import ZoneInfo

    tz = ZoneInfo("America/New_York")
    day = date(2026, 3, 12)
    events = [
        ContextEventItem(
            id=1,
            title="Block",
            start_at=datetime(2026, 3, 12, 9, 0),
            end_at=datetime(2026, 3, 12, 12, 0),
            domain_id=1,
        )
    ]
    tasks = [
        ContextTaskItem(
            id=2,
            name="Inside",
            planned_for=day,
            due_at=datetime(2026, 3, 12, 11, 0),
            domain_id=1,
            estimated_duration_minutes=120,
            workspace_bucket="today",
            event_id=1,
        )
    ]
    windows_without_task = _compute_free_runway_windows(events, [], day, day, tz)
    windows_with_linked = _compute_free_runway_windows(events, tasks, day, day, tz)
    assert windows_without_task == windows_with_linked