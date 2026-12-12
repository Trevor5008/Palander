export type ChatRole = "user" | "assistant" | "system";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
};

export type DiffEntityKind = "objective" | "task" | "event" | "other";

export type DiffItemStatus = "staged" | "applied" | "dismissed";

export type DiffItem = {
  id: string;
  label: string;
  entityKind: DiffEntityKind;
  status: DiffItemStatus;
  summary?: string;
};