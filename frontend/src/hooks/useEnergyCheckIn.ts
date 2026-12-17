import { useCallback, useEffect, useState } from "react";
import { createEnergyLog, fetchLatestEnergyLog } from "../api";
import type { EnergyTier } from "../types/api";

export function useEnergyCheckIn() {
  const [currentTier, setCurrentTier] = useState<EnergyTier | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const latest = await fetchLatestEnergyLog();
      setCurrentTier(latest?.tier ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load energy");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectTier = useCallback(async (tier: EnergyTier) => {
    setSubmitting(true);
    setError(null);
    const prior = currentTier;
    setCurrentTier(tier);
    try {
      const row = await createEnergyLog(tier);
      setCurrentTier(row.tier);
    } catch (err) {
      setCurrentTier(prior);
      setError(err instanceof Error ? err.message : "Check-in failed");
    } finally {
      setSubmitting(false);
    }
  }, [currentTier]);

  return { currentTier, loading, submitting, error, selectTier, refresh };
}