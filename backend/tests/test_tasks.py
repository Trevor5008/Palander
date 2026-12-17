def task_payload(domain_id: int | None = None, **overrides):
    payload = {
        "name": "Review notes",
        "planned_for": "2026-08-18",
        "due_at": "2026-08-18T14:00:00",
        "status": "active",
        "is_recurring": False,
        "rrule": None,
        "domain_id": domain_id,
        "event_id": None,
        "objective_id": None,
    }
    payload.update(overrides)
    return payload


def test_create_task(client, seed_user, seed_domain, auth_headers):
    response = client.post(
        "/tasks",
        json=task_payload(seed_domain.id),
        headers=auth_headers,
    )

    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "Review notes"
    assert data["domain_id"] == seed_domain.id
    assert data["user_id"] == seed_user.id
    assert data["planned_for"] == "2026-08-18"


def test_create_task_requires_domain(client, seed_user, auth_headers):
    response = client.post(
        "/tasks",
        json=task_payload(None),
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_list_tasks_in_date_range(client, seed_user, seed_domain, auth_headers):
    client.post("/tasks", json=task_payload(seed_domain.id), headers=auth_headers)

    response = client.get(
        "/tasks",
        params={
            "start": "2026-08-18T00:00:00",
            "end": "2026-08-18T23:59:59",
        },
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert len(response.json()) == 1


def test_get_task(client, seed_user, seed_domain, auth_headers):
    created = client.post(
        "/tasks",
        json=task_payload(seed_domain.id),
        headers=auth_headers,
    ).json()

    response = client.get(f"/tasks/{created['id']}", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()["id"] == created["id"]


def test_update_task_complete(client, seed_user, seed_domain, auth_headers):
    created = client.post(
        "/tasks",
        json=task_payload(seed_domain.id),
        headers=auth_headers,
    ).json()

    response = client.patch(
        f"/tasks/{created['id']}",
        json={"status": "completed"},
        headers=auth_headers,
    )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "completed"
    assert data["completed_at"] is not None


def test_create_task_accepts_energy_level(client, seed_user, seed_domain, auth_headers):
    response = client.post(
        "/tasks",
        json=task_payload(seed_domain.id, energy_level="medium"),
        headers=auth_headers,
    )
    assert response.status_code == 201
    assert response.json()["energy_level"] == "medium"


def test_create_task_rejects_invalid_energy_level(client, seed_user, seed_domain, auth_headers):
    response = client.post(
        "/tasks",
        json=task_payload(seed_domain.id, energy_level="turbo"),
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_create_task_rejects_non_positive_duration(client, seed_user, seed_domain, auth_headers):
    response = client.post(
        "/tasks",
        json=task_payload(seed_domain.id, estimated_duration_minutes=0),
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_update_task_domain_rejects_mismatched_objective(
    client, seed_user, seed_domain, auth_headers
):
    other_domain = client.post(
        "/domains",
        json={"name": "school"},
        headers=auth_headers,
    ).json()
    career_objective = client.post(
        "/objectives",
        json={"title": "Career goal", "domain_id": seed_domain.id},
        headers=auth_headers,
    ).json()
    task = client.post(
        "/tasks",
        json=task_payload(seed_domain.id, objective_id=career_objective["id"]),
        headers=auth_headers,
    ).json()

    response = client.patch(
        f"/tasks/{task['id']}",
        json={"domain_id": other_domain["id"]},
        headers=auth_headers,
    )
    assert response.status_code == 400


def test_task_objective_must_match_domain(client, seed_user, seed_domain, auth_headers):
    other_domain = client.post(
        "/domains",
        json={"name": "school"},
        headers=auth_headers,
    ).json()
    objective = client.post(
        "/objectives",
        json={"title": "Goal", "domain_id": other_domain["id"]},
        headers=auth_headers,
    ).json()

    response = client.post(
        "/tasks",
        json=task_payload(seed_domain.id, objective_id=objective["id"]),
        headers=auth_headers,
    )
    assert response.status_code == 400


def test_get_task_wrong_user_returns_404(
    client, seed_user, seed_domain, auth_headers, other_auth_headers
):
    created = client.post(
        "/tasks",
        json=task_payload(seed_domain.id),
        headers=auth_headers,
    ).json()

    response = client.get(f"/tasks/{created['id']}", headers=other_auth_headers)

    assert response.status_code == 404


def test_delete_task(client, seed_user, seed_domain, auth_headers):
    created = client.post(
        "/tasks",
        json=task_payload(seed_domain.id),
        headers=auth_headers,
    ).json()

    delete_response = client.delete(f"/tasks/{created['id']}", headers=auth_headers)
    assert delete_response.status_code == 204

    get_response = client.get(f"/tasks/{created['id']}", headers=auth_headers)
    assert get_response.status_code == 404


def test_create_task_rejects_empty_name(client, seed_user, seed_domain, auth_headers):
    response = client.post(
        "/tasks",
        json=task_payload(seed_domain.id, name="   "),
        headers=auth_headers,
    )

    assert response.status_code == 422


def test_task_linked_to_event(client, seed_user, seed_domain, auth_headers):
    event = client.post(
        "/events",
        json={
            "title": "Study block",
            "start_at": "2026-08-18T09:00:00",
            "end_at": "2026-08-18T10:00:00",
            "is_recurring": False,
            "rrule": None,
            "domain_id": seed_domain.id,
            "objective_ids": [],
        },
        headers=auth_headers,
    ).json()

    response = client.post(
        "/tasks",
        json=task_payload(seed_domain.id, event_id=event["id"]),
        headers=auth_headers,
    )

    assert response.status_code == 201
    assert response.json()["event_id"] == event["id"]
