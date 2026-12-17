from sqlalchemy.orm import Session

from app.models.energy_log import EnergyLog
from app.schemas.energy_log import EnergyLogCreate


def create_energy_log(db: Session, user_id: int, body: EnergyLogCreate) -> EnergyLog:
    row = EnergyLog(user_id=user_id, tier=body.tier, tags=list(body.tags))
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def get_latest_energy_log(db: Session, user_id: int) -> EnergyLog | None:
    return (
        db.query(EnergyLog)
        .filter(EnergyLog.user_id == user_id)
        .order_by(EnergyLog.logged_at.desc(), EnergyLog.id.desc())
        .first()
    )