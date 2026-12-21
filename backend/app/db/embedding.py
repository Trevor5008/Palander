from __future__ import annotations

import json
from typing import Any

from sqlalchemy import Text, TypeDecorator

from app.config import settings


def _vector_type():
    from pgvector.sqlalchemy import Vector

    return Vector(settings.embedding_dimensions)


class EmbeddingColumn(TypeDecorator):
    """Postgres pgvector on PostgreSQL; JSON array text on SQLite (pytest)."""

    impl = Text
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(_vector_type())
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value: list[float] | None, dialect) -> Any:
        if value is None:
            return None
        if dialect.name == "postgresql":
            return value
        return json.dumps(value)

    def process_result_value(self, value: Any, dialect) -> list[float] | None:
        if value is None:
            return None
        if dialect.name == "postgresql":
            if hasattr(value, "__iter__") and not isinstance(value, str):
                return [float(x) for x in value]
            return value
        return [float(x) for x in json.loads(value)]