import type { EnergyTier } from "../types/api";

const TIERS: { tier: EnergyTier; label: string }[] = [
  { tier: "low", label: "Low" },
  { tier: "medium", label: "Med" },
  { tier: "high", label: "High" },
];

type EnergyCheckInControlProps = {
  currentTier: EnergyTier | null;
  disabled?: boolean;
  onSelect: (tier: EnergyTier) => void;
};

export function EnergyCheckInControl({
  currentTier,
  disabled,
  onSelect,
}: EnergyCheckInControlProps) {
  return (
    <div
      className="flex items-center gap-1 rounded-md border border-border p-0.5"
      role="group"
      aria-label="Energy check-in"
    >
      {TIERS.map(({ tier, label }) => {
        const active = currentTier === tier;
        return (
          <button
            key={tier}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onSelect(tier)}
            className={[
              "rounded px-2 py-0.5 text-xs font-medium transition-colors",
              active
                ? "bg-today/15 text-today"
                : "text-text-muted hover:bg-surface hover:text-text",
              disabled ? "opacity-50" : "",
            ].join(" ")}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}