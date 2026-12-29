import { describe, expect, it } from "vitest";
import { FIELD_GAP, hasPassedNeighbor } from "./passedNeighbor";

const HEIGHT = 100;
const PITCH = HEIGHT + FIELD_GAP;
const START_CENTER = 50;
const NEIGHBOR_CENTER_WHILE_DRAGGING = 50;

const passed = (sourceIndex: number, neighborIndex: number, moved: number) =>
  hasPassedNeighbor({
    sourceIndex,
    neighborIndex,
    draggedCenter: START_CENTER + moved,
    draggedHeight: HEIGHT,
    neighborCenter: NEIGHBOR_CENTER_WHILE_DRAGGING,
  });

describe("hasPassedNeighbor", () => {
  it("아래 이웃의 절반을 넘기 전에는 바꾸지 않고, 넘으면 바꾼다", () => {
    expect(passed(0, 1, 0)).toBe(false);
    expect(passed(0, 1, PITCH / 2)).toBe(false);
    expect(passed(0, 1, PITCH / 2 + FIELD_GAP)).toBe(true);
  });

  it("자리를 바꾼 뒤 같은 방향으로 더 끌거나 멈춰도 되돌아가지 않는다", () => {
    expect(passed(1, 0, PITCH / 2 + FIELD_GAP)).toBe(false);
    expect(passed(1, 0, PITCH)).toBe(false);
  });

  it("바꾼 뒤 다시 위로 절반 넘게 끌면 원래 자리로 돌아간다", () => {
    expect(passed(1, 0, PITCH / 2 - FIELD_GAP)).toBe(true);
  });
});
