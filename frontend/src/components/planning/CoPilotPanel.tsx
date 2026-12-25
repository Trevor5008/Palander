import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useIsPhone } from "../../hooks/useMediaQuery";
import { useSpeechRecognition } from "../../hooks/useSpeechRecognition";
import {
  ArrowPathIcon,
  MicrophoneIcon,
  PaperAirplaneIcon,
  PaperClipIcon,
} from "@heroicons/react/24/outline";
import type { ChatMessage } from "../../types/agentDiff";

type CoPilotPanelProps = {
  messages: ChatMessage[];
  sending: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSend: (text: string) => void;
  attachedLabel?: string | null;
  ingesting?: boolean;
  ingestError?: string | null;
  onIngestFile?: (file: File) => void;
  onIngestText?: (text: string) => void;
  composerAccessory?: ReactNode;
};

const SUGGESTIONS = [
  "Plan the rest of my day",
  "Move today's overdue tasks to tomorrow",
  "Add a gym session tomorrow at 7am",
];

const MAX_INPUT_HEIGHT_PX = 160;

export function CoPilotPanel({
  messages,
  sending,
  error,
  onRetry,
  onSend,
  attachedLabel,
  ingesting = false,
  ingestError,
  onIngestFile,
  onIngestText,
  composerAccessory,
}: CoPilotPanelProps) {
  const isPhone = useIsPhone();
  const [draft, setDraft] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const hasConversation = messages.some((m) => m.role === "user");

  const {
    supported: voiceSupported,
    listening: voiceListening,
    error: voiceError,
    toggle: toggleVoice,
    stop: stopVoice,
  } = useSpeechRecognition({
    onTranscript: setDraft,
    getDictationBase: () => draftRef.current,
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending, error]);

  const wasSending = useRef(false);
  useEffect(() => {
    if (wasSending.current && !sending) inputRef.current?.focus({ preventScroll: true });
    wasSending.current = sending;
  }, [sending]);

  const fitInputHeight = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    if (!el.value) {
      el.style.height = "";
      return;
    }
    if (el.offsetParent === null) return;
    el.style.height = "auto";
    const measured = el.scrollHeight;
    el.style.height = measured > 0 ? `${Math.min(measured, MAX_INPUT_HEIGHT_PX)}px` : "";
  }, []);

  useEffect(() => {
    fitInputHeight();
  }, [draft, fitInputHeight]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth;
        fitInputHeight();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitInputHeight]);

  function submit(text: string) {
    if (!text.trim() || sending) return;
    stopVoice();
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

  const messageLog = (
    <>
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

      {isPhone && composerAccessory ? (
        <div className="border-t border-border pt-3">{composerAccessory}</div>
      ) : null}

      <div ref={endRef} />
    </>
  );

  const composerForm = (
    <form
      onSubmit={handleSubmit}
      className="w-full shrink-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      {(attachedLabel || ingestError) && (
        <div className="mb-2 space-y-1 text-xs">
          {attachedLabel && (
            <p className="text-text-muted">
              Syllabus context: <span className="text-text">{attachedLabel}</span>
            </p>
          )}
          {ingestError && (
            <p className="text-danger" role="alert">
              {ingestError}
            </p>
          )}
        </div>
      )}
      {pasteOpen && (
        <div className="mb-2 space-y-2 rounded-md border border-border bg-bg p-2">
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={3}
            placeholder="Paste syllabus text…"
            className="w-full resize-y rounded border border-border bg-surface px-2 py-1 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={ingesting || !pasteText.trim()}
              onClick={() => {
                onIngestText?.(pasteText);
                setPasteText("");
                setPasteOpen(false);
              }}
              className="rounded border border-today/60 px-2 py-1 text-xs text-today disabled:opacity-50"
            >
              {ingesting ? "Indexing…" : "Index text"}
            </button>
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="rounded border border-border px-2 py-1 text-xs text-text-muted"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onIngestFile?.(file);
          e.target.value = "";
        }}
      />
      <div className="mb-2 hidden flex-wrap gap-2 sm:flex">
        <button
          type="button"
          disabled={ingesting}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-text-muted hover:bg-bg disabled:opacity-50"
        >
          <PaperClipIcon className="size-3.5" aria-hidden />
          Attach PDF
        </button>
        <button
          type="button"
          disabled={ingesting}
          onClick={() => setPasteOpen((v) => !v)}
          className="rounded border border-border px-2 py-1 text-xs text-text-muted hover:bg-bg disabled:opacity-50"
        >
          Paste syllabus
        </button>
      </div>
      {voiceError && (
        <p className="mb-2 text-xs text-danger" role="alert">
          {voiceError}
        </p>
      )}
      <div className="flex items-center gap-2">
        <label htmlFor="copilot-input" className="sr-only">
          Message Pal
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
          className="min-h-9 min-w-0 flex-1 resize-none rounded-md border border-border bg-bg px-3 py-2 text-base leading-5 focus:border-today/60 focus:outline-none sm:text-sm"
        />
        {voiceSupported ? (
          <button
            type="button"
            disabled={sending || ingesting}
            onClick={toggleVoice}
            aria-label={voiceListening ? "Stop voice input" : "Start voice input"}
            aria-pressed={voiceListening}
            className={`btn-chrome inline-flex h-9 shrink-0 items-center justify-center rounded-md border px-2 disabled:opacity-50 ${
              voiceListening
                ? "animate-mic-pulse border-today/60 bg-today/10 text-today"
                : "border-border text-text-muted hover:bg-bg"
            }`}
          >
            <MicrophoneIcon className="size-4" aria-hidden />
          </button>
        ) : null}
        <button
          type="button"
          disabled={ingesting}
          onClick={() => fileInputRef.current?.click()}
          className="btn-chrome inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-border px-2 text-text-muted hover:bg-bg disabled:opacity-50 sm:hidden"
          aria-label="Attach PDF"
        >
          <PaperClipIcon className="size-4" aria-hidden />
        </button>
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          aria-label={sending ? "Waiting for Pal" : "Send message"}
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
  );

  if (isPhone) {
    return (
      <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
        <CoPilotHeader compact />
        <div
          className="min-h-0 overflow-y-auto overscroll-contain px-4 py-3"
          role="log"
          aria-live="polite"
          aria-busy={sending}
        >
          {messageLog}
        </div>
        <ComposerFooter className="shadow-[0_-4px_24px_rgba(0,0,0,0.25)]">
          {composerForm}
        </ComposerFooter>
      </div>
    );
  }

  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
      <CoPilotHeader />
      <div
        className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-4 py-3"
        role="log"
        aria-live="polite"
        aria-busy={sending}
      >
        {messageLog}
      </div>

      <ComposerFooter>
        {composerAccessory ? (
          <div className="max-h-[min(11rem,28vh)] shrink-0 overflow-y-auto overscroll-contain">
            {composerAccessory}
          </div>
        ) : null}
        {composerForm}
      </ComposerFooter>
    </div>
  );
}

function ComposerFooter({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex shrink-0 flex-col items-stretch justify-start border-t border-border bg-surface ${className}`}
    >
      {children}
    </div>
  );
}

function CoPilotHeader({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`shrink-0 border-b border-border px-4 ${compact ? "py-2" : "py-3"}`}>
      <h2 className="font-display text-xl text-text">Pal</h2>
      <p className="mt-0.5 hidden text-sm text-text-muted sm:block">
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
    <div className="flex justify-start" aria-label="Pal is thinking">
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