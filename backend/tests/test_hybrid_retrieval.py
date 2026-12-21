import asyncio

from app.embeddings.client import DeterministicEmbeddingClient
from app.services.document_ingest import ingest_text_document
from app.services.hybrid_retrieval import hybrid_retrieve


def test_hybrid_retrieve_sqlite(db_session, seed_user):
    syllabus = (
        "COP 3530 Data Structures meets Monday and Wednesday 10:00 AM to 11:15 AM in OS 305. "
        "Homework due every Friday at 11:59 PM."
    )
    client = DeterministicEmbeddingClient()

    async def run():
        return await ingest_text_document(
            db_session,
            seed_user.id,
            syllabus,
            title="COP 3530 Syllabus",
            embed_client=client,
        )

    document, count = asyncio.run(run())
    assert count >= 1

    vectors = asyncio.run(client.embed_texts(["When does Data Structures meet?"]))
    hits = hybrid_retrieve(
        db_session,
        seed_user.id,
        vectors[0],
        "Data Structures Monday",
        document_ids=[document.id],
        limit=3,
    )
    assert hits
    assert any("COP 3530" in h.content or "Data Structures" in h.content for h in hits)