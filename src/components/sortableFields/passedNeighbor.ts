import { CollisionPriority, CollisionType } from "@dnd-kit/abstract";
import type { CollisionDetector } from "@dnd-kit/abstract";

interface PassedNeighborInput {
  sourceIndex: number;
  neighborIndex: number;
  draggedCenter: number;
  draggedHeight: number;
  neighborCenter: number;
}

export function hasPassedNeighbor({ sourceIndex, neighborIndex, draggedCenter, draggedHeight, neighborCenter }: PassedNeighborInput) {
  return sourceIndex < neighborIndex
    ? draggedCenter + draggedHeight / 2 > neighborCenter
    : draggedCenter - draggedHeight / 2 < neighborCenter;
}

const indexOf = (item: object | null) =>
  item && "index" in item && typeof item.index === "number" ? item.index : null;

// 참고: docs/specs/020-impeccable-redesign/spec.md 4번
export const passedNeighbor: CollisionDetector = ({ dragOperation, droppable }) => {
  const { source, shape } = dragOperation;
  const sourceIndex = indexOf(source);
  const neighborIndex = indexOf(droppable);
  if (!shape || !droppable.shape || sourceIndex === null || neighborIndex === null || sourceIndex === neighborIndex) return null;
  const passed = hasPassedNeighbor({
    sourceIndex,
    neighborIndex,
    draggedCenter: shape.current.center.y,
    draggedHeight: shape.current.boundingRectangle.height,
    neighborCenter: droppable.shape.center.y,
  });
  if (!passed) return null;
  return {
    id: droppable.id,
    value: Math.abs(sourceIndex - neighborIndex),
    type: CollisionType.Collision,
    priority: CollisionPriority.Normal,
  };
};
