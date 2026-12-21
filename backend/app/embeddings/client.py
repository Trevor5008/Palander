from __future__ import annotations

import hashlib
import math
from typing import Protocol

from app.config import settings


class EmbeddingClient(Protocol):
    async def embed_texts(self, texts: list[str]) -> list[list[float]]: ...


class DeterministicEmbeddingClient:
    """Hash-seeded unit vectors for pytest/CI (no network)."""

    def __init__(self, dimensions: int | None = None):
        self._dimensions = dimensions or settings.embedding_dimensions

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        return [self._one(text) for text in texts]

    def _one(self, text: str) -> list[float]:
        dim = self._dimensions
        digest = hashlib.sha256(text.encode("utf-8")).digest()
        vec = [(digest[i % len(digest)] / 255.0) * 2.0 - 1.0 for i in range(dim)]
        norm = math.sqrt(sum(x * x for x in vec)) or 1.0
        return [x / norm for x in vec]


class GeminiEmbeddingClient:
    def __init__(self, api_key: str, model: str, dimensions: int):
        from google import genai

        self._client = genai.Client(api_key=api_key)
        self._model = model
        self._dimensions = dimensions

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        from google.genai import types

        result = await self._client.aio.models.embed_content(
            model=self._model,
            contents=texts,
            config=types.EmbedContentConfig(output_dimensionality=self._dimensions),
        )
        vectors: list[list[float]] = []
        for emb in result.embeddings or []:
            values = emb.values or []
            vectors.append([float(v) for v in values])
        if len(vectors) != len(texts):
            raise RuntimeError("Embedding count mismatch")
        return vectors


def get_embedding_client() -> EmbeddingClient:
    if settings.gemini_api_key and settings.embedding_use_gemini:
        return GeminiEmbeddingClient(
            settings.gemini_api_key,
            settings.embedding_model,
            settings.embedding_dimensions,
        )
    return DeterministicEmbeddingClient()