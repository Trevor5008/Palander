type DomainNeglectBadgeProps = {
  daysSince: number | null;
};

export function DomainNeglectBadge({ daysSince }: DomainNeglectBadgeProps) {
  const label =
    daysSince === null ? "Neglected" : `Neglected · ${daysSince}d`;

  return (
    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
      {label}
    </span>
  );
}