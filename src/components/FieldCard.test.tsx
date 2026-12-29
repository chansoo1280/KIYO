import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { FieldCard } from "./FieldCard";

describe("FieldCard (Plan-G5)", () => {
  it("① label + children 렌더 (AccountDetail 패턴)", () => {
    render(
      <FieldCard label="사용자 이름">
        <span data-testid="value">홍길동</span>
      </FieldCard>,
    );
    expect(screen.getByText("사용자 이름")).toBeInTheDocument();
    expect(screen.getByTestId("value")).toBeInTheDocument();
  });

  it("② label 미지정 시 본문만 렌더 (TemplateFieldEditor 패턴)", () => {
    render(
      <FieldCard>
        <span data-testid="editor-content">editor content</span>
      </FieldCard>,
    );
    expect(screen.getByTestId("editor-content")).toBeInTheDocument();
  });

  it("③ density='compact' (default) → px-3 py-2.5", () => {
    const { container } = render(<FieldCard label="x">y</FieldCard>);
    const card = container.querySelector("div.rounded-lg");
    expect(card?.className).toContain("px-3");
    expect(card?.className).toContain("py-2.5");
  });

  it("④ density='comfy' → p-3", () => {
    const { container } = render(
      <FieldCard density="comfy">y</FieldCard>,
    );
    const card = container.querySelector("div.rounded-lg");
    expect(card?.className).toContain("p-3");
    expect(card?.className).not.toContain("px-3");
    expect(card?.className).not.toContain("py-2.5");
  });

  it("⑤ label은 간결한 굵은 글자", () => {
    const { container } = render(<FieldCard label="x">y</FieldCard>);
    const labelP = container.querySelector("p");
    expect(labelP?.className).toContain("font-semibold");
    expect(labelP?.className).not.toContain("tracking-label");
  });
});