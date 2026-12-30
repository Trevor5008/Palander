import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DailyExecutionPane } from "./DailyExecutionPane";
import type { DailyWorkspaceRead, TaskRead } from "../types/api";

const updateTaskMock = vi.fn();

vi.mock("../api", () => ({
  updateTask: (...args: unknown[]) => updateTaskMock(...args),
}));

vi.mock("../hooks/useDomainActivity", () => ({
  useDomainActivity: () => ({ byDomainId: new Map() }),
}));

vi.mock("../hooks/useEnergyCheckIn", () => ({
  useEnergyCheckIn: () => ({
    currentTier: "medium" as const,
    loading: false,
    submitting: false,
    error: null,
    selectTier: vi.fn(),
    refresh: vi.fn(),
  }),
}));

function baseTask(overrides: Partial<TaskRead> & Pick<TaskRead, "id" | "name">): TaskRead {
  return {
    planned_for: "2026-10-28",
    due_at: "2026-10-28T12:00:00Z",
    status: "active",
    completed_at: null,
    is_recurring: false,
    rrule: null,
    timezone: null,
    recurrence_until: null,
    estimated_duration_minutes: 90,
    overdue_policy: "keep_overdue",
    user_id: 1,
    domain_id: 1,
    event_id: null,
    objective_id: 1,
    energy_level: null,
    series_id: null,
    occurrence_date: null,
    ...overrides,
  };
}

const workspaceFixture: DailyWorkspaceRead = {
  date: "2026-10-28",
  today: [
    baseTask({ id: 1, name: "Today standalone", planned_for: "2026-10-28" }),
  ],
  overdue: [
    baseTask({
      id: 42,
      name: "DSA practice",
      planned_for: "2026-10-06",
      due_at: "2026-10-06T12:00:00Z",
      is_recurring: true,
      rrule: "FREQ=DAILY",
      series_id: 42,
      occurrence_date: "2026-10-06",
    }),
  ],
  completed: [
    baseTask({
      id: 99,
      name: "Morning review",
      status: "completed",
      completed_at: "2026-10-28T14:00:00Z",
    }),
  ],
  bundled_blocks: [],
  domain_coverage: [],
  objective_activity: [],
};

function renderPane(
  onChanged = vi.fn(),
  radarTasks: TaskRead[] = [],
) {
  const domainsById = new Map([[1, "career"]]);
  const objectivesById = new Map([[1, "DSA fluency"]]);
  render(
    <DailyExecutionPane
      workspace={workspaceFixture}
      loading={false}
      error={null}
      radarTasks={radarTasks}
      domainsById={domainsById}
      objectivesById={objectivesById}
      onChanged={onChanged}
    />,
  );
  return { onChanged };
}

describe("DailyExecutionPane", () => {
  beforeEach(() => {
    sessionStorage.clear();
    updateTaskMock.mockReset();
    updateTaskMock.mockResolvedValue({});
  });

  afterEach(() => {
    cleanup();
  });

  it("renders 72-hour radar section when expanded", () => {
    const dueSoon = baseTask({
      id: 7,
      name: "Due soon",
      due_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    });
    renderPane(vi.fn(), [dueSoon]);
    expect(screen.getByRole("heading", { name: /72-hour radar/i })).toBeInTheDocument();
    expect(screen.getByText("Due soon")).toBeInTheDocument();
  });

  it("hides domain coverage until expanded", async () => {
    const user = userEvent.setup();
    const domainsById = new Map([[1, "career"]]);
    const ws: DailyWorkspaceRead = {
      ...workspaceFixture,
      domain_coverage: [
        {
          domain_id: 1,
          domain_name: "career",
          scheduled_event_minutes: 0,
          planned_task_count: 1,
          planned_task_minutes: 30,
        },
      ],
    };
    render(
      <DailyExecutionPane
        workspace={ws}
        loading={false}
        error={null}
        domainsById={domainsById}
        objectivesById={new Map()}
        onChanged={vi.fn()}
      />,
    );
    expect(screen.queryByText(/1 tasks/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /domain coverage/i }));
    expect(screen.getByText(/1 tasks/)).toBeInTheDocument();
  });

  it("renders Today, Overdue, and Completed today sections from workspace data", () => {
    renderPane();
    expect(screen.getByRole("heading", { name: /today/i })).toBeInTheDocument();
    expect(screen.getByText("Today standalone")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /overdue \(1\)/i })).toBeInTheDocument();
    expect(screen.getByText("DSA practice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /completed \(1\)/i })).toBeInTheDocument();
  });

  it("completing a recurring overdue occurrence sends occurrence-scoped PATCH and refreshes", async () => {
    const user = userEvent.setup();
    const { onChanged } = renderPane();

    const overdueRow = screen.getByText("DSA practice").closest("li");
    expect(overdueRow).not.toBeNull();
    await user.click(within(overdueRow!).getByRole("button", { name: "Complete" }));

    expect(updateTaskMock).toHaveBeenCalledTimes(1);
    expect(updateTaskMock).toHaveBeenCalledWith(
      42,
      { status: "completed" },
      { scope: "occurrence", occurrence_date: "2026-10-06" },
    );
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("completing a non-recurring today task omits recurrence scope", async () => {
    const user = userEvent.setup();
    renderPane();

    const todayRow = screen.getByText("Today standalone").closest("li");
    expect(todayRow).not.toBeNull();
    await user.click(within(todayRow!).getByRole("button", { name: "Complete" }));

    expect(updateTaskMock).toHaveBeenCalledWith(1, { status: "completed" }, undefined);
  });

  it("mark incomplete restores a completed task to active", async () => {
    const user = userEvent.setup();
    renderPane();

    await user.click(screen.getByRole("button", { name: /completed \(1\)/i }));
    const completedRow = screen.getByText("Morning review").closest("li");
    expect(completedRow).not.toBeNull();
    await user.click(within(completedRow!).getByRole("button", { name: "Mark incomplete" }));

    expect(updateTaskMock).toHaveBeenCalledWith(99, { status: "active" }, undefined);
  });
});