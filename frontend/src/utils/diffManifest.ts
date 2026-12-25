import type { StagedBatch } from "../types/scheduleDiff";

/** Newest-first for manifest display (matches API `created_at` desc). */
export function compareStagedBatchesNewestFirst(a: StagedBatch, b: StagedBatch): number {
  const ta = Date.parse(a.createdAt);
  const tb = Date.parse(b.createdAt);
  if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
  if (Number.isNaN(ta)) return 1;
  if (Number.isNaN(tb)) return -1;
  return tb - ta;
}

export function sortStagedBatchesNewestFirst(batches: StagedBatch[]): StagedBatch[] {
  return [...batches].sort(compareStagedBatchesNewestFirst);
}

export function activeStagedBatches(batches: StagedBatch[]): StagedBatch[] {
  return sortStagedBatchesNewestFirst(batches.filter((b) => b.status === "staged"));
}