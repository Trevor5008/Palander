import { useCallback, useEffect, useState } from "react";
import { fetchTasks } from "../api";
import type { TaskRead } from "../types/api";
import { toApiDateTime } from "../utils/apiMappers";
import { MS_72H, radarTasksFromList } from "../utils/taskRadar";

export function useRadar72hTasks() {
  const [tasks, setTasks] = useState<TaskRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const now = new Date();
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now.getTime() + MS_72H);
      const raw = await fetchTasks(toApiDateTime(start), toApiDateTime(end));
      setTasks(radarTasksFromList(raw, now));
    } catch (err) {
      setTasks([]);
      setError(err instanceof Error ? err.message : "Failed to load 72h radar");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { tasks, loading, error, reload };
}