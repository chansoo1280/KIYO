import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppErrorBoundary } from "./AppErrorBoundary";
import { readErrorLog } from "@/errorLog";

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
    expect(screen.getByRole("button", { name: "오류 기록 보기" })).toBeInTheDocument();
    spy.mockRestore();
  });

  it("렌더링 오류를 오류 기록에 남긴다", () => {
    localStorage.clear();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <MemoryRouter>
        <AppErrorBoundary>
          <Boom />
        </AppErrorBoundary>
      </MemoryRouter>,
    );
    const entries = readErrorLog();
    expect(entries.some((e) => e.operation === "render" && e.kind === "Error")).toBe(true);
    expect(localStorage.getItem("kiyo_error_log")).not.toContain("boom");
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
