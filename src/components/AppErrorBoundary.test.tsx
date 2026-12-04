import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppErrorBoundary } from "./AppErrorBoundary";

function Boom(): never {
  throw new Error("boom");
}

describe("AppErrorBoundary", () => {
  it("렌더링 오류가 나면 오류 화면을 보여 준다", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <MemoryRouter>
        <AppErrorBoundary>
          <Boom />
        </AppErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "홈으로" })).toBeInTheDocument();
    spy.mockRestore();
  });

  it("오류가 없으면 자식을 그대로 그린다", () => {
    render(
      <MemoryRouter>
        <AppErrorBoundary>
          <p>ok</p>
        </AppErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByText("ok")).toBeInTheDocument();
  });
});
