import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import { useRef, useCallback, type RefObject } from "react";

export interface UseVirtualizedListOptions<T> {
  items: T[];
  estimateSize?: number;
  overscan?: number;
  getItemKey?: (item: T, index: number) => string;
}

export interface UseVirtualizedListReturn<T> {
  virtualizer: Virtualizer<HTMLDivElement, Element>;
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
  getItemKey = (_, index: number) => String(index),
}: UseVirtualizedListOptions<T>): UseVirtualizedListReturn<T> {
  const parentRef = useRef<HTMLDivElement | null>(null);

  // Element-based scrolling: parentRef is both the scroll container and measurement root
  const getScrollElement = useCallback(() => parentRef.current, []);

  // TanStack Virtual v3는 React Compiler 미지원 라이브러리다 (공식 이슈 #458).
  // eslint-disable-next-line react-hooks/incompatible-library -- useVirtualizer가 컴파일러 분석 대상이 아님
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement,
    estimateSize: () => estimateSize,
    overscan,
    getItemKey: (index: number) => getItemKey(items[index], index),
  });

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