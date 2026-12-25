/** Minimal Web Speech API surface used by Pal voice input. */

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

export interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Join base text with a new spoken segment (space-separated when needed). */
export function appendTranscriptSegment(base: string, segment: string): string {
  const next = segment.trim();
  if (!next) return base;
  if (!base) return next;
  const sep = base.endsWith(" ") || base.endsWith("\n") ? "" : " ";
  return `${base}${sep}${next}`;
}

export function mergeDictationDisplay(
  dictationBase: string,
  dictationFinal: string,
  interim: string,
): string {
  let text = dictationBase;
  text = appendTranscriptSegment(text, dictationFinal);
  text = appendTranscriptSegment(text, interim);
  return text;
}

export function collectTranscriptsFromResult(
  event: SpeechRecognitionEventLike,
  priorFinal: string,
): { finalText: string; interim: string } {
  let finalDelta = "";
  let interim = "";

  for (let i = event.resultIndex; i < event.results.length; i++) {
    const result = event.results[i];
    const transcript = result[0]?.transcript ?? "";
    if (result.isFinal) {
      finalDelta = appendTranscriptSegment(finalDelta, transcript);
    } else {
      interim = appendTranscriptSegment(interim, transcript);
    }
  }

  const finalText = appendTranscriptSegment(priorFinal, finalDelta);
  return { finalText, interim };
}

export function speechRecognitionErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access was denied. You can still type your message.";
    case "no-speech":
      return "No speech detected. Try again or type your message.";
    case "audio-capture":
      return "No microphone found.";
    case "network":
      return "Voice input needs a network connection in this browser.";
    case "aborted":
      return "";
    default:
      return "Voice input is unavailable. Try typing instead.";
  }
}

export function defaultRecognitionLang(): string {
  if (typeof navigator !== "undefined" && navigator.language) {
    return navigator.language;
  }
  return "en-US";
}