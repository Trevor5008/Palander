"""Event creation completes matching recurring task instances (issue #77)."""

from datetime import datetime

from app.recurrence.rrule_build import build_weekly_rrule
from tests.test_tasks_recurring import recurring_task_payload


def workout_task(domain_id: int, **overrides):
    until = datetime(2026, 9, 30, 23, 59, 0)
    rrule = build_weekly_rrule(["MO"], until, "America/New_York")
    payload = recurring_task_payload(
        domain_id,
        name="Workout",
        planned_for="2026-08-17",
        due_at="2026-08-17T07:00:00",
        rrule=rrule,
        **overrides,
    )
    return payload


def _completed_names(workspace_body: dict, note_date: str) -> list[str]:
    if workspace_body.get("date") != note_date:
        pass
    return [t["name"] for t in workspace_body.get("completed", [])]


def test_post_event_completes_matching_recurring_task(client, seed_domain, auth_headers):
    created = client.post(
        "/tasks",
        json=workout_task(seed_domain.id),
        headers=auth_headers,
    ).json()
    assert created["is_recurring"] is True

    event = client.post(
        "/events",
        json={
            "title": "Workout",
            "start_at": "2026-08-17T08:00:00",
            "end_at": "2026-08-17T09:00:00",
            "is_recurring": False,
            "rrule": None,
            "domain_id": seed_domain.id,
            "objective_ids": [],
        },
        headers=auth_headers,
    )
    assert event.status_code == 201

    ws = client.get(
        "/daily-workspace",
        params={"date": "2026-08-17"},
        headers=auth_headers,
    )
    assert ws.status_code == 200
    body = ws.json()
    assert "Workout" in _completed_names(body, "2026-08-17")
    today_names = [t["name"] for t in body["today"]]
    assert "Workout" not in today_names


def test_commit_event_create_only_fulfills_recurring_task(client, seed_domain, auth_headers):
    created = client.post(
        "/tasks",
        json=workout_task(seed_domain.id),
        headers=auth_headers,
    ).json()

    batch = {
        "operations": [
            {
                "entity": "event",
                "op": "CREATE",
                "client_ref": "ev-workout",
                "data": {
                    "title": "Workout",
                    "start_at": "2026-08-17T18:00:00",
                    "end_at": "2026-08-17T19:00:00",
                    "is_recurring": False,
                    "domain_id": seed_domain.id,
                    "objective_ids": [],
                },
            },
        ]
    }
    commit = client.post("/agent/commit-diff", json=batch, headers=auth_headers)
    assert commit.status_code == 200
    assert commit.json()["committed"] is True

    ws = client.get(
        "/daily-workspace",
        params={"date": "2026-08-17"},
        headers=auth_headers,
    ).json()
    assert "Workout" in _completed_names(ws, "2026-08-17")
    assert created["id"]


def test_commit_pal_batch_normalizes_recurring_task_update(
    client, seed_domain, auth_headers
):
    created = client.post(
        "/tasks",
        json=workout_task(seed_domain.id),
        headers=auth_headers,
    ).json()
    task_id = created["id"]

    batch = {
        "operations": [
            {
                "entity": "event",
                "op": "CREATE",
                "client_ref": "ev1",
                "data": {
                    "title": "Workout",
                    "start_at": "2026-08-17T07:30:00",
                    "end_at": "2026-08-17T08:30:00",
                    "is_recurring": False,
                    "domain_id": seed_domain.id,
                    "objective_ids": [],
                },
            },
            {
                "entity": "task",
                "op": "UPDATE",
                "id": task_id,
                "data": {"status": "completed"},
            },
        ]
    }
    commit = client.post("/agent/commit-diff", json=batch, headers=auth_headers)
    assert commit.status_code == 200
    assert commit.json()["committed"] is True

    ws = client.get(
        "/daily-workspace",
        params={"date": "2026-08-17"},
        headers=auth_headers,
    ).json()
    assert "Workout" in _completed_names(ws, "2026-08-17")


def test_post_event_skips_ambiguous_duplicate_titles(client, seed_domain, auth_headers):
    for _ in range(2):
        client.post(
            "/tasks",
            json=workout_task(seed_domain.id),
            headers=auth_headers,
        )

    client.post(
        "/events",
        json={
            "title": "Workout",
            "start_at": "2026-08-17T08:00:00",
            "end_at": "2026-08-17T09:00:00",
            "is_recurring": False,
            "rrule": None,
            "domain_id": seed_domain.id,
            "objective_ids": [],
        },
        headers=auth_headers,
    )

    ws = client.get(
        "/daily-workspace",
        params={"date": "2026-08-17"},
        headers=auth_headers,
    ).json()
    today_workouts = [t for t in ws["today"] if t["name"] == "Workout"]
    assert len(today_workouts) >= 2
    assert not any(t["name"] == "Workout" for t in ws["completed"])