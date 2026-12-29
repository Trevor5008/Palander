import { useCallback, useEffect, useRef, useState } from "react";
import { fetchEvents, fetchTasks } from "../api";
import type { EventRead, TaskRead } from "../types/api";

export function useEntriesRange(startIso: string, endIso: string) {
  const [events, setEvents] = useState<EventRead[]>([]);
  const [tasks, setTasks] = useState<TaskRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestGenerationRef = useRef(0);

  const reload = useCallback(async () => {
    const generation = ++requestGenerationRef.current;
    setLoading(true);
    setError(null);
    try {
      const [eventData, taskData] = await Promise.all([
        fetchEvents(startIso, endIso),
        fetchTasks(startIso, endIso),
      ]);
      if (generation !== requestGenerationRef.current) {
        return;
      }
      setEvents(eventData);
      setTasks(taskData);
    } catch (err) {
      if (generation !== requestGenerationRef.current) {
        return;
      }
      setEvents([]);
      setTasks([]);
      setError(err instanceof Error ? err.message : "Failed to load entries");
    } finally {
      if (generation === requestGenerationRef.current) {
        setLoading(false);
      }
    }
  }, [startIso, endIso]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { events, tasks, loading, error, reload };
}