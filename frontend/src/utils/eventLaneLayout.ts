import { TIMED_BLOCK_MIN_DURATION_MS } from "../constants/time";
import type { EventRead, TaskRead } from "../types/api";
import { getTimedSegmentBounds } from "./eventSegments";
import { eventOccurrenceKey } from "./recurrence";
const LANE_GAP_PX = 2;

export type LaneItem = {
  key: string;
  startMs: number;
  endMs: number;
};

export type LaneLayout = {
  column: number;
  columnCount: number;
};

export const DEFAULT_LANE_LAYOUT: LaneLayout = { column: 0, columnCount: 1 };

function intervalsOverlap(a: LaneItem, b: LaneItem): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs;
}

export function layoutTimedLanes(items: LaneItem[]): Map<string, LaneLayout> {
  const valid = items.filter((item) => item.endMs > item.startMs);
  if (valid.length === 0) return new Map();

  const sorted = [...valid].sort(
    (a, b) => a.startMs - b.startMs || b.endMs - a.endMs,
  );

  const columnEnds: number[] = [];
  const columnByKey = new Map<string, number>();

  for (const item of sorted) {
    let column = -1;
    for (let c = 0; c < columnEnds.length; c++) {
      if (columnEnds[c] <= item.startMs) {
        column = c;
        columnEnds[c] = item.endMs;
        break;
      }
    }
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(item.endMs);
    }
    columnByKey.set(item.key, column);
  }

  const parent = valid.map((_, index) => index);

  function find(index: number): number {
    let root = index;
    while (parent[root] !== root) {
      parent[root] = parent[parent[root]!];
      root = parent[root]!;
    }
    return root;
  }

  function unite(a: number, b: number) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  }

  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      if (intervalsOverlap(valid[i]!, valid[j]!)) unite(i, j);
    }
  }

  const maxColumnByCluster = new Map<number, number>();
  for (let i = 0; i < valid.length; i++) {
    const item = valid[i]!;
    const root = find(i);
    const column = columnByKey.get(item.key) ?? 0;
    maxColumnByCluster.set(root, Math.max(maxColumnByCluster.get(root) ?? 0, column));
  }

  const result = new Map<string, LaneLayout>();
  for (let i = 0; i < valid.length; i++) {
    const item = valid[i]!;
    const root = find(i);
    const column = columnByKey.get(item.key) ?? 0;
    const columnCount = (maxColumnByCluster.get(root) ?? column) + 1;
    result.set(item.key, { column, columnCount });
  }

  return result;
}

export function buildLaneItemsForDay(
  events: EventRead[],
  timedTasks: TaskRead[],
  day: Date,
): LaneItem[] {
  const items: LaneItem[] = [];

  for (const event of events) {
    const bounds = getTimedSegmentBounds(event, day);
    if (!bounds) continue;
    const startMs = bounds.segStart.getTime();
    items.push({
      key: eventOccurrenceKey(event),
      startMs,
      endMs: Math.max(bounds.segEnd.getTime(), startMs + TIMED_BLOCK_MIN_DURATION_MS),
    });
  }

  for (const task of timedTasks) {
    const start = new Date(task.due_at);
    const startMs = start.getTime();
    items.push({
      key: `${task.id}-${task.occurrence_date ?? task.planned_for}`,
      startMs,
      endMs: startMs + TIMED_BLOCK_MIN_DURATION_MS,
    });
  }

  return items;
}

export function getLaneLayout(
  lanes: Map<string, LaneLayout>,
  key: string,
): LaneLayout {
  return lanes.get(key) ?? DEFAULT_LANE_LAYOUT;
}

export function laneHorizontalStyle(
  column: number,
  columnCount: number,
  variant: "day" | "week",
): { left: string; width: string } {
  if (columnCount <= 1) {
    if (variant === "day") {
      return { left: "4rem", width: "calc(100% - 4rem - 0.5rem)" };
    }
    return { left: "2px", width: "calc(100% - 4px)" };
  }

  const laneWidthPct = 100 / columnCount;
  if (variant === "week") {
    return {
      left: `calc(${laneWidthPct * column}% + ${LANE_GAP_PX / 2}px)`,
      width: `calc(${laneWidthPct}% - ${LANE_GAP_PX}px)`,
    };
  }

  return {
    left: `calc(4rem + (100% - 4rem - 0.5rem) * ${column / columnCount} + ${LANE_GAP_PX / 2}px)`,
    width: `calc((100% - 4rem - 0.5rem) / ${columnCount} - ${LANE_GAP_PX}px)`,
  };
}