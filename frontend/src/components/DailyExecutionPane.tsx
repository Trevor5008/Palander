import { useEffect, useMemo, useState, type ReactNode } from "react";
import { updateTask, type TaskMutationOptions } from "../api";
import { DomainNeglectBadge } from "./DomainNeglectBadge";
import { getDomainClasses } from "../constants/domainColors";
import { formatDomainLabel } from "../constants/domains";
import { useDomainActivity } from "../hooks/useDomainActivity";
import { useEnergyCheckIn } from "../hooks/useEnergyCheckIn";
import {
  type DailyExecutionSectionId,
  useSessionSectionState,
} from "../hooks/useSessionSectionState";
import type { BundledBlockItem, DailyWorkspaceRead, EnergyTier, EventRead, TaskRead } from "../types/api";
import { energyLevelLabel, energyMatchState } from "../utils/taskEnergy";

const OVERDUE_PAGE_SIZE = 10;

type DailyExecutionPaneProps = {
  workspace: DailyWorkspaceRead | null;
  loading: boolean;
  error: string | null;
  radarTasks?: TaskRead[];
  radarLoading?: boolean;
  domainsById: Map<number, string>;
  objectivesById: Map<number, string>;
  onChanged: () => void;
  onEditEvent?: (event: EventRead) => void;
};

function formatBlockTimeRange(startAt: string, endAt: string): string {
  const opts: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
  const start = new Date(startAt).toLocaleTimeString(undefined, opts);
  const end = new Date(endAt).toLocaleTimeString(undefined, opts);
  return `${start}–${end}`;
}

function bundledBlockToEventRead(block: BundledBlockItem): EventRead {
  return {
    id: block.event_id,
    title: block.title,
    start_at: block.start_at,
    end_at: block.end_at,
    is_recurring: false,
    rrule: null,
    timezone: null,
    recurrence_until: null,
    domain_id: block.domain_id,
    user_id: 0,
    objective_ids: [],
    series_id: null,
    occurrence_start_at: null,
  };
}

function formatDueUrgency(dueAt: string, now = new Date()): string {
  const due = new Date(dueAt);
  const diffMs = due.getTime() - now.getTime();
  if (diffMs < 0) {
    const hrs = Math.ceil(Math.abs(diffMs) / (60 * 60 * 1000));
    return hrs < 24 ? `${hrs}h overdue` : `${Math.ceil(hrs / 24)}d overdue`;
  }
  if (diffMs < 60 * 60 * 1000) return "Due within 1h";
  const hrs = Math.ceil(diffMs / (60 * 60 * 1000));
  if (hrs < 24) return `Due in ${hrs}h`;
  const days = Math.ceil(hrs / 24);
  return `Due in ${days}d`;
}

function taskMutationOptions(task: TaskRead): TaskMutationOptions | undefined {
  if (task.occurrence_date) {
    return { scope: "occurrence", occurrence_date: task.occurrence_date };
  }
  return undefined;
}

function TaskRow({
  task,
  domainsById,
  objectivesById,
  onChanged,
  actions,
  energyTier,
  showDueUrgency = false,
}: {
  task: TaskRead;
  domainsById: Map<number, string>;
  objectivesById: Map<number, string>;
  onChanged: () => void;
  actions: "active" | "completed";
  energyTier: EnergyTier | null;
  showDueUrgency?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [moveDate, setMoveDate] = useState(task.planned_for);

  const domainKey = domainsById.get(task.domain_id) ?? "other";
  const domainChipClass = getDomainClasses(domainKey).chip;
  const domainLabel = formatDomainLabel(domainKey);
  const objectiveLabels = (task.objective_id != null ? [task.objective_id] : [])
    .map((id) => objectivesById.get(id))
    .filter(Boolean);

  async function patch(body: Parameters<typeof updateTask>[1]) {
    setBusy(true);
    try {
      await updateTask(task.id, body, taskMutationOptions(task));
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  const completedStyle = actions === "completed" ? "opacity-45 line-through" : "";
  const match = energyMatchState(task, energyTier);
  const energyRowClass =
    actions === "active" && match === "match"
      ? "ring-1 ring-today/50"
      : actions === "active" && match === "mismatch"
        ? "opacity-70"
        : "";

  return (
    <li
      className={`shadow-tile rounded-md border border-border bg-surface px-3 py-2 text-sm ${completedStyle} ${energyRowClass}`}
    >
      {match === "match" && <span className="sr-only">Energy fit</span>}
      <div className="font-sans font-medium text-text">{task.name}</div>
      {showDueUrgency && actions === "active" && (
        <p className="mt-0.5 text-xs text-text-muted">{formatDueUrgency(task.due_at)}</p>
      )}
      <div className="mt-1 flex flex-wrap gap-1">
        <span className={`inline-block px-1.5 py-0.5 ${domainChipClass}`}>{domainLabel}</span>
        {objectiveLabels.map((label) => (
          <span
            key={label}
            className="font-sans rounded-sm border border-border bg-bg px-1.5 py-0.5 text-[11px] text-text-muted"
          >
            {label}
          </span>
        ))}
        {task.estimated_duration_minutes != null && task.estimated_duration_minutes > 0 && (
          <span className="font-sans rounded-sm border border-border bg-bg px-1.5 py-0.5 text-[11px] text-text-muted">
            {task.estimated_duration_minutes}m est.
          </span>
        )}
        {task.energy_level != null && (
          <span className="font-sans rounded-sm border border-border bg-bg px-1.5 py-0.5 text-[11px] text-text-muted">
            {energyLevelLabel(task.energy_level)} energy
          </span>
        )}
      </div>
      {actions === "active" && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ status: "completed" })}
            className="btn-chrome rounded border border-today/60 px-2 py-1 text-sm text-today hover:bg-today/10 disabled:opacity-50"
          >
            Complete
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ status: "cancelled" })}
            className="btn-chrome rounded border border-border px-2 py-1 text-sm hover:bg-surface disabled:opacity-50"
          >
            Cancel
          </button>
          <label className="flex items-center gap-1">
            Move to
            <input
              type="date"
              value={moveDate}
              onChange={(e) => setMoveDate(e.target.value)}
              className="rounded border border-border px-1 py-0.5"
            />
            <button
              type="button"
              disabled={busy || moveDate === task.planned_for}
              onClick={() => patch({ planned_for: moveDate })}
              className="rounded border border-border px-2 py-1 hover:bg-surface disabled:opacity-50"
            >
              Save
            </button>
          </label>
        </div>
      )}
      {actions === "completed" && (
        <div className="mt-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ status: "active" })}
            className="btn-chrome rounded border border-today/60 px-2 py-1 text-sm text-today hover:bg-today/10 disabled:opacity-50"
          >
            Mark incomplete
          </button>
        </div>
      )}
    </li>
  );
}

function CollapsibleSection({
  sectionId,
  title,
  countLabel,
  empty,
  open,
  onToggle,
  children,
  headingLevel = "h3",
}: {
  sectionId: DailyExecutionSectionId;
  title: string;
  countLabel?: string;
  empty?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  headingLevel?: "h2" | "h3";
}) {
  const Heading = headingLevel;
  const label = countLabel ? `${title} ${countLabel}` : title;

  return (
    <section className="shrink-0" data-section={sectionId}>
      <button
        type="button"
        onClick={onToggle}
        className="type-section mb-2 flex w-full items-center justify-between text-left hover:text-text"
        aria-expanded={open}
      >
        <Heading className="type-section">{label}</Heading>
        <span className="normal-case tracking-normal text-xs text-text-muted">
          {open ? "Hide" : "Show"}
        </span>
      </button>
      {open ? (
        children
      ) : empty ? (
        <p className="text-sm text-text-muted">{empty}</p>
      ) : null}
    </section>
  );
}

export function DailyExecutionPane({
  workspace,
  loading,
  error,
  radarTasks = [],
  radarLoading = false,
  domainsById,
  objectivesById,
  onChanged,
  onEditEvent,
}: DailyExecutionPaneProps) {
  const { byDomainId } = useDomainActivity();
  const { currentTier: energyTier } = useEnergyCheckIn();
  const [overdueVisibleCount, setOverdueVisibleCount] = useState(OVERDUE_PAGE_SIZE);

  const sectionDefaults = useMemo(
    () => ({
      domainCoverage: false,
      objectiveActivity: false,
      timeBlocks: (workspace?.bundled_blocks.length ?? 0) > 0,
      radar72h: radarTasks.length > 0,
      today: true,
      overdue: (workspace?.overdue.length ?? 0) > 0,
      completed: false,
    }),
    [radarTasks.length, workspace?.bundled_blocks.length, workspace?.overdue.length],
  );

  const { isOpen, toggle, applyCompact } = useSessionSectionState(sectionDefaults);

  useEffect(() => {
    setOverdueVisibleCount(OVERDUE_PAGE_SIZE);
  }, [workspace?.date]);

  if (loading && !workspace) {
    return <p className="p-4 text-sm text-text-muted">Loading execution workspace…</p>;
  }
  if (error) {
    return (
      <p className="p-4 text-sm text-red-600" role="alert">
        {error}
      </p>
    );
  }
  if (!workspace) {
    return null;
  }

  const overdueTotal = workspace.overdue.length;
  const overdueVisible = workspace.overdue.slice(0, overdueVisibleCount);
  const overdueRemaining = overdueTotal - overdueVisible.length;

  const taskRowProps = {
    domainsById,
    objectivesById,
    onChanged,
    energyTier,
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto">
      <div className="space-y-4 p-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={applyCompact}
            className="text-xs text-text-muted hover:text-text"
          >
            Compact view
          </button>
        </div>

        <CollapsibleSection
          sectionId="domainCoverage"
          title="Domain coverage"
          open={isOpen("domainCoverage")}
          onToggle={() => toggle("domainCoverage")}
        >
          <ul className="space-y-1 text-xs text-text">
            {workspace.domain_coverage.map((row) => {
              const telemetry = byDomainId.get(row.domain_id);
              return (
                <li key={row.domain_id} className="flex justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-1">
                    {formatDomainLabel(row.domain_name)}
                    {telemetry?.neglected && (
                      <DomainNeglectBadge daysSince={telemetry.days_since_last_completed_activity} />
                    )}
                  </span>
                  <span className="text-text-muted">
                    {row.scheduled_event_minutes}m events · {row.planned_task_count} tasks
                    {row.planned_task_minutes > 0 ? ` · ${row.planned_task_minutes}m est.` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </CollapsibleSection>

        <CollapsibleSection
          sectionId="objectiveActivity"
          title="Objective activity"
          open={isOpen("objectiveActivity")}
          onToggle={() => toggle("objectiveActivity")}
          empty={
            workspace.objective_activity.length === 0
              ? "No objective-linked work today"
              : undefined
          }
        >
          {workspace.objective_activity.length === 0 ? (
            <p className="text-xs text-text-muted">No objective-linked work today</p>
          ) : (
            <ul className="space-y-1 text-xs text-text">
              {workspace.objective_activity.map((row) => (
                <li key={row.objective_id} className="flex flex-col gap-0.5">
                  <div className="flex justify-between gap-2">
                    <span className="truncate">{row.objective_title}</span>
                    <span className="shrink-0 text-text-muted">
                      {row.completed_task_count}/{row.planned_task_count} tasks
                    </span>
                  </div>
                  {row.scheduled_event_count > 0 && (
                    <span className="text-text-muted">
                      {row.scheduled_event_count} events · {row.scheduled_event_minutes}m scheduled
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CollapsibleSection>

        <CollapsibleSection
          sectionId="timeBlocks"
          title="Time blocks"
          countLabel={
            workspace.bundled_blocks.length > 0
              ? `(${workspace.bundled_blocks.length})`
              : undefined
          }
          open={isOpen("timeBlocks")}
          onToggle={() => toggle("timeBlocks")}
          empty={
            workspace.bundled_blocks.length === 0
              ? "No bundled blocks today"
              : undefined
          }
        >
          {workspace.bundled_blocks.length === 0 ? (
            <p className="text-sm text-text-muted">No bundled blocks today</p>
          ) : (
            <ul className="space-y-3">
              {workspace.bundled_blocks.map((block) => {
                const domainKey = domainsById.get(block.domain_id) ?? "other";
                const domainChipClass = getDomainClasses(domainKey).chip;
                return (
                  <li
                    key={block.event_id}
                    className="shadow-tile rounded-md border border-border bg-surface px-3 py-2 text-sm"
                  >
                    <button
                      type="button"
                      className="w-full text-left font-medium text-text hover:text-today"
                      onClick={() => onEditEvent?.(bundledBlockToEventRead(block))}
                      disabled={!onEditEvent}
                    >
                      {block.title}
                    </button>
                    <p className="mt-0.5 text-xs text-text-muted">
                      {formatBlockTimeRange(block.start_at, block.end_at)}
                    </p>
                    <span className={`mt-1 inline-block px-1.5 py-0.5 ${domainChipClass}`}>
                      {formatDomainLabel(domainKey)}
                    </span>
                    <ul className="mt-2 space-y-1 border-t border-border pt-2">
                      {block.tasks.map((task) => (
                        <TaskRow
                          key={`block-${block.event_id}-${task.id}-${task.occurrence_date ?? ""}`}
                          task={task}
                          {...taskRowProps}
                          actions={task.status === "completed" ? "completed" : "active"}
                        />
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </CollapsibleSection>

        <CollapsibleSection
          sectionId="radar72h"
          title="72-hour radar"
          countLabel={radarTasks.length > 0 ? `(${radarTasks.length})` : undefined}
          open={isOpen("radar72h")}
          onToggle={() => toggle("radar72h")}
        >
          {radarLoading && radarTasks.length === 0 ? (
            <p className="text-sm text-text-muted">Loading deadlines…</p>
          ) : radarTasks.length === 0 ? (
            <p className="text-sm text-text-muted">No active deadlines in the next 72 hours</p>
          ) : (
            <ul className="space-y-2">
              {radarTasks.map((task) => (
                <TaskRow
                  key={`radar-${task.id}-${task.occurrence_date ?? task.planned_for}`}
                  task={task}
                  {...taskRowProps}
                  actions="active"
                  showDueUrgency
                />
              ))}
            </ul>
          )}
        </CollapsibleSection>

        <CollapsibleSection
          sectionId="today"
          title="Today"
          open={isOpen("today")}
          onToggle={() => toggle("today")}
        >
          {workspace.today.length === 0 ? (
            <p className="text-sm text-text-muted">Nothing planned for this day</p>
          ) : (
            <ul className="space-y-2">
              {workspace.today.map((task) => (
                <TaskRow
                  key={`${task.id}-${task.occurrence_date ?? task.planned_for}`}
                  task={task}
                  {...taskRowProps}
                  actions="active"
                />
              ))}
            </ul>
          )}
        </CollapsibleSection>

        <CollapsibleSection
          sectionId="overdue"
          title="Overdue"
          countLabel={overdueTotal > 0 ? `(${overdueTotal})` : undefined}
          open={isOpen("overdue")}
          onToggle={() => toggle("overdue")}
        >
          {overdueTotal === 0 ? (
            <p className="text-sm text-text-muted">No overdue tasks</p>
          ) : (
            <>
              <ul className="space-y-2">
                {overdueVisible.map((task) => (
                  <TaskRow
                    key={`${task.id}-${task.occurrence_date ?? task.planned_for}-od`}
                    task={task}
                    {...taskRowProps}
                    actions="active"
                  />
                ))}
              </ul>
              {overdueRemaining > 0 && (
                <button
                  type="button"
                  className="btn-chrome mt-2 text-sm text-text-muted hover:text-text"
                  onClick={() =>
                    setOverdueVisibleCount((n) => Math.min(n + OVERDUE_PAGE_SIZE, overdueTotal))
                  }
                >
                  Show {Math.min(overdueRemaining, OVERDUE_PAGE_SIZE)} more ({overdueRemaining}{" "}
                  remaining)
                </button>
              )}
            </>
          )}
        </CollapsibleSection>

        <CollapsibleSection
          sectionId="completed"
          title="Completed"
          countLabel={`(${workspace.completed.length})`}
          open={isOpen("completed")}
          onToggle={() => toggle("completed")}
        >
          {workspace.completed.length === 0 ? (
            <p className="text-sm text-text-muted">No completed tasks for this day</p>
          ) : (
            <ul className="max-h-48 space-y-2 overflow-y-auto">
              {workspace.completed.map((task) => (
                <TaskRow
                  key={`${task.id}-${task.occurrence_date ?? task.planned_for}-done`}
                  task={task}
                  {...taskRowProps}
                  actions="completed"
                />
              ))}
            </ul>
          )}
        </CollapsibleSection>
      </div>
    </div>
  );
}