from sqlalchemy.orm import Session

from app.agent_chat.gemini import propose_schedule_changes
from app.schemas.agent_chat import AgentChatRequest, AgentChatResponse
from app.services.agent_context import assemble_agent_context
from app.services.schedule_diff import preview_schedule_diff


async def run_agent_chat(
    db: Session,
    user_id: int,
    body: AgentChatRequest,
) -> AgentChatResponse:
    context = assemble_agent_context(db, user_id)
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