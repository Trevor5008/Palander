from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_user_id
from app.database import get_db
from app.schemas.schedule_diff import ScheduleDiffBatch, ScheduleDiffCommitResult, ScheduleDiffPreview
from app.services.schedule_diff import commit_schedule_diff, preview_schedule_diff

router = APIRouter(prefix="/agent", tags=["agent"])


@router.post("/preview-diff", response_model=ScheduleDiffPreview)
def preview_diff(
    body: ScheduleDiffBatch,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    return preview_schedule_diff(db, user_id, body)


@router.post("/commit-diff", response_model=ScheduleDiffCommitResult)
def commit_diff(
    body: ScheduleDiffBatch,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    result = commit_schedule_diff(db, user_id, body)
    if not result.committed and result.errors:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"message": "Diff batch invalid or commit failed", "errors": result.errors},
        )
    return result