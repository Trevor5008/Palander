import { Disclosure, DisclosureButton, DisclosurePanel } from "@headlessui/react";
import { ChevronUpIcon } from "@heroicons/react/24/outline";
import type { StagedBatch } from "../../types/scheduleDiff";
import { batchTitle, fieldDiffLines } from "../../utils/scheduleDiffDisplay";

type DiffManifestDrawerProps = {
  batches: StagedBatch[];
  stagedCount: number;
  previewingId: string | null;
  applyingId: string | null;
  onPreview: (id: string) => void;
  onApply: (id: string) => void;
  onDismiss: (id: string) => void;
};

export function DiffManifestDrawer({
  batches,
  stagedCount,
  previewingId,
  applyingId,
  onPreview,
  onApply,
  onDismiss,
}: DiffManifestDrawerProps) {
  const visible = batches.filter((b) => b.status !== "dismissed");

  return (
    <Disclosure
      as="div"
      className="shrink-0 border-t border-border bg-surface"
      defaultOpen={stagedCount > 0}
    >
      {({ open }) => (
        <>
          <DisclosureButton className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-bg/50">
            <div>
              <p className="type-section">Diff manifest</p>
              <p className="text-xs text-text-muted">
                {stagedCount > 0
                  ? `${stagedCount} staged batch${stagedCount === 1 ? "" : "es"}`
                  : "No staged changes"}
              </p>
            </div>
            <ChevronUpIcon
              className={`size-5 text-text-muted transition-transform ${open ? "" : "rotate-180"}`}
              aria-hidden
            />
          </DisclosureButton>
          <DisclosurePanel className="max-h-56 overflow-y-auto border-t border-border px-4 pb-4 pt-2">
            {visible.length === 0 ? (
              <p className="text-sm text-text-muted">
                Agent proposals will appear here for review before applying.
              </p>
            ) : (
              <ul className="space-y-3">
                {visible.map((batch) => {
                  const canApply =
                    batch.status === "staged" && batch.preview?.valid === true;
                  const previewBusy = previewingId === batch.id;
                  const applyBusy = applyingId === batch.id;
                  return (
                    <li
                      key={batch.id}
                      className="rounded-md border border-border bg-bg p-3 text-sm shadow-tile"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-text">
                            {batchTitle(batch.batch, batch.preview)}
                          </p>
                          {batch.sourceReply && (
                            <p className="mt-1 line-clamp-2 text-xs text-text-muted">
                              {batch.sourceReply}
                            </p>
                          )}
                          {batch.preview?.batch_errors && batch.preview.batch_errors.length > 0 && (
                            <ul className="mt-2 space-y-0.5 text-xs text-red-600">
                              {batch.preview.batch_errors.map((e) => (
                                <li key={e}>{e}</li>
                              ))}
                            </ul>
                          )}
                          {batch.preview?.collision_warnings &&
                            batch.preview.collision_warnings.length > 0 && (
                              <ul className="mt-2 space-y-0.5 text-xs text-amber-700 dark:text-amber-400">
                                {batch.preview.collision_warnings.map((w) => (
                                  <li key={`${w.operation_index}-${w.existing_event_id}`}>
                                    Op {w.operation_index + 1} overlaps “{w.existing_event_title}”
                                  </li>
                                ))}
                              </ul>
                            )}
                          {batch.commitError && (
                            <p className="mt-2 text-xs text-red-600" role="alert">
                              {batch.commitError}
                            </p>
                          )}
                          {batch.preview?.items && batch.preview.items.length > 0 && (
                            <ul className="mt-2 space-y-2 border-t border-border pt-2 font-mono text-[11px] text-text-muted">
                              {batch.preview.items.map((item) => (
                                <li key={item.item_index}>
                                  {fieldDiffLines(item).map((line) => (
                                    <div key={line}>{line}</div>
                                  ))}
                                </li>
                              ))}
                            </ul>
                          )}
                          {!batch.preview && batch.status === "staged" && (
                            <p className="mt-1 text-xs text-text-muted">
                              Run Preview to validate before applying.
                            </p>
                          )}
                          <p className="mt-1 text-[10px] uppercase tracking-wide text-text-muted">
                            {batch.status}
                            {batch.preview && !batch.preview.valid ? " · invalid" : ""}
                          </p>
                        </div>
                        {batch.status === "staged" && (
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={previewBusy || applyBusy}
                              onClick={() => void onPreview(batch.id)}
                              className="rounded border border-border px-2 py-1 text-xs text-text-muted hover:bg-surface disabled:opacity-50"
                            >
                              {previewBusy ? "…" : "Preview"}
                            </button>
                            <button
                              type="button"
                              disabled={!canApply || previewBusy || applyBusy}
                              onClick={() => void onApply(batch.id)}
                              className="btn-chrome rounded border border-today/60 px-2 py-1 text-xs text-today hover:bg-today/10 disabled:opacity-50"
                            >
                              {applyBusy ? "…" : "Apply"}
                            </button>
                            <button
                              type="button"
                              disabled={previewBusy || applyBusy}
                              onClick={() => onDismiss(batch.id)}
                              className="rounded border border-border px-2 py-1 text-xs text-text-muted hover:bg-surface"
                            >
                              Dismiss
                            </button>
                          </div>
                        )}
                        {batch.status === "applied" && (
                          <span className="text-xs text-today">Committed</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </DisclosurePanel>
        </>
      )}
    </Disclosure>
  );
}