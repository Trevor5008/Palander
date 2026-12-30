"""health rename, life domain, sleep block_kind

Revision ID: 014
Revises: 013
Create Date: 2026-12-30

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "014"
down_revision: Union[str, Sequence[str], None] = "013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "domains",
        sa.Column(
            "exclude_from_neglect",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.add_column(
        "events",
        sa.Column("block_kind", sa.String(length=32), nullable=True),
    )

    op.execute(sa.text("UPDATE domains SET name = 'health' WHERE name = 'fitness'"))

    op.execute(
        sa.text(
            """
            INSERT INTO domains (name, user_id, exclude_from_neglect)
            SELECT 'life', u.id, true
            FROM users u
            WHERE NOT EXISTS (
                SELECT 1 FROM domains d
                WHERE d.user_id = u.id AND d.name = 'life'
            )
            """
        )
    )

    op.alter_column("domains", "exclude_from_neglect", server_default=None)


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM domains WHERE name = 'life' AND exclude_from_neglect = true"))
    op.execute(sa.text("UPDATE domains SET name = 'fitness' WHERE name = 'health'"))
    op.drop_column("events", "block_kind")
    op.drop_column("domains", "exclude_from_neglect")