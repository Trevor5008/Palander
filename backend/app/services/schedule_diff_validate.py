from __future__ import annotations

from datetime import date, datetime
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.associations import event_objectives
from app.models.event import Event
from app.models.objective import Objective
from app.models.task import Task
from app.schemas.event import EventUpdate, validate_event_recurrence_state, validate_event_time_range
from app.schemas.schedule_diff import (
    DiffOp,
    EntityRef,
    EventCreateOp,
    EventDeleteOp,
    EventDiffCreate,
    EventDiffUpdate,
    EventUpdateOp,
    ObjectiveCreateOp,
    ObjectiveDeleteOp,
    ObjectiveDiffCreate,
    ObjectiveDiffUpdate,
    ObjectiveUpdateOp,
    ScheduleDiffBatch,
    TaskCreateOp,
    TaskDeleteOp,
    TaskDiffCreate,
    TaskDiffUpdate,
    TaskUpdateOp,
)
from pydantic import ValidationError

from app.schemas.task import TaskWriteBase
from app.services.link_validation import assert_domain_owned, assert_objective_in_domain
from app.services.objective_links import objective_ids_for_event


def resolve_entity_ref(ref: EntityRef, client_ref_map: dict[str, int]) -> int | None:
    if isinstance(ref, int):
        return ref
    return client_ref_map.get(ref)


def collect_entity_refs_in_data(data: Any) -> list[str]:
    refs: list[str] = []
    if data is None:
        return refs
    dump = data.model_dump() if hasattr(data, "model_dump") else data
    if not isinstance(dump, dict):
        return refs
    for key, value in dump.items():
        if key in {"objective_id", "event_id"} and isinstance(value, str):
            refs.append(value)
        if key == "objective_ids" and isinstance(value, list):
            for item in value:
                if isinstance(item, str):
                    refs.append(item)
    return refs


def validate_batch_structure(batch: ScheduleDiffBatch) -> list[str]:
    errors: list[str] = []
    seen_refs: set[str] = set()
    ref_positions: dict[str, int] = {}

    for index, op in enumerate(batch.operations):
        if op.op == "CREATE":
            if op.client_ref in seen_refs:
                errors.append(f"Duplicate client_ref {op.client_ref!r}")
            seen_refs.add(op.client_ref)
            ref_positions[op.client_ref] = index

        refs_in_op = collect_entity_refs_in_data(getattr(op, "data", None))
        for ref in refs_in_op:
            if ref not in ref_positions:
                errors.append(
                    f"Operation {index}: client_ref {ref!r} is not created earlier in the batch",
                )
            elif ref_positions[ref] >= index:
                errors.append(
                    f"Operation {index}: client_ref {ref!r} must be created before it is referenced",
                )

    return errors


def client_ref_map_through_index(
    batch: ScheduleDiffBatch, exclusive_index: int
) -> dict[str, int]:
    """Simulated map for preview validation (CREATE refs before index)."""
    mapping: dict[str, int] = {}
    placeholder = -1
    for index, op in enumerate(batch.operations):
        if index >= exclusive_index:
            break
        if op.op == "CREATE":
            mapping[op.client_ref] = placeholder
            placeholder -= 1
    return mapping


def _http_detail(exc: HTTPException) -> str:
    detail = exc.detail
    if isinstance(detail, str):
        return detail
    return str(detail)


def check_domain_owned(db: Session, domain_id: int, user_id: int) -> str | None:
    try:
        assert_domain_owned(db, domain_id, user_id)
    except HTTPException as exc:
        return _http_detail(exc)
    return None


def check_objective_domain_link(
    db: Session, objective_id: int, user_id: int, domain_id: int
) -> str | None:
    try:
        assert_objective_in_domain(db, objective_id, user_id, domain_id)
    except HTTPException as exc:
        return _http_detail(exc)
    return None


def check_event_owned(db: Session, event_id: int, user_id: int) -> str | None:
    event = db.query(Event).filter(Event.id == event_id, Event.user_id == user_id).first()
    if not event:
        return "Event not found"
    return None


def check_objective_domain_change(
    db: Session, objective: Objective, new_domain_id: int, user_id: int
) -> str | None:
    if new_domain_id == objective.domain_id:
        return None
    err = check_domain_owned(db, new_domain_id, user_id)
    if err:
        return err
    linked_tasks = db.query(Task).filter(Task.objective_id == objective.id).count()
    linked_events = (
        db.query(event_objectives).filter(event_objectives.c.objective_id == objective.id).count()
    )
    if linked_tasks or linked_events:
        return "Cannot change domain while tasks or events are linked to this objective"
    return None


def objective_create_for_ref(
    batch: ScheduleDiffBatch, client_ref: str, before_index: int
) -> ObjectiveDiffCreate | None:
    for index in range(before_index):
        op = batch.operations[index]
        if (
            op.op == "CREATE"
            and isinstance(op, ObjectiveCreateOp)
            and op.client_ref == client_ref
        ):
            return op.data
    return None


def event_create_for_ref(
    batch: ScheduleDiffBatch, client_ref: str, before_index: int
) -> EventDiffCreate | None:
    for index in range(before_index):
        op = batch.operations[index]
        if op.op == "CREATE" and isinstance(op, EventCreateOp) and op.client_ref == client_ref:
            return op.data
    return None


def check_client_ref_objective(
    batch: ScheduleDiffBatch, before_index: int, client_ref: str, domain_id: int
) -> str | None:
    data = objective_create_for_ref(batch, client_ref, before_index)
    if data is None:
        return (
            f"client_ref {client_ref!r} is not an objective created earlier in the batch"
        )
    if data.domain_id != domain_id:
        return "Objective does not belong to the selected domain"
    if data.status == "cancelled":
        return "Cannot link to a cancelled objective"
    return None


def check_client_ref_event(
    batch: ScheduleDiffBatch, before_index: int, client_ref: str, domain_id: int
) -> str | None:
    data = event_create_for_ref(batch, client_ref, before_index)
    if data is None:
        return f"client_ref {client_ref!r} is not an event created earlier in the batch"
    if data.domain_id != domain_id:
        return "Event domain does not match task domain"
    return None


def validate_objective_refs(
    db: Session,
    user_id: int,
    batch: ScheduleDiffBatch,
    item_index: int,
    refs: list[EntityRef],
    domain_id: int,
    client_ref_map: dict[str, int],
) -> list[str]:
    errors: list[str] = []
    for ref in refs:
        if isinstance(ref, int):
            if err := check_objective_domain_link(db, ref, user_id, domain_id):
                errors.append(err)
        else:
            if ref not in client_ref_map:
                errors.append(f"Could not resolve objective ref {ref!r}")
                continue
            if err := check_client_ref_objective(batch, item_index, ref, domain_id):
                errors.append(err)
    return errors


def resolve_objective_ids_for_commit(
    refs: list[EntityRef], client_ref_map: dict[str, int]
) -> tuple[list[int] | None, list[str]]:
    errors: list[str] = []
    resolved: list[int] = []
    for ref in refs:
        if isinstance(ref, int):
            resolved.append(ref)
            continue
        pk = client_ref_map.get(ref)
        if pk is None:
            errors.append(f"Could not resolve objective ref {ref!r}")
        else:
            resolved.append(pk)
    if errors:
        return None, errors
    return resolved, []


def validate_recurrence_scope_fields(
    *,
    entity: str,
    scope: str,
    occurrence_date: date | None,
    occurrence_start_at: datetime | None,
    is_recurring: bool,
) -> list[str]:
    errors: list[str] = []
    if scope not in {"series", "occurrence", "future"}:
        errors.append("scope must be series, occurrence, or future")
        return errors
    if scope in {"occurrence", "future"} and is_recurring:
        if entity == "task" and occurrence_date is None:
            errors.append("occurrence_date is required for occurrence or future scope")
        if entity == "event" and occurrence_start_at is None:
            errors.append("occurrence_start_at is required for occurrence or future scope")
    return errors


def validate_operation(
    db: Session,
    user_id: int,
    batch: ScheduleDiffBatch,
    op: DiffOp,
    item_index: int,
    client_ref_map: dict[str, int],
) -> list[str]:
    errors: list[str] = []

    if op.op == "CREATE" and isinstance(op, ObjectiveCreateOp):
        data: ObjectiveDiffCreate = op.data
        if err := check_domain_owned(db, data.domain_id, user_id):
            errors.append(err)

    elif op.op == "UPDATE" and isinstance(op, ObjectiveUpdateOp):
        objective = db.query(Objective).filter(Objective.id == op.id).first()
        if not objective or objective.user_id != user_id:
            errors.append("Objective not found")
            return errors
        updates: ObjectiveDiffUpdate = op.data
        domain_id = updates.domain_id if updates.domain_id is not None else objective.domain_id
        if updates.domain_id is not None:
            if err := check_objective_domain_change(db, objective, updates.domain_id, user_id):
                errors.append(err)
        if updates.domain_id is not None:
            if err := check_domain_owned(db, domain_id, user_id):
                errors.append(err)

    elif op.op == "DELETE" and isinstance(op, ObjectiveDeleteOp):
        objective = db.query(Objective).filter(Objective.id == op.id).first()
        if not objective or objective.user_id != user_id:
            errors.append("Objective not found")

    elif op.op == "CREATE" and isinstance(op, EventCreateOp):
        data_e: EventDiffCreate = op.data
        if err := check_domain_owned(db, data_e.domain_id, user_id):
            errors.append(err)
        errors.extend(
            validate_objective_refs(
                db,
                user_id,
                batch,
                item_index,
                data_e.objective_ids,
                data_e.domain_id,
                client_ref_map,
            )
        )

    elif op.op == "UPDATE" and isinstance(op, EventUpdateOp):
        event = db.query(Event).filter(Event.id == op.id).first()
        if not event or event.user_id != user_id:
            errors.append("Event not found")
            return errors
        errors.extend(
            validate_recurrence_scope_fields(
                entity="event",
                scope=op.scope,
                occurrence_date=None,
                occurrence_start_at=op.occurrence_start_at,
                is_recurring=event.is_recurring,
            )
        )
        updates_e: EventDiffUpdate = op.data
        domain_id = updates_e.domain_id if updates_e.domain_id is not None else event.domain_id
        if updates_e.domain_id is not None:
            if err := check_domain_owned(db, domain_id, user_id):
                errors.append(err)
        if updates_e.domain_id is not None and updates_e.domain_id != event.domain_id:
            if updates_e.objective_ids is None:
                for oid in objective_ids_for_event(event):
                    if err := check_objective_domain_link(db, oid, user_id, domain_id):
                        errors.append(err)
        if updates_e.objective_ids is not None:
            errors.extend(
                validate_objective_refs(
                    db,
                    user_id,
                    batch,
                    item_index,
                    updates_e.objective_ids,
                    domain_id,
                    client_ref_map,
                )
            )
        merged_start = updates_e.start_at if updates_e.start_at is not None else event.start_at
        merged_end = updates_e.end_at if updates_e.end_at is not None else event.end_at
        try:
            validate_event_time_range(merged_start, merged_end)
        except ValueError as exc:
            errors.append(str(exc))
        try:
            validate_event_recurrence_state(
                is_recurring=updates_e.is_recurring
                if updates_e.is_recurring is not None
                else event.is_recurring,
                rrule=updates_e.rrule if updates_e.rrule is not None else event.rrule,
                timezone=updates_e.timezone if updates_e.timezone is not None else event.timezone,
                recurrence_until=updates_e.recurrence_until
                if updates_e.recurrence_until is not None
                else event.recurrence_until,
                start_at=merged_start,
            )
        except ValueError as exc:
            errors.append(str(exc))

    elif op.op == "DELETE" and isinstance(op, EventDeleteOp):
        event = db.query(Event).filter(Event.id == op.id).first()
        if not event or event.user_id != user_id:
            errors.append("Event not found")
        else:
            errors.extend(
                validate_recurrence_scope_fields(
                    entity="event",
                    scope=op.scope,
                    occurrence_date=None,
                    occurrence_start_at=op.occurrence_start_at,
                    is_recurring=event.is_recurring,
                )
            )

    elif op.op == "CREATE" and isinstance(op, TaskCreateOp):
        data_t: TaskDiffCreate = op.data
        if err := check_domain_owned(db, data_t.domain_id, user_id):
            errors.append(err)
        if data_t.objective_id is not None:
            if isinstance(data_t.objective_id, int):
                if err := check_objective_domain_link(
                    db, data_t.objective_id, user_id, data_t.domain_id
                ):
                    errors.append(err)
            elif data_t.objective_id not in client_ref_map:
                errors.append(f"Could not resolve objective_id ref {data_t.objective_id!r}")
            elif err := check_client_ref_objective(
                batch, item_index, data_t.objective_id, data_t.domain_id
            ):
                errors.append(err)
        if data_t.event_id is not None:
            if isinstance(data_t.event_id, int):
                event = (
                    db.query(Event)
                    .filter(Event.id == data_t.event_id, Event.user_id == user_id)
                    .first()
                )
                if not event:
                    errors.append("Event not found")
                elif event.domain_id != data_t.domain_id:
                    errors.append("Event domain does not match task domain")
            elif data_t.event_id not in client_ref_map:
                errors.append(f"Could not resolve event_id ref {data_t.event_id!r}")
            elif err := check_client_ref_event(
                batch, item_index, data_t.event_id, data_t.domain_id
            ):
                errors.append(err)

    elif op.op == "UPDATE" and isinstance(op, TaskUpdateOp):
        task = db.query(Task).filter(Task.id == op.id).first()
        if not task or task.user_id != user_id:
            errors.append("Task not found")
            return errors
        errors.extend(
            validate_recurrence_scope_fields(
                entity="task",
                scope=op.scope,
                occurrence_date=op.occurrence_date,
                occurrence_start_at=None,
                is_recurring=task.is_recurring,
            )
        )
        updates_t: TaskDiffUpdate = op.data
        domain_id = updates_t.domain_id if updates_t.domain_id is not None else task.domain_id
        if updates_t.domain_id is not None:
            if err := check_domain_owned(db, domain_id, user_id):
                errors.append(err)
        objective_id = task.objective_id
        if updates_t.objective_id is not None:
            if isinstance(updates_t.objective_id, int):
                objective_id = updates_t.objective_id
                if err := check_objective_domain_link(db, objective_id, user_id, domain_id):
                    errors.append(err)
            elif updates_t.objective_id not in client_ref_map:
                errors.append(f"Could not resolve objective_id ref {updates_t.objective_id!r}")
            elif err := check_client_ref_objective(
                batch, item_index, updates_t.objective_id, domain_id
            ):
                errors.append(err)
        elif updates_t.domain_id is not None and task.objective_id is not None:
            if err := check_objective_domain_link(db, task.objective_id, user_id, domain_id):
                errors.append(err)
        if updates_t.event_id is not None:
            if isinstance(updates_t.event_id, int):
                event = (
                    db.query(Event)
                    .filter(Event.id == updates_t.event_id, Event.user_id == user_id)
                    .first()
                )
                if not event:
                    errors.append("Event not found")
                elif event.domain_id != domain_id:
                    errors.append("Event domain does not match task domain")
            elif updates_t.event_id not in client_ref_map:
                errors.append(f"Could not resolve event_id ref {updates_t.event_id!r}")
            elif err := check_client_ref_event(
                batch, item_index, updates_t.event_id, domain_id
            ):
                errors.append(err)
        if task.is_recurring and op.scope == "series":
            try:
                merged = {
                    **_task_as_write_dict(task),
                    **updates_t.model_dump(exclude_unset=True),
                }
                for key in ("objective_id", "event_id"):
                    if isinstance(merged.get(key), str):
                        merged.pop(key)
                TaskWriteBase.model_validate(merged)
            except ValidationError as exc:
                errors.append(str(exc))

    elif op.op == "DELETE" and isinstance(op, TaskDeleteOp):
        task = db.query(Task).filter(Task.id == op.id).first()
        if not task or task.user_id != user_id:
            errors.append("Task not found")
        else:
            errors.extend(
                validate_recurrence_scope_fields(
                    entity="task",
                    scope=op.scope,
                    occurrence_date=op.occurrence_date,
                    occurrence_start_at=None,
                    is_recurring=task.is_recurring,
                )
            )

    return errors


def _task_as_write_dict(task: Task) -> dict:
    return {
        "name": task.name,
        "planned_for": task.planned_for,
        "due_at": task.due_at,
        "status": task.status,
        "is_recurring": task.is_recurring,
        "rrule": task.rrule,
        "timezone": task.timezone,
        "recurrence_until": task.recurrence_until,
        "estimated_duration_minutes": task.estimated_duration_minutes,
        "overdue_policy": task.overdue_policy,
        "energy_level": task.energy_level,
        "domain_id": task.domain_id,
        "event_id": task.event_id,
        "objective_id": task.objective_id,
    }


def validate_full_batch(
    db: Session, user_id: int, batch: ScheduleDiffBatch
) -> tuple[list[str], list[list[str]]]:
    batch_errors = validate_batch_structure(batch)
    per_item: list[list[str]] = []
    for index, op in enumerate(batch.operations):
        ref_map = client_ref_map_through_index(batch, index)
        per_item.append(validate_operation(db, user_id, batch, op, index, ref_map))
    return batch_errors, per_item