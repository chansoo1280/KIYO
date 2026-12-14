import { renderHook } from "@testing-library/react";
import { useVirtualizedListFlag } from "./useVirtualizedListFlag";

const setSearch = (search: string) => window.history.replaceState(null, "", `/accounts${search}`);

describe("useVirtualizedListFlag", () => {
  afterEach(() => {
    localStorage.clear();
    setSearch("");
  });

  it("is on by default", () => {
    expect(renderHook(() => useVirtualizedListFlag()).result.current).toBe(true);
  });

  it("is off when localStorage turns it off", () => {
    localStorage.setItem("virtualized_list", "false");
    expect(renderHook(() => useVirtualizedListFlag()).result.current).toBe(false);
  });

  it("lets the URL parameter override localStorage", () => {
    localStorage.setItem("virtualized_list", "false");
    setSearch("?virtual=1");
    expect(renderHook(() => useVirtualizedListFlag()).result.current).toBe(true);
    setSearch("?virtual=0");
    expect(renderHook(() => useVirtualizedListFlag()).result.current).toBe(false);
  });
});
