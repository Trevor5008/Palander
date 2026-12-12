export type PlanningMobilePane = "board" | "copilot";

type PlanningMobileToggleProps = {
  value: PlanningMobilePane;
  onChange: (pane: PlanningMobilePane) => void;
};

export function PlanningMobileToggle({ value, onChange }: PlanningMobileToggleProps) {
  return (
    <div
      className="flex gap-1 rounded-lg border border-border bg-bg p-1 md:hidden"
      role="tablist"
      aria-label="Planning workspace panes"
    >
      {(
        [
          ["board", "Objectives"],
          ["copilot", "Co-Pilot"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={`btn-chrome flex-1 rounded-md px-3 py-2 text-sm transition-colors ${
            value === id ? "bg-surface text-text shadow-sm" : "text-text-muted hover:text-text"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}