from datetime import date, datetime, timedelta, timezone

from app.models.task import Task
from app.services.domain_telemetry import build_domain_activity_list


def _task(
    user_id: int,
    domain_id: int,
    *,
    status: str = "active",
    completed_at: datetime | None = None,
    estimated_duration_minutes: int | None = 30,
) -> Task:
    return Task(
        user_id=user_id,
        domain_id=domain_id,
        name="Work",
        planned_for=date(2026, 10, 15),
        due_at=datetime(2026, 10, 15, 14, 0, 0),
        status=status,
        completed_at=completed_at,
        estimated_duration_minutes=estimated_duration_minutes,
        is_recurring=False,
    )


def test_domain_activity_neglected_when_no_completion(db_session, seed_user, seed_domain):
    result = build_domain_activity_list(
        db_session,
        seed_user.id,
        today=date(2026, 10, 15),
        now=datetime(2026, 10, 15, 12, 0, 0),
    )
    assert len(result.items) == 1
    row = result.items[0]
    assert row.days_since_last_completed_activity is None
    assert row.neglected is True


def test_domain_activity_days_since_zero_on_recent_completion(db_session, seed_user, seed_domain):
    completed = datetime(2026, 10, 15, 9, 0, 0, tzinfo=timezone.utc)
    db_session.add(
        _task(seed_user.id, seed_domain.id, status="completed", completed_at=completed)
    )
    db_session.commit()

    row = build_domain_activity_list(
        db_session,
        seed_user.id,
        today=date(2026, 10, 15),
        now=datetime(2026, 10, 15, 12, 0, 0),
    ).items[0]
    assert row.days_since_last_completed_activity == 0
    assert row.neglected is False
    assert row.recent_load.tasks_completed == 1
    assert row.recent_load.completed_task_minutes == 30


def test_domain_activity_neglected_at_14_days(db_session, seed_user, seed_domain):
    completed = datetime(2026, 10, 1, 9, 0, 0, tzinfo=timezone.utc)
    db_session.add(
        _task(seed_user.id, seed_domain.id, status="completed", completed_at=completed)
    )
    db_session.commit()

    row = build_domain_activity_list(
        db_session,
        seed_user.id,
        today=date(2026, 10, 15),
        now=datetime(2026, 10, 15, 12, 0, 0),
    ).items[0]
    assert row.days_since_last_completed_activity == 14
    assert row.neglected is True


def test_domain_activity_not_neglected_at_13_days(db_session, seed_user, seed_domain):
    completed = datetime(2026, 10, 2, 9, 0, 0, tzinfo=timezone.utc)
    db_session.add(
        _task(seed_user.id, seed_domain.id, status="completed", completed_at=completed)
    )
    db_session.commit()

    row = build_domain_activity_list(
        db_session,
        seed_user.id,
        today=date(2026, 10, 15),
        now=datetime(2026, 10, 15, 12, 0, 0),
    ).items[0]
    assert row.days_since_last_completed_activity == 13
    assert row.neglected is False


def test_domains_activity_endpoint(client, seed_user, seed_domain, auth_headers):
    response = client.get("/domains/activity", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 1
    assert data["items"][0]["domain_id"] == seed_domain.id
    assert data["items"][0]["neglected"] is True