"""planning documents and pgvector chunk embeddings

Revision ID: 012
Revises: 011
Create Date: 2026-12-20

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "012"
down_revision: Union[str, Sequence[str], None] = "011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

EMBEDDING_DIM = 768


def upgrade() -> None:
    bind = op.get_bind()
    is_pg = bind.dialect.name == "postgresql"

    if is_pg:
        op.execute("CREATE EXTENSION IF NOT EXISTS vector;")

    op.create_table(
        "planning_documents",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("source_filename", sa.String(length=512), nullable=True),
        sa.Column("mime_type", sa.String(length=128), nullable=True),
        sa.Column("domain_id", sa.Integer(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["domain_id"], ["domains.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_planning_documents_user_id", "planning_documents", ["user_id"])

    embedding_col: sa.Column
    if is_pg:
        from pgvector.sqlalchemy import Vector

        embedding_col = sa.Column("embedding", Vector(EMBEDDING_DIM), nullable=True)
    else:
        embedding_col = sa.Column("embedding", sa.Text(), nullable=True)

    op.create_table(
        "planning_document_chunks",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("document_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("page_number", sa.Integer(), nullable=True),
        embedding_col,
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["planning_documents.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_planning_document_chunks_document_id",
        "planning_document_chunks",
        ["document_id"],
    )
    op.create_index(
        "ix_planning_document_chunks_user_id",
        "planning_document_chunks",
        ["user_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_planning_document_chunks_user_id", "planning_document_chunks")
    op.drop_index("ix_planning_document_chunks_document_id", "planning_document_chunks")
    op.drop_table("planning_document_chunks")
    op.drop_index("ix_planning_documents_user_id", "planning_documents")
    op.drop_table("planning_documents")