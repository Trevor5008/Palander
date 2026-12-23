import { useRef, useState } from "react";
import { CoPilotWorkspacePane } from "../components/planning/CoPilotWorkspacePane";
import { LiveObjectivesBoard } from "../components/planning/LiveObjectivesBoard";
import {
  PlanningMobileToggle,
  type PlanningMobilePane,
} from "../components/planning/PlanningMobileToggle";
import { useAgentWorkspaceState } from "../hooks/useAgentWorkspaceState";
import { useHeightToVisualViewportBottom } from "../hooks/useHeightToVisualViewportBottom";
import { useIsPhone } from "../hooks/useMediaQuery";

export function PlanningView() {
  const [mobilePane, setMobilePane] = useState<PlanningMobilePane>("board");
  const [objectivesRefreshToken, setObjectivesRefreshToken] = useState(0);
  const agent = useAgentWorkspaceState({
    onObjectivesRefresh: () => setObjectivesRefreshToken((t) => t + 1),
  });

  const isPhone = useIsPhone();
  const workspaceGridRef = useRef<HTMLDivElement>(null);
  const workspaceGridHeight = useHeightToVisualViewportBottom(workspaceGridRef, isPhone);

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden sm:gap-3">
      <header className="shrink-0">
        <h1 className="text-2xl text-text sm:text-3xl">Planning</h1>
        <p className="mt-1 hidden text-sm text-text-muted sm:block">
          Live objectives and Pal—stage changes in the diff manifest before applying.
        </p>
      </header>

      <PlanningMobileToggle value={mobilePane} onChange={setMobilePane} />

      <div
        ref={workspaceGridRef}
        className={`grid min-h-0 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-lg border border-border bg-surface md:grid-cols-2 [&>*]:min-h-0 ${
          workspaceGridHeight === undefined ? "flex-1" : "shrink-0"
        }`}
        style={
          workspaceGridHeight !== undefined
            ? { height: workspaceGridHeight, maxHeight: workspaceGridHeight }
            : undefined
        }
      >
        <div
          className={`min-h-0 overflow-hidden ${mobilePane === "board" ? "flex" : "hidden"} md:flex`}
        >
          <LiveObjectivesBoard refreshToken={objectivesRefreshToken} />
        </div>
        <div
          className={`min-h-0 overflow-hidden ${mobilePane === "copilot" ? "flex min-h-0 flex-1 flex-col" : "hidden"} md:flex md:min-h-0 md:flex-1 md:flex-col`}
        >
          <CoPilotWorkspacePane {...agent} />
        </div>
      </div>
    </section>
  );
}