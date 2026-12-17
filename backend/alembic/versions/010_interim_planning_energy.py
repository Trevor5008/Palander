"""interim sprint: energy logs, pacing buffers, task objective FK

Revision ID: 010
Revises: 009
Create Date: 2026-12-16

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "010"
down_revision: Union[str, Sequence[str], None] = "009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "objectives",
        sa.Column("target_hours", sa.Numeric(precision=5, scale=1), nullable=True),
    )
    op.create_check_constraint(
        "objectives_status_check",
        "objectives",
        "status IN ('active', 'paused', 'completed', 'cancelled')",
    )
    op.alter_column(
        "objectives",
        "target_date",
        existing_type=sa.DateTime(),
        type_=sa.Date(),
        postgresql_using="target_date::date",
    )

    op.create_table(
        "energy_logs",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("score", sa.SmallInteger(), nullable=False),
        sa.Column(
            "tags",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "logged_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("score >= 1 AND score <= 10", name="energy_logs_score_check"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_energy_logs_user_logged_at",
        "energy_logs",
        ["user_id", sa.text("logged_at DESC")],
    )

    op.add_column(
        "events",
        sa.Column(
            "buffer_before_mins",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
    )
    op.add_column(
        "events",
        sa.Column(
            "buffer_after_mins",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
    )
    op.create_check_constraint(
        "events_buffer_before_mins_nonneg",
        "events",
        "buffer_before_mins >= 0",
    )
    op.create_check_constraint(
        "events_buffer_after_mins_nonneg",
        "events",
        "buffer_after_mins >= 0",
    )

    op.add_column("tasks", sa.Column("objective_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "tasks_objective_id_fkey",
        "tasks",
        "objectives",
        ["objective_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_tasks_objective_id", "tasks", ["objective_id"])

    op.execute(
        """
        UPDATE tasks t SET objective_id = sub.objective_id
        FROM (
            SELECT task_id, MIN(objective_id) AS objective_id
            FROM task_objectives
            GROUP BY task_id
        ) sub
        WHERE t.id = sub.task_id
        """
    )

    op.drop_table("task_objectives")

    op.add_column("tasks", sa.Column("energy_level", sa.String(length=16), nullable=True))
    op.create_check_constraint(
        "tasks_energy_level_check",
        "tasks",
        "energy_level IS NULL OR energy_level IN ('low', 'medium', 'high')",
    )
    op.create_check_constraint(
        "tasks_estimated_duration_minutes_positive",
        "tasks",
        "estimated_duration_minutes IS NULL OR estimated_duration_minutes > 0",
    )


def downgrade() -> None:
    op.drop_constraint("tasks_estimated_duration_minutes_positive", "tasks", type_="check")
    op.drop_constraint("tasks_energy_level_check", "tasks", type_="check")
    op.drop_column("tasks", "energy_level")

    op.create_table(
        "task_objectives",
        sa.Column("task_id", sa.Integer(), nullable=False),
        sa.Column("objective_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["objective_id"], ["objectives.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("task_id", "objective_id"),
    )
    op.execute(
        """
        INSERT INTO task_objectives (task_id, objective_id)
        SELECT id, objective_id FROM tasks WHERE objective_id IS NOT NULL
        """
    )
    op.drop_index("ix_tasks_objective_id", table_name="tasks")
    op.drop_constraint("tasks_objective_id_fkey", "tasks", type_="foreignkey")
    op.drop_column("tasks", "objective_id")

    op.drop_constraint("events_buffer_after_mins_nonneg", "events", type_="check")
    op.drop_constraint("events_buffer_before_mins_nonneg", "events", type_="check")
    op.drop_column("events", "buffer_after_mins")
    op.drop_column("events", "buffer_before_mins")

    op.drop_index("ix_energy_logs_user_logged_at", table_name="energy_logs")
    op.drop_table("energy_logs")

    op.alter_column(
        "objectives",
        "target_date",
        existing_type=sa.Date(),
        type_=sa.DateTime(),
        postgresql_using="target_date::timestamp",
    )
    op.drop_constraint("objectives_status_check", "objectives", type_="check")
    op.drop_column("objectives", "target_hours")