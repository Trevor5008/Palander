"""Idempotent demo dataset for user_id=1 (dev). Run inside API container or via scripts/seed_demo.py."""

from __future__ import annotations

import json
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import delete, inspect, select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.domain import Domain
from app.models.energy_log import EnergyLog
from app.models.event import Event
from app.models.event_occurrence_exception import EventOccurrenceException
from app.models.objective import Objective
from app.models.planning_document import PlanningDocument, PlanningDocumentChunk
from app.models.staged_diff_batch import StagedDiffBatch
from app.models.task import Task
from app.models.task_occurrence import TaskOccurrence
from app.models.user import User
from app.recurrence.rrule_build import build_rrule, build_weekly_rrule
from app.schemas.schedule_diff import ScheduleDiffBatch
from app.services.staged_diff_batches import create_staged_batch

APP_ROOT = Path(__file__).resolve().parent.parent
DEMO_USER_ID = 1
ANCHOR = date(2026, 12, 16)
TZ = "America/New_York"
RECUR_UNTIL = datetime(2027, 3, 1, 23, 59, 0)


def _domain_map(session: Session, user_id: int) -> dict[str, int]:
    rows = session.scalars(select(Domain).where(Domain.user_id == user_id)).all()
    return {d.name: d.id for d in rows}


def _load_anchor() -> date:
    profile_path = APP_ROOT / "fixtures" / "demo" / "profile.json"
    if profile_path.is_file():
        data = json.loads(profile_path.read_text())
        return date.fromisoformat(data["anchor_date"])
    return ANCHOR


def clear_user_data(session: Session, user_id: int) -> None:
    if inspect(session.bind).has_table("planning_document_chunks"):
        doc_ids = list(
            session.scalars(
                select(PlanningDocument.id).where(PlanningDocument.user_id == user_id)
            ).all()
        )
        if doc_ids:
            session.execute(
                delete(PlanningDocumentChunk).where(
                    PlanningDocumentChunk.document_id.in_(doc_ids)
                )
            )
    if inspect(session.bind).has_table("planning_documents"):
        session.execute(delete(PlanningDocument).where(PlanningDocument.user_id == user_id))
    if inspect(session.bind).has_table("staged_diff_batches"):
        session.execute(
            delete(StagedDiffBatch).where(StagedDiffBatch.user_id == user_id)
        )
    if inspect(session.bind).has_table("energy_logs"):
        session.execute(delete(EnergyLog).where(EnergyLog.user_id == user_id))

    task_ids = list(
        session.scalars(select(Task.id).where(Task.user_id == user_id)).all()
    )
    event_ids = list(
        session.scalars(select(Event.id).where(Event.user_id == user_id)).all()
    )
    if task_ids and inspect(session.bind).has_table("task_occurrences"):
        session.execute(delete(TaskOccurrence).where(TaskOccurrence.task_id.in_(task_ids)))
    if event_ids:
        session.execute(
            delete(EventOccurrenceException).where(
                EventOccurrenceException.event_id.in_(event_ids)
            )
        )
    session.execute(delete(Task).where(Task.user_id == user_id))
    session.execute(delete(Event).where(Event.user_id == user_id))
    session.execute(delete(Objective).where(Objective.user_id == user_id))
    session.commit()


def _staged_batch_from_fixture(
    anchor: date, domains: dict[str, int]
) -> tuple[ScheduleDiffBatch, str, str]:
    path = APP_ROOT / "fixtures" / "demo" / "staged_batch.json"
    raw = json.loads(path.read_text())
    ops_out: list[dict[str, Any]] = []
    for op in raw["operations"]:
        if op["entity"] != "task" or op["op"] != "CREATE":
            ops_out.append(op)
            continue
        data = dict(op["data"])
        slug = data.pop("domain_slug", "career")
        domain_id = domains.get(slug)
        if domain_id is None:
            raise SystemExit(f"staged_batch.json domain_slug {slug!r} not found for user.")
        due_time = time.fromisoformat(data.pop("due_time"))
        due_at = datetime.combine(anchor, due_time)
        ops_out.append(
            {
                **op,
                "data": {
                    **data,
                    "planned_for": anchor.isoformat(),
                    "due_at": due_at.isoformat(),
                    "domain_id": domain_id,
                    "rrule": None,
                    "timezone": None,
                    "recurrence_until": None,
                    "energy_level": None,
                    "event_id": None,
                    "objective_id": None,
                },
            }
        )
    batch = ScheduleDiffBatch.model_validate({"operations": ops_out})
    return batch, raw.get("source_reply", ""), raw.get("source", "demo_seed")


def seed(session: Session, user_id: int, anchor: date) -> None:
    user = session.get(User, user_id)
    if user is None:
        raise SystemExit(f"User id={user_id} not found — run alembic upgrade head first.")

    domains = _domain_map(session, user_id)
    required = ("career", "school", "health")
    for name in required:
        if name not in domains:
            raise SystemExit(
                f"Domain {name!r} missing — expected migrations 002/014 seed."
            )

    career_id = domains["career"]
    school_id = domains["school"]
    health_id = domains["health"]

    obj_portfolio = Objective(
        title="Portfolio case study",
        target_date=date(2027, 1, 15),
        status="active",
        domain_id=career_id,
        user_id=user_id,
    )
    obj_semester = Objective(
        title="Semester rhythm",
        target_date=date(2026, 12, 20),
        status="active",
        domain_id=school_id,
        user_id=user_id,
    )
    session.add_all([obj_portfolio, obj_semester])
    session.flush()

    daily_rrule = build_rrule(freq="DAILY", interval=1, until=RECUR_UNTIL, tz_name=TZ)
    recurring_task = Task(
        name="Practice drills",
        planned_for=date(2026, 11, 1),
        due_at=datetime(2026, 11, 1, 9, 0, 0),
        status="active",
        is_recurring=True,
        rrule=daily_rrule,
        timezone=TZ,
        recurrence_until=RECUR_UNTIL,
        estimated_duration_minutes=45,
        overdue_policy="keep_overdue",
        domain_id=career_id,
        user_id=user_id,
        objective_id=obj_portfolio.id,
    )

    today_task = Task(
        name="Ship demo walkthrough",
        planned_for=anchor,
        due_at=datetime.combine(anchor, time(17, 0)),
        status="active",
        estimated_duration_minutes=60,
        overdue_policy="keep_overdue",
        domain_id=career_id,
        user_id=user_id,
        objective_id=obj_portfolio.id,
    )

    completed_task = Task(
        name="Morning review",
        planned_for=anchor,
        due_at=datetime.combine(anchor, time(8, 0)),
        status="completed",
        completed_at=datetime.combine(anchor, time(8, 30)),
        estimated_duration_minutes=20,
        overdue_policy="keep_overdue",
        domain_id=school_id,
        user_id=user_id,
        objective_id=obj_semester.id,
    )

    planning_task = Task(
        name="Weekly planning block",
        planned_for=anchor - timedelta(days=1),
        due_at=datetime.combine(anchor - timedelta(days=1), time(18, 0)),
        status="active",
        estimated_duration_minutes=30,
        overdue_policy="keep_overdue",
        domain_id=career_id,
        user_id=user_id,
        objective_id=obj_portfolio.id,
    )

    session.add_all([recurring_task, today_task, completed_task, planning_task])

    weekly_rrule = build_weekly_rrule(["TU"], RECUR_UNTIL, TZ)
    team_sync = Event(
        title="Team sync",
        start_at=datetime(2026, 11, 4, 13, 0, 0),
        end_at=datetime(2026, 11, 4, 14, 0, 0),
        is_recurring=True,
        rrule=weekly_rrule,
        timezone=TZ,
        recurrence_until=RECUR_UNTIL,
        domain_id=career_id,
        user_id=user_id,
    )
    team_sync.objectives.append(obj_portfolio)

    deep_work = Event(
        title="Deep work block",
        start_at=datetime.combine(anchor, time(10, 0)),
        end_at=datetime.combine(anchor, time(11, 30)),
        is_recurring=False,
        domain_id=career_id,
        user_id=user_id,
    )
    deep_work.objectives.append(obj_portfolio)

    sleep_night = anchor - timedelta(days=1)
    sleep = Event(
        title="Sleep",
        start_at=datetime.combine(sleep_night, time(23, 0)),
        end_at=datetime.combine(anchor, time(7, 0)),
        is_recurring=False,
        domain_id=health_id,
        user_id=user_id,
        block_kind="sleep",
    )

    session.add_all([team_sync, deep_work, sleep])
    session.flush()

    bundled_tasks = [
        Task(
            name="Outline case study sections",
            planned_for=anchor,
            due_at=datetime.combine(anchor, time(10, 15)),
            status="active",
            estimated_duration_minutes=25,
            overdue_policy="keep_overdue",
            domain_id=career_id,
            user_id=user_id,
            objective_id=obj_portfolio.id,
            event_id=deep_work.id,
        ),
        Task(
            name="Capture demo screenshots",
            planned_for=anchor,
            due_at=datetime.combine(anchor, time(11, 0)),
            status="active",
            estimated_duration_minutes=30,
            overdue_policy="keep_overdue",
            domain_id=career_id,
            user_id=user_id,
            objective_id=obj_portfolio.id,
            event_id=deep_work.id,
        ),
    ]
    session.add_all(bundled_tasks)
    session.commit()

    batch, source_reply, source = _staged_batch_from_fixture(anchor, domains)
    create_staged_batch(session, user_id, batch, source_reply=source_reply, source=source)


def main() -> None:
    anchor = _load_anchor()

    with SessionLocal() as session:
        clear_user_data(session, DEMO_USER_ID)
        seed(session, DEMO_USER_ID, anchor)
        tc = len(
            list(session.scalars(select(Task.id).where(Task.user_id == DEMO_USER_ID)))
        )
        ec = len(
            list(session.scalars(select(Event.id).where(Event.user_id == DEMO_USER_ID)))
        )
        oc = len(
            list(
                session.scalars(select(Objective.id).where(Objective.user_id == DEMO_USER_ID))
            )
        )
        sc = len(
            list(
                session.scalars(
                    select(StagedDiffBatch.id).where(StagedDiffBatch.user_id == DEMO_USER_ID)
                )
            )
        )

    print("Demo seed complete.")
    print(f"  Anchor date: {anchor.isoformat()}")
    print(f"  Daily URL:   http://localhost:5173/?date={anchor.isoformat()}")
    print(f"  Login:       dev / dev")
    print(f"  Rows:        {oc} objectives, {tc} tasks, {ec} events, {sc} staged batch(es)")


if __name__ == "__main__":
    main()