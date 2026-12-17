from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_user_id
from app.database import get_db
from app.schemas.energy_log import EnergyLogCreate, EnergyLogRead
from app.services.energy_logs import create_energy_log, get_latest_energy_log

router = APIRouter(prefix="/energy-logs", tags=["energy-logs"])


@router.post("", response_model=EnergyLogRead, status_code=status.HTTP_201_CREATED)
def post_energy_log(
    body: EnergyLogCreate,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    return create_energy_log(db, user_id, body)


@router.get("/latest", response_model=EnergyLogRead)
def get_energy_log_latest(
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    row = get_latest_energy_log(db, user_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No energy log found")
    return row