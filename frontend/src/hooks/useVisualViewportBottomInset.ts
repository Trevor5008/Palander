import { useCallback, useEffect, useState, type RefObject } from "react";

/** Pixels hidden below the visible viewport (browser chrome and/or keyboard). */
export function computeVisualViewportBottomInset(): number {
  const vv = window.visualViewport;
  if (!vv) return 0;
  return Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
}

/** Top coordinate to pin a fixed-height dock to the bottom edge of the visible viewport. */
export function computeVisualViewportDockTop(dockHeight: number): number | null {
  const vv = window.visualViewport;
  if (!vv || dockHeight <= 0) return null;
  return vv.offsetTop + vv.height - dockHeight;
}

/** Legacy name: bottom inset for padding calculations. */
export function useVisualViewportBottomInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => setInset(computeVisualViewportBottomInset());
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return inset;
}

/** Keeps a fixed dock aligned with the visual viewport bottom (mobile browser toolbars). */
export function useVisualViewportDockTop(
  dockRef: RefObject<HTMLElement | null>,
  enabled: boolean,
): number | null {
  const [dockTop, setDockTop] = useState<number | null>(null);

  const update = useCallback(() => {
    const el = dockRef.current;
    if (!el) return;
    const top = computeVisualViewportDockTop(el.offsetHeight);
    if (top !== null) setDockTop(top);
  }, [dockRef]);

  useEffect(() => {
    if (!enabled) return;
    update();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    const el = dockRef.current;
    if (!el) {
      return () => {
        vv?.removeEventListener("resize", update);
        vv?.removeEventListener("scroll", update);
        window.removeEventListener("resize", update);
        window.removeEventListener("orientationchange", update);
      };
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      ro.disconnect();
    };
  }, [enabled, dockRef, update]);

  return dockTop;
}