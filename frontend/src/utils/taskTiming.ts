import type { TaskRead } from "../types/api";
import { isSamePlannedDay } from "./apiMappers";

/** Tasks due at local midnight or 23:59 are treated as all-day (Obsidian-style band). */
export function isUntimedDueAt(dueAt: string): boolean {
  const d = new Date(dueAt);
  const h = d.getHours();
  const m = d.getMinutes();
  const s = d.getSeconds();
  if (h === 0 && m === 0 && s === 0) return true;
  if (h === 23 && m === 59) return true;
  return false;
}

export function isAllDayBandEligible(task: TaskRead): boolean {
  if (task.status === "completed" || task.status === "cancelled") return false;
  if (task.event_id != null) return false;
  return true;
}

/** Bundled sub-activities render inside the parent event, not as timeline lanes. */
export function isTimelineLaneEligible(task: TaskRead): boolean {
  if (task.event_id != null) return false;
  return true;
}

/** Untimed tasks hidden from the default ALL DAY band (completed, cancelled, event-linked). */
export function allDayBandExcludedTasks(tasks: TaskRead[], day: Date): TaskRead[] {
  const excluded: TaskRead[] = [];
  for (const task of tasks) {
    if (!isSamePlannedDay(task.planned_for, day)) continue;
    if (!isUntimedDueAt(task.due_at)) continue;
    if (isAllDayBandEligible(task)) continue;
    excluded.push(task);
  }
  return excluded;
}

export function partitionTasksForDay(
  tasks: TaskRead[],
  day: Date,
): { allDayTasks: TaskRead[]; timedTasks: TaskRead[] } {
  const allDayTasks: TaskRead[] = [];
  const timedTasks: TaskRead[] = [];
  for (const task of tasks) {
    if (!isSamePlannedDay(task.planned_for, day)) continue;
    if (isUntimedDueAt(task.due_at)) {
      if (isAllDayBandEligible(task)) {
        allDayTasks.push(task);
      }
    } else if (isTimelineLaneEligible(task)) {
      timedTasks.push(task);
    }
  }
  return { allDayTasks, timedTasks };
}