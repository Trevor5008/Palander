from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.agent_chat.gemini import get_gemini_chat_client
from app.auth import get_current_user_id
from app.config import settings
from app.database import get_db
from app.schemas.agent_chat import AgentChatRequest, AgentChatResponse
from app.schemas.planning_document import (
    PlanningDocumentIngestResponse,
    PlanningDocumentListResponse,
    PlanningDocumentRead,
)
from app.schemas.schedule_diff import ScheduleDiffBatch, ScheduleDiffCommitResult, ScheduleDiffPreview
from app.services.agent_chat import run_agent_chat
from app.services.document_ingest import (
    DocumentIngestError,
    ingest_pdf_bytes,
    ingest_text_document,
    list_planning_documents,
)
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


@router.get("/documents", response_model=PlanningDocumentListResponse)
def agent_documents(
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    docs = list_planning_documents(db, user_id)
    return PlanningDocumentListResponse(
        items=[PlanningDocumentRead.model_validate(d) for d in docs],
    )


@router.post("/documents", response_model=PlanningDocumentIngestResponse)
async def agent_ingest_document(
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
    file: UploadFile | None = File(None),
    text: str | None = Form(None),
    title: str | None = Form(None),
):
    try:
        if file is not None and file.filename:
            data = await file.read()
            if not data:
                raise DocumentIngestError("Uploaded file is empty")
            content_type = file.content_type or ""
            if content_type == "application/pdf" or (
                file.filename and file.filename.lower().endswith(".pdf")
            ):
                document, chunk_count = await ingest_pdf_bytes(
                    db,
                    user_id,
                    data,
                    filename=file.filename,
                    title=title,
                )
            else:
                raw = data.decode("utf-8", errors="replace")
                document, chunk_count = await ingest_text_document(
                    db,
                    user_id,
                    raw,
                    title=title,
                    source_filename=file.filename,
                    mime_type=content_type or None,
                )
        elif text is not None and text.strip():
            document, chunk_count = await ingest_text_document(
                db,
                user_id,
                text,
                title=title,
            )
        else:
            raise DocumentIngestError("Provide a file or text body")
    except DocumentIngestError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return PlanningDocumentIngestResponse(
        id=document.id,
        title=document.title,
        chunk_count=chunk_count,
    )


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