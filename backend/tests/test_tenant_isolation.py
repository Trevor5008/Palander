from datetime import datetime, timedelta, timezone

from app.models.domain import Domain

from tests.test_tasks import task_payload


def test_other_user_cannot_read_event(
    client, seed_user, seed_domain, auth_headers, other_auth_headers
):
    created = client.post(
        "/events",
        json={
            "title": "Private",
            "start_at": "2026-06-01T09:00:00",
            "end_at": "2026-06-01T10:00:00",
            "domain_id": seed_domain.id,
            "objective_ids": [],
        },
        headers=auth_headers,
    ).json()

    response = client.get(f"/events/{created['id']}", headers=other_auth_headers)
    assert response.status_code == 404


def test_other_user_tasks_list_excludes_peer_rows(
    client, seed_user, seed_domain, auth_headers, other_auth_headers, db_session, other_user
):
    client.post(
        "/tasks",
        json=task_payload(
            seed_domain.id,
            name="User A task",
            planned_for="2026-06-01",
            due_at="2026-06-01T12:00:00",
        ),
        headers=auth_headers,
    )

    other_domain = Domain(name="career", user_id=other_user.id)
    db_session.add(other_domain)
    db_session.commit()
    db_session.refresh(other_domain)
    client.post(
        "/tasks",
        json=task_payload(
            other_domain.id,
            name="User B task",
            planned_for="2026-06-01",
            due_at="2026-06-01T14:00:00",
        ),
        headers=other_auth_headers,
    )

    start = datetime(2026, 6, 1, tzinfo=timezone.utc)
    end = start + timedelta(days=1)
    listed = client.get(
        "/tasks",
        params={"start": start.date().isoformat(), "end": end.date().isoformat()},
        headers=other_auth_headers,
    )
    assert listed.status_code == 200
    names = {row["name"] for row in listed.json()}
    assert "User A task" not in names
    assert "User B task" in names


def test_other_user_cannot_read_objective(
    client, seed_user, seed_domain, auth_headers, other_auth_headers
):
    created = client.post(
        "/objectives",
        json={"title": "Secret goal", "domain_id": seed_domain.id},
        headers=auth_headers,
    ).json()

    response = client.get(f"/objectives/{created['id']}", headers=other_auth_headers)
    assert response.status_code == 404


def test_agent_context_isolated_per_user(
    client, seed_user, seed_domain, auth_headers, other_auth_headers, db_session, other_user
):
    client.post(
        "/events",
        json={
            "title": "User A block",
            "start_at": "2026-06-15T10:00:00",
            "end_at": "2026-06-15T11:00:00",
            "domain_id": seed_domain.id,
            "objective_ids": [],
        },
        headers=auth_headers,
    )

    other_domain = Domain(name="school", user_id=other_user.id)
    db_session.add(other_domain)
    db_session.commit()
    db_session.refresh(other_domain)
    client.post(
        "/events",
        json={
            "title": "User B block",
            "start_at": "2026-06-15T14:00:00",
            "end_at": "2026-06-15T15:00:00",
            "domain_id": other_domain.id,
            "objective_ids": [],
        },
        headers=other_auth_headers,
    )

    snap = client.get(
        "/agent/context",
        params={"focus_date": "2026-06-15"},
        headers=other_auth_headers,
    )
    assert snap.status_code == 200
    body = snap.json()
    titles = {ev["title"] for ev in body["events"]}
    assert "User A block" not in titles
    assert "User B block" in titles
    domain_names = {d["name"] for d in body["domains"]}
    assert "school" in domain_names