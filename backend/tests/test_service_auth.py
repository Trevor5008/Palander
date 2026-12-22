from datetime import datetime, timedelta, timezone

import pytest

from app.auth import create_access_token


def test_service_api_key_auth(client, seed_user, seed_domain, monkeypatch):
    monkeypatch.setattr("app.config.settings.palander_service_token", "hermes-test-key")
    monkeypatch.setattr("app.config.settings.palander_service_user_id", seed_user.id)

    bad = client.get("/agent/context", headers={"X-API-Key": "wrong"})
    assert bad.status_code == 401

    ok = client.get("/agent/context", headers={"X-API-Key": "hermes-test-key"})
    assert ok.status_code == 200
    body = ok.json()
    assert "assembled_at" in body
    assert "free_runway_windows" in body


def test_jwt_still_works_without_service_key(client, seed_user, auth_headers):
    response = client.get("/agent/context", headers=auth_headers)
    assert response.status_code == 200


def test_service_token_maps_to_tasks_list(client, seed_user, monkeypatch):
    monkeypatch.setattr("app.config.settings.palander_service_token", "hermes-test-key")
    monkeypatch.setattr("app.config.settings.palander_service_user_id", seed_user.id)

    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    end = start + timedelta(days=7)
    response = client.get(
        "/tasks",
        params={"start": start.isoformat(), "end": end.isoformat()},
        headers={"X-API-Key": "hermes-test-key"},
    )
    assert response.status_code == 200
    assert isinstance(response.json(), list)