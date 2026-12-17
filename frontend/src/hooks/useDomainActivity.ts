import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchDomainActivity } from "../api";
import type { DomainActivityTelemetry } from "../types/api";

export function useDomainActivity() {
  const [items, setItems] = useState<DomainActivityTelemetry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDomainActivity();
      setItems(data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load domain activity");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const byDomainId = useMemo(() => {
    const map = new Map<number, DomainActivityTelemetry>();
    for (const item of items) {
      map.set(item.domain_id, item);
    }
    return map;
  }, [items]);

  return { items, byDomainId, loading, error, reload };
}