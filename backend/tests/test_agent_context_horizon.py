"""Dynamic Pal schedule horizon (issue #74)."""

from datetime import date, datetime, timezone

from app.models.event import Event
from app.models.task import Task
from app.services import agent_context as agent_context_module
from app.services.agent_context import assemble_agent_context


def test_past_focus_date_includes_events_and_workspace_buckets(
    db_session, seed_user, seed_domain
):
    focus = date(2026, 12, 25)
    db_session.add(
        Event(
            title="Christmas run",
            start_at=datetime(2026, 12, 25, 9, 0),
            end_at=datetime(2026, 12, 25, 10, 0),
            domain_id=seed_domain.id,
            user_id=seed_user.id,
        )
    )
    db_session.add(
        Task(
            name="Holiday reading",
            planned_for=focus,
            due_at=datetime(2026, 12, 25, 14, 0),
            status="active",
            domain_id=seed_domain.id,
            user_id=seed_user.id,
        )
    )
    db_session.commit()

    now = datetime(2026, 12, 29, 1, 0, 0, tzinfo=timezone.utc)
    snap = assemble_agent_context(
        db_session, seed_user.id, now=now, focus_date=focus
    )

    assert snap.calendar_today == date(2026, 12, 28)
    assert snap.focus_date == focus
    assert snap.horizon_start == date(2026, 12, 18)
    assert snap.horizon_end == date(2027, 1, 7)
    titles = {e.title for e in snap.events}
    assert "Christmas run" in titles
    buckets = {t.name: t.workspace_bucket for t in snap.tasks}
    assert buckets.get("Holiday reading") == "today"


def test_lookback_includes_previous_day_event(db_session, seed_user, seed_domain):
    focus = date(2026, 12, 25)
    db_session.add(
        Event(
            title="Christmas Eve block",
            start_at=datetime(2026, 12, 24, 20, 0),
            end_at=datetime(2026, 12, 24, 21, 0),
            domain_id=seed_domain.id,
            user_id=seed_user.id,
        )
    )
    db_session.commit()

    now = datetime(2026, 12, 29, 12, 0, 0, tzinfo=timezone.utc)
    snap = assemble_agent_context(
        db_session, seed_user.id, now=now, focus_date=focus
    )
    assert any(e.title == "Christmas Eve block" for e in snap.events)


def test_distant_forward_focus_includes_far_event(db_session, seed_user, seed_domain):
    focus = date(2026, 5, 15)
    db_session.add(
        Event(
            title="Semester final review",
            start_at=datetime(2026, 5, 15, 10, 0),
            end_at=datetime(2026, 5, 15, 12, 0),
            domain_id=seed_domain.id,
            user_id=seed_user.id,
        )
    )
    db_session.commit()

    now = datetime(2026, 3, 1, 12, 0, 0, tzinfo=timezone.utc)
    snap = assemble_agent_context(
        db_session, seed_user.id, now=now, focus_date=focus
    )

    assert snap.calendar_today == date(2026, 3, 1)
    assert snap.focus_date == focus
    assert any(e.title == "Semester final review" for e in snap.events)
    assert snap.horizon_end == date(2026, 5, 28)


def test_truncation_keeps_focus_day_events(
    db_session, seed_user, seed_domain, monkeypatch
):
    monkeypatch.setattr(agent_context_module, "MAX_EVENTS", 2)
    focus = date(2026, 6, 10)
    for day in (8, 9, 10):
        db_session.add(
            Event(
                title=f"Event day {day}",
                start_at=datetime(2026, 6, day, 9, 0),
                end_at=datetime(2026, 6, day, 10, 0),
                domain_id=seed_domain.id,
                user_id=seed_user.id,
            )
        )
    db_session.commit()

    snap = assemble_agent_context(
        db_session,
        seed_user.id,
        now=datetime(2026, 6, 10, 12, 0, tzinfo=timezone.utc),
        focus_date=focus,
    )
    assert snap.limits.events_truncated is True
    titles = {e.title for e in snap.events}
    assert "Event day 10" in titles
    assert len(snap.events) == 2


def test_commit_diff_allows_event_beyond_default_forward_from_today(
    client, seed_domain, auth_headers
):
    batch = {
        "operations": [
            {
                "entity": "event",
                "op": "CREATE",
                "client_ref": "far",
                "data": {
                    "title": "Far future lecture",
                    "start_at": "2026-08-01T09:00:00",
                    "end_at": "2026-08-01T10:00:00",
                    "is_recurring": False,
                    "domain_id": seed_domain.id,
                    "objective_ids": [],
                },
            },
        ]
    }
    response = client.post("/agent/commit-diff", json=batch, headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["committed"] is True


def test_agent_context_endpoint_accepts_focus_date_query(
    client, seed_domain, auth_headers, db_session, seed_user
):
    focus = date(2026, 12, 25)
    db_session.add(
        Event(
            title="Focused day meetup",
            start_at=datetime(2026, 12, 25, 11, 0),
            end_at=datetime(2026, 12, 25, 12, 0),
            domain_id=seed_domain.id,
            user_id=seed_user.id,
        )
    )
    db_session.commit()

    response = client.get(
        "/agent/context",
        params={"focus_date": "2026-12-25"},
        headers=auth_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["focus_date"] == "2026-12-25"
    assert any(e["title"] == "Focused day meetup" for e in body["events"])