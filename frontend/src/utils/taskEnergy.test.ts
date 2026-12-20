import { describe, expect, it } from "vitest";
import type { TaskRead } from "../types/api";
import { energyMatchState } from "./taskEnergy";

function task(energy_level: TaskRead["energy_level"]): TaskRead {
  return {
    id: 1,
    name: "T",
    planned_for: "2026-01-01",
    due_at: "2026-01-01T12:00:00Z",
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
    energy_level,
    series_id: null,
    occurrence_date: null,
  };
}

describe("energyMatchState", () => {
  it("is neutral when task or user tier is unset", () => {
    expect(energyMatchState(task(null), "medium")).toBe("neutral");
    expect(energyMatchState(task("low"), null)).toBe("neutral");
  });

  it("matches equal tiers", () => {
    expect(energyMatchState(task("high"), "high")).toBe("match");
  });

  it("mismatches different tiers", () => {
    expect(energyMatchState(task("high"), "low")).toBe("mismatch");
  });
});