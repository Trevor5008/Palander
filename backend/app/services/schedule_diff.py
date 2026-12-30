from __future__ import annotations

import json
from datetime import date, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.models.event import Event
from app.models.objective import Objective
from app.models.task import Task
from app.services.event_task_fulfillment import (
    complete_tasks_for_event,
    normalize_recurring_task_completion_ops,
)
from app.schemas.event import EventUpdate
from app.schemas.objective import ObjectiveRead, ObjectiveUpdate
from app.schemas.schedule_diff import (
    DiffOp,
    DiffPreviewItem,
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
    ScheduleDiffCommitResult,
    ScheduleDiffPreview,
    TaskCreateOp,
    TaskDeleteOp,
    TaskDiffCreate,
    TaskDiffUpdate,
    TaskUpdateOp,
)
from app.schemas.task import TaskUpdate
from app.schemas.task_serializers import task_to_read
from app.services.objective_lifecycle import apply_objective_status_change
from app.services.objective_links import objective_ids_for_event, set_event_objectives
from app.services.recurrence_edit import delete_event_with_scope, patch_event_with_scope
from app.services.schedule_diff_validate import (
    resolve_entity_ref,
    resolve_objective_ids_for_commit,
    validate_full_batch,
)
from app.services.task_lifecycle import apply_task_status_change
from app.services.task_recurrence_edit import delete_task_with_scope, patch_task_with_scope


def _json_dict(model: Any) -> dict[str, Any]:
    if hasattr(model, "model_dump"):
        data = model.model_dump(mode="json")
    else:
        data = dict(model)
    return json.loads(json.dumps(data, default=str))


def snapshot_objective(obj: Objective | None) -> dict[str, Any] | None:
    if obj is None:
        return None
    return _json_dict(ObjectiveRead.model_validate(obj))


def snapshot_event(event: Event | None) -> dict[str, Any] | None:
    if event is None:
        return None
    payload = {
        "id": event.id,
        "user_id": event.user_id,
        "title": event.title,
        "start_at": event.start_at,
        "end_at": event.end_at,
        "is_recurring": event.is_recurring,
        "rrule": event.rrule,
        "timezone": event.timezone,
        "recurrence_until": event.recurrence_until,
        "buffer_before_mins": event.buffer_before_mins,
        "buffer_after_mins": event.buffer_after_mins,
        "block_kind": event.block_kind,
        "domain_id": event.domain_id,
        "objective_ids": objective_ids_for_event(event),
    }
    return _json_dict(payload)


def snapshot_task(task: Task | None) -> dict[str, Any] | None:
    if task is None:
        return None
    return _json_dict(task_to_read(task))


def _merge_objective_create(data: ObjectiveDiffCreate, user_id: int) -> dict[str, Any]:
    payload = data.model_dump()
    if payload.get("target_date") is not None:
        td = payload["target_date"]
        payload["target_date"] = td.date() if isinstance(td, datetime) else td
    payload["user_id"] = user_id
    return _json_dict(payload)


def _merge_objective_update(
    objective: Objective, data: ObjectiveDiffUpdate
) -> dict[str, Any]:
    base = snapshot_objective(objective) or {}
    updates = data.model_dump(exclude_unset=True)
    if "target_date" in updates and updates["target_date"] is not None:
        td = updates["target_date"]
        updates["target_date"] = td.date().isoformat() if isinstance(td, datetime) else td
    base.update(updates)
    return base


def _objective_ids_for_snapshot(
    refs: list[Any], client_ref_map: dict[str, int]
) -> list[int | str]:
    out: list[int | str] = []
    for ref in refs:
        if isinstance(ref, int):
            out.append(ref)
            continue
        pk = client_ref_map.get(ref)
        if pk is not None and pk > 0:
            out.append(pk)
        else:
            out.append(ref)
    return out


def _resolve_event_objective_ids_for_commit(
    refs: list[Any], client_ref_map: dict[str, int]
) -> list[int]:
    ids, errors = resolve_objective_ids_for_commit(refs, client_ref_map)
    if errors or ids is None:
        raise ValueError(errors[0] if errors else "Could not resolve objective refs")
    return ids


def _merge_event_create(
    data: EventDiffCreate, user_id: int, client_ref_map: dict[str, int]
) -> dict[str, Any]:
    payload = data.model_dump()
    payload["user_id"] = user_id
    payload["objective_ids"] = _objective_ids_for_snapshot(data.objective_ids, client_ref_map)
    return _json_dict(payload)


def _merge_event_update(
    event: Event, data: EventDiffUpdate, client_ref_map: dict[str, int], scope: str, occurrence_start_at
) -> dict[str, Any]:
    base = snapshot_event(event) or {}
    updates = data.model_dump(exclude_unset=True)
    if "objective_ids" in updates and updates["objective_ids"] is not None:
        updates["objective_ids"] = _objective_ids_for_snapshot(
            updates["objective_ids"], client_ref_map
        )
    base.update(updates)
    base["scope"] = scope
    if occurrence_start_at is not None:
        base["occurrence_start_at"] = occurrence_start_at.isoformat()
    return base


def _merge_task_create(
    data: TaskDiffCreate, user_id: int, client_ref_map: dict[str, int]
) -> dict[str, Any]:
    payload = data.model_dump()
    payload["user_id"] = user_id
    if data.objective_id is not None:
        payload["objective_id"] = resolve_entity_ref(data.objective_id, client_ref_map)
    if data.event_id is not None:
        payload["event_id"] = resolve_entity_ref(data.event_id, client_ref_map)
    return _json_dict(payload)


def _merge_task_update(
    task: Task,
    data: TaskDiffUpdate,
    client_ref_map: dict[str, int],
    scope: str,
    occurrence_date: date | None,
) -> dict[str, Any]:
    base = snapshot_task(task) or {}
    updates = data.model_dump(exclude_unset=True)
    if "objective_id" in updates and updates["objective_id"] is not None:
        updates["objective_id"] = resolve_entity_ref(updates["objective_id"], client_ref_map)
    if "event_id" in updates and updates["event_id"] is not None:
        updates["event_id"] = resolve_entity_ref(updates["event_id"], client_ref_map)
    base.update(updates)
    base["scope"] = scope
    if occurrence_date is not None:
        base["occurrence_date"] = occurrence_date.isoformat()
    return base


def _preview_item(
    db: Session,
    user_id: int,
    op: DiffOp,
    item_index: int,
    errors: list[str],
    client_ref_map: dict[str, int],
) -> DiffPreviewItem:
    entity = op.entity
    operation = op.op
    client_ref = op.client_ref if op.op == "CREATE" else None
    before: dict[str, Any] | None = None
    after: dict[str, Any] | None = None

    if op.op == "CREATE" and isinstance(op, ObjectiveCreateOp):
        after = _merge_objective_create(op.data, user_id)
    elif op.op == "UPDATE" and isinstance(op, ObjectiveUpdateOp):
        obj = (
            db.query(Objective)
            .filter(Objective.id == op.id, Objective.user_id == user_id)
            .first()
        )
        before = snapshot_objective(obj)
        if obj and not errors:
            after = _merge_objective_update(obj, op.data)
    elif op.op == "DELETE" and isinstance(op, ObjectiveDeleteOp):
        obj = (
            db.query(Objective)
            .filter(Objective.id == op.id, Objective.user_id == user_id)
            .first()
        )
        before = snapshot_objective(obj)
    elif op.op == "CREATE" and isinstance(op, EventCreateOp):
        after = _merge_event_create(op.data, user_id, client_ref_map)
    elif op.op == "UPDATE" and isinstance(op, EventUpdateOp):
        event = (
            db.query(Event).filter(Event.id == op.id, Event.user_id == user_id).first()
        )
        before = snapshot_event(event)
        if event and not errors:
            after = _merge_event_update(
                event, op.data, client_ref_map, op.scope, op.occurrence_start_at
            )
    elif op.op == "DELETE" and isinstance(op, EventDeleteOp):
        event = (
            db.query(Event).filter(Event.id == op.id, Event.user_id == user_id).first()
        )
        before = snapshot_event(event)
        if before is not None:
            before = {**before, "scope": op.scope}
    elif op.op == "CREATE" and isinstance(op, TaskCreateOp):
        after = _merge_task_create(op.data, user_id, client_ref_map)
    elif op.op == "UPDATE" and isinstance(op, TaskUpdateOp):
        task = (
            db.query(Task).filter(Task.id == op.id, Task.user_id == user_id).first()
        )
        before = snapshot_task(task)
        if task and not errors:
            after = _merge_task_update(
                task, op.data, client_ref_map, op.scope, op.occurrence_date
            )
    elif op.op == "DELETE" and isinstance(op, TaskDeleteOp):
        task = (
            db.query(Task).filter(Task.id == op.id, Task.user_id == user_id).first()
        )
        before = snapshot_task(task)
        if before is not None:
            before = {**before, "scope": op.scope}

    return DiffPreviewItem(
        item_index=item_index,
        entity=entity,
        op=operation,
        client_ref=client_ref,
        valid=len(errors) == 0,
        errors=errors,
        before=before,
        after=after,
    )


def preview_schedule_diff(db: Session, user_id: int, batch: ScheduleDiffBatch) -> ScheduleDiffPreview:
    batch_errors, per_item_errors = validate_full_batch(db, user_id, batch)
    items: list[DiffPreviewItem] = []
    for index, op in enumerate(batch.operations):
        from app.services.schedule_diff_validate import client_ref_map_through_index

        ref_map = client_ref_map_through_index(batch, index)
        items.append(
            _preview_item(db, user_id, op, index, per_item_errors[index], ref_map)
        )
    valid = not batch_errors and all(item.valid for item in items)
    from app.services.schedule_collisions import detect_schedule_collisions

    collision_warnings = detect_schedule_collisions(db, user_id, batch)
    return ScheduleDiffPreview(
        valid=valid,
        items=items,
        batch_errors=batch_errors,
        collision_warnings=collision_warnings,
    )


def _partition_ops(batch: ScheduleDiffBatch) -> dict[str, list[DiffOp]]:
    buckets: dict[str, list[DiffOp]] = {
        "create_objective": [],
        "create_event": [],
        "create_task": [],
        "update_objective": [],
        "update_event": [],
        "update_task": [],
        "delete_task": [],
        "delete_event": [],
        "delete_objective": [],
    }
    for op in batch.operations:
        key = f"{op.op.lower()}_{op.entity}"
        if op.op == "CREATE":
            buckets[f"create_{op.entity}"].append(op)
        elif op.op == "UPDATE":
            buckets[f"update_{op.entity}"].append(op)
        else:
            buckets[f"delete_{op.entity}"].append(op)
    return buckets


def _objective_create_data(data: ObjectiveDiffCreate) -> dict[str, Any]:
    payload = data.model_dump()
    if payload.get("target_date") is not None:
        payload["target_date"] = payload["target_date"].date()
    return payload


def _strip_none_keys(payload: dict, non_nullable: frozenset[str]) -> dict:
    for key in non_nullable:
        if key in payload and payload[key] is None:
            payload.pop(key)
    return payload


_OBJ_NON_NULLABLE = frozenset({"title", "status", "domain_id"})
_EVENT_NON_NULLABLE = frozenset(
    {"title", "start_at", "end_at", "is_recurring", "buffer_before_mins", "buffer_after_mins", "domain_id", "objective_ids"}
)
_TASK_NON_NULLABLE = frozenset(
    {"name", "planned_for", "due_at", "status", "is_recurring", "overdue_policy", "domain_id"}
)


def _apply_objective_update(objective: Objective, data: ObjectiveDiffUpdate) -> None:
    updates = _strip_none_keys(data.model_dump(exclude_unset=True), _OBJ_NON_NULLABLE)
    if "target_date" in updates and updates["target_date"] is not None:
        updates["target_date"] = updates["target_date"].date()
    if "status" in updates:
        apply_objective_status_change(objective, updates.pop("status"))
    for key, value in updates.items():
        setattr(objective, key, value)


def commit_schedule_diff(
    db: Session, user_id: int, batch: ScheduleDiffBatch
) -> ScheduleDiffCommitResult:
    preview = preview_schedule_diff(db, user_id, batch)
    if not preview.valid:
        errors = list(preview.batch_errors)
        for item in preview.items:
            errors.extend(item.errors)
        return ScheduleDiffCommitResult(committed=False, errors=errors)

    client_ref_map: dict[str, int] = {}
    buckets = _partition_ops(batch)

    try:
        for op in buckets["create_objective"]:
            assert isinstance(op, ObjectiveCreateOp)
            payload = _objective_create_data(op.data)
            objective = Objective(**payload, user_id=user_id)
            db.add(objective)
            db.flush()
            client_ref_map[op.client_ref] = objective.id

        for op in buckets["create_event"]:
            assert isinstance(op, EventCreateOp)
            data = op.data
            obj_ids = _resolve_event_objective_ids_for_commit(
                data.objective_ids, client_ref_map
            )
            event = Event(
                title=data.title,
                start_at=data.start_at,
                end_at=data.end_at,
                is_recurring=data.is_recurring,
                rrule=data.rrule,
                timezone=data.timezone,
                recurrence_until=data.recurrence_until,
                buffer_before_mins=data.buffer_before_mins,
                buffer_after_mins=data.buffer_after_mins,
                block_kind=data.block_kind,
                domain_id=data.domain_id,
                user_id=user_id,
            )
            db.add(event)
            db.flush()
            set_event_objectives(db, event, obj_ids)
            client_ref_map[op.client_ref] = event.id
            complete_tasks_for_event(db, user_id, event)

        for op in buckets["create_task"]:
            assert isinstance(op, TaskCreateOp)
            data = op.data
            objective_id = (
                resolve_entity_ref(data.objective_id, client_ref_map)
                if data.objective_id is not None
                else None
            )
            event_id = (
                resolve_entity_ref(data.event_id, client_ref_map)
                if data.event_id is not None
                else None
            )
            task = Task(
                name=data.name,
                planned_for=data.planned_for,
                due_at=data.due_at,
                status=data.status,
                is_recurring=data.is_recurring,
                rrule=data.rrule,
                timezone=data.timezone,
                recurrence_until=data.recurrence_until,
                estimated_duration_minutes=data.estimated_duration_minutes,
                overdue_policy=data.overdue_policy,
                energy_level=data.energy_level,
                domain_id=data.domain_id,
                objective_id=objective_id,
                event_id=event_id,
                user_id=user_id,
            )
            if task.status == "completed":
                apply_task_status_change(task, "completed")
            db.add(task)
            db.flush()
            client_ref_map[op.client_ref] = task.id

        for op in buckets["update_objective"]:
            assert isinstance(op, ObjectiveUpdateOp)
            objective = (
                db.query(Objective)
                .filter(Objective.id == op.id, Objective.user_id == user_id)
                .first()
            )
            if objective is None:
                raise RuntimeError("Objective not found")
            _apply_objective_update(objective, op.data)

        for op in buckets["update_event"]:
            assert isinstance(op, EventUpdateOp)
            event = (
                db.query(Event).filter(Event.id == op.id, Event.user_id == user_id).first()
            )
            if event is None:
                raise RuntimeError("Event not found")
            raw_event = _strip_none_keys(
                op.data.model_dump(exclude_unset=True), _EVENT_NON_NULLABLE
            )
            if "objective_ids" in raw_event and raw_event["objective_ids"] is not None:
                resolved, ref_errs = resolve_objective_ids_for_commit(
                    raw_event["objective_ids"], client_ref_map
                )
                if ref_errs or resolved is None:
                    raise ValueError(
                        ref_errs[0] if ref_errs else "Could not resolve event objective refs"
                    )
                raw_event["objective_ids"] = resolved
            body = EventUpdate.model_validate(raw_event)
            patch_event_with_scope(
                db,
                event,
                body,
                scope=op.scope,
                occurrence_start_at=op.occurrence_start_at,
            )

        normalize_recurring_task_completion_ops(db, user_id, batch)

        for op in buckets["update_task"]:
            assert isinstance(op, TaskUpdateOp)
            task = (
                db.query(Task).filter(Task.id == op.id, Task.user_id == user_id).first()
            )
            if task is None:
                raise RuntimeError("Task not found")
            raw = _strip_none_keys(
                op.data.model_dump(exclude_unset=True), _TASK_NON_NULLABLE
            )
            if "objective_id" in raw and raw["objective_id"] is not None:
                raw["objective_id"] = resolve_entity_ref(raw["objective_id"], client_ref_map)
            if "event_id" in raw and raw["event_id"] is not None:
                raw["event_id"] = resolve_entity_ref(raw["event_id"], client_ref_map)
            body = TaskUpdate.model_validate(raw)
            patch_task_with_scope(
                db,
                task,
                body,
                scope=op.scope,
                occurrence_date=op.occurrence_date,
            )

        for op in buckets["delete_task"]:
            assert isinstance(op, TaskDeleteOp)
            task = (
                db.query(Task).filter(Task.id == op.id, Task.user_id == user_id).first()
            )
            if task is None:
                raise RuntimeError("Task not found")
            delete_task_with_scope(
                db, task, scope=op.scope, occurrence_date=op.occurrence_date
            )

        for op in buckets["delete_event"]:
            assert isinstance(op, EventDeleteOp)
            event = (
                db.query(Event).filter(Event.id == op.id, Event.user_id == user_id).first()
            )
            if event is None:
                raise RuntimeError("Event not found")
            delete_event_with_scope(
                db,
                event,
                scope=op.scope,
                occurrence_start_at=op.occurrence_start_at,
            )

        for op in buckets["delete_objective"]:
            assert isinstance(op, ObjectiveDeleteOp)
            objective = (
                db.query(Objective)
                .filter(Objective.id == op.id, Objective.user_id == user_id)
                .first()
            )
            if objective is None:
                raise RuntimeError("Objective not found")
            db.delete(objective)

        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        return ScheduleDiffCommitResult(
            committed=False,
            errors=[str(exc)],
        )

    return ScheduleDiffCommitResult(committed=True, client_ref_map=client_ref_map)