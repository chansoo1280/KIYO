import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AutoLockIndicator } from "./AutoLockIndicator";

const renderAt = (path: string, remainingSeconds = 65) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AutoLockIndicator remainingSeconds={remainingSeconds} />
    </MemoryRouter>,
  );

describe("AutoLockIndicator", () => {
  it("남은 시간을 mm:ss로 보여 준다", () => {
    renderAt("/accounts");
    expect(screen.getByRole("status").textContent).toBe("자동잠금: 01:05");
  });

  it("하단 탭이 있는 화면에서는 탭 위에 놓인다", () => {
    renderAt("/accounts");
    expect(screen.getByRole("status").className).toContain("bottom-24");
  });

  it("하단 탭이 없는 화면에서는 화면 아래쪽에 놓인다", () => {
    renderAt("/accounts/abc");
    const cls = screen.getByRole("status").className;
    expect(cls).not.toContain("bottom-24");
    expect(cls).toContain("bottom-[calc(1rem+env(safe-area-inset-bottom))]");
  });

  it("남은 시간이 0이면 보이지 않는다", () => {
    renderAt("/accounts", 0);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
