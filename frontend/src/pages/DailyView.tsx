import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useHeightToVisualViewportBottom } from "../hooks/useHeightToVisualViewportBottom";
import { useIsPhone } from "../hooks/useMediaQuery";
import { AllDayRow } from "../components/AllDayRow";
import { DailyExecutionPane } from "../components/DailyExecutionPane";
import { DateNavBar } from "../components/DateNavBar";
import { DayTimeline } from "../components/DayTimeline";
import { CoPilotWorkspacePane } from "../components/planning/CoPilotWorkspacePane";
import { PaneTabs, type PaneTab } from "../components/ui/PaneTabs";
import { useAgentWorkspaceState } from "../hooks/useAgentWorkspaceState";
import { useDailyWorkspace } from "../hooks/useDailyWorkspace";
import { useRadar72hTasks } from "../hooks/useRadar72hTasks";
import { useDomains } from "../hooks/useDomains";
import { useEntriesRange } from "../hooks/useEntriesRange";
import { useEventTaskModal } from "../hooks/useEventTaskModal";
import { useObjectives } from "../hooks/useObjectives";
import { useSelectedDateParam } from "../hooks/useSelectedDateParam";
import { EventModal } from "../modals/EventModal";
import { endOfDay, partitionEvents, toApiDateTime } from "../utils/apiMappers";
import { addDays, formatDate, formatDateForInput } from "../utils/date";
import { getEventsForDay } from "../utils/eventSegments";
import { allDayBandExcludedTasks, partitionTasksForDay } from "../utils/taskTiming";

type DailyMobilePane = "schedule" | "tasks" | "copilot";
type DesktopRightPane = "execution" | "pal";

function palTabBadge(sending: boolean, stagedCount: number): ReactNode | undefined {
  if (sending) {
    return (
      <span className="size-1.5 animate-pulse rounded-full bg-today">
        <span className="sr-only">(thinking)</span>
      </span>
    );
  }
  if (stagedCount > 0) {
    return (
      <span className="rounded-full bg-today/15 px-1.5 text-[11px] text-today">
        {stagedCount}
        <span className="sr-only"> staged</span>
      </span>
    );
  }
  return undefined;
}

export function DailyView() {
  const { selectedDate, setSelectedDate } = useSelectedDateParam();
  const [mobilePane, setMobilePane] = useState<DailyMobilePane>("tasks");
  const [desktopRightPane, setDesktopRightPane] = useState<DesktopRightPane>("execution");
  const noteDateIso = useMemo(() => formatDateForInput(selectedDate), [selectedDate]);
  const domains = useDomains();
  const { objectives } = useObjectives();
  const workspace = useDailyWorkspace(noteDateIso);
  const radar = useRadar72hTasks();

  const rangeStartIso = useMemo(() => toApiDateTime(selectedDate), [noteDateIso]);
  const rangeEndIso = useMemo(() => toApiDateTime(endOfDay(selectedDate)), [noteDateIso]);
  const { events, tasks, reload: reloadEntries } = useEntriesRange(rangeStartIso, rangeEndIso);

  const {
    showModal,
    editEvent,
    editTask,
    modalDate,
    openCreate,
    openEditEvent,
    openEditTask,
    closeModal,
  } = useEventTaskModal(selectedDate);

  const dayEvents = getEventsForDay(events, selectedDate);
  const { allDay: allDayEvents } = partitionEvents(dayEvents);
  const { allDayTasks, timedTasks } = useMemo(
    () => partitionTasksForDay(tasks, selectedDate),
    [tasks, selectedDate],
  );
  const excludedAllDayTasks = useMemo(
    () => allDayBandExcludedTasks(tasks, selectedDate),
    [tasks, selectedDate],
  );

  const domainsById = useMemo(
    () => new Map(domains.map((d) => [d.id, d.name])),
    [domains],
  );
  const objectivesById = useMemo(
    () => new Map(objectives.map((o) => [o.id, o.title])),
    [objectives],
  );

  const handleChanged = useCallback(() => {
    void workspace.reload();
    void reloadEntries();
    void radar.reload();
  }, [workspace, reloadEntries, radar]);

  const agent = useAgentWorkspaceState({
    focusDate: noteDateIso,
    onCommitSuccess: handleChanged,
    onObjectivesRefresh: handleChanged,
  });

  const stagedCount = agent.stagedBatches.length;
  const palBadge = palTabBadge(agent.sending, stagedCount);
  const mobileTabs: PaneTab<DailyMobilePane>[] = [
    { id: "schedule", label: "Schedule" },
    { id: "tasks", label: "Tasks" },
    { id: "copilot", label: "Pal", badge: palBadge },
  ];

  const desktopRightTabs: PaneTab<DesktopRightPane>[] = [
    { id: "execution", label: "Daily execution" },
    { id: "pal", label: "Pal", badge: palBadge },
  ];

  const isPhone = useIsPhone();

  const showExecution =
    (isPhone && mobilePane === "tasks") || (!isPhone && desktopRightPane === "execution");
  const showPal =
    (isPhone && mobilePane === "copilot") || (!isPhone && desktopRightPane === "pal");

  const openPal = useCallback(() => {
    if (isPhone) setMobilePane("copilot");
    else setDesktopRightPane("pal");
  }, [isPhone]);
  const workspaceGridRef = useRef<HTMLDivElement>(null);
  const workspaceGridHeight = useHeightToVisualViewportBottom(workspaceGridRef, isPhone);

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-surface">
      <DateNavBar
        label={formatDate(selectedDate)}
        onPrev={() => setSelectedDate(addDays(selectedDate, -1))}
        onNext={() => setSelectedDate(addDays(selectedDate, 1))}
        onToday={() => setSelectedDate(new Date())}
        onAdd={() => openCreate(selectedDate)}
        prevLabel="Previous day"
        nextLabel="Next day"
      />

      <PaneTabs
        tabs={mobileTabs}
        value={mobilePane}
        onChange={setMobilePane}
        ariaLabel="Daily workspace panes"
        className="mx-2 mt-2 shrink-0 lg:hidden"
      />

      <div
        ref={workspaceGridRef}
        className={`grid min-h-0 grid-cols-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[2fr_3fr] [&>*]:min-h-0 ${
          workspaceGridHeight === undefined ? "flex-1" : "shrink-0"
        }`}
        style={
          workspaceGridHeight !== undefined
            ? { height: workspaceGridHeight, maxHeight: workspaceGridHeight }
            : undefined
        }
      >
        <div
          className={`${
            mobilePane === "schedule" ? "flex lg:flex" : "hidden lg:flex"
          } min-h-0 min-w-0 flex-col overflow-y-auto lg:overflow-hidden`}
        >
          <AllDayRow
            events={allDayEvents}
            tasks={allDayTasks}
            excludedTasks={excludedAllDayTasks}
            domains={domains}
            objectivesById={objectivesById}
            onEditEvent={openEditEvent}
            onEditTask={openEditTask}
          />
          <DayTimeline
            selectedDate={selectedDate}
            events={events}
            tasks={timedTasks}
            bundleTasks={tasks}
            domains={domains}
            objectivesById={objectivesById}
            onEditEvent={openEditEvent}
            onEditTask={openEditTask}
          />
        </div>

        <div
          className={`${mobilePane === "schedule" ? "hidden" : "flex"} min-h-0 flex-1 flex-col overflow-hidden lg:flex lg:border-l lg:border-border`}
        >
          <PaneTabs
            tabs={desktopRightTabs}
            value={desktopRightPane}
            onChange={setDesktopRightPane}
            ariaLabel="Daily execution and Pal"
            className="mx-2 mt-2 shrink-0 hidden lg:flex"
          />

          <div
            data-daily-pane="execution"
            className={`${showExecution ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 flex-col overflow-hidden`}
          >
            <div className="shrink-0 border-b border-border px-4 py-2 lg:hidden">
              <h2 className="text-base text-text">Daily execution</h2>
            </div>
            {stagedCount > 0 && showExecution ? (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-bg/50 px-4 py-2">
                <p className="text-xs text-text-muted">
                  {stagedCount} staged proposal{stagedCount === 1 ? "" : "s"} in Pal
                </p>
                <button
                  type="button"
                  onClick={openPal}
                  className="shrink-0 rounded border border-today/50 px-2 py-1 text-xs text-today hover:bg-today/10"
                >
                  Open Pal
                </button>
              </div>
            ) : null}
            <div className="min-h-0 flex-1">
              <DailyExecutionPane
                workspace={workspace.data}
                loading={workspace.loading}
                error={workspace.error}
                radarTasks={radar.tasks}
                radarLoading={radar.loading}
                domainsById={domainsById}
                objectivesById={objectivesById}
                onChanged={handleChanged}
                onEditEvent={openEditEvent}
              />
            </div>
          </div>

          <div
            data-daily-pane="pal"
            className={`${showPal ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 flex-col overflow-hidden`}
          >
            <CoPilotWorkspacePane {...agent} />
          </div>
        </div>
      </div>

      <EventModal
        showAddEventModal={showModal}
        onClose={closeModal}
        defaultDate={modalDate}
        editEvent={editEvent}
        editTask={editTask}
        onSaved={handleChanged}
        onDeleted={handleChanged}
      />
    </section>
  );
}