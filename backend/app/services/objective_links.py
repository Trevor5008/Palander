from sqlalchemy.orm import Session

from app.models.event import Event
from app.models.objective import Objective


def set_event_objectives(db: Session, event: Event, objective_ids: list[int]) -> None:
    if not objective_ids:
        event.objectives = []
        return
    rows = (
        db.query(Objective)
        .filter(Objective.id.in_(objective_ids), Objective.user_id == event.user_id)
        .all()
    )
    event.objectives = rows


def objective_ids_for_event(event: Event) -> list[int]:
    return sorted(obj.id for obj in event.objectives)