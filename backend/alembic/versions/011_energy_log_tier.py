"""energy_logs: replace score 1-10 with low/medium/high tier

Revision ID: 011
Revises: 010
Create Date: 2026-12-17

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "011"
down_revision: Union[str, Sequence[str], None] = "010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "energy_logs",
        sa.Column("tier", sa.String(length=16), nullable=True),
    )
    op.execute(
        """
        UPDATE energy_logs SET tier = CASE
            WHEN score <= 4 THEN 'low'
            WHEN score <= 7 THEN 'medium'
            ELSE 'high'
        END
        """
    )
    op.alter_column("energy_logs", "tier", nullable=False)
    op.drop_constraint("energy_logs_score_check", "energy_logs", type_="check")
    op.drop_column("energy_logs", "score")
    op.create_check_constraint(
        "energy_logs_tier_check",
        "energy_logs",
        "tier IN ('low', 'medium', 'high')",
    )


def downgrade() -> None:
    op.add_column("energy_logs", sa.Column("score", sa.SmallInteger(), nullable=True))
    op.execute(
        """
        UPDATE energy_logs SET score = CASE tier
            WHEN 'low' THEN 3
            WHEN 'medium' THEN 6
            ELSE 9
        END
        """
    )
    op.alter_column("energy_logs", "score", nullable=False)
    op.drop_constraint("energy_logs_tier_check", "energy_logs", type_="check")
    op.drop_column("energy_logs", "tier")
    op.create_check_constraint(
        "energy_logs_score_check",
        "energy_logs",
        "score >= 1 AND score <= 10",
    )