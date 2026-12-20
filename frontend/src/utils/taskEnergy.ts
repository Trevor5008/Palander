import type { EnergyTier, TaskRead } from "../types/api";

export type EnergyMatchState = "match" | "neutral" | "mismatch";

export function energyMatchState(task: TaskRead, tier: EnergyTier | null): EnergyMatchState {
  if (tier == null || task.energy_level == null) return "neutral";
  if (task.energy_level === tier) return "match";
  return "mismatch";
}

export function energyLevelLabel(level: NonNullable<TaskRead["energy_level"]>): string {
  return level.charAt(0).toUpperCase() + level.slice(1);
}