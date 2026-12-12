import { Disclosure, DisclosureButton, DisclosurePanel } from "@headlessui/react";
import { ChevronUpIcon } from "@heroicons/react/24/outline";
import type { DiffItem } from "../../types/agentDiff";

type DiffManifestDrawerProps = {
  diffs: DiffItem[];
  stagedCount: number;
  onApply: (id: string) => void;
  onDismiss: (id: string) => void;
};

export function DiffManifestDrawer({
  diffs,
  stagedCount,
  onApply,
  onDismiss,
}: DiffManifestDrawerProps) {
  const visible = diffs.filter((d) => d.status !== "dismissed");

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
                  ? `${stagedCount} staged change${stagedCount === 1 ? "" : "s"}`
                  : "No staged changes"}
              </p>
            </div>
            <ChevronUpIcon
              className={`size-5 text-text-muted transition-transform ${open ? "" : "rotate-180"}`}
              aria-hidden
            />
          </DisclosureButton>
          <DisclosurePanel className="max-h-48 overflow-y-auto border-t border-border px-4 pb-4 pt-2">
            {visible.length === 0 ? (
              <p className="text-sm text-text-muted">
                Agent proposals will appear here for review before applying.
              </p>
            ) : (
              <ul className="space-y-2">
                {visible.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-md border border-border bg-bg p-3 text-sm shadow-tile"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-text">{item.label}</p>
                        {item.summary && (
                          <p className="mt-0.5 text-xs text-text-muted">{item.summary}</p>
                        )}
                        <p className="mt-1 text-[10px] uppercase tracking-wide text-text-muted">
                          {item.entityKind} · {item.status}
                        </p>
                      </div>
                      {item.status === "staged" && (
                        <div className="flex shrink-0 gap-2">
                          <button
                            type="button"
                            onClick={() => onApply(item.id)}
                            className="btn-chrome rounded border border-today/60 px-2 py-1 text-xs text-today hover:bg-today/10"
                          >
                            Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => onDismiss(item.id)}
                            className="rounded border border-border px-2 py-1 text-xs text-text-muted hover:bg-surface"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                      {item.status === "applied" && (
                        <span className="text-xs text-today">Applied (preview)</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </DisclosurePanel>
        </>
      )}
    </Disclosure>
  );
}