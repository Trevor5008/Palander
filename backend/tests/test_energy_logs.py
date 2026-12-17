def test_post_energy_log_requires_auth(client):
    response = client.post("/energy-logs", json={"tier": "medium"})
    assert response.status_code == 401


def test_post_energy_log_invalid_tier(client, auth_headers):
    response = client.post(
        "/energy-logs",
        json={"tier": "turbo"},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_post_and_get_latest_energy_log(client, auth_headers):
    create = client.post(
        "/energy-logs",
        json={"tier": "low", "tags": ["tired"]},
        headers=auth_headers,
    )
    assert create.status_code == 201
    body = create.json()
    assert body["tier"] == "low"
    assert body["tags"] == ["tired"]
    assert "logged_at" in body

    latest = client.get("/energy-logs/latest", headers=auth_headers)
    assert latest.status_code == 200
    assert latest.json()["tier"] == "low"

    client.post("/energy-logs", json={"tier": "high"}, headers=auth_headers)
    latest2 = client.get("/energy-logs/latest", headers=auth_headers)
    assert latest2.json()["tier"] == "high"


def test_get_latest_energy_log_empty(client, auth_headers):
    response = client.get("/energy-logs/latest", headers=auth_headers)
    assert response.status_code == 404