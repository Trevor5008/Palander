import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSpeechRecognition } from "./useSpeechRecognition";
import type {
  SpeechRecognitionCtor,
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionEventLike,
  SpeechRecognitionInstance,
} from "../speech/speechRecognition";

type MockHandlers = {
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
};

function createMockRecognition() {
  const handlers: MockHandlers = {
    onresult: null,
    onend: null,
    onerror: null,
  };
  const startMock = vi.fn<() => void>();
  const stopMock = vi.fn<() => void>(() => {
    handlers.onend?.();
  });

  const instance: SpeechRecognitionInstance & {
    handlers: MockHandlers;
    startMock: typeof startMock;
    stopMock: typeof stopMock;
  } = {
    continuous: false,
    interimResults: false,
    lang: "",
    get onresult() {
      return handlers.onresult;
    },
    set onresult(v) {
      handlers.onresult = v;
    },
    get onend() {
      return handlers.onend;
    },
    set onend(v) {
      handlers.onend = v;
    },
    get onerror() {
      return handlers.onerror;
    },
    set onerror(v) {
      handlers.onerror = v;
    },
    start: startMock,
    stop: stopMock,
    abort: vi.fn<() => void>(),
    handlers,
    startMock,
    stopMock,
  };

  return instance;
}

function asCtor(factory: () => SpeechRecognitionInstance): SpeechRecognitionCtor {
  return function SpeechRecognitionMock(this: unknown) {
    return factory();
  } as unknown as SpeechRecognitionCtor;
}

describe("useSpeechRecognition", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports unsupported when no ctor", () => {
    const { result } = renderHook(() =>
      useSpeechRecognition({
        onTranscript: vi.fn(),
        getDictationBase: () => "",
        createRecognition: null,
      }),
    );
    expect(result.current.supported).toBe(false);
  });

  it("toggles listening and streams transcript updates", () => {
    const mock = createMockRecognition();
    const onTranscript = vi.fn();
    const base = "Existing ";

    const { result } = renderHook(() =>
      useSpeechRecognition({
        onTranscript,
        getDictationBase: () => base,
        createRecognition: asCtor(() => mock),
      }),
    );

    act(() => {
      result.current.toggle();
    });

    expect(result.current.listening).toBe(true);
    expect(mock.startMock).toHaveBeenCalled();

    act(() => {
      mock.handlers.onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "hello" } }],
      });
    });

    expect(onTranscript).toHaveBeenLastCalledWith("Existing hello");

    act(() => {
      result.current.toggle();
    });

    expect(result.current.listening).toBe(false);
    expect(mock.stopMock).toHaveBeenCalled();
  });

  it("restarts recognition on end while still listening", () => {
    const mock = createMockRecognition();
    const onTranscript = vi.fn();

    const { result } = renderHook(() =>
      useSpeechRecognition({
        onTranscript,
        getDictationBase: () => "",
        createRecognition: asCtor(() => mock),
      }),
    );

    act(() => {
      result.current.toggle();
    });

    const startsAfterToggle = mock.startMock.mock.calls.length;

    act(() => {
      mock.handlers.onend?.();
    });

    expect(mock.startMock.mock.calls.length).toBeGreaterThan(startsAfterToggle);
    expect(result.current.listening).toBe(true);
  });

  it("stops listening on permission denied", () => {
    const mock = createMockRecognition();
    const onTranscript = vi.fn();

    const { result } = renderHook(() =>
      useSpeechRecognition({
        onTranscript,
        getDictationBase: () => "",
        createRecognition: asCtor(() => mock),
      }),
    );

    act(() => {
      result.current.toggle();
    });

    act(() => {
      mock.handlers.onerror?.({ error: "not-allowed" });
    });

    expect(result.current.listening).toBe(false);
    expect(result.current.error).toMatch(/denied/i);
  });
});