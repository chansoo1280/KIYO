import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef, useCallback, type RefObject } from "react";

export interface UseVirtualizedListOptions<T> {
  items: T[];
  estimateSize?: number;
  overscan?: number;
  scrollElement?: Element | Window;
  getItemKey?: (item: T, index: number) => string;
}

export interface UseVirtualizedListReturn<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  virtualizer: any;
  parentRef: RefObject<HTMLDivElement | null>;
  scrollToIndex: (index: number, options?: { align?: "start" | "center" | "end" | "auto" }) => void;
  measureElement: (element: HTMLElement) => void;
  // Use T to satisfy TypeScript generic usage
  _phantom: T;
}

export function useVirtualizedList<T>({
  items,
  estimateSize = 100,
  overscan = 5,
  scrollElement,
  getItemKey = (_, index: number) => String(index),
}: UseVirtualizedListOptions<T>): UseVirtualizedListReturn<T> {
  const parentRef = useRef<HTMLDivElement | null>(null);

  // Default to window if not provided and window is available
  const scrollEl = scrollElement ?? (typeof window !== "undefined" ? window : document.documentElement);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const virtualizer: any = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollEl as Element | Window,
    estimateSize: () => estimateSize,
    overscan,
    getItemKey: (index: number) => getItemKey(items[index], index),
    measureElement: (element: Element | null) => {
      if (element) {
        return virtualizer.measureElement(element);
      }
      return 0;
    },
  } as any); // eslint-disable-line @typescript-eslint/no-explicit-any

  const scrollToIndex = useCallback(
    (index: number, options?: { align?: "start" | "center" | "end" | "auto" }) => {
      virtualizer.scrollToIndex(index, options);
    },
    [virtualizer]
  );

  const measureElement = useCallback(
    (element: HTMLElement) => {
      virtualizer.measureElement(element);
    },
    [virtualizer]
  );

  return {
    virtualizer,
    parentRef,
    scrollToIndex,
    measureElement,
    _phantom: undefined as unknown as T,
  };
}