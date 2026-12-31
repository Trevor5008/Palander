import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import {
  createEvent,
  createTask,
  deleteEvent,
  deleteTask,
  fetchDomains,
  fetchEvent,
  fetchEvents,
  fetchObjectives,
  updateEvent,
  updateTask,
} from "../api";
import { DOMAINS, formatDomainLabel, type Domain } from "../constants/domains";
import type {
  DomainRead,
  EventDetailRead,
  EventRead,
  ObjectiveRead,
  RecurrenceEditScope,
  TaskOverduePolicy,
  EnergyTier,
  TaskRead,
  TaskStatus,
} from "../types/api";
import {
  endOfMonth,
  eventFormToCreate,
  eventFormToUpdate,
  eventReadToForm,
  startOfMonth,
  taskFormToCreate,
  taskFormToUpdate,
  taskReadToForm,
  toApiDateTime,
  validateEventFormRange,
} from "../utils/apiMappers";
import {
  addHours,
  formatDateForInput,
  formatTimeForInput,
  isSameDay,
  parseDateInput,
} from "../utils/date";
import {
  defaultTimezone,
  WEEKDAY_CODES,
  WEEKDAY_LABELS,
  type RecurrenceFreq,
  type WeekdayCode,
} from "../utils/recurrence";

type EntryType = "event" | "task";

type EventModalProps = {
  showAddEventModal: boolean;
  onClose: () => void;
  defaultDate?: Date;
  editEvent?: EventRead | null;
  editTask?: TaskRead | null;
  onSaved?: () => void;
  onDeleted?: () => void;
};

function getDefaultTimes(defaultDate: Date, now: Date) {
  const base = isSameDay(defaultDate, now) ? now : parseDateInput(formatDateForInput(defaultDate));
  if (!isSameDay(defaultDate, now)) {
    base.setHours(9, 0, 0, 0);
  }
  return {
    startTime: formatTimeForInput(base),
    endTime: formatTimeForInput(addHours(base, 1)),
  };
}

export function EventModal({
  showAddEventModal,
  onClose,
  defaultDate = new Date(),
  editEvent = null,
  editTask = null,
  onSaved,
  onDeleted,
}: EventModalProps) {
  const isEditMode = Boolean(editEvent || editTask);
  const [entryType, setEntryType] = useState<EntryType>("event");
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState<Domain>("career");
  const [objectiveIds, setObjectiveIds] = useState<number[]>([]);
  const [taskObjectiveId, setTaskObjectiveId] = useState<number | null>(null);
  const [estimatedDurationMinutes, setEstimatedDurationMinutes] = useState("");
  const [overduePolicy, setOverduePolicy] = useState<TaskOverduePolicy>("keep_overdue");
  const [taskStatus, setTaskStatus] = useState<TaskStatus>("active");
  const [taskEnergyLevel, setTaskEnergyLevel] = useState<"" | EnergyTier>("");
  const [editScope, setEditScope] = useState<RecurrenceEditScope>("occurrence");
  const [startDate, setStartDate] = useState(() => formatDateForInput(defaultDate));
  const [endDate, setEndDate] = useState(() => formatDateForInput(defaultDate));
  const [plannedDate, setPlannedDate] = useState(() => formatDateForInput(defaultDate));
  const [dueDate, setDueDate] = useState(() => formatDateForInput(defaultDate));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [allDay, setAllDay] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceFreq, setRecurrenceFreq] = useState<RecurrenceFreq>("WEEKLY");
  const [recurrenceInterval, setRecurrenceInterval] = useState(1);
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<WeekdayCode[]>(["MO"]);
  const [recurrenceUntil, setRecurrenceUntil] = useState(() => formatDateForInput(defaultDate));
  const [timezone, setTimezone] = useState(() => defaultTimezone());
  const [blockKind, setBlockKind] = useState<"" | "sleep">("");
  const [linkedEventId, setLinkedEventId] = useState("");
  const [domains, setDomains] = useState<DomainRead[]>([]);
  const [objectivesForDomain, setObjectivesForDomain] = useState<ObjectiveRead[]>([]);
  const [linkedEvents, setLinkedEvents] = useState<EventRead[]>([]);
  const [bundledTasks, setBundledTasks] = useState<TaskRead[]>([]);
  const [newActivityName, setNewActivityName] = useState("");
  const [bundleBusy, setBundleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const formSeedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!showAddEventModal) return;

    setError(null);
    fetchDomains()
      .then(setDomains)
      .catch(() => setError("Failed to load domains"));
  }, [showAddEventModal]);

  useEffect(() => {
    if (!showAddEventModal) return;

    const anchorStart = parseDateInput(startDate);
    const anchorEnd = parseDateInput(endDate);
    const rangeFrom =
      anchorStart.getTime() <= anchorEnd.getTime() ? anchorStart : anchorEnd;
    const rangeTo =
      anchorStart.getTime() <= anchorEnd.getTime() ? anchorEnd : anchorStart;
    const rangeStart = toApiDateTime(startOfMonth(rangeFrom));
    const rangeEnd = toApiDateTime(endOfMonth(rangeTo));
    fetchEvents(rangeStart, rangeEnd)
      .then(setLinkedEvents)
      .catch(() => setLinkedEvents([]));
  }, [showAddEventModal, startDate, endDate]);

  useEffect(() => {
    if (!showAddEventModal) return;
    const match = domains.find((d) => d.name === domain);
    if (!match) {
      setObjectivesForDomain([]);
      return;
    }
    fetchObjectives({ domain_id: match.id })
      .then((rows) => setObjectivesForDomain(rows.filter((o) => o.status !== "cancelled")))
      .catch(() => setObjectivesForDomain([]));
  }, [showAddEventModal, domain, domains]);

  const reloadBundledTasks = async (eventId: number) => {
    const detail: EventDetailRead = await fetchEvent(eventId);
    setBundledTasks(detail.linked_tasks);
  };

  useEffect(() => {
    if (!showAddEventModal || !editEvent || editEvent.is_recurring) {
      setBundledTasks([]);
      setNewActivityName("");
      return;
    }
    void reloadBundledTasks(editEvent.id).catch(() => setBundledTasks([]));
  }, [showAddEventModal, editEvent?.id, editEvent?.is_recurring]);

  useEffect(() => {
    if (!showAddEventModal) {
      formSeedRef.current = null;
      return;
    }

    const seedKey = editEvent
      ? `event-${editEvent.id}`
      : editTask
        ? `task-${editTask.id}`
        : `create-${formatDateForInput(defaultDate)}`;

    if ((editEvent || editTask) && domains.length === 0) {
      return;
    }

    if (formSeedRef.current === seedKey) {
      return;
    }
    formSeedRef.current = seedKey;

    if (editEvent) {
      const form = eventReadToForm(editEvent, domains);
      setEntryType("event");
      setTitle(form.title);
      setDomain(form.domain);
      setObjectiveIds(form.objectiveIds);
      setStartDate(form.startDate);
      setEndDate(form.endDate);
      setStartTime(form.startTime);
      setEndTime(form.endTime);
      setAllDay(form.allDay);
      setIsRecurring(form.isRecurring);
      setRecurrenceFreq(form.recurrenceFreq);
      setRecurrenceInterval(form.recurrenceInterval);
      setRecurrenceWeekdays(form.recurrenceWeekdays);
      setRecurrenceUntil(form.recurrenceUntil);
      setTimezone(form.timezone);
      setBlockKind(form.blockKind);
      setLinkedEventId("");
      setEditScope(editEvent.occurrence_start_at ? "occurrence" : "series");
      return;
    }

    if (editTask) {
      const form = taskReadToForm(editTask, domains);
      setEntryType("task");
      setTitle(form.title);
      setDomain(form.domain);
      setObjectiveIds([]);
      setTaskObjectiveId(form.objectiveId);
      setPlannedDate(form.plannedDate);
      setDueDate(form.dueDate);
      setStartTime(form.dueTime);
      setEndTime("10:00");
      setAllDay(false);
      setIsRecurring(form.isRecurring);
      setRecurrenceFreq(form.recurrenceFreq);
      setRecurrenceInterval(form.recurrenceInterval);
      setRecurrenceWeekdays(form.recurrenceWeekdays);
      setRecurrenceUntil(form.recurrenceUntil);
      setTimezone(form.timezone);
      setEstimatedDurationMinutes(form.estimatedDurationMinutes);
      setOverduePolicy(form.overduePolicy);
      setTaskStatus(form.status);
      setTaskEnergyLevel(form.energyLevel);
      setLinkedEventId(form.linkedEventId);
      setEditScope(editTask.occurrence_date ? "occurrence" : "series");
      return;
    }

    const times = getDefaultTimes(defaultDate, new Date());
    setEntryType("event");
    setTitle("");
    setDomain("career");
    const day = formatDateForInput(defaultDate);
    setStartDate(day);
    setEndDate(day);
    setPlannedDate(day);
    setDueDate(day);
    setObjectiveIds([]);
    setTaskObjectiveId(null);
    setEstimatedDurationMinutes("");
    setOverduePolicy("keep_overdue");
    setTaskStatus("active");
    setTaskEnergyLevel("");
    setIsRecurring(false);
    setEditScope("series");
    setStartTime(times.startTime);
    setEndTime(times.endTime);
    setAllDay(false);
    setIsRecurring(false);
    setRecurrenceFreq("WEEKLY");
    setRecurrenceInterval(1);
    setRecurrenceWeekdays(["MO"]);
    setRecurrenceUntil(day);
    setTimezone(defaultTimezone());
    setBlockKind("");
    setLinkedEventId("");
  }, [showAddEventModal, defaultDate, editEvent, editTask, domains]);

  const resolveDomainId = (): number | null => {
    const match = domains.find((d) => d.name === domain);
    return match?.id ?? null;
  };

  const handleAddBundledActivity = async () => {
    const name = newActivityName.trim();
    if (!name || !editEvent) return;
    const domainId = resolveDomainId();
    if (domainId === null) return;
    setBundleBusy(true);
    setError(null);
    try {
      const day = startDate;
      await createTask({
        name,
        planned_for: day,
        due_at: `${day}T00:00:00`,
        status: "active",
        is_recurring: false,
        rrule: null,
        timezone: null,
        recurrence_until: null,
        estimated_duration_minutes: null,
        overdue_policy: "keep_overdue",
        domain_id: domainId,
        event_id: editEvent.id,
        objective_id: null,
        energy_level: null,
      });
      setNewActivityName("");
      await reloadBundledTasks(editEvent.id);
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add activity");
    } finally {
      setBundleBusy(false);
    }
  };

  const handleBundledTaskStatus = async (task: TaskRead, status: TaskStatus) => {
    if (!editEvent) return;
    setBundleBusy(true);
    try {
      const opts = task.occurrence_date
        ? { scope: "occurrence" as const, occurrence_date: task.occurrence_date }
        : undefined;
      await updateTask(task.id, { status }, opts);
      await reloadBundledTasks(editEvent.id);
      onSaved?.();
    } finally {
      setBundleBusy(false);
    }
  };

  const showBundledActivities =
    entryType === "event" && Boolean(editEvent) && !editEvent?.is_recurring;

  const handleSave = async (category: EntryType) => {
    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    const domainId = resolveDomainId();
    if (domainId === null) {
      setError("Unknown domain — run database migrations");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      if (category === "event") {
        if (isRecurring && allDay) {
          setError("All-day recurring events are not supported yet");
          setSaving(false);
          return;
        }
        if (isRecurring && recurrenceFreq === "WEEKLY" && recurrenceWeekdays.length === 0) {
          setError("Select at least one weekday for weekly recurrence");
          setSaving(false);
          return;
        }
        if (isRecurring && (recurrenceInterval < 1 || recurrenceInterval > 99)) {
          setError("Interval must be between 1 and 99");
          setSaving(false);
          return;
        }
        const form = {
          title,
          domain,
          objectiveIds,
          startDate,
          endDate: isRecurring ? startDate : endDate,
          startTime,
          endTime,
          allDay,
          isRecurring,
          recurrenceFreq,
          recurrenceInterval,
          recurrenceWeekdays,
          recurrenceUntil,
          timezone,
          blockKind,
        };
        const rangeError = validateEventFormRange(form);
        if (rangeError) {
          setError(rangeError);
          setSaving(false);
          return;
        }
        const eventOptions =
          editEvent?.occurrence_start_at && editScope !== "series"
            ? { scope: editScope, occurrence_start_at: editEvent.occurrence_start_at }
            : undefined;
        if (editEvent) {
          await updateEvent(editEvent.id, eventFormToUpdate(form, domainId), eventOptions);
        } else {
          await createEvent(eventFormToCreate(form, domainId));
        }
      } else {
        if (isRecurring && recurrenceFreq === "WEEKLY" && recurrenceWeekdays.length === 0) {
          setError("Select at least one weekday for weekly recurrence");
          setSaving(false);
          return;
        }
        const form = {
          title,
          domain,
          plannedDate,
          dueDate,
          dueTime: startTime,
          objectiveId: taskObjectiveId,
          linkedEventId,
          isRecurring,
          recurrenceFreq,
          recurrenceInterval,
          recurrenceWeekdays,
          recurrenceUntil,
          timezone,
          estimatedDurationMinutes,
          overduePolicy,
          status: editTask ? taskStatus : "active",
          energyLevel: taskEnergyLevel,
        };
        const taskOptions =
          editTask?.occurrence_date && editScope !== "series"
            ? { scope: editScope, occurrence_date: editTask.occurrence_date }
            : undefined;
        if (editTask) {
          await updateTask(editTask.id, taskFormToUpdate(form, domainId), taskOptions);
        } else {
          await createTask(taskFormToCreate(form, domainId));
        }
      }
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  // Delete entry
  const handleDelete = async () => {
    if (!window.confirm("Delete this entry?")) return;

    setSaving(true);
    setError(null);

    try {
      if (editEvent) {
        const opts =
          editEvent.occurrence_start_at && editScope !== "series"
            ? { scope: editScope, occurrence_start_at: editEvent.occurrence_start_at }
            : undefined;
        await deleteEvent(editEvent.id, opts);
      } else if (editTask) {
        const opts =
          editTask.occurrence_date && editScope !== "series"
            ? { scope: editScope, occurrence_date: editTask.occurrence_date }
            : undefined;
        await deleteTask(editTask.id, opts);
      }
      onDeleted?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setSaving(false);
    }
  };

  const editingTaskOccurrence =
    entryType === "task" &&
    Boolean(editTask?.occurrence_date) &&
    editScope === "occurrence";
  const taskSeriesRecurring =
    entryType === "task" && isRecurring && !editingTaskOccurrence;
  const taskPlannedDateLabel = taskSeriesRecurring ? "Starting on" : "Planned for";
  const showTaskDueDate = entryType === "task" && !taskSeriesRecurring;

  return (
    <Dialog open={showAddEventModal} onClose={onClose} className="relative z-50">
      <div className="fixed inset-0 bg-black/30 backdrop-blur-sm" aria-hidden="true" />

      <div className="fixed inset-0 flex items-center justify-center overflow-y-auto p-3 sm:p-4">
        <DialogPanel className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface p-4 shadow-xl sm:max-h-[90dvh] sm:p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <DialogTitle className="sr-only">
              {isEditMode ? "Edit entry" : "Add entry"}
            </DialogTitle>
            <input
              type="text"
              placeholder="Add title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-md border border-border px-3 py-2 text-lg font-medium placeholder:text-text-muted focus:border-today focus:outline-none focus:ring-1 focus:ring-today/50"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="shrink-0 rounded p-1 text-text-muted hover:bg-surface hover:text-text"
            >
              <XMarkIcon className="size-5" />
            </button>
          </div>

          {!isEditMode && (
            <div className="mb-4 flex gap-4 text-sm">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="entryType"
                  checked={entryType === "event"}
                  onChange={() => setEntryType("event")}
                />
                Event
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="entryType"
                  checked={entryType === "task"}
                  onChange={() => setEntryType("task")}
                />
                Task
              </label>
            </div>
          )}

          <div className="space-y-3 text-sm">
            {entryType === "event" && (
              <div>
                <label htmlFor="blockKind" className="mb-1 block text-text-muted">
                  Block type
                </label>
                <select
                  id="blockKind"
                  value={blockKind}
                  onChange={(e) => {
                    const next = e.target.value as "" | "sleep";
                    setBlockKind(next);
                    if (next === "sleep") {
                      setDomain("life");
                      setObjectiveIds([]);
                    }
                  }}
                  className="w-full rounded-md border border-border px-3 py-2"
                >
                  <option value="">Scheduled block</option>
                  <option value="sleep">Sleep</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="domain" className="mb-1 block text-text-muted">
                Domain
              </label>
              <select
                id="domain"
                value={domain}
                onChange={(e) => {
                  setDomain(e.target.value as Domain);
                  setObjectiveIds([]);
                  setTaskObjectiveId(null);
    setEstimatedDurationMinutes("");
    setOverduePolicy("keep_overdue");
    setIsRecurring(false);
    setEditScope("series");
                }}
                className="w-full rounded-md border border-border px-3 py-2"
              >
                {DOMAINS.map((option) => (
                  <option key={option} value={option}>
                    {formatDomainLabel(option)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1 block text-text-muted">
                {entryType === "event" ? "Objectives (optional)" : "Objective (optional)"}
              </span>
              {entryType === "event" ? (
                <div className="max-h-28 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                  {objectivesForDomain.length === 0 ? (
                    <p className="text-xs text-text-muted">None in this domain</p>
                  ) : (
                    objectivesForDomain.map((obj) => (
                      <label key={obj.id} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={objectiveIds.includes(obj.id)}
                          onChange={(e) => {
                            setObjectiveIds((current) =>
                              e.target.checked
                                ? [...current, obj.id]
                                : current.filter((id) => id !== obj.id),
                            );
                          }}
                        />
                        {obj.title}
                      </label>
                    ))
                  )}
                </div>
              ) : (
                <select
                  className="w-full rounded-md border border-border px-3 py-2 text-sm"
                  value={taskObjectiveId ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setTaskObjectiveId(raw === "" ? null : Number(raw));
                  }}
                >
                  <option value="">None</option>
                  {objectivesForDomain.map((obj) => (
                    <option key={obj.id} value={obj.id}>
                      {obj.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {showBundledActivities && (
              <div className="space-y-2 rounded-md border border-border p-3">
                <p className="text-xs font-medium text-text">Activities in this block</p>
                {bundledTasks.length === 0 ? (
                  <p className="text-xs text-text-muted">No checklist items yet</p>
                ) : (
                  <ul className="space-y-1">
                    {bundledTasks.map((task) => (
                      <li
                        key={`${task.id}-${task.occurrence_date ?? ""}`}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span
                          className={
                            task.status === "completed" ? "line-through opacity-60" : ""
                          }
                        >
                          {task.name}
                        </span>
                        {task.status === "active" ? (
                          <button
                            type="button"
                            disabled={bundleBusy}
                            onClick={() => handleBundledTaskStatus(task, "completed")}
                            className="shrink-0 rounded border border-today/50 px-1.5 py-0.5 text-today hover:bg-today/10 disabled:opacity-50"
                          >
                            Done
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={bundleBusy}
                            onClick={() => handleBundledTaskStatus(task, "active")}
                            className="shrink-0 rounded border border-border px-1.5 py-0.5 hover:bg-surface disabled:opacity-50"
                          >
                            Undo
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newActivityName}
                    onChange={(e) => setNewActivityName(e.target.value)}
                    placeholder="Add activity…"
                    className="min-w-0 flex-1 rounded-md border border-border px-2 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    disabled={bundleBusy || !newActivityName.trim()}
                    onClick={() => void handleAddBundledActivity()}
                    className="shrink-0 rounded border border-border px-2 py-1.5 text-sm hover:bg-surface disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}

            {entryType === "event" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="startDate" className="mb-1 block text-text-muted">
                    Start date
                  </label>
                  <input
                    id="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setStartDate(next);
                      setEndDate((current) => (current < next ? next : current));
                    }}
                    className="w-full rounded-md border border-border px-3 py-2"
                  />
                </div>
                <div>
                  <label htmlFor="endDate" className="mb-1 block text-text-muted">
                    End date
                  </label>
                  <input
                    id="endDate"
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-md border border-border px-3 py-2"
                  />
                </div>
              </div>
            ) : (
              <div className={showTaskDueDate ? "grid grid-cols-2 gap-3" : "grid grid-cols-1 gap-3"}>
                <div>
                  <label htmlFor="plannedDate" className="mb-1 block text-text-muted">
                    {taskPlannedDateLabel}
                  </label>
                  <input
                    id="plannedDate"
                    type="date"
                    value={plannedDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPlannedDate(next);
                      if (taskSeriesRecurring) {
                        setDueDate(next);
                      }
                    }}
                    className="w-full rounded-md border border-border px-3 py-2"
                  />
                </div>
                {showTaskDueDate && (
                  <div>
                    <label htmlFor="dueDate" className="mb-1 block text-text-muted">
                      Due date
                    </label>
                    <input
                      id="dueDate"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-md border border-border px-3 py-2"
                    />
                  </div>
                )}
              </div>
            )}

            {entryType === "event" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="startTime" className="mb-1 block text-text-muted">
                    Start time
                  </label>
                  <input
                    id="startTime"
                    type="time"
                    value={startTime}
                    disabled={allDay}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-md border border-border px-3 py-2 disabled:bg-bg"
                  />
                </div>
                <div>
                  <label htmlFor="endTime" className="mb-1 block text-text-muted">
                    End time
                  </label>
                  <input
                    id="endTime"
                    type="time"
                    value={endTime}
                    disabled={allDay}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-md border border-border px-3 py-2 disabled:bg-bg"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="taskTime" className="mb-1 block text-text-muted">
                  Due time
                </label>
                <input
                  id="taskTime"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-md border border-border px-3 py-2"
                />
              </div>
            )}

            {entryType === "task" && (
              <>
              {isEditMode && editTask && (
                <div>
                  <label htmlFor="taskStatus" className="mb-1 block text-text-muted">
                    Status
                  </label>
                  <select
                    id="taskStatus"
                    value={taskStatus}
                    onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
                    className="w-full rounded-md border border-border px-3 py-2"
                  >
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="taskEnergy" className="mb-1 block text-text-muted">
                  Energy (optional)
                </label>
                <select
                  id="taskEnergy"
                  value={taskEnergyLevel}
                  onChange={(e) =>
                    setTaskEnergyLevel(e.target.value as "" | EnergyTier)
                  }
                  className="w-full rounded-md border border-border px-3 py-2"
                >
                  <option value="">Any / not set</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label htmlFor="duration" className="mb-1 block text-text-muted">
                  Estimated duration (minutes)
                </label>
                <input
                  id="duration"
                  type="number"
                  min={0}
                  max={1440}
                  value={estimatedDurationMinutes}
                  onChange={(e) => setEstimatedDurationMinutes(e.target.value)}
                  className="w-full rounded-md border border-border px-3 py-2"
                />
              </div>
              <div>
                <label htmlFor="linkedEvent" className="mb-1 block text-text-muted">
                  Linked event (optional)
                </label>
                <select
                  id="linkedEvent"
                  value={linkedEventId}
                  onChange={(e) => setLinkedEventId(e.target.value)}
                  className="w-full rounded-md border border-border px-3 py-2"
                >
                  <option value="">None</option>
                  {linkedEvents.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex cursor-pointer items-center justify-between">
                  <span>Recurring task</span>
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsRecurring(checked);
                      if (checked) {
                        setDueDate(plannedDate);
                      }
                    }}
                  />
                </label>
                {isRecurring && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-text-muted">Frequency</label>
                        <select
                          value={recurrenceFreq}
                          onChange={(e) => setRecurrenceFreq(e.target.value as RecurrenceFreq)}
                          className="w-full rounded-md border border-border px-3 py-2"
                        >
                          <option value="DAILY">Daily</option>
                          <option value="WEEKLY">Weekly</option>
                          <option value="MONTHLY">Monthly</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-text-muted">Every</label>
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={recurrenceInterval}
                          onChange={(e) => setRecurrenceInterval(Number(e.target.value))}
                          className="w-full rounded-md border border-border px-3 py-2"
                        />
                      </div>
                    </div>
                    {recurrenceFreq === "WEEKLY" && (
                      <div className="flex flex-wrap gap-2">
                        {WEEKDAY_CODES.map((code) => (
                          <label key={code} className="flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={recurrenceWeekdays.includes(code)}
                              onChange={(e) => {
                                setRecurrenceWeekdays((current) =>
                                  e.target.checked
                                    ? [...current, code]
                                    : current.filter((day) => day !== code),
                                );
                              }}
                            />
                            {WEEKDAY_LABELS[code]}
                          </label>
                        ))}
                      </div>
                    )}
                    <div>
                      <label className="mb-1 block text-text-muted">Repeat until</label>
                      <input
                        type="date"
                        value={recurrenceUntil}
                        min={plannedDate}
                        onChange={(e) => setRecurrenceUntil(e.target.value)}
                        className="w-full rounded-md border border-border px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-text-muted">Overdue policy</label>
                      <select
                        value={overduePolicy}
                        onChange={(e) => setOverduePolicy(e.target.value as TaskOverduePolicy)}
                        className="w-full rounded-md border border-border px-3 py-2"
                      >
                        <option value="keep_overdue">Keep overdue</option>
                        <option value="skip_expired">Skip expired</option>
                        <option value="carry_forward">Carry forward</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
              </>
            )}

            {entryType === "event" && (
              <div className="space-y-2 pt-1">
                <label className="flex cursor-pointer items-center justify-between">
                  <span>All day event</span>
                  <input
                    type="checkbox"
                    checked={allDay}
                    onChange={(e) => setAllDay(e.target.checked)}
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between">
                  <span>Recurring event</span>
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                  />
                </label>
                {isRecurring && (
                  <div className="space-y-2 rounded-md border border-border p-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="recurrenceFreq" className="mb-1 block text-text-muted">
                          Frequency
                        </label>
                        <select
                          id="recurrenceFreq"
                          value={recurrenceFreq}
                          onChange={(e) => setRecurrenceFreq(e.target.value as RecurrenceFreq)}
                          className="w-full rounded-md border border-border px-3 py-2"
                        >
                          <option value="DAILY">Daily</option>
                          <option value="WEEKLY">Weekly</option>
                          <option value="MONTHLY">Monthly</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="recurrenceInterval" className="mb-1 block text-text-muted">
                          Every
                        </label>
                        <input
                          id="recurrenceInterval"
                          type="number"
                          min={1}
                          max={99}
                          value={recurrenceInterval}
                          onChange={(e) => setRecurrenceInterval(Number(e.target.value))}
                          className="w-full rounded-md border border-border px-3 py-2"
                        />
                      </div>
                    </div>
                    {recurrenceFreq === "WEEKLY" && (
                    <div>
                      <span className="mb-1 block text-text-muted">Repeat on</span>
                      <div className="flex flex-wrap gap-2">
                        {WEEKDAY_CODES.map((code) => (
                          <label key={code} className="flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={recurrenceWeekdays.includes(code)}
                              onChange={(e) => {
                                setRecurrenceWeekdays((current) => {
                                  if (e.target.checked) {
                                    return [...current, code];
                                  }
                                  return current.filter((day) => day !== code);
                                });
                              }}
                            />
                            {WEEKDAY_LABELS[code]}
                          </label>
                        ))}
                      </div>
                    </div>
                    )}
                    <div>
                      <label htmlFor="recurrenceUntil" className="mb-1 block text-text-muted">
                        Repeat until
                      </label>
                      <input
                        id="recurrenceUntil"
                        type="date"
                        value={recurrenceUntil}
                        min={startDate}
                        onChange={(e) => setRecurrenceUntil(e.target.value)}
                        className="w-full rounded-md border border-border px-3 py-2"
                      />
                    </div>
                    <div>
                      <label htmlFor="timezone" className="mb-1 block text-text-muted">
                        Timezone
                      </label>
                      <input
                        id="timezone"
                        type="text"
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="w-full rounded-md border border-border px-3 py-2"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <p className="mt-4 text-sm text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="mt-6 flex items-center justify-between gap-3">
            {isEditMode ? (
              <div className="space-y-2">
                {(editEvent?.occurrence_start_at || editTask?.occurrence_date) && (
                  <fieldset className="text-xs text-text-muted">
                    <legend className="mb-1 font-medium">Apply changes to</legend>
                    <label className="mr-3 inline-flex items-center gap-1">
                      <input
                        type="radio"
                        name="editScope"
                        checked={editScope === "occurrence"}
                        onChange={() => setEditScope("occurrence")}
                      />
                      This occurrence
                    </label>
                    <label className="mr-3 inline-flex items-center gap-1">
                      <input
                        type="radio"
                        name="editScope"
                        checked={editScope === "future"}
                        onChange={() => setEditScope("future")}
                      />
                      This and future
                    </label>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="radio"
                        name="editScope"
                        checked={editScope === "series"}
                        onChange={() => setEditScope("series")}
                      />
                      Entire series
                    </label>
                  </fieldset>
                )}
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={saving}
                  className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-danger hover:bg-danger-muted disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => handleSave(entryType)}
              disabled={saving}
              className="rounded-md bg-today px-4 py-2 text-sm font-medium text-bg hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Saving…" : `Save ${entryType === "event" ? "Event" : "Task"}`}
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
