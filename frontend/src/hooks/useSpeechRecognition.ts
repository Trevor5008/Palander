import { useCallback, useEffect, useRef, useState } from "react";
import {
  collectTranscriptsFromResult,
  defaultRecognitionLang,
  getSpeechRecognitionCtor,
  mergeDictationDisplay,
  speechRecognitionErrorMessage,
  type SpeechRecognitionCtor,
  type SpeechRecognitionInstance,
} from "../speech/speechRecognition";

export type UseSpeechRecognitionOptions = {
  onTranscript: (text: string) => void;
  /** Initial draft when dictation starts (snapshot at toggle-on). */
  getDictationBase: () => string;
  createRecognition?: SpeechRecognitionCtor | null;
};

export function useSpeechRecognition({
  onTranscript,
  getDictationBase,
  createRecognition,
}: UseSpeechRecognitionOptions) {
  const ctor = createRecognition !== undefined ? createRecognition : getSpeechRecognitionCtor();
  const supported = ctor != null;

  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listeningRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const dictationBaseRef = useRef("");
  const dictationFinalRef = useRef("");

  const onTranscriptRef = useRef(onTranscript);
  const getDictationBaseRef = useRef(getDictationBase);
  onTranscriptRef.current = onTranscript;
  getDictationBaseRef.current = getDictationBase;

  const publishDisplay = useCallback((interim: string) => {
    const display = mergeDictationDisplay(
      dictationBaseRef.current,
      dictationFinalRef.current,
      interim,
    );
    onTranscriptRef.current(display);
  }, []);

  const attachRecognition = useCallback(
    (recognition: SpeechRecognitionInstance) => {
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = defaultRecognitionLang();

      recognition.onresult = (event) => {
        const { finalText, interim } = collectTranscriptsFromResult(
          event,
          dictationFinalRef.current,
        );
        dictationFinalRef.current = finalText;
        publishDisplay(interim);
      };

      recognition.onerror = (event) => {
        const msg = speechRecognitionErrorMessage(event.error);
        if (msg) setError(msg);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          listeningRef.current = false;
          setListening(false);
        }
      };

      recognition.onend = () => {
        publishDisplay("");
        if (!listeningRef.current) return;
        try {
          recognition.start();
        } catch {
          /* ignore start races when already active */
        }
      };
    },
    [publishDisplay],
  );

  const stop = useCallback(() => {
    listeningRef.current = false;
    setListening(false);
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        try {
          recognition.abort();
        } catch {
          /* noop */
        }
      }
      recognitionRef.current = null;
    }
    dictationBaseRef.current = "";
    dictationFinalRef.current = "";
  }, []);

  const start = useCallback(() => {
    if (!ctor) return;
    setError(null);
    dictationBaseRef.current = getDictationBaseRef.current();
    dictationFinalRef.current = "";

    let recognition = recognitionRef.current;
    if (!recognition) {
      recognition = new ctor();
      recognitionRef.current = recognition;
      attachRecognition(recognition);
    }

    listeningRef.current = true;
    setListening(true);
    publishDisplay("");

    try {
      recognition.start();
    } catch {
      try {
        recognition.stop();
        recognition.start();
      } catch {
        listeningRef.current = false;
        setListening(false);
        setError("Voice input could not start. Try again or type your message.");
      }
    }
  }, [attachRecognition, ctor, publishDisplay]);

  const toggle = useCallback(() => {
    if (listeningRef.current) stop();
    else start();
  }, [start, stop]);

  useEffect(() => {
    return () => {
      listeningRef.current = false;
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onend = null;
        try {
          recognition.abort();
        } catch {
          /* noop */
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return { supported, listening, error, toggle, stop };
}