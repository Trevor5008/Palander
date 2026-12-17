from datetime import date

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.event import Event
from app.models.objective import Objective
from app.models.task import Task


def _happy_batch(domain_id: int) -> dict:
    return {
        "operations": [
            {
                "entity": "objective",
                "op": "CREATE",
                "client_ref": "obj1",
                "data": {
                    "title": "Syllabus goal",
                    "domain_id": domain_id,
                    "status": "active",
                },
            },
            {
                "entity": "event",
                "op": "CREATE",
                "client_ref": "evt1",
                "data": {
                    "title": "Lecture block",
                    "start_at": "2026-09-01T09:00:00",
                    "end_at": "2026-09-01T10:00:00",
                    "is_recurring": False,
                    "domain_id": domain_id,
                    "objective_ids": ["obj1"],
                },
            },
            {
                "entity": "task",
                "op": "CREATE",
                "client_ref": "tsk1",
                "data": {
                    "name": "Reading",
                    "planned_for": "2026-09-01",
                    "due_at": "2026-09-01T12:00:00",
                    "domain_id": domain_id,
                    "objective_id": "obj1",
                    "event_id": "evt1",
                },
            },
        ]
    }


def test_preview_multi_entity_valid(client, seed_domain, auth_headers):
    response = client.post(
        "/agent/preview-diff",
        json=_happy_batch(seed_domain.id),
        headers=auth_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["valid"] is True
    assert len(body["items"]) == 3
    assert all(item["valid"] for item in body["items"])
    assert body["items"][2]["after"]["objective_id"] is not None


def test_commit_multi_entity_and_ref_map(client, seed_domain, auth_headers, db_session):
    response = client.post(
        "/agent/commit-diff",
        json=_happy_batch(seed_domain.id),
        headers=auth_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["committed"] is True
    assert set(body["client_ref_map"].keys()) == {"obj1", "evt1", "tsk1"}
    task_count = db_session.query(func.count(Task.id)).scalar()
    assert task_count == 1


def test_preview_per_item_error_does_not_block_other_items(client, seed_domain, auth_headers):
    other = client.post(
        "/domains",
        json={"name": "school"},
        headers=auth_headers,
    ).json()
    objective = client.post(
        "/objectives",
        json={"title": "School goal", "domain_id": other["id"]},
        headers=auth_headers,
    ).json()

    batch = _happy_batch(seed_domain.id)
    batch["operations"].append(
        {
            "entity": "task",
            "op": "CREATE",
            "client_ref": "bad",
            "data": {
                "name": "Mismatch",
                "planned_for": "2026-09-02",
                "due_at": "2026-09-02T12:00:00",
                "domain_id": seed_domain.id,
                "objective_id": objective["id"],
            },
        }
    )

    response = client.post(
        "/agent/preview-diff",
        json=batch,
        headers=auth_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["valid"] is False
    assert body["items"][0]["valid"] is True
    assert body["items"][-1]["valid"] is False


def test_commit_atomic_rollback(client, seed_domain, auth_headers, db_session):
    before = db_session.query(func.count(Task.id)).scalar()
    batch = _happy_batch(seed_domain.id)
    batch["operations"].append(
        {
            "entity": "task",
            "op": "CREATE",
            "client_ref": "bad",
            "data": {
                "name": "No domain",
                "planned_for": "2026-09-03",
                "due_at": "2026-09-03T12:00:00",
                "domain_id": 999_999,
            },
        }
    )

    response = client.post(
        "/agent/commit-diff",
        json=batch,
        headers=auth_headers,
    )
    assert response.status_code == 400
    after = db_session.query(func.count(Task.id)).scalar()
    assert after == before


def test_task_occurrence_scope_update(client, seed_domain, auth_headers):
    create = client.post(
        "/tasks",
        json={
            "name": "Daily drill",
            "planned_for": "2026-10-01",
            "due_at": "2026-10-01T08:00:00",
            "domain_id": seed_domain.id,
            "is_recurring": True,
            "rrule": "FREQ=DAILY;INTERVAL=1;UNTIL=20261231T235959Z",
            "timezone": "America/New_York",
            "recurrence_until": "2026-12-31T23:59:00",
        },
        headers=auth_headers,
    ).json()

    preview = client.post(
        "/agent/preview-diff",
        json={
            "operations": [
                {
                    "entity": "task",
                    "op": "UPDATE",
                    "id": create["id"],
                    "scope": "occurrence",
                    "occurrence_date": "2026-10-05",
                    "data": {"planned_for": "2026-10-06"},
                }
            ]
        },
        headers=auth_headers,
    )
    assert preview.status_code == 200
    assert preview.json()["valid"] is True

    missing = client.post(
        "/agent/preview-diff",
        json={
            "operations": [
                {
                    "entity": "task",
                    "op": "UPDATE",
                    "id": create["id"],
                    "scope": "occurrence",
                    "data": {"planned_for": "2026-10-06"},
                }
            ]
        },
        headers=auth_headers,
    )
    assert missing.status_code == 200
    assert missing.json()["items"][0]["valid"] is False


def test_preview_idor_hides_other_users_task(client, auth_headers, other_auth_headers):
    other_domain = client.post(
        "/domains",
        json={"name": "other-career"},
        headers=other_auth_headers,
    ).json()
    other_task = client.post(
        "/tasks",
        json={
            "name": "Secret",
            "planned_for": "2026-09-01",
            "due_at": "2026-09-01T09:00:00",
            "domain_id": other_domain["id"],
        },
        headers=other_auth_headers,
    ).json()

    response = client.post(
        "/agent/preview-diff",
        json={
            "operations": [
                {
                    "entity": "task",
                    "op": "UPDATE",
                    "id": other_task["id"],
                    "data": {"name": "Hijacked"},
                }
            ]
        },
        headers=auth_headers,
    )
    assert response.status_code == 200
    item = response.json()["items"][0]
    assert item["valid"] is False
    assert item["before"] is None
    assert item["after"] is None


def test_cross_domain_client_ref_rejected(client, seed_domain, auth_headers):
    school = client.post(
        "/domains",
        json={"name": "school"},
        headers=auth_headers,
    ).json()
    batch = {
        "operations": [
            {
                "entity": "objective",
                "op": "CREATE",
                "client_ref": "objSchool",
                "data": {
                    "title": "School goal",
                    "domain_id": school["id"],
                    "status": "active",
                },
            },
            {
                "entity": "event",
                "op": "CREATE",
                "client_ref": "evt1",
                "data": {
                    "title": "Wrong link",
                    "start_at": "2026-09-01T09:00:00",
                    "end_at": "2026-09-01T10:00:00",
                    "domain_id": seed_domain.id,
                    "objective_ids": ["objSchool"],
                },
            },
        ]
    }
    response = client.post(
        "/agent/preview-diff",
        json=batch,
        headers=auth_headers,
    )
    body = response.json()
    assert body["valid"] is False
    assert body["items"][1]["valid"] is False


def test_event_buffers_persist_on_commit(client, seed_domain, auth_headers, db_session):
    created = client.post(
        "/events",
        json={
            "title": "Block",
            "start_at": "2026-09-01T09:00:00",
            "end_at": "2026-09-01T10:00:00",
            "is_recurring": False,
            "domain_id": seed_domain.id,
            "objective_ids": [],
        },
        headers=auth_headers,
    ).json()

    commit = client.post(
        "/agent/commit-diff",
        json={
            "operations": [
                {
                    "entity": "event",
                    "op": "UPDATE",
                    "id": created["id"],
                    "data": {
                        "buffer_before_mins": 15,
                        "buffer_after_mins": 10,
                    },
                }
            ]
        },
        headers=auth_headers,
    )
    assert commit.status_code == 200
    row = db_session.get(Event, created["id"])
    assert row.buffer_before_mins == 15
    assert row.buffer_after_mins == 10


def test_commit_rollback_after_flush(monkeypatch, client, seed_domain, auth_headers, db_session):
    flush_calls = {"n": 0}
    real_flush = Session.flush

    def guarded_flush(self, *args, **kwargs):
        flush_calls["n"] += 1
        if flush_calls["n"] == 2:
            raise RuntimeError("simulated flush failure")
        return real_flush(self, *args, **kwargs)

    monkeypatch.setattr(Session, "flush", guarded_flush)

    before_obj = db_session.query(func.count(Objective.id)).scalar()
    before_evt = db_session.query(func.count(Event.id)).scalar()

    response = client.post(
        "/agent/commit-diff",
        json=_happy_batch(seed_domain.id),
        headers=auth_headers,
    )
    assert response.status_code == 400

    assert db_session.query(func.count(Objective.id)).scalar() == before_obj
    assert db_session.query(func.count(Event.id)).scalar() == before_evt
    assert db_session.query(func.count(Task.id)).scalar() == 0