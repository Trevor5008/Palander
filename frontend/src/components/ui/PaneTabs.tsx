import type { ReactNode } from "react";

export type PaneTab<T extends string> = {
  id: T;
  label: string;
  badge?: ReactNode;
};

type PaneTabsProps<T extends string> = {
  tabs: PaneTab<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
};

/** Segmented control for switching workspace panes on narrow screens. */
export function PaneTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  className = "",
}: PaneTabsProps<T>) {
  return (
    <div
      className={`flex gap-1 rounded-lg border border-border bg-bg p-1 ${className}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={`btn-chrome inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm transition-colors ${
            value === tab.id ? "bg-surface text-text shadow-sm" : "text-text-muted hover:text-text"
          }`}
        >
          {tab.label}
          {tab.badge}
        </button>
      ))}
    </div>
  );
}