import { describe, expect, it } from "vitest";
import { batchTitle, fieldDiffLines } from "./scheduleDiffDisplay";
import type { DiffPreviewItem, ScheduleDiffBatch } from "../types/scheduleDiff";

describe("scheduleDiffDisplay", () => {
  it("batchTitle summarizes multiple operations", () => {
    const batch: ScheduleDiffBatch = {
      operations: [
        { entity: "objective", op: "CREATE", client_ref: "o1" },
        { entity: "task", op: "CREATE", client_ref: "t1" },
      ],
    };
    expect(batchTitle(batch, null)).toContain("2 operations");
  });

  it("fieldDiffLines shows update delta", () => {
    const item: DiffPreviewItem = {
      item_index: 0,
      entity: "objective",
      op: "UPDATE",
      client_ref: null,
      valid: true,
      errors: [],
      before: { id: 1, title: "Old", status: "active" },
      after: { id: 1, title: "New", status: "paused" },
    };
    const lines = fieldDiffLines(item);
    expect(lines.some((l) => l.includes("title"))).toBe(true);
    expect(lines.some((l) => l.includes("status"))).toBe(true);
  });
});