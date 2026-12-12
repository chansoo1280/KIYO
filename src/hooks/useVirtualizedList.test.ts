import { renderHook, act } from "@testing-library/react";
import { useVirtualizedList } from "./useVirtualizedList";

// jsdom has no layout engine, so a scroll container reports clientHeight = 0 and
// the real virtualizer returns an empty item window. Mock the library so the
// hook contract (count, item keys, scrollToIndex, measureElement) can be asserted.
const VIRTUAL_ITEM_COUNT = 20;
const ESTIMATE_SIZE = 100;

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count, estimateSize, overscan, getItemKey }: {
    count: number;
    estimateSize: () => number;
    overscan?: number;
    getItemKey?: (index: number) => string;
  }) => {
    const visibleCount = Math.min(count, VIRTUAL_ITEM_COUNT + (overscan ?? 0));
    const virtualItems = Array.from({ length: visibleCount }, (_, index) => ({
      index,
      key: getItemKey ? getItemKey(index) : index,
      start: index * ESTIMATE_SIZE,
      size: ESTIMATE_SIZE,
      end: (index + 1) * ESTIMATE_SIZE,
      lane: 0,
    }));

    return {
      getVirtualItems: () => virtualItems,
      getTotalSize: () => count * estimateSize(),
      scrollElement: null,
      scrollToIndex: vi.fn(),
      measureElement: vi.fn(),
    };
  },
}));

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