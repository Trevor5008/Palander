from sqlalchemy import func

from app.models.objective import Objective
from app.models.user import User


def _objective_create_batch(domain_id: int, client_ref: str = "obj1") -> dict:
    return {
        "batch": {
            "operations": [
                {
                    "entity": "objective",
                    "op": "CREATE",
                    "client_ref": client_ref,
                    "data": {
                        "title": "Hermes staged",
                        "domain_id": domain_id,
                        "status": "active",
                    },
                }
            ]
        },
        "source_reply": "From Hermes",
        "source": "hermes",
    }


def test_post_get_patch_staged_batch(client, seed_user, seed_domain, auth_headers):
    create = client.post(
        "/agent/batches",
        json=_objective_create_batch(seed_domain.id),
        headers=auth_headers,
    )
    assert create.status_code == 201
    created = create.json()
    assert created["status"] == "staged"
    assert created["preview"]["valid"] is True
    batch_id = created["id"]

    listed = client.get("/agent/batches", headers=auth_headers)
    assert listed.status_code == 200
    ids = [item["id"] for item in listed.json()["items"]]
    assert batch_id in ids

    dismissed = client.patch(
        f"/agent/batches/{batch_id}",
        json={"status": "dismissed"},
        headers=auth_headers,
    )
    assert dismissed.status_code == 200
    assert dismissed.json()["status"] == "dismissed"

    after = client.get("/agent/batches", headers=auth_headers)
    assert batch_id not in [item["id"] for item in after.json()["items"]]


def test_staged_batch_does_not_write_objectives(
    client, seed_domain, auth_headers, db_session
):
    before = db_session.query(func.count(Objective.id)).scalar()
    response = client.post(
        "/agent/batches",
        json=_objective_create_batch(seed_domain.id),
        headers=auth_headers,
    )
    assert response.status_code == 201
    after = db_session.query(func.count(Objective.id)).scalar()
    assert after == before


def test_invalid_batch_stored_with_invalid_preview(client, seed_domain, auth_headers):
    body = {
        "batch": {
            "operations": [
                {
                    "entity": "objective",
                    "op": "CREATE",
                    "client_ref": "bad",
                    "data": {
                        "title": "Orphan goal",
                        "domain_id": 99999,
                        "status": "active",
                    },
                }
            ]
        },
    }
    response = client.post("/agent/batches", json=body, headers=auth_headers)
    assert response.status_code == 201
    payload = response.json()
    assert payload["preview"]["valid"] is False


def test_batches_scoped_to_user(client, seed_domain, auth_headers, db_session):
    other = User(
        username="other",
        email="other@local",
        password_hash="x",
    )
    db_session.add(other)
    db_session.commit()

    from app.auth import create_access_token

    other_headers = {"Authorization": f"Bearer {create_access_token(other.id)}"}

    create = client.post(
        "/agent/batches",
        json=_objective_create_batch(seed_domain.id, client_ref="mine"),
        headers=auth_headers,
    )
    batch_id = create.json()["id"]

    foreign = client.get(f"/agent/batches", headers=other_headers)
    assert batch_id not in [i["id"] for i in foreign.json()["items"]]

    not_found = client.patch(
        f"/agent/batches/{batch_id}",
        json={"status": "dismissed"},
        headers=other_headers,
    )
    assert not_found.status_code == 404


def test_service_key_can_stage(client, seed_user, seed_domain, monkeypatch):
    monkeypatch.setattr("app.config.settings.palander_service_token", "hermes-test-key")
    monkeypatch.setattr("app.config.settings.palander_service_user_id", seed_user.id)

    response = client.post(
        "/agent/batches",
        json=_objective_create_batch(seed_domain.id, client_ref="svc"),
        headers={"X-API-Key": "hermes-test-key"},
    )
    assert response.status_code == 201
    row_count = (
        client.get("/agent/batches", headers={"X-API-Key": "hermes-test-key"})
        .json()["items"]
    )
    assert len(row_count) >= 1