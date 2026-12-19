import { useState } from "react";
import { CoPilotWorkspacePane } from "../components/planning/CoPilotWorkspacePane";
import { LiveObjectivesBoard } from "../components/planning/LiveObjectivesBoard";
import {
  PlanningMobileToggle,
  type PlanningMobilePane,
} from "../components/planning/PlanningMobileToggle";
import { useAgentWorkspaceState } from "../hooks/useAgentWorkspaceState";

export function PlanningView() {
  const [mobilePane, setMobilePane] = useState<PlanningMobilePane>("board");
  const [objectivesRefreshToken, setObjectivesRefreshToken] = useState(0);
  const agent = useAgentWorkspaceState({
    onObjectivesRefresh: () => setObjectivesRefreshToken((t) => t + 1),
  });

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden sm:gap-3">
      <header className="shrink-0">
        <h1 className="text-2xl text-text sm:text-3xl">Planning</h1>
        <p className="mt-1 hidden text-sm text-text-muted sm:block">
          Live objectives and Co-Pilot—stage changes in the diff manifest before applying.
        </p>
      </header>

      <PlanningMobileToggle value={mobilePane} onChange={setMobilePane} />

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-lg border border-border bg-surface md:grid-cols-2">
        <div
          className={`min-h-0 overflow-hidden ${mobilePane === "board" ? "flex" : "hidden"} md:flex`}
        >
          <LiveObjectivesBoard refreshToken={objectivesRefreshToken} />
        </div>
        <div
          className={`min-h-0 overflow-hidden ${mobilePane === "copilot" ? "flex flex-col" : "hidden"} md:flex md:flex-col`}
        >
          <CoPilotWorkspacePane {...agent} />
        </div>
      </div>
    </section>
  );
}