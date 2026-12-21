from __future__ import annotations

from sqlalchemy.orm import Session

from app.embeddings.client import EmbeddingClient, get_embedding_client
from app.models.planning_document import PlanningDocument, PlanningDocumentChunk
from app.services.text_chunking import chunk_text
from app.utils.schedule_pdf_extract import OcrRequiredError, PdfExtractError, extract_pdf_text


class DocumentIngestError(Exception):
    pass


def _title_from_filename(filename: str | None, fallback: str) -> str:
    if filename:
        base = filename.rsplit("/", maxsplit=1)[-1]
        return base[:255] if base else fallback
    return fallback


async def ingest_text_document(
    db: Session,
    user_id: int,
    text: str,
    *,
    title: str | None = None,
    source_filename: str | None = None,
    mime_type: str | None = "text/plain",
    domain_id: int | None = None,
    embed_client: EmbeddingClient | None = None,
) -> tuple[PlanningDocument, int]:
    stripped = text.strip()
    if not stripped:
        raise DocumentIngestError("Document text is empty")
    doc_title = (title or _title_from_filename(source_filename, "Syllabus")).strip()[:255]
    pieces = chunk_text(stripped)
    client = embed_client or get_embedding_client()
    vectors = await client.embed_texts(pieces)

    document = PlanningDocument(
        user_id=user_id,
        title=doc_title,
        source_filename=source_filename,
        mime_type=mime_type,
        domain_id=domain_id,
    )
    db.add(document)
    db.flush()

    for index, (content, vector) in enumerate(zip(pieces, vectors, strict=True)):
        db.add(
            PlanningDocumentChunk(
                document_id=document.id,
                user_id=user_id,
                chunk_index=index,
                content=content,
                embedding=vector,
            )
        )
    db.commit()
    db.refresh(document)
    return document, len(pieces)


async def ingest_pdf_bytes(
    db: Session,
    user_id: int,
    data: bytes,
    *,
    filename: str | None = None,
    title: str | None = None,
    domain_id: int | None = None,
    embed_client: EmbeddingClient | None = None,
) -> tuple[PlanningDocument, int]:
    try:
        extracted = extract_pdf_text(data)
    except OcrRequiredError as exc:
        raise DocumentIngestError("PDF requires OCR; upload text or a text-based PDF") from exc
    except PdfExtractError as exc:
        raise DocumentIngestError(str(exc)) from exc

    sections: list[tuple[str, int | None]] = []
    for page in extracted.pages:
        page_text = page.text.strip()
        if page_text:
            sections.append((page_text, page.page_number))

    if not sections:
        raise DocumentIngestError("No extractable text in PDF")

    full_text = "\n\n".join(t for t, _ in sections)
    doc_title = (title or _title_from_filename(filename, "Syllabus PDF")).strip()[:255]

    document = PlanningDocument(
        user_id=user_id,
        title=doc_title,
        source_filename=filename,
        mime_type="application/pdf",
        domain_id=domain_id,
    )
    db.add(document)
    db.flush()

    client = embed_client or get_embedding_client()
    chunk_index = 0
    for page_text, page_number in sections:
        pieces = chunk_text(page_text)
        vectors = await client.embed_texts(pieces)
        for content, vector in zip(pieces, vectors, strict=True):
            db.add(
                PlanningDocumentChunk(
                    document_id=document.id,
                    user_id=user_id,
                    chunk_index=chunk_index,
                    content=content,
                    page_number=page_number,
                    embedding=vector,
                )
            )
            chunk_index += 1

    db.commit()
    db.refresh(document)
    return document, chunk_index


def list_planning_documents(db: Session, user_id: int, *, limit: int = 20) -> list[PlanningDocument]:
    return (
        db.query(PlanningDocument)
        .filter(PlanningDocument.user_id == user_id)
        .order_by(PlanningDocument.created_at.desc())
        .limit(limit)
        .all()
    )