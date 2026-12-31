from app.config import settings


def _register_payload(**overrides):
    base = {
        "username": "newbie",
        "email": "newbie@example.com",
        "password": "password12",
    }
    base.update(overrides)
    return base


def test_registration_info_disabled_by_default(client):
    response = client.get("/auth/registration")
    assert response.status_code == 200
    assert response.json()["mode"] == "disabled"


def test_register_forbidden_when_disabled(client):
    response = client.post("/auth/register", json=_register_payload())
    assert response.status_code == 403


def test_register_open_signup_provisions_domains(client, monkeypatch):
    monkeypatch.setattr("app.config.settings.allow_signup", True)

    reg = client.post("/auth/register", json=_register_payload(username="alice", email="alice@ex.com"))
    assert reg.status_code == 200
    assert reg.json()["authenticated"] is True
    assert settings.auth_cookie_name in reg.cookies

    me = client.get("/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == "alice"

    domains = client.get("/domains")
    assert domains.status_code == 200
    names = {row["name"] for row in domains.json()}
    assert names == {"career", "finances", "health", "life", "school"}
    life = next(d for d in domains.json() if d["name"] == "life")
    assert life["exclude_from_neglect"] is True


def test_register_invite_token_path(client, monkeypatch):
    monkeypatch.setattr("app.config.settings.allow_signup", False)
    monkeypatch.setattr("app.config.settings.signup_invite_token", "secret-invite")

    info = client.get("/auth/registration")
    assert info.json()["mode"] == "invite"

    bad = client.post("/auth/register", json=_register_payload(invite_token="wrong"))
    assert bad.status_code == 403

    ok = client.post(
        "/auth/register",
        json=_register_payload(
            username="invited",
            email="invited@ex.com",
            invite_token="secret-invite",
        ),
    )
    assert ok.status_code == 200
    assert client.get("/auth/me").json()["username"] == "invited"


def test_register_duplicate_username(client, seed_user, monkeypatch):
    monkeypatch.setattr("app.config.settings.allow_signup", True)
    response = client.post(
        "/auth/register",
        json=_register_payload(username="dev", email="other@example.com"),
    )
    assert response.status_code == 409


def test_register_duplicate_email(client, monkeypatch):
    monkeypatch.setattr("app.config.settings.allow_signup", True)
    email = "dup@example.com"
    first = client.post(
        "/auth/register",
        json=_register_payload(username="firstuser", email=email),
    )
    assert first.status_code == 200
    response = client.post(
        "/auth/register",
        json=_register_payload(username="seconduser", email=email),
    )
    assert response.status_code == 409