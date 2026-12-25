import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CoPilotPanel } from "./CoPilotPanel";

const speechMock = vi.hoisted(() => ({
  supported: true,
  listening: false,
  error: null as string | null,
  toggle: vi.fn(),
  stop: vi.fn(),
  onTranscript: null as ((text: string) => void) | null,
}));

vi.mock("../../hooks/useSpeechRecognition", () => ({
  useSpeechRecognition: (opts: { onTranscript: (text: string) => void }) => {
    speechMock.onTranscript = opts.onTranscript;
    return {
      supported: speechMock.supported,
      listening: speechMock.listening,
      error: speechMock.error,
      toggle: speechMock.toggle,
      stop: speechMock.stop,
    };
  },
}));

vi.mock("../../hooks/useMediaQuery", () => ({
  useIsPhone: () => false,
}));

function renderPanel(overrides?: Partial<Parameters<typeof CoPilotPanel>[0]>) {
  const onSend = vi.fn();
  render(
    <CoPilotPanel
      messages={[]}
      sending={false}
      onSend={onSend}
      {...overrides}
    />,
  );
  return { onSend };
}

describe("CoPilotPanel voice input", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    speechMock.supported = true;
    speechMock.listening = false;
    speechMock.error = null;
    speechMock.toggle.mockClear();
    speechMock.stop.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("hides mic when speech recognition is unsupported", () => {
    speechMock.supported = false;
    renderPanel();
    expect(screen.queryByRole("button", { name: /voice input/i })).not.toBeInTheDocument();
  });

  it("shows mic with aria-pressed when listening", () => {
    speechMock.listening = true;
    renderPanel();
    const mic = screen.getByRole("button", { name: /stop voice input/i });
    expect(mic).toHaveAttribute("aria-pressed", "true");
  });

  it("calls toggle when mic is clicked", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByRole("button", { name: /start voice input/i }));
    expect(speechMock.toggle).toHaveBeenCalled();
  });

  it("inserts transcript into draft textarea", () => {
    renderPanel();
    act(() => {
      speechMock.onTranscript?.("Schedule gym at 7am");
    });
    expect(screen.getByLabelText(/message pal/i)).toHaveValue("Schedule gym at 7am");
  });

  it("shows voice error alert", () => {
    speechMock.error = "Microphone access was denied.";
    renderPanel();
    expect(screen.getByRole("alert")).toHaveTextContent(/denied/i);
  });

  it("stops voice on send", async () => {
    const user = userEvent.setup();
    const { onSend } = renderPanel();
    const form = screen.getByRole("button", { name: /start voice input/i }).closest("form");
    expect(form).toBeTruthy();
    const input = within(form!).getByLabelText(/message pal/i);
    await user.type(input, "Hello Pal");
    await user.click(within(form!).getByRole("button", { name: /send message/i }));
    expect(speechMock.stop).toHaveBeenCalled();
    expect(onSend).toHaveBeenCalledWith("Hello Pal");
  });
});