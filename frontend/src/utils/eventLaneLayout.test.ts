import { describe, expect, it } from "vitest";
import type { EventRead, TaskRead } from "../types/api";
import {
  buildLaneItemsForDay,
  laneHorizontalStyle,
  layoutTimedLanes,
  type LaneItem,
} from "./eventLaneLayout";

const day = new Date(2026, 5, 15);

function item(key: string, startH: number, startM: number, endH: number, endM: number): LaneItem {
  const start = new Date(2026, 5, 15, startH, startM).getTime();
  const end = new Date(2026, 5, 15, endH, endM).getTime();
  return { key, startMs: start, endMs: end };
}

describe("layoutTimedLanes", () => {
  it("assigns two lanes for same start time", () => {
    const lanes = layoutTimedLanes([
      item("a", 16, 0, 17, 0),
      item("b", 16, 0, 17, 0),
    ]);
    expect(lanes.get("a")).toEqual({ column: 0, columnCount: 2 });
    expect(lanes.get("b")).toEqual({ column: 1, columnCount: 2 });
  });

  it("assigns two lanes for partial overlap", () => {
    const lanes = layoutTimedLanes([
      item("a", 16, 0, 17, 0),
      item("b", 16, 30, 17, 30),
    ]);
    expect(lanes.get("a")?.columnCount).toBe(2);
    expect(lanes.get("b")?.columnCount).toBe(2);
    expect(lanes.get("a")?.column).not.toBe(lanes.get("b")?.column);
  });

  it("assigns three lanes for three concurrent events", () => {
    const lanes = layoutTimedLanes([
      item("a", 9, 0, 10, 0),
      item("b", 9, 0, 10, 0),
      item("c", 9, 0, 10, 0),
    ]);
    expect(lanes.get("a")?.columnCount).toBe(3);
    expect(new Set([lanes.get("a")?.column, lanes.get("b")?.column, lanes.get("c")?.column]).size).toBe(
      3,
    );
  });

  it("keeps non-overlapping events full width", () => {
    const lanes = layoutTimedLanes([
      item("a", 9, 0, 10, 0),
      item("b", 11, 0, 12, 0),
    ]);
    expect(lanes.get("a")).toEqual({ column: 0, columnCount: 1 });
    expect(lanes.get("b")).toEqual({ column: 0, columnCount: 1 });
  });

  it("uses three columns when one long event contains two shorter overlaps", () => {
    const lanes = layoutTimedLanes([
      item("long", 14, 0, 18, 0),
      item("a", 15, 0, 16, 0),
      item("b", 15, 0, 16, 0),
    ]);
    expect(lanes.get("long")?.columnCount).toBe(3);
    expect(lanes.get("a")?.columnCount).toBe(3);
    expect(lanes.get("b")?.columnCount).toBe(3);
  });
});

describe("buildLaneItemsForDay", () => {
  it("includes event and task in the same lane set", () => {
    const events: EventRead[] = [
      {
        id: 1,
        title: "Cats",
        start_at: "2026-06-15T16:00:00",
        end_at: "2026-06-15T17:00:00",
        is_recurring: false,
        rrule: null,
        timezone: null,
        recurrence_until: null,
        domain_id: 1,
        user_id: 1,
        objective_ids: [],
        series_id: null,
        occurrence_start_at: null,
      },
    ];
    const tasks: TaskRead[] = [
      {
        id: 2,
        name: "DSA",
        planned_for: "2026-06-15",
        due_at: "2026-06-15T16:00:00",
        status: "active",
        completed_at: null,
        is_recurring: false,
        rrule: null,
        timezone: null,
        recurrence_until: null,
        estimated_duration_minutes: null,
        overdue_policy: "keep_overdue",
        energy_level: null,
        user_id: 1,
        domain_id: 1,
        event_id: null,
        objective_id: null,
        series_id: null,
        occurrence_date: null,
      },
    ];
    const lanes = layoutTimedLanes(buildLaneItemsForDay(events, tasks, day));
    expect(lanes.get("1-2026-06-15T16:00:00")?.columnCount).toBe(2);
    expect(lanes.get("2-2026-06-15")?.columnCount).toBe(2);
  });
});

describe("laneHorizontalStyle", () => {
  it("uses different left offsets per column on day view", () => {
    const a = laneHorizontalStyle(0, 2, "day");
    const b = laneHorizontalStyle(1, 2, "day");
    expect(a.left).not.toBe(b.left);
    expect(a.width).toBe(b.width);
  });
});