import { CoPilotPanel } from "./CoPilotPanel";
import { DiffManifestDrawer } from "./DiffManifestDrawer";
import type { useAgentWorkspaceState } from "../../hooks/useAgentWorkspaceState";

type CoPilotWorkspacePaneProps = Pick<
  ReturnType<typeof useAgentWorkspaceState>,
  | "messages"
  | "sending"
  | "chatError"
  | "sendMessage"
  | "failedText"
  | "retryLast"
  | "batches"
  | "stagedBatches"
  | "previewingId"
  | "applyingId"
  | "previewBatch"
  | "applyBatch"
  | "dismissBatch"
>;

export function CoPilotWorkspacePane({
  messages,
  sending,
  chatError,
  sendMessage,
  failedText,
  retryLast,
  batches,
  stagedBatches,
  previewingId,
  applyingId,
  previewBatch,
  applyBatch,
  dismissBatch,
}: CoPilotWorkspacePaneProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-border md:border-l">
      <CoPilotPanel
        messages={messages}
        sending={sending}
        error={chatError}
        onRetry={failedText ? retryLast : undefined}
        onSend={sendMessage}
      />
      <DiffManifestDrawer
        key={stagedBatches.length > 0 ? "has-staged" : "empty"}
        batches={batches}
        stagedCount={stagedBatches.length}
        previewingId={previewingId}
        applyingId={applyingId}
        onPreview={previewBatch}
        onApply={applyBatch}
        onDismiss={dismissBatch}
      />
    </div>
  );
}