import { describe, expect, it } from "vitest";
import {
  appendTranscriptSegment,
  collectTranscriptsFromResult,
  mergeDictationDisplay,
  speechRecognitionErrorMessage,
} from "./speechRecognition";

describe("appendTranscriptSegment", () => {
  it("joins with a space when needed", () => {
    expect(appendTranscriptSegment("hello", "world")).toBe("hello world");
    expect(appendTranscriptSegment("hello ", "world")).toBe("hello world");
  });

  it("skips empty segments", () => {
    expect(appendTranscriptSegment("hello", "  ")).toBe("hello");
  });
});

describe("mergeDictationDisplay", () => {
  it("combines base, final, and interim", () => {
    expect(mergeDictationDisplay("Plan ", "gym tomorrow", " at seven")).toBe(
      "Plan gym tomorrow at seven",
    );
  });
});

describe("collectTranscriptsFromResult", () => {
  it("accumulates final and interim from result index", () => {
    const event = {
      resultIndex: 0,
      results: [
        { isFinal: true, 0: { transcript: "hello " } },
        { isFinal: false, 0: { transcript: "world" } },
      ],
    };
    const { finalText, interim } = collectTranscriptsFromResult(event, "Base ");
    expect(finalText).toBe("Base hello");
    expect(interim).toBe("world");
  });
});

describe("speechRecognitionErrorMessage", () => {
  it("maps permission errors", () => {
    expect(speechRecognitionErrorMessage("not-allowed")).toMatch(/denied/i);
    expect(speechRecognitionErrorMessage("aborted")).toBe("");
  });
});