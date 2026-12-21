import asyncio

from app.embeddings.client import DeterministicEmbeddingClient
from app.services.text_chunking import chunk_text


def test_deterministic_embedding_is_stable():
    client = DeterministicEmbeddingClient(dimensions=8)
    a = asyncio.run(client.embed_texts(["hello"]))
    b = asyncio.run(client.embed_texts(["hello"]))
    assert a == b
    assert len(a[0]) == 8


def test_chunk_text_overlap():
    text = "word " * 300
    chunks = chunk_text(text, chunk_size=100, overlap=20)
    assert len(chunks) > 1
    assert all(len(c) <= 100 for c in chunks)