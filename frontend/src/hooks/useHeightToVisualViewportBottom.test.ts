import { afterEach, describe, expect, it, vi } from "vitest";
import { computeHeightToVisualViewportBottom } from "./useHeightToVisualViewportBottom";

describe("computeHeightToVisualViewportBottom", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses visual viewport when present", () => {
    vi.stubGlobal("visualViewport", { height: 520, offsetTop: 12 });
    vi.stubGlobal("innerHeight", 800);
    expect(computeHeightToVisualViewportBottom(100)).toBe(432);
  });

  it("falls back to innerHeight", () => {
    vi.stubGlobal("visualViewport", undefined);
    vi.stubGlobal("innerHeight", 640);
    expect(computeHeightToVisualViewportBottom(140)).toBe(500);
  });
});