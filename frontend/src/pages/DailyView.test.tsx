import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { DailyView } from "./DailyView";
import type { StagedBatch } from "../types/scheduleDiff";

const mocks = vi.hoisted(() => ({
  isPhone: false,
  stagedBatches: [] as StagedBatch[],
  sending: false,
}));

vi.mock("../hooks/useMediaQuery", () => ({
  useIsPhone: () => mocks.isPhone,
}));

vi.mock("../hooks/useHeightToVisualViewportBottom", () => ({
  useHeightToVisualViewportBottom: () => undefined,
}));

vi.mock("../hooks/useDomains", () => ({
  useDomains: () => [],
}));

vi.mock("../hooks/useObjectives", () => ({
  useObjectives: () => ({ objectives: [] }),
}));

vi.mock("../hooks/useEntriesRange", () => ({
  useEntriesRange: () => ({ events: [], tasks: [], reload: vi.fn() }),
}));

vi.mock("../hooks/useDailyWorkspace", () => ({
  useDailyWorkspace: () => ({
    data: null,
    loading: false,
    error: null,
    reload: vi.fn(),
  }),
}));

vi.mock("../hooks/useDomainActivity", () => ({
  useDomainActivity: () => ({
    items: [],
    byDomainId: new Map(),
    loading: false,
    error: null,
    reload: vi.fn(),
  }),
}));

vi.mock("../hooks/useEnergyCheckIn", () => ({
  useEnergyCheckIn: () => ({
    currentTier: null,
    loading: false,
    submitting: false,
    error: null,
    selectTier: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("../hooks/useRadar72hTasks", () => ({
  useRadar72hTasks: () => ({ tasks: [], loading: false, reload: vi.fn() }),
}));

vi.mock("../hooks/useEventTaskModal", () => ({
  useEventTaskModal: () => ({
    showModal: false,
    editEvent: null,
    editTask: null,
    modalDate: new Date(),
    openCreate: vi.fn(),
    openEditEvent: vi.fn(),
    openEditTask: vi.fn(),
    closeModal: vi.fn(),
  }),
}));

vi.mock("../hooks/useAgentWorkspaceState", () => ({
  useAgentWorkspaceState: () => ({
    messages: [{ id: "1", role: "assistant", content: "Hi", createdAt: "" }],
    batches: mocks.stagedBatches,
    stagedBatches: mocks.stagedBatches,
    sending: mocks.sending,
    chatError: null,
    failedText: null,
    previewingId: null,
    applyingId: null,
    activeDocumentIds: [],
    attachedLabel: null,
    ingesting: false,
    ingestError: null,
    sendMessage: vi.fn(),
    ingestSyllabus: vi.fn(),
    retryLast: vi.fn(),
    previewBatch: vi.fn(),
    applyBatch: vi.fn(),
    dismissBatch: vi.fn(),
  }),
}));

function stagedBatch(id: string): StagedBatch {
  return {
    id,
    status: "staged",
    batch: { operations: [] },
    preview: { valid: true, items: [], batch_errors: [] },
    createdAt: "2026-01-01T00:00:00Z",
  };
}

function renderDaily() {
  return render(
    <MemoryRouter>
      <DailyView />
    </MemoryRouter>,
  );
}

describe("DailyView right panel tabs", () => {
  beforeEach(() => {
    mocks.isPhone = false;
    mocks.stagedBatches = [];
    mocks.sending = false;
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows desktop execution and Pal tabs with one pane visible at a time", async () => {
    const user = userEvent.setup();
    renderDaily();

    const rightTabs = screen.getByRole("tablist", { name: /daily execution and pal/i });
    expect(within(rightTabs).getByRole("tab", { name: /daily execution/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    expect(document.querySelector('[data-daily-pane="pal"]')).toHaveClass("hidden");
    expect(document.querySelector('[data-daily-pane="execution"]')).toHaveClass("flex");

    await user.click(within(rightTabs).getByRole("tab", { name: /^pal/i }));
    expect(document.querySelector('[data-daily-pane="pal"]')).toHaveClass("flex");
    expect(document.querySelector('[data-daily-pane="execution"]')).toHaveClass("hidden");
    expect(screen.getByLabelText(/message pal/i)).toBeInTheDocument();
  });

  it("shows staged badge on Pal tab and Open Pal CTA on execution", async () => {
    mocks.stagedBatches = [stagedBatch("a"), stagedBatch("b")];
    renderDaily();

    const rightTabs = screen.getByRole("tablist", { name: /daily execution and pal/i });
    expect(within(rightTabs).getByText("2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open pal/i })).toBeInTheDocument();
  });

  it("keeps mobile schedule, tasks, and Pal top tabs", () => {
    mocks.isPhone = true;
    renderDaily();

    const mobileTabs = screen.getByRole("tablist", { name: /daily workspace panes/i });
    expect(within(mobileTabs).getByRole("tab", { name: /^schedule$/i })).toBeInTheDocument();
    expect(within(mobileTabs).getByRole("tab", { name: /^tasks$/i })).toBeInTheDocument();
    expect(within(mobileTabs).getByRole("tab", { name: /^pal/i })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: /daily execution and pal/i })).toHaveClass("hidden");
  });
});