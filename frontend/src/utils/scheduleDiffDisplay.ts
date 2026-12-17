import type { DiffPreviewItem, ScheduleDiffBatch, ScheduleDiffPreview } from "../types/scheduleDiff";

const LABEL_KEYS: Record<string, string> = {
  title: "title",
  name: "name",
  status: "status",
  domain_id: "domain",
  target_date: "target date",
  planned_for: "planned for",
  due_at: "due",
  start_at: "start",
  end_at: "end",
};

function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string" && value.includes("T")) {
    try {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString(undefined, {
          dateStyle: "short",
          timeStyle: key.includes("date") && !key.includes("at") ? undefined : "short",
        });
      }
    } catch {
      // fall through
    }
  }
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

function operationHeadline(op: Record<string, unknown>): string {
  const entity = String(op.entity ?? "change");
  const kind = String(op.op ?? "");
  const data = op.data as Record<string, unknown> | undefined;
  const label =
    data?.title ?? data?.name ?? op.client_ref ?? `#${op.id ?? "?"}`;
  return `${kind} ${entity}: ${label}`;
}

export function batchTitle(batch: ScheduleDiffBatch, preview: ScheduleDiffPreview | null): string {
  const ops = batch.operations;
  if (ops.length === 0) return "Empty batch";
  if (ops.length === 1) return operationHeadline(ops[0]);
  const entities = [...new Set(ops.map((o) => String(o.entity ?? "?")))];
  const invalid = preview && !preview.valid ? " (has errors)" : "";
  return `${ops.length} operations (${entities.join(", ")})${invalid}`;
}

export function fieldDiffLines(item: DiffPreviewItem): string[] {
  if (!item.valid && item.errors.length > 0) {
    return item.errors.map((e) => `Error: ${e}`);
  }

  const lines: string[] = [];
  const headline = `${item.op} ${item.entity}${item.client_ref ? ` (${item.client_ref})` : ""}`;
  lines.push(headline);

  if (item.op === "CREATE" && item.after) {
    const keys = Object.keys(item.after).filter((k) => !k.endsWith("_id") || k === "domain_id");
    for (const key of keys.slice(0, 8)) {
      const label = LABEL_KEYS[key] ?? key;
      lines.push(`  ${label}: ${formatValue(key, item.after[key])}`);
    }
    return lines;
  }

  if (item.op === "DELETE" && item.before) {
    const label = item.before.title ?? item.before.name ?? `id ${item.before.id}`;
    lines.push(`  remove: ${formatValue("title", label)}`);
    return lines;
  }

  const before = item.before ?? {};
  const after = item.after ?? {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    if (key === "id" || key === "user_id") continue;
    const b = before[key];
    const a = after[key];
    if (JSON.stringify(b) === JSON.stringify(a)) continue;
    const label = LABEL_KEYS[key] ?? key;
    if (item.op === "UPDATE") {
      lines.push(`  ${label}: ${formatValue(key, b)} → ${formatValue(key, a)}`);
    }
  }
  if (lines.length === 1 && item.valid) {
    lines.push("  (no field changes detected)");
  }
  return lines;
}