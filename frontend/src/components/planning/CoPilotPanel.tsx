import { FormEvent, useRef, useEffect, useState } from "react";
import type { ChatMessage } from "../../types/agentDiff";

type CoPilotPanelProps = {
  messages: ChatMessage[];
  sending: boolean;
  error?: string | null;
  onSend: (text: string) => void;
};

export function CoPilotPanel({ messages, sending, error, onSend }: CoPilotPanelProps) {
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim() || sending) return;
    onSend(draft);
    setDraft("");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CoPilotHeader />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.map((msg) => (
          <ChatBubble key={msg.id} message={msg} />
        ))}
        <div ref={endRef} />
      </div>
      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-border p-3"
      >
        <div className="flex gap-2">
          <label htmlFor="copilot-input" className="sr-only">
            Message Co-Pilot
          </label>
          <input
            id="copilot-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask to adjust objectives, tasks, or schedule…"
            disabled={sending}
            className="min-w-0 flex-1 rounded-md border border-border bg-bg px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="btn-chrome shrink-0 rounded-md border border-today/60 px-4 py-2 text-sm text-today hover:bg-today/10 disabled:opacity-50"
          >
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
        {error && (
          <p className="mt-2 text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}

function CoPilotHeader() {
  return (
    <div className="shrink-0 border-b border-border px-4 py-3">
      <h2 className="font-display text-xl text-text">Co-Pilot</h2>
      <p className="mt-0.5 text-sm text-text-muted">
        Chat to plan changes—proposals appear in the diff manifest.
      </p>
    </div>
  );
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[90%] rounded-lg px-3 py-2 text-sm ${
          isUser
            ? "bg-nav-active-bg text-text"
            : "border border-border bg-bg text-text"
        }`}
      >
        {message.content}
      </div>
    </div>
  );
}