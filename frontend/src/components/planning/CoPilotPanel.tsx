import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowPathIcon, PaperAirplaneIcon } from "@heroicons/react/24/outline";
import type { ChatMessage } from "../../types/agentDiff";

type CoPilotPanelProps = {
  messages: ChatMessage[];
  sending: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSend: (text: string) => void;
};

const SUGGESTIONS = [
  "Plan the rest of my day",
  "Move today's overdue tasks to tomorrow",
  "Add a gym session tomorrow at 7am",
];

const MAX_INPUT_HEIGHT_PX = 160;

export function CoPilotPanel({ messages, sending, error, onRetry, onSend }: CoPilotPanelProps) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const hasConversation = messages.some((m) => m.role === "user");

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending, error]);

  const wasSending = useRef(false);
  useEffect(() => {
    if (wasSending.current && !sending) inputRef.current?.focus({ preventScroll: true });
    wasSending.current = sending;
  }, [sending]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_INPUT_HEIGHT_PX)}px`;
  }, [draft]);

  function submit(text: string) {
    if (!text.trim() || sending) return;
    onSend(text);
    setDraft("");
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submit(draft);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit(draft);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CoPilotHeader />
      <div
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
        role="log"
        aria-live="polite"
        aria-busy={sending}
      >
        {messages.map((msg) => (
          <ChatBubble key={msg.id} message={msg} />
        ))}

        {!hasConversation && !sending && (
          <div className="flex flex-wrap gap-2 pt-1">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => submit(s)}
                className="rounded-full border border-border px-3 py-1 text-xs text-text-muted hover:border-today/60 hover:text-today"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {sending && <ThinkingBubble />}

        {error && !sending && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-danger/40 bg-danger-muted px-3 py-2 text-sm text-danger"
          >
            <span className="min-w-0">{error}</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="btn-chrome inline-flex shrink-0 items-center gap-1 rounded border border-danger/40 px-2 py-1 text-xs hover:bg-danger/10"
              >
                <ArrowPathIcon className="size-3.5" aria-hidden />
                Retry
              </button>
            )}
          </div>
        )}

        <div ref={endRef} />
      </div>

      <form onSubmit={handleSubmit} className="shrink-0 border-t border-border p-3">
        <div className="flex items-end gap-2">
          <label htmlFor="copilot-input" className="sr-only">
            Message Co-Pilot
          </label>
          <textarea
            id="copilot-input"
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask to adjust objectives, tasks, or schedule…"
            enterKeyHint="send"
            className="min-w-0 flex-1 resize-none rounded-md border border-border bg-bg px-3 py-2 text-sm leading-5 focus:border-today/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label={sending ? "Waiting for Co-Pilot" : "Send message"}
            className="btn-chrome inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-today/60 px-3 text-sm text-today hover:bg-today/10 disabled:opacity-50"
          >
            {sending ? <Spinner /> : <PaperAirplaneIcon className="size-4" aria-hidden />}
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
        <p className="mt-1.5 hidden text-[11px] text-text-muted sm:block">
          Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </div>
  );
}

function CoPilotHeader() {
  return (
    <div className="shrink-0 border-b border-border px-4 py-3">
      <h2 className="font-display text-xl text-text">Co-Pilot</h2>
      <p className="mt-0.5 text-sm text-text-muted">
        Chat to plan changes. Proposals appear in the diff manifest.
      </p>
    </div>
  );
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[90%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm ${
          isUser ? "bg-nav-active-bg text-text" : "border border-border bg-bg text-text"
        }`}
      >
        {message.content}
      </div>
    </div>
  );
}

function ThinkingBubble() {
  return (
    <div className="flex justify-start" aria-label="Co-Pilot is thinking">
      <div className="flex items-center gap-2 rounded-lg border border-border bg-bg px-3 py-2.5">
        <span className="flex items-center gap-1" aria-hidden>
          <span className="size-1.5 animate-copilot-dot rounded-full bg-today" />
          <span className="size-1.5 animate-copilot-dot rounded-full bg-today [animation-delay:150ms]" />
          <span className="size-1.5 animate-copilot-dot rounded-full bg-today [animation-delay:300ms]" />
        </span>
        <span className="text-xs text-text-muted">Thinking…</span>
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <span
      className="size-4 animate-spin rounded-full border-2 border-today/30 border-t-today"
      aria-hidden
    />
  );
}