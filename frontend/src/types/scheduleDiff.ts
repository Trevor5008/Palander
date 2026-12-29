export type DiffEntity = "objective" | "event" | "task";
export type DiffOperation = "CREATE" | "UPDATE" | "DELETE";

export type ScheduleDiffBatch = {
  operations: Record<string, unknown>[];
};

export type DiffPreviewItem = {
  item_index: number;
  entity: DiffEntity;
  op: DiffOperation;
  client_ref: string | null;
  valid: boolean;
  errors: string[];
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

export type ScheduleCollisionWarning = {
  operation_index: number;
  existing_event_id: number;
  existing_event_title: string;
  overlap_start: string;
  overlap_end: string;
};

export type ScheduleDiffPreview = {
  valid: boolean;
  items: DiffPreviewItem[];
  batch_errors: string[];
  collision_warnings?: ScheduleCollisionWarning[];
};

export type ScheduleDiffCommitResult = {
  committed: boolean;
  client_ref_map: Record<string, number>;
  errors: string[];
};

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type AgentChatRequest = {
  message: string;
  history?: ChatTurn[];
  document_ids?: number[];
  focus_date?: string;
};

export type PlanningDocumentIngestResponse = {
  id: number;
  title: string;
  chunk_count: number;
};

export type PlanningDocumentRead = {
  id: number;
  title: string;
  source_filename: string | null;
  mime_type: string | null;
  created_at: string;
};

export type AgentChatResponse = {
  reply: string;
  proposed_batch: ScheduleDiffBatch | null;
  preview: ScheduleDiffPreview | null;
  staged_batch_id: string | null;
  llm_parse_errors: string[];
};

export type StagedDiffBatchRead = {
  id: string;
  status: StagedBatchStatus;
  batch: ScheduleDiffBatch;
  preview: ScheduleDiffPreview | null;
  source_reply: string | null;
  source: string | null;
  created_at: string;
  updated_at: string;
};

export type StagedBatchStatus = "staged" | "applied" | "dismissed";

export type StagedBatch = {
  id: string;
  status: StagedBatchStatus;
  batch: ScheduleDiffBatch;
  preview: ScheduleDiffPreview | null;
  sourceReply?: string;
  commitError?: string | null;
  createdAt: string;
};