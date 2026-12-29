from datetime import date, datetime, timezone

from app.models.task import Task
from app.services.agent_context import assemble_agent_context


def test_context_tasks_include_today_overdue_upcoming_buckets(
    db_session, seed_user, seed_domain
):
    note = date(2026, 10, 15)

    overdue = Task(
        name="Overdue DSA practice",
        planned_for=date(2026, 10, 14),
        due_at=datetime(2026, 10, 14, 9, 0),
        status="active",
        domain_id=seed_domain.id,
        user_id=seed_user.id,
    )
    today_task = Task(
        name="Today reading",
        planned_for=note,
        due_at=datetime(2026, 10, 15, 14, 0),
        status="active",
        domain_id=seed_domain.id,
        user_id=seed_user.id,
    )
    upcoming = Task(
        name="Tomorrow gym",
        planned_for=date(2026, 10, 16),
        due_at=datetime(2026, 10, 16, 7, 0),
        status="active",
        domain_id=seed_domain.id,
        user_id=seed_user.id,
    )
    db_session.add_all([overdue, today_task, upcoming])
    db_session.commit()

    fixed = datetime(2026, 10, 15, 12, 0, 0, tzinfo=timezone.utc)
    snap = assemble_agent_context(db_session, seed_user.id, now=fixed)

    assert snap.calendar_today == note
    assert snap.focus_date == note
    buckets = {t.name: t.workspace_bucket for t in snap.tasks}
    assert buckets["Overdue DSA practice"] == "overdue"
    assert buckets["Today reading"] == "today"
    assert buckets["Tomorrow gym"] == "upcoming"
    assert snap.tasks[0].workspace_bucket in ("overdue", "today")