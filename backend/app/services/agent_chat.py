from sqlalchemy.orm import Session

from app.agent_chat.gemini import propose_schedule_changes
from app.embeddings.client import get_embedding_client
from app.schemas.agent_chat import AgentChatRequest, AgentChatResponse
from app.services.agent_context import assemble_agent_context
from app.services.hybrid_retrieval import hybrid_retrieve
from app.services.schedule_diff import preview_schedule_diff


async def run_agent_chat(
    db: Session,
    user_id: int,
    body: AgentChatRequest,
) -> AgentChatResponse:
    context = assemble_agent_context(db, user_id)
    embed_client = get_embedding_client()
    query_vectors = await embed_client.embed_texts([body.message])
    retrieved = hybrid_retrieve(
        db,
        user_id,
        query_vectors[0],
        body.message,
        document_ids=body.document_ids or None,
        limit=8,
    )
    context = context.model_copy(update={"retrieved_chunks": retrieved})

    reply, batch, parse_errors = await propose_schedule_changes(
        context, body.history, body.message
    )
    preview = preview_schedule_diff(db, user_id, batch) if batch is not None else None
    return AgentChatResponse(
        reply=reply,
        context=context,
        proposed_batch=batch,
        preview=preview,
        llm_parse_errors=parse_errors,
    )