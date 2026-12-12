/** Shared max-width classes — keep header and main in sync via useLayoutWidth(). */
export const LAYOUT_WIDTH_CALENDAR = "max-w-full";
export const LAYOUT_WIDTH_DEFAULT = "max-w-full";

/** Approximate fixed header block (border + py-4 + title row). */
export const LAYOUT_HEADER_OFFSET = "4.5rem";

export function layoutWidthForPath(pathname: string): string {
    if (pathname === "/monthly") return LAYOUT_WIDTH_CALENDAR;
    return LAYOUT_WIDTH_DEFAULT;
}

export function isCalendarPath(pathname: string): boolean {
    return pathname === "/monthly";
}

export function isDailyWorkspacePath(pathname: string): boolean {
    return pathname === "/" || pathname === "/daily";
}

export function isPlanningWorkspacePath(pathname: string): boolean {
    return pathname === "/planning";
}

/** Full viewport height under header (timelines, planning co-pilot workspace). */
export function isViewportHeightWorkspacePath(pathname: string): boolean {
    return isCalendarPath(pathname) || isDailyWorkspacePath(pathname) || isPlanningWorkspacePath(pathname);
}
