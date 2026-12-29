import { useMemo } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { AddEntryButton } from "../AddEntryButton";
import { domainDotClassById } from "../../constants/domainColors";
import { useDomains } from "../../hooks/useDomains";
import { useEntriesRange } from "../../hooks/useEntriesRange";
import { useEventTaskModal } from "../../hooks/useEventTaskModal";
import { useSelectedDateParam } from "../../hooks/useSelectedDateParam";
import { EventModal } from "../../modals/EventModal";
import type { DomainRead, TaskRead } from "../../types/api";
import { endOfDay, isAllDayEvent, toApiDateTime } from "../../utils/apiMappers";
import { formatMonthYear } from "../../utils/calendar";
import { addDays, formatDateForInput, isSameDay, startOfDay, startOfWeek } from "../../utils/date";
import { getEventsForDay } from "../../utils/eventSegments";

const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];
/** More domains than this on one day still show this many dots. */
const MAX_DOTS = 4;

/** Same day number in another month, clamped (Jan 31 + 1 month → Feb 28). */
function shiftMonth(date: Date, months: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

/** Every day shown in the grid: whole weeks covering the month (5 or 6 rows). */
function visibleDays(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const start = startOfWeek(first);
  const weeks = Math.ceil((first.getDay() + last.getDate()) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

function tasksForDay(tasks: TaskRead[], day: Date): TaskRead[] {
  const key = formatDateForInput(day);
  return tasks.filter((t) => t.planned_for === key && t.status !== "cancelled");
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/**
 * Phone version of Monthly: a compact grid with one colored dot per domain on each day
 * fills the top of the screen, and the selected day's events and tasks list below it.
 */
export function MobileMonthView() {
  const today = useMemo(() => startOfDay(new Date()), []);
  const { selectedDate, setSelectedDate } = useSelectedDateParam();
  const domains = useDomains();

  const days = useMemo(() => visibleDays(selectedDate), [selectedDate]);
  const rangeKey = useMemo(
    () =>
      `${formatDateForInput(days[0])}:${formatDateForInput(days[days.length - 1])}`,
    [days],
  );
  const rangeStartIso = useMemo(() => toApiDateTime(days[0]), [rangeKey]);
  const rangeEndIso = useMemo(
    () => toApiDateTime(endOfDay(days[days.length - 1])),
    [rangeKey],
  );
  const { events, tasks, reload } = useEntriesRange(rangeStartIso, rangeEndIso);

  const { showModal, editEvent, editTask, modalDate, openCreate, openEditEvent, openEditTask, closeModal } =
    useEventTaskModal(selectedDate);

  // Distinct domains with something planned, per day, in the order the domains are listed.
  const dotsByDay = useMemo(() => {
    const order = new Map<number, number>(domains.map((d, i) => [d.id, i]));
    const map = new Map<string, number[]>();
    for (const day of days) {
      const ids = new Set<number>();
      getEventsForDay(events, day).forEach((e) => ids.add(e.domain_id));
      tasksForDay(tasks, day).forEach((t) => ids.add(t.domain_id));
      map.set(
        formatDateForInput(day),
        [...ids].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99)),
      );
    }
    return map;
  }, [days, events, tasks, domains]);

  const dayEvents = useMemo(() => {
    const list = getEventsForDay(events, selectedDate);
    // All-day first, then by start time.
    return [...list].sort((a, b) => {
      const aAll = isAllDayEvent(a) ? 0 : 1;
      const bAll = isAllDayEvent(b) ? 0 : 1;
      return aAll - bAll || a.start_at.localeCompare(b.start_at);
    });
  }, [events, selectedDate]);
  const dayTasks = useMemo(() => tasksForDay(tasks, selectedDate), [tasks, selectedDate]);

  const selectedLabel = selectedDate.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-surface">
      {/* Month header */}
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setSelectedDate(shiftMonth(selectedDate, -1))}
          className="rounded p-1.5 text-text-muted hover:bg-bg"
        >
          <ChevronLeftIcon className="size-5" />
        </button>
        <h2 className="min-w-0 flex-1 truncate text-center text-lg text-text">
          {formatMonthYear(selectedDate)}
        </h2>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => setSelectedDate(shiftMonth(selectedDate, 1))}
          className="rounded p-1.5 text-text-muted hover:bg-bg"
        >
          <ChevronRightIcon className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => setSelectedDate(today)}
          className="ml-1 rounded border border-border px-2 py-1 text-sm font-medium text-today hover:bg-bg"
        >
          Today
        </button>
      </div>

      {/* Dot grid */}
      <div className="shrink-0 px-2 pb-2 pt-1">
        <div className="grid grid-cols-7 text-center" aria-hidden>
          {WEEKDAY_INITIALS.map((d, i) => (
            <div key={i} className="py-1 text-[11px] font-medium text-text-muted">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7" role="grid" aria-label={formatMonthYear(selectedDate)}>
          {days.map((day) => {
            const key = formatDateForInput(day);
            const inMonth = day.getMonth() === selectedDate.getMonth();
            const isSelected = isSameDay(day, selectedDate);
            const isToday = isSameDay(day, today);
            const dots = dotsByDay.get(key) ?? [];
            return (
              <button
                key={key}
                type="button"
                role="gridcell"
                aria-selected={isSelected}
                aria-label={`${day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}${dots.length ? `, ${dots.length} domain${dots.length === 1 ? "" : "s"} planned` : ""}`}
                onClick={() => setSelectedDate(day)}
                className="flex h-11 flex-col items-center justify-center gap-1"
              >
                <span
                  className={`flex size-7 items-center justify-center rounded-full text-sm tabular-nums ${
                    isSelected
                      ? "bg-today font-medium text-bg"
                      : isToday
                        ? "font-medium text-today ring-1 ring-today"
                        : inMonth
                          ? "text-text"
                          : "text-text-muted/40"
                  }`}
                >
                  {day.getDate()}
                </span>
                <span className="flex h-1.5 items-center gap-0.5">
                  {dots.slice(0, MAX_DOTS).map((domainId) => (
                    <span
                      key={domainId}
                      className={`size-1.5 rounded-full ${domainDotClassById(domainId, domains)} ${inMonth ? "" : "opacity-40"}`}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected day */}
      <div className="flex shrink-0 items-center justify-between border-t border-border px-3 py-2">
        <h3 className="font-display text-base text-text">{selectedLabel}</h3>
        <AddEntryButton onClick={() => openCreate(selectedDate)} />
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
        {dayEvents.length === 0 && dayTasks.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-muted">Nothing planned for this day.</p>
        ) : (
          <>
            {dayEvents.map((event) => (
              <AgendaRow
                key={`e-${event.id}-${event.occurrence_start_at ?? event.start_at}`}
                title={event.title}
                meta={isAllDayEvent(event) ? "All day" : `${formatTime(event.start_at)} – ${formatTime(event.end_at)}`}
                domainId={event.domain_id}
                domains={domains}
                onClick={() => openEditEvent(event)}
              />
            ))}
            {dayTasks.map((task) => (
              <AgendaRow
                key={`t-${task.id}`}
                title={task.name}
                meta={
                  task.estimated_duration_minutes
                    ? `Task · ${task.estimated_duration_minutes}m est.`
                    : "Task"
                }
                domainId={task.domain_id}
                domains={domains}
                completed={task.status === "completed"}
                onClick={() => openEditTask(task)}
              />
            ))}
          </>
        )}
      </div>

      {showModal && (
        <EventModal
          showAddEventModal={showModal}
          onClose={closeModal}
          defaultDate={modalDate}
          editEvent={editEvent}
          editTask={editTask}
          onSaved={reload}
          onDeleted={reload}
        />
      )}
    </section>
  );
}

type AgendaRowProps = {
  title: string;
  meta: string;
  domainId: number | null | undefined;
  domains: DomainRead[];
  completed?: boolean;
  onClick: () => void;
};

/** One tappable event or task in the selected-day list, edged in its domain color. */
function AgendaRow({ title, meta, domainId, domains, completed = false, onClick }: AgendaRowProps) {
  const dot = domainDotClassById(domainId, domains);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-md border border-border bg-bg px-3 py-2.5 text-left hover:brightness-110 ${completed ? "opacity-45" : ""}`}
    >
      <span className={`h-8 w-1 shrink-0 rounded-full ${dot}`} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm text-text ${completed ? "line-through" : ""}`}>{title}</span>
        <span className="block text-xs text-text-muted">{meta}</span>
      </span>
    </button>
  );
}