import { renderHook, act } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  computeVisualViewportBottomInset,
  computeVisualViewportDockTop,
  useVisualViewportBottomInset,
} from "./useVisualViewportBottomInset";

describe("computeVisualViewportBottomInset", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns 0 when visual viewport fills the layout viewport", () => {
    vi.stubGlobal("innerHeight", 800);
    vi.stubGlobal("visualViewport", { height: 800, offsetTop: 0 });
    expect(computeVisualViewportBottomInset()).toBe(0);
  });

  it("returns overlap when keyboard shrinks visual viewport", () => {
    vi.stubGlobal("innerHeight", 800);
    vi.stubGlobal("visualViewport", { height: 500, offsetTop: 0 });
    expect(computeVisualViewportBottomInset()).toBe(300);
  });

  it("computes dock top from visual viewport geometry", () => {
    vi.stubGlobal("visualViewport", { height: 600, offsetTop: 40 });
    expect(computeVisualViewportDockTop(80)).toBe(560);
  });
});

describe("useVisualViewportBottomInset", () => {
  const listeners = new Map<string, Set<EventListener>>();
  const viewport = { height: 800, offsetTop: 0 };

  beforeEach(() => {
    listeners.clear();
    viewport.height = 800;
    viewport.offsetTop = 0;
    vi.stubGlobal("innerHeight", 800);
    vi.stubGlobal("visualViewport", {
      get height() {
        return viewport.height;
      },
      get offsetTop() {
        return viewport.offsetTop;
      },
      addEventListener(type: string, fn: EventListener) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: EventListener) {
        listeners.get(type)?.delete(fn);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function emit(type: string) {
    for (const fn of listeners.get(type) ?? []) {
      fn(new Event(type));
    }
  }

  it("subscribes and updates on resize", () => {
    const { result } = renderHook(() => useVisualViewportBottomInset());
    expect(result.current).toBe(0);
    act(() => {
      viewport.height = 520;
      emit("resize");
    });
    expect(result.current).toBe(280);
  });
});