from sqlalchemy.orm import Session

from app.agent_chat.gemini import propose_schedule_changes
from app.embeddings.client import get_embedding_client
from app.schemas.agent_chat import AgentChatRequest, AgentChatResponse
from app.services.agent_context import assemble_agent_context
from app.services.hybrid_retrieval import hybrid_retrieve
from app.services.staged_diff_batches import create_staged_batch


async def run_agent_chat(
    db: Session,
    user_id: int,
    body: AgentChatRequest,
) -> AgentChatResponse:
    context = assemble_agent_context(db, user_id, focus_date=body.focus_date)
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
    preview = None
    staged_batch_id = None
    if batch is not None and batch.operations:
        staged = create_staged_batch(
            db,
            user_id,
            batch,
            source_reply=reply,
            source="pal_chat",
        )
        preview = staged.preview
        staged_batch_id = staged.id
    return AgentChatResponse(
        reply=reply,
        context=context,
        proposed_batch=batch,
        preview=preview,
        staged_batch_id=staged_batch_id,
        llm_parse_errors=parse_errors,
    )