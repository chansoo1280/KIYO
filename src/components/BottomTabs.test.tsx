import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BottomTabs from "./BottomTabs";

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <BottomTabs />
    </MemoryRouter>,
  );

describe("BottomTabs", () => {
  it("설정 하위 경로에서도 설정 탭이 활성 상태로 보인다", () => {
    renderAt("/settings/security");
    expect(screen.getByRole("button", { name: "Settings" }).className).toContain("bg-[var(--color-accent-bg)]");
    expect(screen.getByRole("button", { name: "List" }).className).not.toContain("bg-[var(--color-accent-bg)]");
  });

  it("탭 아이콘은 24px(h-6 w-6)이다", () => {
    renderAt("/accounts");
    const icon = screen.getByRole("button", { name: "List" }).querySelector("svg");
    expect(icon?.getAttribute("class")).toContain("h-6 w-6");
  });
});
