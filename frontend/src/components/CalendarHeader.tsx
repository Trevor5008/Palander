import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";
import { fetchHealth } from "../api";
import { AddEntryButton } from "./AddEntryButton";
import { formatMonthYear } from "../utils/calendar";

// Calendar Header component props
type CalendarHeaderProps = {
  viewDate: Date;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onAdd: () => void;
  onImportSchedule?: () => void;
};

// Calendar Header component
export function CalendarHeader({
  viewDate,
  onPrevMonth,
  onNextMonth,
  onToday,
  onAdd,
  onImportSchedule,
}: CalendarHeaderProps) {
  const [apiStatus, setApiStatus] = useState("checking…");

  // Fetch API health status on mount
  useEffect(() => {
    fetchHealth()
      .then((data) => setApiStatus(data.status))
      .catch(() => setApiStatus("unreachable"));
  }, []);

  // Render the Calendar Header component
  return (
    <>
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Previous month"
            onClick={onPrevMonth}
            className="rounded p-1.5 text-text-muted hover:bg-surface"
          >
            <ChevronLeftIcon className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={onNextMonth}
            className="rounded p-1.5 text-text-muted hover:bg-surface"
          >
            <ChevronRightIcon className="size-5" />
          </button>
          <div>
            <h2 className="font-display text-3xl text-text">Monthly</h2>
            <p className="font-display text-base text-text-muted">{formatMonthYear(viewDate)}</p>
          </div>
          <button
            type="button"
            onClick={onToday}
            className="rounded border border-border px-3 py-1 text-sm font-medium text-today hover:bg-bg"
          >
            Today
          </button>
        </div>
        {apiStatus !== "ok" && apiStatus !== "checking…" && (
          <span role="status" className="rounded bg-danger-muted px-2 py-0.5 text-sm text-danger">
            API {apiStatus}
          </span>
        )}
      </div>
      <div className="mb-3 flex shrink-0 items-center justify-end gap-2">
        {onImportSchedule && (
          <button
            type="button"
            onClick={onImportSchedule}
            className="btn-chrome rounded border border-border px-3 py-1.5 text-sm text-text hover:bg-bg"
          >
            Import schedule
          </button>
        )}
        <AddEntryButton onClick={onAdd} />
      </div>
    </>
  );
}
