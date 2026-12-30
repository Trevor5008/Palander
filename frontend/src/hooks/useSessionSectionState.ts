import { useCallback, useState } from "react";

const STORAGE_KEY = "palander.dailyExecution.sections";

export type DailyExecutionSectionId =
  | "domainCoverage"
  | "objectiveActivity"
  | "timeBlocks"
  | "radar72h"
  | "today"
  | "overdue"
  | "completed";

export type SectionOpenMap = Record<DailyExecutionSectionId, boolean>;

function readStored(): Partial<SectionOpenMap> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<SectionOpenMap>;
  } catch {
    return {};
  }
}

function writeStored(map: SectionOpenMap) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota / private mode
  }
}

export function useSessionSectionState(defaults: SectionOpenMap) {
  const [openMap, setOpenMap] = useState<SectionOpenMap>(() => ({
    ...defaults,
    ...readStored(),
  }));

  const isOpen = useCallback(
    (id: DailyExecutionSectionId) => {
      if (id in openMap) return openMap[id];
      return defaults[id];
    },
    [openMap, defaults],
  );

  const setOpen = useCallback((id: DailyExecutionSectionId, open: boolean) => {
    setOpenMap((prev) => {
      const next = { ...prev, [id]: open };
      writeStored(next);
      return next;
    });
  }, []);

  const toggle = useCallback((id: DailyExecutionSectionId) => {
    setOpenMap((prev) => {
      const current = id in prev ? prev[id] : defaults[id];
      const next = { ...prev, [id]: !current };
      writeStored(next);
      return next;
    });
  }, [defaults]);

  const applyCompact = useCallback(() => {
    setOpenMap((prev) => {
      const next: SectionOpenMap = {
        ...prev,
        domainCoverage: false,
        objectiveActivity: false,
        timeBlocks: false,
        radar72h: false,
        overdue: false,
        today: true,
        completed: false,
      };
      writeStored(next);
      return next;
    });
  }, []);

  return { isOpen, setOpen, toggle, applyCompact };
}