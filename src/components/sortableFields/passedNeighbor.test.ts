import { describe, expect, it } from "vitest";
import { hasPassedNeighbor } from "./passedNeighbor";

const HEIGHT = 100;
const PITCH = 108;
const START_CENTER = 50;

const belowNeighbor = (moved: number) =>
  hasPassedNeighbor({ sourceIndex: 0, neighborIndex: 1, draggedCenter: START_CENTER + moved, draggedHeight: HEIGHT, neighborCenter: START_CENTER + PITCH });

const neighborMovedUp = (moved: number) =>
  hasPassedNeighbor({ sourceIndex: 1, neighborIndex: 0, draggedCenter: START_CENTER + moved, draggedHeight: HEIGHT, neighborCenter: START_CENTER });

describe("hasPassedNeighbor", () => {
  it("아래 이웃의 절반을 넘기 전에는 바꾸지 않고, 넘으면 바꾼다", () => {
    expect(belowNeighbor(0)).toBe(false);
    expect(belowNeighbor(PITCH / 2)).toBe(false);
    expect(belowNeighbor(PITCH / 2 + 8)).toBe(true);
  });

  it("자리를 바꾼 뒤 같은 방향으로 더 끌거나 멈춰도 되돌아가지 않는다", () => {
    expect(neighborMovedUp(PITCH / 2 + 8)).toBe(false);
    expect(neighborMovedUp(PITCH)).toBe(false);
  });

  it("바꾼 뒤 다시 위로 절반 넘게 끌면 원래 자리로 돌아간다", () => {
    expect(neighborMovedUp(PITCH / 2 - 8)).toBe(true);
  });
});
