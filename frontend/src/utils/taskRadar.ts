import type { TaskRead } from "../types/api";

export const MS_72H = 72 * 60 * 60 * 1000;

/** Active tasks whose due_at falls within the next 72 hours from now (includes overdue). */
export function tasksDueWithin72Hours(tasks: TaskRead[], now = new Date()): TaskRead[] {
  const horizon = now.getTime() + MS_72H;
  return tasks.filter((t) => {
    if (t.status !== "active") return false;
    const due = new Date(t.due_at).getTime();
    return due <= horizon;
  });
}

export function sortTasksByUrgency(tasks: TaskRead[]): TaskRead[] {
  return [...tasks].sort(
    (a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime(),
  );
}

export function radarTasksFromList(tasks: TaskRead[], now = new Date()): TaskRead[] {
  return sortTasksByUrgency(tasksDueWithin72Hours(tasks, now));
}