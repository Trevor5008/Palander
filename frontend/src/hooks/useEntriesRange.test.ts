import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EventRead } from "../types/api";
import { fetchEvents, fetchTasks } from "../api";
import { useEntriesRange } from "./useEntriesRange";

vi.mock("../api", () => ({
  fetchEvents: vi.fn(),
  fetchTasks: vi.fn(),
}));

function event(id: number, title: string, day: string): EventRead {
  return {
    id,
    title,
    domain_id: 1,
    user_id: 1,
    start_at: `${day}T10:00:00`,
    end_at: `${day}T11:00:00`,
    is_recurring: false,
    rrule: null,
    timezone: null,
    recurrence_until: null,
    objective_ids: [],
    series_id: null,
    occurrence_start_at: null,
  };
}

const staleEvent = event(1, "stale", "2025-01-01");
const freshEvent = event(2, "fresh", "2025-01-02");

describe("useEntriesRange", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("ignores stale fetch results when the range changes mid-flight", async () => {
    let resolveStale: (events: EventRead[]) => void = () => undefined;
    const stalePromise = new Promise<EventRead[]>((resolve) => {
      resolveStale = resolve;
    });

    vi.mocked(fetchEvents).mockImplementation((startIso) => {
      if (startIso.startsWith("2025-01-01")) {
        return stalePromise;
      }
      return Promise.resolve([freshEvent]);
    });
    vi.mocked(fetchTasks).mockResolvedValue([]);

    const { result, rerender } = renderHook(
      ({ startIso, endIso }) => useEntriesRange(startIso, endIso),
      {
        initialProps: {
          startIso: "2025-01-01T00:00:00",
          endIso: "2025-01-01T23:59:59",
        },
      },
    );

    await waitFor(() => {
      expect(fetchEvents).toHaveBeenCalledTimes(1);
    });

    rerender({
      startIso: "2025-01-02T00:00:00",
      endIso: "2025-01-02T23:59:59",
    });

    await waitFor(() => {
      expect(result.current.events).toEqual([freshEvent]);
    });

    await act(async () => {
      resolveStale([staleEvent]);
      await Promise.resolve();
    });

    expect(result.current.events).toEqual([freshEvent]);
  });

  it("does not refetch when range ISO keys are unchanged across rerenders", async () => {
    vi.mocked(fetchEvents).mockResolvedValue([]);
    vi.mocked(fetchTasks).mockResolvedValue([]);

    const range = {
      startIso: "2025-03-10T00:00:00",
      endIso: "2025-03-10T23:59:59",
    };

    const { rerender } = renderHook(
      ({ startIso, endIso }) => useEntriesRange(startIso, endIso),
      { initialProps: range },
    );

    await waitFor(() => {
      expect(fetchEvents).toHaveBeenCalledTimes(1);
    });

    rerender({ ...range });
    await act(async () => {
      await Promise.resolve();
    });

    expect(fetchEvents).toHaveBeenCalledTimes(1);
  });
});