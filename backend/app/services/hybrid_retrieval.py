from __future__ import annotations

import logging
import math
import re

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.planning_document import PlanningDocument, PlanningDocumentChunk
from app.schemas.agent_context import ContextRetrievedChunk

logger = logging.getLogger(__name__)


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(x * x for x in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def _query_tokens(query: str) -> list[str]:
    return [t for t in re.split(r"\W+", query.lower()) if len(t) >= 3][:8]


def _keyword_score(content: str, tokens: list[str]) -> float:
    if not tokens:
        return 0.0
    lower = content.lower()
    hits = sum(1 for t in tokens if t in lower)
    return hits / len(tokens)


def hybrid_retrieve(
    db: Session,
    user_id: int,
    query_embedding: list[float],
    query_text: str,
    *,
    document_ids: list[int] | None = None,
    limit: int = 8,
) -> list[ContextRetrievedChunk]:
    dialect = db.get_bind().dialect.name
    tokens = _query_tokens(query_text)

    stmt = (
        select(PlanningDocumentChunk, PlanningDocument.title, PlanningDocument.source_filename)
        .join(PlanningDocument, PlanningDocument.id == PlanningDocumentChunk.document_id)
        .where(PlanningDocumentChunk.user_id == user_id)
    )
    if document_ids:
        stmt = stmt.where(PlanningDocumentChunk.document_id.in_(document_ids))

    base_stmt = stmt
    if tokens and dialect == "postgresql":
        clauses = [PlanningDocumentChunk.content.ilike(f"%{t}%") for t in tokens]
        stmt = stmt.where(or_(*clauses))
    elif tokens:
        clauses = [PlanningDocumentChunk.content.like(f"%{t}%") for t in tokens]
        stmt = stmt.where(or_(*clauses))

    rows = db.execute(stmt).all()
    if not rows and tokens:
        rows = db.execute(base_stmt).all()
    if not rows:
        return []

    if dialect == "postgresql":
        try:
            return _retrieve_postgres(
                db,
                user_id,
                query_embedding,
                query_text,
                document_ids=document_ids,
                limit=limit,
            )
        except Exception as exc:
            logger.warning("postgres hybrid retrieval failed, falling back to python: %s", exc)
            db.rollback()

    scored: list[tuple[float, PlanningDocumentChunk, str, str | None]] = []
    for chunk, doc_title, filename in rows:
        emb = chunk.embedding
        if not emb:
            continue
        vec_score = _cosine_similarity(query_embedding, emb)
        kw_score = _keyword_score(chunk.content, tokens)
        combined = 0.75 * vec_score + 0.25 * kw_score
        scored.append((combined, chunk, doc_title, filename))

    scored.sort(key=lambda item: item[0], reverse=True)
    top = scored[:limit]
    return [
        ContextRetrievedChunk(
            document_id=chunk.document_id,
            document_title=doc_title,
            source_filename=filename,
            chunk_index=chunk.chunk_index,
            content=chunk.content,
            score=round(score, 4),
            page_number=chunk.page_number,
        )
        for score, chunk, doc_title, filename in top
    ]


def _retrieve_postgres(
    db: Session,
    user_id: int,
    query_embedding: list[float],
    query_text: str,
    *,
    document_ids: list[int] | None,
    limit: int,
) -> list[ContextRetrievedChunk]:
    from sqlalchemy import text

    tokens = _query_tokens(query_text)
    params: dict = {"user_id": user_id, "limit": limit, "query_vec": str(query_embedding)}
    doc_filter = ""
    if document_ids:
        params["doc_ids"] = document_ids
        doc_filter = "AND c.document_id = ANY(:doc_ids)"

    kw_filter = ""
    if tokens:
        kw_parts = []
        for i, tok in enumerate(tokens):
            key = f"tok_{i}"
            params[key] = f"%{tok}%"
            kw_parts.append(f"c.content ILIKE :{key}")
        kw_filter = "AND (" + " OR ".join(kw_parts) + ")"

    sql = text(
        f"""
        SELECT c.document_id, c.chunk_index, c.content, c.page_number,
               d.title AS doc_title, d.source_filename,
               1 - (c.embedding <=> CAST(:query_vec AS vector)) AS score
        FROM planning_document_chunks c
        JOIN planning_documents d ON d.id = c.document_id
        WHERE c.user_id = :user_id
          AND c.embedding IS NOT NULL
          {doc_filter}
          {kw_filter}
        ORDER BY c.embedding <=> CAST(:query_vec AS vector)
        LIMIT :limit
        """
    )
    result = db.execute(sql, params)
    items: list[ContextRetrievedChunk] = []
    for row in result:
        items.append(
            ContextRetrievedChunk(
                document_id=row.document_id,
                document_title=row.doc_title,
                source_filename=row.source_filename,
                chunk_index=row.chunk_index,
                content=row.content,
                score=round(float(row.score), 4),
                page_number=row.page_number,
            )
        )
    return items