import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  commitScheduleDiff,
  fetchStagedBatches,
  ingestPlanningDocument,
  patchStagedBatchStatus,
  postAgentChat,
  previewScheduleDiff,
} from "../api";
import type { ChatMessage } from "../types/agentDiff";
import type { ChatTurn, StagedBatch, StagedDiffBatchRead } from "../types/scheduleDiff";
import { activeStagedBatches } from "../utils/diffManifest";

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Describe what you want to change in your objectives or schedule—I will stage proposals in the diff manifest for you to preview and apply. Attach a syllabus PDF or paste text so Pal can read course details.",
  createdAt: new Date().toISOString(),
};

const STAGED_BATCH_POLL_MS = 30_000;

function stagedBatchFromRead(item: StagedDiffBatchRead): StagedBatch {
  return {
    id: item.id,
    status: item.status,
    batch: item.batch,
    preview: item.preview,
    sourceReply: item.source_reply ?? undefined,
    createdAt: item.created_at,
  };
}

type UseAgentWorkspaceStateOptions = {
  onCommitSuccess?: () => void;
  onObjectivesRefresh?: () => void;
  /** ISO date YYYY-MM-DD for Daily view; anchors Pal schedule context. */
  focusDate?: string;
};

export function useAgentWorkspaceState(options: UseAgentWorkspaceStateOptions = {}) {
  const { onCommitSuccess, onObjectivesRefresh, focusDate } = options;
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [batches, setBatches] = useState<StagedBatch[]>([]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [activeDocumentIds, setActiveDocumentIds] = useState<number[]>([]);
  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [attachedLabel, setAttachedLabel] = useState<string | null>(null);

  const refreshStagedBatches = useCallback(async () => {
    try {
      const items = await fetchStagedBatches();
      setBatches(items.map(stagedBatchFromRead));
    } catch {
      /* keep local state on transient errors */
    }
  }, []);

  useEffect(() => {
    void refreshStagedBatches();
  }, [refreshStagedBatches]);

  useEffect(() => {
    const onFocus = () => {
      void refreshStagedBatches();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshStagedBatches]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") {
        void refreshStagedBatches();
      }
    };
    const id = window.setInterval(tick, STAGED_BATCH_POLL_MS);
    return () => window.clearInterval(id);
  }, [refreshStagedBatches]);

  const stagedBatches = useMemo(() => activeStagedBatches(batches), [batches]);

  const buildHistory = useCallback((dropTrailing = 0): ChatTurn[] => {
    return messages
      .slice(0, messages.length - dropTrailing)
      .filter((m) => m.id !== "welcome" && (m.role === "user" || m.role === "assistant"))
      .slice(-20)
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));
  }, [messages]);

  const ingestSyllabus = useCallback(async (params: { file?: File; text?: string }) => {
    setIngesting(true);
    setIngestError(null);
    try {
      const result = await ingestPlanningDocument(params);
      setActiveDocumentIds((prev) => [...new Set([...prev, result.id])]);
      setAttachedLabel(result.title);
      const note: ChatMessage = {
        id: newId(),
        role: "assistant",
        content: `Attached syllabus “${result.title}” (${result.chunk_count} chunks indexed). Ask Pal to add classes or deadlines from it.`,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, note]);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Syllabus ingest failed";
      setIngestError(message);
    } finally {
      setIngesting(false);
    }
  }, []);

  const sendMessage = useCallback(
    async (text: string, opts: { retry?: boolean } = {}) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (!opts.retry) {
        const userMsg: ChatMessage = {
          id: newId(),
          role: "user",
          content: trimmed,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, userMsg]);
      }
      setSending(true);
      setChatError(null);
      setFailedText(null);
      try {
        const history = buildHistory(opts.retry ? 1 : 0);
        const response = await postAgentChat({
          message: trimmed,
          history,
          document_ids: activeDocumentIds.length > 0 ? activeDocumentIds : undefined,
          focus_date: focusDate,
        });
        let replyText = response.reply;
        if (response.llm_parse_errors.length > 0) {
          replyText += `\n\n(Parser notes: ${response.llm_parse_errors.join("; ")})`;
        }
        const assistantMsg: ChatMessage = {
          id: newId(),
          role: "assistant",
          content: replyText,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (response.proposed_batch && response.proposed_batch.operations.length > 0) {
          const id = response.staged_batch_id ?? newId();
          setBatches((prev) => {
            if (prev.some((b) => b.id === id)) {
              return prev.map((b) =>
                b.id === id
                  ? {
                      ...b,
                      batch: response.proposed_batch!,
                      preview: response.preview,
                      sourceReply: response.reply,
                    }
                  : b,
              );
            }
            return [
              {
                id,
                status: "staged",
                batch: response.proposed_batch!,
                preview: response.preview,
                sourceReply: response.reply,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ];
          });
        }
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Pal request failed";
        setChatError(message);
        setFailedText(trimmed);
      } finally {
        setSending(false);
      }
    },
    [activeDocumentIds, buildHistory, focusDate],
  );

  const retryLast = useCallback(() => {
    if (!failedText || sending) return;
    void sendMessage(failedText, { retry: true });
  }, [failedText, sending, sendMessage]);

  const previewBatch = useCallback(async (id: string) => {
    const batch = batches.find((b) => b.id === id);
    if (!batch || batch.status !== "staged") return;
    setPreviewingId(id);
    try {
      const preview = await previewScheduleDiff(batch.batch);
      setBatches((prev) =>
        prev.map((b) =>
          b.id === id ? { ...b, preview, commitError: null } : b,
        ),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Preview failed";
      setBatches((prev) =>
        prev.map((b) => (b.id === id ? { ...b, commitError: message } : b)),
      );
    } finally {
      setPreviewingId(null);
    }
  }, [batches]);

  const applyBatch = useCallback(
    async (id: string) => {
      const batch = batches.find((b) => b.id === id);
      if (!batch || batch.status !== "staged") return;
      setApplyingId(id);
      try {
        const result = await commitScheduleDiff(batch.batch);
        if (!result.committed) {
          setBatches((prev) =>
            prev.map((b) =>
              b.id === id
                ? { ...b, commitError: result.errors.join("; ") || "Commit failed" }
                : b,
            ),
          );
          return;
        }
        setBatches((prev) =>
          prev.map((b) => (b.id === id ? { ...b, status: "applied" as const, commitError: null } : b)),
        );
        try {
          await patchStagedBatchStatus(id, "applied");
        } catch {
          /* commit succeeded; status sync best-effort */
        }
        onCommitSuccess?.();
        onObjectivesRefresh?.();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Apply failed";
        setBatches((prev) =>
          prev.map((b) => (b.id === id ? { ...b, commitError: message } : b)),
        );
      } finally {
        setApplyingId(null);
      }
    },
    [batches, onCommitSuccess, onObjectivesRefresh],
  );

  const dismissBatch = useCallback((id: string) => {
    setBatches((prev) =>
      prev.map((b) => (b.id === id ? { ...b, status: "dismissed" as const } : b)),
    );
    void patchStagedBatchStatus(id, "dismissed").catch(() => {
      /* best-effort */
    });
  }, []);

  return {
    messages,
    batches,
    stagedBatches,
    sending,
    chatError,
    failedText,
    previewingId,
    applyingId,
    activeDocumentIds,
    attachedLabel,
    ingesting,
    ingestError,
    sendMessage,
    ingestSyllabus,
    retryLast,
    previewBatch,
    applyBatch,
    dismissBatch,
  };
}