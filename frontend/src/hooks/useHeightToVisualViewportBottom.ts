import { useCallback, useEffect, useState, type RefObject } from "react";

/** Pixels from `elementTop` to the bottom of the layout/visual viewport. */
export function computeHeightToVisualViewportBottom(elementTop: number): number {
  const vv = window.visualViewport;
  const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  return Math.max(0, Math.floor(bottom - elementTop));
}

/**
 * Sets height so an element fills from its top edge to the visible viewport bottom.
 * Use on workspace grids below fixed chrome (date nav, tabs) on mobile browsers.
 */
export function useHeightToVisualViewportBottom(
  anchorRef: RefObject<HTMLElement | null>,
  enabled: boolean,
): number | undefined {
  const [height, setHeight] = useState<number | undefined>();

  const measure = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const next = computeHeightToVisualViewportBottom(el.getBoundingClientRect().top);
    if (next > 80) setHeight(next);
  }, [anchorRef]);

  useEffect(() => {
    if (!enabled) {
      setHeight(undefined);
      return;
    }
    measure();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", measure);
    vv?.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    const el = anchorRef.current;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && el) {
      ro = new ResizeObserver(() => measure());
      ro.observe(el);
    }
    requestAnimationFrame(measure);
    return () => {
      vv?.removeEventListener("resize", measure);
      vv?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
      ro?.disconnect();
    };
  }, [enabled, measure, anchorRef]);

  return height;
}