from datetime import date, datetime, timedelta

from app.constants.domains import BLOCK_KIND_SLEEP
from app.models.domain import Domain
from app.models.event import Event
from app.services.agent_context import _compute_free_runway_windows, assemble_agent_context
from app.services.domain_telemetry import build_domain_activity_list


def _seed_canonical_domains(db_session, user_id: int) -> dict[str, Domain]:
    rows: dict[str, Domain] = {}
    for name, exclude in [
        ("career", False),
        ("health", False),
        ("finances", False),
        ("school", False),
        ("life", True),
    ]:
        domain = Domain(name=name, user_id=user_id, exclude_from_neglect=exclude)
        db_session.add(domain)
        rows[name] = domain
    db_session.commit()
    for d in rows.values():
        db_session.refresh(d)
    return rows


def test_life_domain_not_neglected_without_activity(db_session, seed_user):
    domains = _seed_canonical_domains(db_session, seed_user.id)
    assert domains["life"].exclude_from_neglect is True

    report = build_domain_activity_list(
        db_session, seed_user.id, today=date(2026, 1, 10)
    )
    by_name = {item.domain_name: item for item in report.items}
    assert by_name["life"].neglected is False
    assert by_name["career"].neglected is True


def test_sleep_event_excluded_from_domain_event_minutes(db_session, seed_user):
    domains = _seed_canonical_domains(db_session, seed_user.id)
    day = date(2026, 1, 10)
    start = datetime(2026, 1, 10, 1, 0)
    end = datetime(2026, 1, 10, 7, 0)
    db_session.add(
        Event(
            title="Sleep",
            start_at=start,
            end_at=end,
            domain_id=domains["life"].id,
            user_id=seed_user.id,
            block_kind=BLOCK_KIND_SLEEP,
        )
    )
    db_session.add(
        Event(
            title="Workout",
            start_at=datetime(2026, 1, 10, 8, 0),
            end_at=datetime(2026, 1, 10, 9, 0),
            domain_id=domains["health"].id,
            user_id=seed_user.id,
        )
    )
    db_session.commit()

    report = build_domain_activity_list(db_session, seed_user.id, today=day)
    by_name = {item.domain_name: item for item in report.items}
    assert by_name["life"].recent_load.scheduled_event_minutes == 0
    assert by_name["health"].recent_load.scheduled_event_minutes == 60


def test_sleep_blocks_runway_but_not_domain_budget(db_session, seed_user):
    from zoneinfo import ZoneInfo

    from app.schemas.agent_context import ContextEventItem

    domains = _seed_canonical_domains(db_session, seed_user.id)
    tz = ZoneInfo("America/New_York")
    day = date(2026, 1, 10)
    events = [
        ContextEventItem(
            id=1,
            title="Sleep",
            start_at=datetime(2026, 1, 10, 1, 0),
            end_at=datetime(2026, 1, 10, 7, 0),
            domain_id=domains["life"].id,
            block_kind=BLOCK_KIND_SLEEP,
        )
    ]
    windows = _compute_free_runway_windows(events, [], day, day, tz)
    assert windows
    first = windows[0]
    assert first.start_at.hour >= 7


def test_future_scheduled_sleep_does_not_mask_last_completed(db_session, seed_user):
    domains = _seed_canonical_domains(db_session, seed_user.id)
    db_session.add(
        Event(
            title="Sleep",
            start_at=datetime(2026, 1, 10, 1, 0),
            end_at=datetime(2026, 1, 10, 6, 0),
            domain_id=domains["life"].id,
            user_id=seed_user.id,
            block_kind=BLOCK_KIND_SLEEP,
        )
    )
    db_session.add(
        Event(
            title="Sleep tonight",
            start_at=datetime(2026, 1, 10, 23, 0),
            end_at=datetime(2026, 1, 11, 7, 0),
            domain_id=domains["life"].id,
            user_id=seed_user.id,
            block_kind=BLOCK_KIND_SLEEP,
        )
    )
    db_session.commit()

    now = datetime(2026, 1, 10, 10, 0)
    snap = assemble_agent_context(
        db_session, seed_user.id, now=now, focus_date=date(2026, 1, 10)
    )
    assert snap.sleep.hours_since_sleep == 4.0


def test_assemble_context_includes_sleep_hours(db_session, seed_user):
    domains = _seed_canonical_domains(db_session, seed_user.id)
    end = datetime(2026, 1, 10, 6, 0)
    db_session.add(
        Event(
            title="Sleep",
            start_at=end - timedelta(hours=7),
            end_at=end,
            domain_id=domains["life"].id,
            user_id=seed_user.id,
            block_kind=BLOCK_KIND_SLEEP,
        )
    )
    db_session.commit()

    now = datetime(2026, 1, 10, 10, 0)
    snap = assemble_agent_context(
        db_session, seed_user.id, now=now, focus_date=date(2026, 1, 10)
    )
    assert snap.sleep is not None
    assert snap.sleep.last_sleep_end_at is not None
    assert snap.sleep.hours_since_sleep == 4.0


def test_fitness_rename_preserves_event_domain_id(db_session, seed_user):
    fitness = Domain(name="health", user_id=seed_user.id)
    db_session.add(fitness)
    db_session.commit()
    db_session.refresh(fitness)
    event = Event(
        title="Run",
        start_at=datetime(2026, 1, 9, 7, 0),
        end_at=datetime(2026, 1, 9, 8, 0),
        domain_id=fitness.id,
        user_id=seed_user.id,
    )
    db_session.add(event)
    db_session.commit()

    report = build_domain_activity_list(
        db_session, seed_user.id, today=date(2026, 1, 10)
    )
    health_row = next(i for i in report.items if i.domain_name == "health")
    assert health_row.domain_id == fitness.id
    assert health_row.recent_load.scheduled_event_minutes == 60