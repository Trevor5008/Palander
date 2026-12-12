import { useCallback, useMemo, useState } from "react";
import type { ChatMessage, DiffItem } from "../types/agentDiff";

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Co-Pilot is in preview. Describe what you want to change in your objectives or schedule—I will stage proposals in the diff manifest for you to apply.",
  createdAt: new Date().toISOString(),
};

const SEED_DIFFS: DiffItem[] = [
  {
    id: "seed-1",
    label: 'Pause objective "Semester rhythm" until January',
    entityKind: "objective",
    status: "staged",
    summary: "status → paused",
  },
];

export function useAgentWorkspaceState() {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [diffs, setDiffs] = useState<DiffItem[]>(SEED_DIFFS);
  const [sending, setSending] = useState(false);

  const stagedDiffs = useMemo(
    () => diffs.filter((d) => d.status === "staged"),
    [diffs],
  );

  const sendMessage = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const userMsg: ChatMessage = {
      id: newId(),
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);
    await new Promise((r) => setTimeout(r, 400));
    const assistantMsg: ChatMessage = {
      id: newId(),
      role: "assistant",
      content:
        "Got it. I staged a sample change in the diff manifest below—Apply or Dismiss when you are ready. (Live agent wiring comes in a later sprint.)",
      createdAt: new Date().toISOString(),
    };
    setDiffs((prev) => [
      ...prev,
      {
        id: newId(),
        label: `Proposed: ${trimmed.slice(0, 80)}${trimmed.length > 80 ? "…" : ""}`,
        entityKind: "other",
        status: "staged",
        summary: "Preview only — no database changes yet",
      },
    ]);
    setMessages((prev) => [...prev, assistantMsg]);
    setSending(false);
  }, []);

  const applyDiff = useCallback((id: string) => {
    setDiffs((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: "applied" as const } : d)),
    );
  }, []);

  const dismissDiff = useCallback((id: string) => {
    setDiffs((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: "dismissed" as const } : d)),
    );
  }, []);

  return {
    messages,
    diffs,
    stagedDiffs,
    sending,
    sendMessage,
    applyDiff,
    dismissDiff,
  };
}