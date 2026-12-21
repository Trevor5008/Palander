import { useState } from "react";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { getDomainClassesById } from "../constants/domainColors";
import type { DomainRead, EventRead, TaskRead } from "../types/api";
import { eventOccurrenceKey } from "../utils/recurrence";

type AllDayRowProps = {
  events: EventRead[];
  tasks?: TaskRead[];
  excludedTasks?: TaskRead[];
  domains: DomainRead[];
  objectivesById: Map<number, string>;
  onEditEvent: (event: EventRead) => void;
  onEditTask?: (task: TaskRead) => void;
};

export function AllDayRow({
  events,
  tasks = [],
  excludedTasks = [],
  domains,
  objectivesById,
  onEditEvent,
  onEditTask,
}: AllDayRowProps) {
  const [showExcluded, setShowExcluded] = useState(false);
  const hasPrimary = events.length > 0 || tasks.length > 0;
  const hasExcluded = excludedTasks.length > 0;

  if (!hasPrimary && !hasExcluded) return null;

  function taskObjectiveLabel(task: TaskRead): string | null {
    if (task.objective_id == null) return null;
    return objectivesById.get(task.objective_id) ?? null;
  }

  function renderTaskPill(task: TaskRead, muted = false) {
    const colors = getDomainClassesById(task.domain_id, domains);
    const obj = taskObjectiveLabel(task);
    const key = `${task.id}-${task.occurrence_date ?? task.planned_for}${muted ? "-ex" : ""}`;
    return (
      <button
        key={key}
        type="button"
        onClick={() => onEditTask?.(task)}
        className={`${colors.chip} ${muted ? "opacity-50" : ""}`}
      >
        {task.name}
        {obj ? ` · ${obj}` : ""}
      </button>
    );
  }

  return (
    <div className="border-b border-border px-4 py-2">
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="type-section">All day</span>
        {hasExcluded && (
          <button
            type="button"
            onClick={() => setShowExcluded((v) => !v)}
            className="text-xs text-text-muted hover:text-text"
          >
            {showExcluded
              ? `Hide ${excludedTasks.length} completed or event-linked`
              : `Show ${excludedTasks.length} completed or event-linked in band`}
          </button>
        )}
      </div>
      {(hasPrimary || (showExcluded && hasExcluded)) && (
        <div className="flex flex-wrap gap-2">
          {events.map((event) => {
            const colors = getDomainClassesById(event.domain_id, domains);
            const key = eventOccurrenceKey(event);
            const objLabels = (event.objective_ids ?? [])
              .map((id) => objectivesById.get(id))
              .filter(Boolean);
            const obj = objLabels.length ? objLabels.join(", ") : null;
            return (
              <div
                key={key}
                className={`inline-flex items-center gap-1 ${colors.chip}`}
              >
                <button
                  type="button"
                  onDoubleClick={() => onEditEvent(event)}
                  onClick={() => onEditEvent(event)}
                  className="max-w-[14rem] truncate text-left"
                >
                  {event.title}
                  {obj ? ` · ${obj}` : ""}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditEvent(event);
                  }}
                  className="rounded p-0.5 opacity-70 hover:opacity-100"
                  aria-label={`Edit ${event.title}`}
                >
                  <PencilSquareIcon className="size-3.5" />
                </button>
              </div>
            );
          })}
          {tasks.map((task) => renderTaskPill(task))}
          {showExcluded && excludedTasks.map((task) => renderTaskPill(task, true))}
        </div>
      )}
    </div>
  );
}