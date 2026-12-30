import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DayTimeline } from "./DayTimeline";
import type { DomainRead, EventRead } from "../types/api";

vi.mock("../hooks/useCurrentTime", () => ({
  useCurrentTime: () => new Date(2026, 5, 10, 12, 0),
}));

function baseEvent(overrides: Partial<EventRead> & Pick<EventRead, "id" | "title">): EventRead {
  return {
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
    ...overrides,
  };
}

const domains: DomainRead[] = [
  { id: 1, name: "School", user_id: 1, exclude_from_neglect: false },
];

describe("DayTimeline overlap lanes", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders concurrent events in separate lanes", () => {
    const events = [
      baseEvent({ id: 1, title: "Feed stray cats" }),
      baseEvent({ id: 2, title: "DSA Practice", start_at: "2026-06-15T16:00:00" }),
    ];

    render(
      <DayTimeline
        selectedDate={new Date(2026, 5, 15)}
        events={events}
        tasks={[]}
        domains={domains}
        objectivesById={new Map()}
        onEditEvent={vi.fn()}
        onEditTask={vi.fn()}
        showDayName={false}
      />,
    );

    expect(screen.getByRole("button", { name: /edit feed stray cats/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /edit dsa practice/i })).toBeInTheDocument();

    const laneBlocks = document.querySelectorAll("[data-lane-column]");
    expect(laneBlocks.length).toBe(2);

    const columns = [...laneBlocks].map((el) => el.getAttribute("data-lane-column"));
    expect(columns).toContain("0");
    expect(columns).toContain("1");
  });

  it("opens edit for the underlying lane event on click", async () => {
    const user = userEvent.setup();
    const onEditEvent = vi.fn();
    const events = [
      baseEvent({ id: 1, title: "Feed stray cats" }),
      baseEvent({ id: 2, title: "DSA Practice" }),
    ];

    render(
      <DayTimeline
        selectedDate={new Date(2026, 5, 15)}
        events={events}
        tasks={[]}
        domains={domains}
        objectivesById={new Map()}
        onEditEvent={onEditEvent}
        onEditTask={vi.fn()}
        showDayName={false}
      />,
    );

    const dsaEdit = screen.getByRole("button", { name: /edit dsa practice/i });
    await user.click(dsaEdit);
    expect(onEditEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 2, title: "DSA Practice" }));
  });
});