import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDateForInput } from "../utils/date";
import { useSelectedDateParam } from "./useSelectedDateParam";

const setSearchParams = vi.fn();

let searchParams = new URLSearchParams("date=2025-06-15");

vi.mock("react-router-dom", () => ({
  useSearchParams: () => [searchParams, setSearchParams],
}));

describe("useSelectedDateParam", () => {
  afterEach(() => {
    vi.clearAllMocks();
    searchParams = new URLSearchParams("date=2025-06-15");
  });

  it("keeps selectedDate stable when searchParams identity changes but date param is unchanged", () => {
    const { result, rerender } = renderHook(() => useSelectedDateParam());
    const firstDate = result.current.selectedDate;

    searchParams = new URLSearchParams("date=2025-06-15&other=1");
    rerender();

    expect(formatDateForInput(result.current.selectedDate)).toBe("2025-06-15");
    expect(result.current.selectedDate).toBe(firstDate);
  });

  it("updates selectedDate when the date query value changes", () => {
    const { result, rerender } = renderHook(() => useSelectedDateParam());

    searchParams = new URLSearchParams("date=2025-06-20");
    rerender();

    expect(formatDateForInput(result.current.selectedDate)).toBe("2025-06-20");
  });
});