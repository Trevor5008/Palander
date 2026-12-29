import json
from datetime import date, datetime, timezone
from unittest.mock import AsyncMock, patch

from app.models.energy_log import EnergyLog
from app.schemas.agent_chat import AgentChatRequest, ChatTurn
from app.schemas.schedule_diff import ScheduleDiffBatch
from app.services.agent_context import assemble_agent_context


def test_assemble_context_shape(db_session, seed_user, seed_domain):
    db_session.add(
        EnergyLog(user_id=seed_user.id, tier="high", tags=["focus"], logged_at=datetime.now(timezone.utc))
    )
    db_session.commit()

    fixed = datetime(2026, 10, 15, 12, 0, 0, tzinfo=timezone.utc)
    snap = assemble_agent_context(db_session, seed_user.id, now=fixed)

    assert snap.timezone == "America/New_York"
    assert snap.domains[0].name == "career"
    assert snap.latest_energy is not None
    assert snap.latest_energy.tier == "high"
    assert isinstance(snap.free_runway_windows, list)
    assert len(snap.domain_activity) == 1


def test_assemble_context_deterministic(db_session, seed_user, seed_domain):
    fixed = datetime(2026, 10, 15, 8, 0, 0, tzinfo=timezone.utc)
    a = assemble_agent_context(db_session, seed_user.id, now=fixed)
    b = assemble_agent_context(db_session, seed_user.id, now=fixed)
    assert a.model_dump(mode="json") == b.model_dump(mode="json")


def test_chat_passes_focus_date_to_context(client, seed_domain, auth_headers, db_session):
    captured: dict = {}

    async def fake_propose(snapshot, history, message, *, client=None):
        captured["focus_date"] = snapshot.focus_date
        captured["calendar_today"] = snapshot.calendar_today
        return "ok", None, []

    with patch("app.services.agent_chat.propose_schedule_changes", new=AsyncMock(side_effect=fake_propose)):
        with patch("app.routers.agent.get_gemini_chat_client", return_value=object()):
            with patch("app.config.settings.gemini_api_key", "test-key"):
                response = client.post(
                    "/agent/chat",
                    json={
                        "message": "What is on this day?",
                        "history": [],
                        "focus_date": "2026-12-25",
                    },
                    headers=auth_headers,
                )

    assert response.status_code == 200
    assert captured["focus_date"] == date(2026, 12, 25)


def test_chat_mock_gemini(client, seed_domain, auth_headers, db_session):
    batch = ScheduleDiffBatch.model_validate(
        {
            "operations": [
                {
                    "entity": "objective",
                    "op": "CREATE",
                    "client_ref": "obj1",
                    "data": {
                        "title": "New goal",
                        "domain_id": seed_domain.id,
                        "status": "active",
                    },
                }
            ]
        }
    )

    async def fake_propose(snapshot, history, message, *, client=None):
        return "Here is a draft.", batch, []

    with patch("app.services.agent_chat.propose_schedule_changes", new=AsyncMock(side_effect=fake_propose)):
        with patch("app.routers.agent.get_gemini_chat_client", return_value=object()):
            with patch("app.config.settings.gemini_api_key", "test-key"):
                response = client.post(
                    "/agent/chat",
                    json={"message": "Add an objective", "history": []},
                    headers=auth_headers,
                )

    assert response.status_code == 200
    body = response.json()
    assert "draft" in body["reply"].lower()
    assert body["preview"]["valid"] is True
    assert len(body["proposed_batch"]["operations"]) == 1


def test_chat_invalid_operations(client, seed_domain, auth_headers):
    async def fake_propose(snapshot, history, message, *, client=None):
        return "Oops.", None, ["invalid operations"]

    with patch("app.services.agent_chat.propose_schedule_changes", new=AsyncMock(side_effect=fake_propose)):
        with patch("app.routers.agent.get_gemini_chat_client", return_value=object()):
            with patch("app.config.settings.gemini_api_key", "test-key"):
                response = client.post(
                    "/agent/chat",
                    json={"message": "break", "history": []},
                    headers=auth_headers,
                )

    assert response.status_code == 200
    body = response.json()
    assert body["proposed_batch"] is None
    assert body["preview"] is None
    assert body["llm_parse_errors"]


def test_chat_no_db_writes(client, seed_domain, auth_headers, db_session):
    from app.models.objective import Objective
    from sqlalchemy import func

    before = db_session.query(func.count(Objective.id)).scalar()

    batch = ScheduleDiffBatch.model_validate(
        {
            "operations": [
                {
                    "entity": "objective",
                    "op": "CREATE",
                    "client_ref": "x",
                    "data": {"title": "X", "domain_id": seed_domain.id, "status": "active"},
                }
            ]
        }
    )

    async def fake_propose(snapshot, history, message, *, client=None):
        return "ok", batch, []

    with patch("app.services.agent_chat.propose_schedule_changes", new=AsyncMock(side_effect=fake_propose)):
        with patch("app.routers.agent.get_gemini_chat_client", return_value=object()):
            with patch("app.config.settings.gemini_api_key", "test-key"):
                client.post(
                    "/agent/chat",
                    json={"message": "add", "history": []},
                    headers=auth_headers,
                )

    after = db_session.query(func.count(Objective.id)).scalar()
    assert after == before


def test_chat_503_without_key(client, auth_headers):
    with patch("app.config.settings.gemini_api_key", None):
        response = client.post(
            "/agent/chat",
            json={"message": "hi", "history": []},
            headers=auth_headers,
        )
    assert response.status_code == 503


def test_gemini_client_parses_valid_batch():
    from app.agent_chat.gemini import GeminiAgentChatClient
    from app.schemas.agent_context import AgentContextSnapshot, ContextLimitsInfo

    snap = AgentContextSnapshot(
        assembled_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
        calendar_today=datetime(2026, 1, 1).date(),
        focus_date=datetime(2026, 1, 1).date(),
        horizon_start=datetime(2026, 1, 1).date(),
        horizon_end=datetime(2026, 1, 14).date(),
        timezone="America/New_York",
        domains=[],
        objectives=[],
        events=[],
        tasks=[],
        free_runway_windows=[],
        domain_activity=[],
        limits=ContextLimitsInfo(
            objectives_cap=40,
            events_cap=80,
            tasks_cap=80,
            windows_cap=25,
        ),
    )

    payload = {
        "reply": "Done.",
        "operations": [
            {
                "entity": "objective",
                "op": "CREATE",
                "client_ref": "a",
                "data": {"title": "T", "domain_id": 1, "status": "active"},
            }
        ],
    }

    mock_response = type("R", (), {"text": json.dumps(payload)})()

    client = GeminiAgentChatClient.__new__(GeminiAgentChatClient)
    client._model = "test"

    class FakeAio:
        class models:
            generate_content = AsyncMock(return_value=mock_response)

    client._client = type("C", (), {"aio": FakeAio()})()

    import asyncio

    reply, batch, errors = asyncio.run(
        client.propose(snap, [ChatTurn(role="user", content="hi")], "add goal")
    )
    assert reply == "Done."
    assert batch is not None
    assert not errors


def test_chat_502_on_gemini_timeout(client, auth_headers):
    with patch(
        "app.services.agent_chat.propose_schedule_changes",
        new=AsyncMock(side_effect=TimeoutError()),
    ):
        with patch("app.routers.agent.get_gemini_chat_client", return_value=object()):
            with patch("app.config.settings.gemini_api_key", "test-key"):
                response = client.post(
                    "/agent/chat",
                    json={"message": "hi", "history": []},
                    headers=auth_headers,
                )
    assert response.status_code == 502
    assert "TimeoutError" in response.json()["detail"]


def test_chat_502_on_gemini_connection_error(client, auth_headers):
    with patch(
        "app.services.agent_chat.propose_schedule_changes",
        new=AsyncMock(side_effect=ConnectionError("refused")),
    ):
        with patch("app.routers.agent.get_gemini_chat_client", return_value=object()):
            with patch("app.config.settings.gemini_api_key", "test-key"):
                response = client.post(
                    "/agent/chat",
                    json={"message": "hi", "history": []},
                    headers=auth_headers,
                )
    assert response.status_code == 502
    assert "ConnectionError" in response.json()["detail"]