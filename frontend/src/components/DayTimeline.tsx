import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CurrentTimeIndicator } from "./CurrentTimeIndicator";
import { domainDotClassById, getDomainClassesById } from "../constants/domainColors";
import {
  HOUR_ROW_HEIGHT_CLASS,
  HOUR_SLOTS,
  TIMED_BLOCK_ROW_FRACTION,
  TIMELINE_TOP_PADDING_PX,
  TIMELINE_VIEWPORT_HEIGHT,
} from "../constants/time";
import { useCurrentTime } from "../hooks/useCurrentTime";
import type { DomainRead, EventRead, TaskRead } from "../types/api";
import { partitionEvents } from "../utils/apiMappers";
import { getEventsForDay } from "../utils/eventSegments";
import { formatDayName, isSameDay } from "../utils/date";
import { isSamePlannedDay } from "../utils/apiMappers";
import { eventOccurrenceKey } from "../utils/recurrence";
import {
  buildLaneItemsForDay,
  getLaneLayout,
  laneHorizontalStyle,
  layoutTimedLanes,
} from "../utils/eventLaneLayout";
import {
  getEventBlockStyle,
  getTimeOffsetPx,
  measureRowHeight,
  scrollTimelineToTime,
} from "../utils/timeline";

type DayTimelineProps = {
  selectedDate: Date;
  events: EventRead[];
  tasks: TaskRead[];
  /** All tasks in the loaded range (for bundled-activity counts on event blocks). */
  bundleTasks?: TaskRead[];
  domains: DomainRead[];
  objectivesById: Map<number, string>;
  onEditEvent: (event: EventRead) => void;
  onEditTask: (task: TaskRead) => void;
  showDayName?: boolean;
};

export function DayTimeline({
  selectedDate,
  events,
  tasks,
  bundleTasks,
  domains,
  objectivesById,
  onEditEvent,
  onEditTask,
  showDayName = true,
}: DayTimelineProps) {
  const now = useCurrentTime();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [rowHeight, setRowHeight] = useState(40);
  const pendingVisibleScrollRef = useRef(false);
  const isToday = isSameDay(selectedDate, now);

  const dayEvents = getEventsForDay(events, selectedDate);
  const { timed } = partitionEvents(dayEvents);

  const linkedActivityCountByEvent = useMemo(() => {
    const source = bundleTasks ?? tasks;
    const map = new Map<number, number>();
    for (const task of source) {
      if (task.event_id == null) continue;
      if (!isSamePlannedDay(task.planned_for, selectedDate)) continue;
      map.set(task.event_id, (map.get(task.event_id) ?? 0) + 1);
    }
    return map;
  }, [bundleTasks, tasks, selectedDate]);

  const laneByKey = useMemo(() => {
    const items = buildLaneItemsForDay(timed, tasks, selectedDate);
    return layoutTimedLanes(items);
  }, [timed, tasks, selectedDate]);

  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    setRowHeight(measureRowHeight(container));

    // When mounted inside a hidden mobile tab (display: none), defer auto-scroll
    // until ResizeObserver reports non-zero dimensions on tab switch.
    if (container.clientHeight === 0) {
      pendingVisibleScrollRef.current = isToday;
      return;
    }

    pendingVisibleScrollRef.current = false;
    if (isToday) {
      scrollTimelineToTime(container, now.getHours(), now.getMinutes());
      return;
    }

    container.scrollTop = 0;
  }, [selectedDate, isToday, now.getHours(), now.getMinutes()]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      if (container.clientHeight <= 0) return;
      const nextHeight = measureRowHeight(container);
      setRowHeight((prev) => (prev === nextHeight ? prev : nextHeight));
      if (pendingVisibleScrollRef.current) {
        pendingVisibleScrollRef.current = false;
        scrollTimelineToTime(container, now.getHours(), now.getMinutes());
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [now]);

  function objectiveLabels(objectiveIds: number[]): string | null {
    const labels = objectiveIds
      .map((id) => objectivesById.get(id))
      .filter(Boolean) as string[];
    return labels.length ? labels.join(", ") : null;
  }

  return (
    <>
      {showDayName && (
        <div className="font-display border-b border-border py-2 text-center text-base text-text">
          {formatDayName(selectedDate)}
        </div>
      )}

      <div
        ref={scrollRef}
        className="relative overflow-y-auto"
        style={{ height: TIMELINE_VIEWPORT_HEIGHT }}
      >
        <div className="relative" style={{ paddingTop: TIMELINE_TOP_PADDING_PX }}>
          {isToday && (
            <CurrentTimeIndicator
              hour={now.getHours()}
              minute={now.getMinutes()}
              rowHeight={rowHeight}
            />
          )}

          {tasks.map((task) => {
            const taskKey = `${task.id}-${task.occurrence_date ?? task.planned_for}`;
            const lane = getLaneLayout(laneByKey, taskKey);
            const laneStyle = laneHorizontalStyle(lane.column, lane.columnCount, "day");
            const due = new Date(task.due_at);
            const top = getTimeOffsetPx(due.getHours(), due.getMinutes(), rowHeight);
            const colors = getDomainClassesById(task.domain_id, domains);
            const obj = objectiveLabels(
              task.objective_id != null ? [task.objective_id] : [],
            );
            return (
              <button
                key={taskKey}
                type="button"
                onClick={() => onEditTask(task)}
                data-lane-column={lane.column}
                data-lane-count={lane.columnCount}
                className={`absolute z-10 overflow-hidden text-left ${colors.chip}`}
                style={{
                  top,
                  height: rowHeight * TIMED_BLOCK_ROW_FRACTION,
                  left: laneStyle.left,
                  width: laneStyle.width,
                }}
              >
                {task.name}
                {obj ? ` · ${obj}` : ""}
              </button>
            );
          })}

          {timed.map((event) => {
            const blockStyle = getEventBlockStyle(event, rowHeight, selectedDate);
            if (!blockStyle) return null;
            const { top, height } = blockStyle;
            const colors = getDomainClassesById(event.domain_id, domains);
            const key = eventOccurrenceKey(event);
            const lane = getLaneLayout(laneByKey, key);
            const laneStyle = laneHorizontalStyle(lane.column, lane.columnCount, "day");
            const obj = objectiveLabels(event.objective_ids ?? []);
            const activityCount = linkedActivityCountByEvent.get(event.id) ?? 0;
            const timeLabel = new Date(event.start_at).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            });
            return (
              <div
                key={key}
                role="button"
                tabIndex={0}
                onDoubleClick={() => onEditEvent(event)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onEditEvent(event);
                  }
                }}
                data-lane-column={lane.column}
                data-lane-count={lane.columnCount}
                className={`absolute z-10 overflow-hidden text-left ${colors.block}`}
                style={{ top, height, left: laneStyle.left, width: laneStyle.width }}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <span className="line-clamp-2 font-sans font-medium">
                      <span
                        className={`mr-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full align-middle ${domainDotClassById(event.domain_id, domains)}`}
                      />
                      <span className="tabular-nums">{timeLabel}</span> {event.title}
                    </span>
                    {obj && <div className="truncate font-sans opacity-80">{obj}</div>}
                    {activityCount > 0 && (
                      <div className="truncate font-sans text-[11px] opacity-80">
                        {activityCount} {activityCount === 1 ? "activity" : "activities"}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditEvent(event);
                    }}
                    className="shrink-0 rounded p-0.5 opacity-70 hover:bg-black/10 hover:opacity-100"
                    aria-label={`Edit ${event.title}`}
                  >
                    <PencilSquareIcon className="size-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {HOUR_SLOTS.map(({ hour, label }) => (
            <div key={hour} data-hour={hour} className={`relative flex ${HOUR_ROW_HEIGHT_CLASS}`}>
              <div className="relative w-16 shrink-0">
                <span
                  className={`type-timeline-hour absolute right-2 ${
                    hour === 0 ? "top-0" : "-top-2"
                  }`}
                >
                  {label}
                </span>
              </div>
              <div className="flex-1 border-t border-border" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
