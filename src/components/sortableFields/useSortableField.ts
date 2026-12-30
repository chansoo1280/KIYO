import { useCallback, useEffect, useRef } from "react";
import { useDragDropMonitor } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { Feedback } from "@dnd-kit/dom";
import { passedNeighbor } from "./passedNeighbor";

const feedback = Feedback.configure({ feedback: "move" });

export function useSortableField(id: string, index: number) {
  const slot = useRef<HTMLDivElement | null>(null);
  // Older WebViews must still reorder immediately without Web Animations APIs.
  const supportsIdleMotion = typeof document !== "undefined" &&
    typeof document.getAnimations === "function" &&
    typeof Element !== "undefined" && typeof Element.prototype.animate === "function";
  const { ref, sourceRef, handleRef, isDragging, isDropping } = useSortable({
    id,
    index,
    collisionDetector: passedNeighbor,
    // dnd-kit animates index changes even without a drag; it also respects reduced motion.
    transition: { duration: 180, easing: "ease-out", idle: supportsIdleMotion },
    plugins: (defaults) => [...defaults, feedback],
  });
  const dragging = isDragging || isDropping;

  const slotRef = useCallback((element: HTMLDivElement | null) => {
    slot.current = element;
    ref(element);
  }, [ref]);

  useDragDropMonitor({
    onBeforeDragStart: ({ operation }) => {
      if (operation.source?.id !== id || !slot.current) return;
      slot.current.style.height = `${slot.current.getBoundingClientRect().height}px`;
    },
  });

  useEffect(() => {
    if (!dragging && slot.current) slot.current.style.height = "";
  }, [dragging]);

  return { slotRef, cardRef: sourceRef, handleRef, dragging };
}
