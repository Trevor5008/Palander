from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.agent_chat.gemini import get_gemini_chat_client
from app.auth import get_current_user_id
from app.config import settings
from app.database import get_db
from app.schemas.agent_chat import AgentChatRequest, AgentChatResponse
from app.schemas.schedule_diff import ScheduleDiffBatch, ScheduleDiffCommitResult, ScheduleDiffPreview
from app.services.agent_chat import run_agent_chat
from app.services.schedule_diff import commit_schedule_diff, preview_schedule_diff

router = APIRouter(prefix="/agent", tags=["agent"])


def _ensure_gemini_configured() -> None:
    if not settings.gemini_api_key or not settings.agent_chat_model:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Agent chat requires GEMINI_API_KEY and AGENT_CHAT_MODEL",
        )
    if get_gemini_chat_client() is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Agent chat is not configured",
        )


@router.post("/chat", response_model=AgentChatResponse)
async def agent_chat(
    body: AgentChatRequest,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    _ensure_gemini_configured()
    try:
        return await run_agent_chat(db, user_id, body)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gemini request failed: {type(exc).__name__}",
        ) from exc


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