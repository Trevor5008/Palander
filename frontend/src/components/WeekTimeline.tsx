import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { CurrentTimeIndicator } from "./CurrentTimeIndicator";
import { WEEKDAY_LABELS } from "../constants/calendar";
import { getDomainClassesById } from "../constants/domainColors";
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
import { partitionTasksForDay } from "../utils/taskTiming";
import { getEventsForDay } from "../utils/eventSegments";
import { eventOccurrenceKey } from "../utils/recurrence";
import { addDays, formatShortMonthDay, isSameDay } from "../utils/date";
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

// Props for the week timeline component
type WeekTimelineProps = {
  weekStart: Date;
  events: EventRead[];
  tasks: TaskRead[];
  domains: DomainRead[];
  onEditEvent: (event: EventRead) => void;
  onEditTask: (task: TaskRead) => void;
};

// Week timeline component
export function WeekTimeline({
  weekStart,
  events,
  tasks,
  domains,
  onEditEvent,
  onEditTask,
}: WeekTimelineProps) {
  const now = useCurrentTime();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [rowHeight, setRowHeight] = useState(40);

  // Calculate the days of the week
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  // Check if today is in the week
  const todayInWeek = days.some((day) => isSameDay(day, now));

  // Scroll to the current time when the component mounts
  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    setRowHeight(measureRowHeight(container));

    if (todayInWeek) {
      scrollTimelineToTime(container, now.getHours(), now.getMinutes());
      return;
    }

    container.scrollTop = 0;
  }, [weekStart, todayInWeek, now.getHours(), now.getMinutes()]);

  const hasAllDayBand = days.some((day) => {
    const dayEvents = getEventsForDay(events, day);
    const hasEvents = partitionEvents(dayEvents).allDay.length > 0;
    const hasTasks = partitionTasksForDay(tasks, day).allDayTasks.length > 0;
    return hasEvents || hasTasks;
  });

  // Render the week timeline
  return (
    <>
      {/* Day column headers */}
      <div className="flex border-b border-border">
        <div className="w-16 shrink-0" />
        <div className="grid flex-1 grid-cols-7">
          {/* Render the day headers */}
          {days.map((day, index) => {
            const isToday = isSameDay(day, now);
            return (
              <div
                key={day.toISOString()}
                className={`border-l border-border py-2 text-center first:border-l-0 ${
                  isToday ? "bg-nav-active-bg" : ""
                }`}
              >
                <div className="font-display text-base text-text-muted">{WEEKDAY_LABELS[index]}</div>
                <div
                  className={`font-display text-base ${isToday ? "text-today" : "text-text"}`}
                >
                  {formatShortMonthDay(day)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* All-day events per column */}
      {hasAllDayBand && (
        <div className="flex border-b border-border">
          <div className="type-section flex w-16 shrink-0 items-start justify-end px-1 pt-2">
            all-day
          </div>
          <div className="grid flex-1 grid-cols-7">
            {/* Render the all-day events */}
            {days.map((day) => {
              const dayEvents = getEventsForDay(events, day);
              const { allDay } = partitionEvents(dayEvents);
              const { allDayTasks } = partitionTasksForDay(tasks, day);
              return (
                <div
                  key={day.toISOString()}
                  className="min-h-8 space-y-0.5 border-l border-border p-1 first:border-l-0"
                >
                  {allDay.map((event) => {
                    const colors = getDomainClassesById(event.domain_id, domains);
                    return (
                      <button
                        key={eventOccurrenceKey(event)}
                        type="button"
                        onClick={() => onEditEvent(event)}
                        className={`block w-full text-left ${colors.chip}`}
                      >
                        {event.title}
                      </button>
                    );
                  })}
                  {allDayTasks.map((task) => {
                    const colors = getDomainClassesById(task.domain_id, domains);
                    return (
                      <button
                        key={`${task.id}-${task.occurrence_date ?? task.planned_for}`}
                        type="button"
                        onClick={() => onEditTask(task)}
                        className={`block w-full text-left ${colors.chip}`}
                      >
                        {task.name}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Timed grid: time gutter + 7 day columns */}
      <div
        ref={scrollRef}
        className="relative overflow-y-auto"
        style={{ height: TIMELINE_VIEWPORT_HEIGHT }}
      >
        <div className="relative flex" style={{ paddingTop: TIMELINE_TOP_PADDING_PX }}>
          <div className="w-16 shrink-0">
            {/* Render the hour labels */}
            {HOUR_SLOTS.map(({ hour, label }) => (
              <div key={hour} data-hour={hour} className={`relative ${HOUR_ROW_HEIGHT_CLASS}`}>
                <span
                  className={`type-timeline-hour absolute right-2 ${
                    hour === 0 ? "top-0" : "-top-2"
                  }`}
                >
                  {label}
                </span>
              </div>
            ))}
          </div>

          <div className="relative min-w-0 flex-1">
            {/* Render the hour dividers */}
            {HOUR_SLOTS.map(({ hour }) => (
              <div
                key={hour}
                data-hour={hour}
                className={`relative ${HOUR_ROW_HEIGHT_CLASS}`}
              >
                <div className="absolute inset-x-0 top-0 border-t border-border" />
              </div>
            ))}

            <div className="absolute inset-0 grid grid-cols-7">
              {/* Render the day columns */}
              {days.map((day) => {
                const isToday = isSameDay(day, now);
                const dayEvents = getEventsForDay(events, day);
                const { timed } = partitionEvents(dayEvents);
                const { timedTasks } = partitionTasksForDay(tasks, day);
                const laneByKey = layoutTimedLanes(
                  buildLaneItemsForDay(timed, timedTasks, day),
                );

                // Render a day column for each day in the week
                return (
                  <div
                    key={day.toISOString()}
                    className="relative border-l border-border first:border-l-0"
                  >
                    {/* Render the current time indicator on current day*/}
                    {isToday && (
                      <CurrentTimeIndicator
                        variant="column"
                        hour={now.getHours()}
                        minute={now.getMinutes()}
                        rowHeight={rowHeight}
                      />
                    )}

                    {/* Render the timed events */}
                    {timed.map((event) => {
                      const blockStyle = getEventBlockStyle(event, rowHeight, day);
                      if (!blockStyle) return null;
                      const { top, height } = blockStyle;
                      const eventKey = eventOccurrenceKey(event);
                      const lane = getLaneLayout(laneByKey, eventKey);
                      const laneStyle = laneHorizontalStyle(lane.column, lane.columnCount, "week");
                      const colors = getDomainClassesById(event.domain_id, domains);
                      return (
                        <button
                          key={`${eventKey}-${day.toISOString()}`}
                          type="button"
                          onClick={() => onEditEvent(event)}
                          data-lane-column={lane.column}
                          data-lane-count={lane.columnCount}
                          className={`absolute z-10 overflow-hidden text-left ${colors.block}`}
                          style={{ top, height, left: laneStyle.left, width: laneStyle.width }}
                        >
                          <span className="line-clamp-3 font-medium">{event.title}</span>
                        </button>
                      );
                    })}

                    {/* Render the tasks */}
                    {timedTasks.map((task) => {
                      // Calculate the top position of the task
                      const due = new Date(task.due_at);
                      const top = getTimeOffsetPx(
                        due.getHours(),
                        due.getMinutes(),
                        rowHeight,
                      );
                      const taskKey = `${task.id}-${task.occurrence_date ?? task.planned_for}`;
                      const lane = getLaneLayout(laneByKey, taskKey);
                      const laneStyle = laneHorizontalStyle(lane.column, lane.columnCount, "week");
                      const colors = getDomainClassesById(task.domain_id, domains);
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
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Tasks with due times shown as chips below header area could go in columns - skip for now unless tasks have times */}
    </>
  );
}
