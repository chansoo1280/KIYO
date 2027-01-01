import { useCallback, useEffect, useRef } from "react";
import { useDragDropMonitor } from "@dnd-kit/react";
import { useSortable, type UseSortableInput } from "@dnd-kit/react/sortable";
import { Feedback } from "@dnd-kit/dom";
import { passedNeighbor } from "./passedNeighbor";
import { animateFieldDrop } from "./animateFieldDrop";

const feedback = Feedback.configure({ feedback: "move", dropAnimation: animateFieldDrop });
const sortablePlugins: UseSortableInput["plugins"] = (defaults) => [...defaults, feedback];

export function useSortableField(id: string, index: number) {
  const slot = useRef<HTMLDivElement | null>(null);
  // 참고: docs/specs/ui.md FR-12
  const supportsIdleMotion = typeof document !== "undefined" &&
    typeof document.getAnimations === "function" &&
    typeof Element !== "undefined" && typeof Element.prototype.animate === "function";
  const { ref, sourceRef, handleRef, isDragging, isDropping } = useSortable({
    id,
    index,
    collisionDetector: passedNeighbor,
    transition: { duration: 180, easing: "ease-out", idle: supportsIdleMotion },
    plugins: sortablePlugins,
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
