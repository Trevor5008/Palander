import { describe, expect, it } from "vitest";
import type { TaskRead } from "../types/api";
import {
  isAllDayBandEligible,
  isUntimedDueAt,
  partitionTasksForDay,
} from "./taskTiming";

function task(overrides: Partial<TaskRead> & { due_at: string; planned_for: string }): TaskRead {
  return {
    id: 1,
    name: "T",
    status: "active",
    domain_id: 1,
    user_id: 1,
    is_recurring: false,
    rrule: null,
    timezone: null,
    recurrence_until: null,
    objective_id: null,
    event_id: null,
    estimated_duration_minutes: null,
    energy_level: null,
    overdue_policy: "keep_overdue",
    completed_at: null,
    occurrence_date: null,
    series_id: null,
    ...overrides,
  };
}

describe("isUntimedDueAt", () => {
  it("treats local end-of-day 23:59 as untimed", () => {
    const d = new Date(2026, 9, 15, 23, 59, 59);
    expect(isUntimedDueAt(d.toISOString())).toBe(true);
  });

  it("treats local midnight as untimed", () => {
    const d = new Date(2026, 9, 15, 0, 0, 0);
    expect(isUntimedDueAt(d.toISOString())).toBe(true);
  });

  it("treats explicit afternoon time as timed", () => {
    const d = new Date(2026, 9, 15, 14, 30, 0);
    expect(isUntimedDueAt(d.toISOString())).toBe(false);
  });
});

describe("partitionTasksForDay", () => {
  const day = new Date(2026, 9, 15);

  it("splits by planned day and due time", () => {
    const noon = new Date(2026, 9, 15, 12, 0, 0);
    const eod = new Date(2026, 9, 15, 23, 59, 59);
    const { allDayTasks, timedTasks } = partitionTasksForDay(
      [
        task({ id: 1, planned_for: "2026-10-15", due_at: eod.toISOString() }),
        task({ id: 2, planned_for: "2026-10-15", due_at: noon.toISOString() }),
        task({ id: 3, planned_for: "2026-10-16", due_at: eod.toISOString() }),
      ],
      day,
    );
    expect(allDayTasks.map((t) => t.id)).toEqual([1]);
    expect(timedTasks.map((t) => t.id)).toEqual([2]);
  });

  it("excludes event-linked tasks from timed lanes", () => {
    const noon = new Date(2026, 9, 15, 12, 0, 0);
    const { timedTasks } = partitionTasksForDay(
      [
        task({ id: 1, planned_for: "2026-10-15", due_at: noon.toISOString() }),
        task({
          id: 2,
          planned_for: "2026-10-15",
          due_at: noon.toISOString(),
          event_id: 5,
        }),
      ],
      day,
    );
    expect(timedTasks.map((t) => t.id)).toEqual([1]);
  });

  it("excludes completed and event-linked from all-day band", () => {
    const eod = new Date(2026, 9, 15, 23, 59, 59);
    const { allDayTasks } = partitionTasksForDay(
      [
        task({ id: 1, planned_for: "2026-10-15", due_at: eod.toISOString(), status: "active" }),
        task({
          id: 2,
          planned_for: "2026-10-15",
          due_at: eod.toISOString(),
          status: "completed",
        }),
        task({
          id: 3,
          planned_for: "2026-10-15",
          due_at: eod.toISOString(),
          event_id: 99,
        }),
      ],
      day,
    );
    expect(allDayTasks.map((t) => t.id)).toEqual([1]);
  });
});

describe("isAllDayBandEligible", () => {
  it("rejects completed cancelled and event-linked", () => {
    const base = task({ planned_for: "2026-10-15", due_at: new Date(2026, 9, 15, 23, 59).toISOString() });
    expect(isAllDayBandEligible(base)).toBe(true);
    expect(isAllDayBandEligible({ ...base, status: "completed" })).toBe(false);
    expect(isAllDayBandEligible({ ...base, status: "cancelled" })).toBe(false);
    expect(isAllDayBandEligible({ ...base, event_id: 1 })).toBe(false);
  });
});