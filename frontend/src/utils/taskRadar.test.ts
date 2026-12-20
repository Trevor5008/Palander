import { describe, expect, it } from "vitest";
import type { TaskRead } from "../types/api";
import { MS_72H, radarTasksFromList, tasksDueWithin72Hours } from "./taskRadar";

function task(overrides: Partial<TaskRead> & Pick<TaskRead, "id" | "due_at">): TaskRead {
  const { id, due_at, ...rest } = overrides;
  return {
    name: "T",
    planned_for: "2026-01-01",
    due_at,
    status: "active",
    completed_at: null,
    is_recurring: false,
    rrule: null,
    timezone: null,
    recurrence_until: null,
    estimated_duration_minutes: null,
    overdue_policy: "keep_overdue",
    user_id: 1,
    domain_id: 1,
    event_id: null,
    objective_id: null,
    energy_level: null,
    series_id: null,
    occurrence_date: null,
    ...rest,
    id,
  };
}

describe("tasksDueWithin72Hours", () => {
  const now = new Date("2026-06-01T12:00:00Z");

  it("includes overdue and due within 72h active tasks", () => {
    const tasks = [
      task({ id: 1, due_at: "2026-05-31T12:00:00Z" }),
      task({ id: 2, due_at: "2026-06-02T12:00:00Z" }),
      task({ id: 3, due_at: "2026-06-04T11:00:00Z" }),
      task({ id: 4, due_at: "2026-06-06T13:00:00Z" }),
      task({ id: 5, due_at: "2026-06-02T12:00:00Z", status: "completed" }),
    ];
    const filtered = tasksDueWithin72Hours(tasks, now);
    expect(filtered.map((t) => t.id)).toEqual([1, 2, 3]);
  });

  it("sorts by urgency in radarTasksFromList", () => {
    const tasks = [
      task({ id: 2, due_at: "2026-06-03T12:00:00Z" }),
      task({ id: 1, due_at: "2026-06-01T10:00:00Z" }),
    ];
    const sorted = radarTasksFromList(tasks, now);
    expect(sorted.map((t) => t.id)).toEqual([1, 2]);
  });

  it("uses 72h window constant", () => {
    expect(MS_72H).toBe(72 * 60 * 60 * 1000);
  });
});