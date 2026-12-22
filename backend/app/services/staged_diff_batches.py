from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.staged_diff_batch import StagedDiffBatch
from app.schemas.schedule_diff import ScheduleDiffBatch, ScheduleDiffPreview
from app.schemas.staged_diff_batch import StagedBatchStatus, StagedDiffBatchRead
from app.services.schedule_diff import preview_schedule_diff

DEFAULT_LIST_STATUSES: tuple[StagedBatchStatus, ...] = ("staged", "applied")


def _row_to_read(row: StagedDiffBatch) -> StagedDiffBatchRead:
    batch = ScheduleDiffBatch.model_validate(row.batch)
    preview = ScheduleDiffPreview.model_validate(row.preview) if row.preview is not None else None
    return StagedDiffBatchRead(
        id=row.id,
        status=row.status,  # type: ignore[arg-type]
        batch=batch,
        preview=preview,
        source_reply=row.source_reply,
        source=row.source,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def create_staged_batch(
    db: Session,
    user_id: int,
    batch: ScheduleDiffBatch,
    *,
    source_reply: str | None = None,
    source: str | None = None,
) -> StagedDiffBatchRead:
    preview = preview_schedule_diff(db, user_id, batch)
    row = StagedDiffBatch(
        id=uuid.uuid4(),
        user_id=user_id,
        status="staged",
        batch=batch.model_dump(mode="json"),
        preview=preview.model_dump(mode="json"),
        source_reply=source_reply,
        source=source,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _row_to_read(row)


def list_batches(
    db: Session,
    user_id: int,
    *,
    statuses: tuple[StagedBatchStatus, ...] | None = None,
) -> list[StagedDiffBatchRead]:
    status_filter = statuses if statuses is not None else DEFAULT_LIST_STATUSES
    rows = (
        db.query(StagedDiffBatch)
        .filter(
            StagedDiffBatch.user_id == user_id,
            StagedDiffBatch.status.in_(status_filter),
        )
        .order_by(StagedDiffBatch.created_at.desc())
        .all()
    )
    return [_row_to_read(r) for r in rows]


def get_batch_or_404(db: Session, user_id: int, batch_id: uuid.UUID) -> StagedDiffBatch:
    row = (
        db.query(StagedDiffBatch)
        .filter(StagedDiffBatch.id == batch_id, StagedDiffBatch.user_id == user_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Staged batch not found")
    return row


def update_batch_status(
    db: Session,
    user_id: int,
    batch_id: uuid.UUID,
    new_status: StagedBatchStatus,
) -> StagedDiffBatchRead:
    if new_status not in ("applied", "dismissed"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid status")
    row = get_batch_or_404(db, user_id, batch_id)
    row.status = new_status
    row.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(row)
    return _row_to_read(row)