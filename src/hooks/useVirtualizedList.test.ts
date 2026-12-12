import { renderHook, act } from "@testing-library/react";
import { useVirtualizedList } from "./useVirtualizedList";

describe("useVirtualizedList", () => {
  const mockItems = Array.from({ length: 100 }, (_, i) => ({ id: i, name: `Item ${i}` }));

  it("returns virtualizer with correct count", () => {
    const { result } = renderHook(() =>
      useVirtualizedList({ items: mockItems, estimateSize: 100, overscan: 5 })
    );

    const virtualItems = result.current.virtualizer.getVirtualItems();
    // Virtualizer renders some items based on container size
    expect(virtualItems.length).toBeGreaterThan(0);
    expect(virtualItems.length).toBeLessThanOrEqual(mockItems.length);
  });

  it("scrollToIndex calls virtualizer.scrollToIndex", () => {
    const { result } = renderHook(() =>
      useVirtualizedList({ items: mockItems })
    );

    const scrollToIndexSpy = vi.spyOn(result.current.virtualizer, "scrollToIndex");

    act(() => {
      result.current.scrollToIndex(10);
    });

    expect(scrollToIndexSpy).toHaveBeenCalledWith(10, undefined);
  });

  it("measureElement calls virtualizer.measureElement", () => {
    const { result } = renderHook(() =>
      useVirtualizedList({ items: mockItems })
    );

    const measureSpy = vi.spyOn(result.current.virtualizer, "measureElement");
    const mockElement = document.createElement("div");

    act(() => {
      result.current.measureElement(mockElement);
    });

    expect(measureSpy).toHaveBeenCalledWith(mockElement);
  });

  it("uses custom getItemKey", () => {
    const { result } = renderHook(() =>
      useVirtualizedList({
        items: mockItems,
        getItemKey: (item) => `custom-${item.id}`,
      })
    );

    const virtualItems = result.current.virtualizer.getVirtualItems();
    // First virtual item should have custom key based on its index
    expect(virtualItems[0]?.key).toMatch(/^custom-\d+$/);
  });
});