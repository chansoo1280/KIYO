import { describe, it, expect, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ErrorLogLink } from "./ErrorLogLink";
import { recordError } from "@/errorLog";

describe("ErrorLogLink", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("오류 기록이 없으면 링크를 그리지 않는다", () => {
    render(
      <MemoryRouter>
        <ErrorLogLink />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link", { name: "오류 기록" })).not.toBeInTheDocument();
  });

  it("오류가 기록되면 링크가 나타난다", () => {
    render(
      <MemoryRouter>
        <ErrorLogLink />
      </MemoryRouter>,
    );
    act(() => {
      recordError(new Error("x"), "global");
    });
    expect(screen.getByRole("link", { name: "오류 기록" })).toHaveAttribute("href", "/error-log");
  });
});
