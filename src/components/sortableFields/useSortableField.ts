import { useSortable } from "@dnd-kit/react/sortable";
import { Feedback } from "@dnd-kit/dom";
import { passedNeighbor } from "./passedNeighbor";

const feedback = Feedback.configure({ feedback: "move" });

export function useSortableField(id: string, index: number) {
  const { ref, handleRef, isDragging, isDropping } = useSortable({
    id,
    index,
    collisionDetector: passedNeighbor,
    transition: { duration: 180, easing: "ease-out", idle: false },
    plugins: (defaults) => [...defaults, feedback],
  });
  return { rootRef: ref, handleRef, dragging: isDragging || isDropping };
}
