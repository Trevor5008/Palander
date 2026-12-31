import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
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

  it("keeps non-zero event geometry when mounted hidden and re-measures on ResizeObserver", () => {
    let resizeCb: ResizeObserverCallback | null = null;
    const disconnect = vi.fn();
    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        resizeCb = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {
        disconnect();
      }
    }
    vi.stubGlobal("ResizeObserver", MockResizeObserver);

    const events = [
      baseEvent({
        id: 1,
        title: "Noon Block",
        start_at: "2026-06-10T10:00:00",
        end_at: "2026-06-10T11:00:00",
      }),
    ];

    render(
      <DayTimeline
        selectedDate={new Date(2026, 5, 10)}
        events={events}
        tasks={[]}
        domains={domains}
        objectivesById={new Map()}
        onEditEvent={vi.fn()}
        onEditTask={vi.fn()}
        showDayName={false}
      />,
    );

    const eventEl = screen.getByText(/noon block/i).closest("[data-lane-column]") as HTMLElement;
    // In jsdom offsetHeight is 0 (simulating display: none); fallback 40px keeps height > 0
    expect(parseFloat(eventEl.style.height)).toBe(40);
    expect(parseFloat(eventEl.style.top)).toBeGreaterThan(0);

    // Simulate switching to the Schedule tab: container becomes visible with 60px hour rows
    const hourRow = document.querySelector("[data-hour]") as HTMLElement;
    const scrollContainer = hourRow.parentElement!.parentElement as HTMLDivElement;
    Object.defineProperty(hourRow, "offsetHeight", { value: 60, configurable: true });
    Object.defineProperty(scrollContainer, "clientHeight", { value: 400, configurable: true });
    Object.defineProperty(scrollContainer, "scrollHeight", { value: 1440, configurable: true });

    act(() => {
      resizeCb?.([], {} as ResizeObserver);
    });

    expect(parseFloat(eventEl.style.height)).toBe(60);
    expect(scrollContainer.scrollTop).toBeGreaterThan(0);

    vi.unstubAllGlobals();
  });
});