import { useEffect, useState } from "react";

/** Tailwind's md breakpoint. Below it, Palander shows its phone layout. */
export const PHONE_MAX_QUERY = "(max-width: 767.98px)";

function matches(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(query).matches
    : false;
}

/** Tracks a CSS media query, updating when the viewport crosses it. */
export function useMediaQuery(query: string): boolean {
  const [isMatch, setIsMatch] = useState(() => matches(query));

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(query);
    const onChange = () => setIsMatch(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return isMatch;
}

export function useIsPhone(): boolean {
  return useMediaQuery(PHONE_MAX_QUERY);
}