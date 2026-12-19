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

export function partitionTasksForDay(
  tasks: TaskRead[],
  day: Date,
): { allDayTasks: TaskRead[]; timedTasks: TaskRead[] } {
  const allDayTasks: TaskRead[] = [];
  const timedTasks: TaskRead[] = [];
  for (const task of tasks) {
    if (!isSamePlannedDay(task.planned_for, day)) continue;
    if (isUntimedDueAt(task.due_at)) {
      allDayTasks.push(task);
    } else {
      timedTasks.push(task);
    }
  }
  return { allDayTasks, timedTasks };
}