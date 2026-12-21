from datetime import datetime, timezone

from app.models.domain import Domain
from app.models.event import Event
from app.schemas.schedule_diff import EventCreateOp, EventDiffCreate, ScheduleDiffBatch
from app.services.schedule_collisions import detect_schedule_collisions


def test_detect_schedule_collision(db_session, seed_user):
    domain = Domain(user_id=seed_user.id, name="School")
    db_session.add(domain)
    db_session.flush()

    existing = Event(
        user_id=seed_user.id,
        domain_id=domain.id,
        title="Existing class",
        start_at=datetime(2026, 1, 12, 10, 0, tzinfo=timezone.utc),
        end_at=datetime(2026, 1, 12, 11, 0, tzinfo=timezone.utc),
    )
    db_session.add(existing)
    db_session.commit()

    batch = ScheduleDiffBatch.model_validate(
        {
            "operations": [
                {
                    "entity": "event",
                    "op": "CREATE",
                    "client_ref": "ev-new",
                    "data": {
                        "title": "New class",
                        "start_at": "2026-01-12T10:30:00+00:00",
                        "end_at": "2026-01-12T11:30:00+00:00",
                        "domain_id": domain.id,
                    },
                }
            ]
        }
    )
    warnings = detect_schedule_collisions(db_session, seed_user.id, batch)
    assert len(warnings) == 1
    assert warnings[0].existing_event_id == existing.id
    assert isinstance(batch.operations[0], EventCreateOp)