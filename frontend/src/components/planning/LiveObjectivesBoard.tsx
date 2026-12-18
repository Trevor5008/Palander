import { useEffect, useMemo, useState } from "react";
import { createObjective, deleteObjective, updateObjective } from "../../api";
import { formatDomainLabel } from "../../constants/domains";
import { DomainNeglectBadge } from "../DomainNeglectBadge";
import { useDomainActivity } from "../../hooks/useDomainActivity";
import { useDomains } from "../../hooks/useDomains";
import { useObjectives } from "../../hooks/useObjectives";
import type { ObjectiveRead, ObjectiveStatus } from "../../types/api";

const STATUSES: ObjectiveStatus[] = ["active", "paused", "completed", "cancelled"];

type LiveObjectivesBoardProps = {
  refreshToken?: number;
};

export function LiveObjectivesBoard({ refreshToken = 0 }: LiveObjectivesBoardProps) {
  const domains = useDomains();
  const { byDomainId } = useDomainActivity();
  const [showCancelled, setShowCancelled] = useState(false);
  const { objectives, loading, error, reload } = useObjectives();
  useEffect(() => {
    if (refreshToken > 0) {
      void reload();
    }
  }, [refreshToken, reload]);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTargetDate, setDraftTargetDate] = useState("");
  const [draftDomainId, setDraftDomainId] = useState<number | "">("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const visibleObjectives = useMemo(
    () =>
      showCancelled ? objectives : objectives.filter((o) => o.status !== "cancelled"),
    [objectives, showCancelled],
  );

  const byDomain = useMemo(() => {
    const map = new Map<number, ObjectiveRead[]>();
    for (const domain of domains) {
      map.set(domain.id, visibleObjectives.filter((o) => o.domain_id === domain.id));
    }
    return map;
  }, [domains, visibleObjectives]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!draftTitle.trim() || draftDomainId === "") {
      setFormError("Title and domain are required");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await createObjective({
        title: draftTitle.trim(),
        domain_id: draftDomainId,
        target_date: draftTargetDate ? `${draftTargetDate}T00:00:00` : null,
      });
      setDraftTitle("");
      setDraftTargetDate("");
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(objective: ObjectiveRead, status: ObjectiveStatus) {
    await updateObjective(objective.id, { status });
    await reload();
  }

  async function changeTitle(objective: ObjectiveRead, title: string) {
    const trimmed = title.trim();
    if (!trimmed || trimmed === objective.title) return;
    await updateObjective(objective.id, { title: trimmed });
    await reload();
  }

  async function changeTargetDate(objective: ObjectiveRead, value: string) {
    const iso = value ? `${value}T00:00:00` : null;
    const current = objective.target_date?.slice(0, 10) ?? "";
    if (value === current) return;
    await updateObjective(objective.id, { target_date: iso });
    await reload();
  }

  async function remove(objective: ObjectiveRead) {
    if (!window.confirm(`Delete objective "${objective.title}"?`)) return;
    await deleteObjective(objective.id);
    await reload();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-border px-4 py-3">
        <h2 className="font-display text-xl text-text">Live Objectives Board</h2>
        <p className="mt-0.5 text-sm text-text-muted">
          Active objectives by domain—edit inline or add new outcomes.
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
        <form
          onSubmit={handleCreate}
          className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-bg p-4 shadow-tile"
        >
          <div className="min-w-[12rem] flex-1">
            <label htmlFor="obj-title" className="mb-1 block text-xs text-text-muted">
              New objective
            </label>
            <input
              id="obj-title"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="w-full rounded-md border border-border px-3 py-2 text-sm"
              placeholder="Outcome or mission"
            />
          </div>
          <div>
            <label htmlFor="obj-target" className="mb-1 block text-xs text-text-muted">
              Target date
            </label>
            <input
              id="obj-target"
              type="date"
              value={draftTargetDate}
              onChange={(e) => setDraftTargetDate(e.target.value)}
              className="rounded-md border border-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="obj-domain" className="mb-1 block text-xs text-text-muted">
              Domain
            </label>
            <select
              id="obj-domain"
              value={draftDomainId}
              onChange={(e) =>
                setDraftDomainId(e.target.value ? Number(e.target.value) : "")
              }
              className="rounded-md border border-border px-3 py-2 text-sm"
            >
              <option value="">Select…</option>
              {domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {formatDomainLabel(d.name)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn-chrome rounded-md border border-today/60 px-4 py-2 text-sm text-today hover:bg-today/10 disabled:opacity-50"
          >
            Add
          </button>
          {formError && (
            <p className="w-full text-sm text-red-600" role="alert">
              {formError}
            </p>
          )}
        </form>

        <label className="flex items-center gap-2 text-sm text-text-muted">
          <input
            type="checkbox"
            checked={showCancelled}
            onChange={(e) => setShowCancelled(e.target.checked)}
          />
          Show cancelled
        </label>

        {loading && <p className="text-sm text-text-muted">Loading objectives…</p>}
        {error && (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        )}

        <div className="space-y-6">
          {domains.map((domain) => {
            const rows = byDomain.get(domain.id) ?? [];
            return (
              <div
                key={domain.id}
                className="rounded-lg border border-border bg-bg p-4 shadow-tile"
              >
                <h3 className="font-display mb-3 flex flex-wrap items-center gap-2 text-lg text-text">
                  <span>{formatDomainLabel(domain.name)}</span>
                  {byDomainId.get(domain.id)?.neglected && (
                    <DomainNeglectBadge
                      daysSince={byDomainId.get(domain.id)?.days_since_last_completed_activity ?? null}
                    />
                  )}
                </h3>
                {rows.length === 0 ? (
                  <p className="text-sm text-text-muted">No objectives in this domain</p>
                ) : (
                  <ul className="space-y-3">
                    {rows.map((objective) => (
                      <li
                        key={objective.id}
                        className="flex flex-wrap items-center gap-2 border-b border-border pb-3 last:border-0 last:pb-0"
                      >
                        <input
                          defaultValue={objective.title}
                          onBlur={(e) => changeTitle(objective, e.target.value)}
                          className="min-w-[8rem] flex-1 rounded border border-transparent px-2 py-1 text-sm hover:border-border focus:border-border focus:outline-none"
                        />
                        <input
                          type="date"
                          defaultValue={objective.target_date?.slice(0, 10) ?? ""}
                          onBlur={(e) => changeTargetDate(objective, e.target.value)}
                          className="rounded border border-border px-2 py-1 text-xs"
                          aria-label="Target date"
                        />
                        <select
                          value={objective.status}
                          onChange={(e) =>
                            changeStatus(objective, e.target.value as ObjectiveStatus)
                          }
                          className="rounded-md border border-border px-2 py-1 text-xs capitalize"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => remove(objective)}
                          className="text-xs text-danger hover:underline"
                        >
                          Delete
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}