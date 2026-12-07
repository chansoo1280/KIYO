import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { PageHeader } from "./PageHeader";

describe("PageHeader (Plan-G2)", () => {
  it("① <header> + <h1> 렌더", () => {
    const { container } = render(<PageHeader title="Settings" />);
    const header = container.querySelector("header");
    expect(header).not.toBeNull();
    const h1 = container.querySelector("h1");
    expect(h1).not.toBeNull();
  });

  it("② title prop → <h1> 텍스트", () => {
    render(<PageHeader title="Settings" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Settings");
  });

  it("③ actions optional — 미전달 시 actions 영역 미렌더", () => {
    const { container } = render(<PageHeader title="Settings" />);
    const header = container.querySelector("header");
    expect(header?.children.length).toBe(1);
  });

  it("④ actions ReactNode — 우측 슬롯 렌더", () => {
    render(
      <PageHeader
        title="템플릿 관리"
        actions={<button data-testid="action-btn">+ 템플릿 생성</button>}
      />,
    );
    const actionBtn = screen.getByTestId("action-btn");
    const header = actionBtn.closest("header");
    expect(header).not.toBeNull();
    expect(header?.lastElementChild?.contains(actionBtn)).toBe(true);
    expect(header?.children.length).toBe(2);
  });

  it("⑥ 액션 여러 개는 하나의 묶음(오른쪽 덩어리)으로 감싼다", () => {
    const { container } = render(
      <PageHeader
        title="My accounts"
        actions={
          <>
            <button>a</button>
            <button>b</button>
          </>
        }
      />,
    );
    const header = container.querySelector("header");
    expect(header?.children.length).toBe(2);
    expect(header?.lastElementChild?.children.length).toBe(2);
  });

  it("⑦ leftActions는 제목과 같은 왼쪽 덩어리에 들어간다", () => {
    const { container } = render(
      <PageHeader title="상세" leftActions={<button data-testid="back" />} actions={<button />} />,
    );
    const header = container.querySelector("header");
    expect(header?.children.length).toBe(2);
    expect(header?.firstElementChild?.contains(screen.getByTestId("back"))).toBe(true);
    expect(header?.firstElementChild?.contains(screen.getByRole("heading", { level: 1 }))).toBe(true);
  });

  it("⑤ header className 보존 — flex items-center justify-between gap-3", () => {
    const { container } = render(<PageHeader title="Settings" />);
    const header = container.querySelector("header");
    expect(header?.className).toContain("flex");
    expect(header?.className).toContain("items-center");
    expect(header?.className).toContain("justify-between");
    expect(header?.className).toContain("gap-3");
  });

  it.each(["default", "tag"] as const)("⑥ %s 제목은 truncate여도 leading-normal로 글자 아랫부분이 잘리지 않음", (variant) => {
    render(<PageHeader title="구글 계정" titleVariant={variant} />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.className).toContain("truncate");
    expect(h1.className).toContain("leading-normal");
  });
});
