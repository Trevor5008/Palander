import { CoPilotPanel } from "./CoPilotPanel";
import { DiffManifestDrawer } from "./DiffManifestDrawer";
import type { useAgentWorkspaceState } from "../../hooks/useAgentWorkspaceState";

type CoPilotWorkspacePaneProps = Pick<
  ReturnType<typeof useAgentWorkspaceState>,
  "messages" | "sending" | "sendMessage" | "diffs" | "stagedDiffs" | "applyDiff" | "dismissDiff"
>;

export function CoPilotWorkspacePane({
  messages,
  sending,
  sendMessage,
  diffs,
  stagedDiffs,
  applyDiff,
  dismissDiff,
}: CoPilotWorkspacePaneProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-border md:border-l">
      <CoPilotPanel messages={messages} sending={sending} onSend={sendMessage} />
      <DiffManifestDrawer
        diffs={diffs}
        stagedCount={stagedDiffs.length}
        onApply={applyDiff}
        onDismiss={dismissDiff}
      />
    </div>
  );
}