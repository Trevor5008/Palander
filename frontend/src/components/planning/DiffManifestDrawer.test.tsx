import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DiffManifestDrawer } from "./DiffManifestDrawer";
import type { StagedBatch } from "../../types/scheduleDiff";

function batch(id: string, title: string, createdAt: string): StagedBatch {
  return {
    id,
    status: "staged",
    batch: {
      operations: [
        {
          entity: "objective",
          op: "CREATE",
          client_ref: id,
          data: { title },
        },
      ],
    },
    preview: {
      valid: true,
      items: [],
      batch_errors: [],
    },
    createdAt,
  };
}

describe("DiffManifestDrawer", () => {
  const handlers = {
    onPreview: vi.fn(),
    onApply: vi.fn(),
    onDismiss: vi.fn(),
  };

  it("lists staged batches newest-first and collapses on toggle", async () => {
    const user = userEvent.setup();
    const staged: StagedBatch[] = [
      batch("older", "Older goal", "2026-01-01T12:00:00Z"),
      batch("newer", "Newer goal", "2026-01-02T12:00:00Z"),
    ];

    render(
      <DiffManifestDrawer
        stagedBatches={staged}
        previewingId={null}
        applyingId={null}
        {...handlers}
      />,
    );

    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText(/CREATE objective: Newer goal/)).toBeInTheDocument();
    expect(within(items[1]).getByText(/CREATE objective: Older goal/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /diff manifest/i }));
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("does not render applied batches when only staged are passed", () => {
    render(
      <DiffManifestDrawer
        stagedBatches={[batch("only", "Only staged", "2026-01-01T12:00:00Z")]}
        previewingId={null}
        applyingId={null}
        {...handlers}
      />,
    );

    expect(screen.queryByText(/committed/i)).not.toBeInTheDocument();
    expect(screen.getByText(/1 staged batch/)).toBeInTheDocument();
  });
});