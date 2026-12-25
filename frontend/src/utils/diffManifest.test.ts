import { describe, expect, it } from "vitest";
import type { StagedBatch } from "../types/scheduleDiff";
import { activeStagedBatches, sortStagedBatchesNewestFirst } from "./diffManifest";

const emptyBatch = { operations: [] };

function stubBatch(
  id: string,
  status: StagedBatch["status"],
  createdAt: string,
): StagedBatch {
  return {
    id,
    status,
    batch: emptyBatch,
    preview: null,
    createdAt,
  };
}

describe("diffManifest ordering", () => {
  it("sorts newest-first by createdAt", () => {
    const batches = [
      stubBatch("old", "staged", "2026-01-01T10:00:00Z"),
      stubBatch("new", "staged", "2026-01-02T10:00:00Z"),
    ];
    expect(sortStagedBatchesNewestFirst(batches).map((b) => b.id)).toEqual(["new", "old"]);
  });

  it("activeStagedBatches excludes applied and dismissed", () => {
    const batches = [
      stubBatch("staged", "staged", "2026-01-03T10:00:00Z"),
      stubBatch("applied", "applied", "2026-01-04T10:00:00Z"),
      stubBatch("dismissed", "dismissed", "2026-01-05T10:00:00Z"),
    ];
    expect(activeStagedBatches(batches).map((b) => b.id)).toEqual(["staged"]);
  });
});