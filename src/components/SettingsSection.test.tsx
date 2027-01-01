import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SettingsSection } from "./SettingsSection";

describe("SettingsSection (Plan-G1)", () => {
  it("① <h2> 렌더 (Q6 위계 정정 회귀 가드)", () => {
    render(<SettingsSection title="Security">x</SettingsSection>);
    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent("Security");
  });

  it("② title prop → <h2> 텍스트 렌더", () => {
    render(<SettingsSection title="Autofill">x</SettingsSection>);
    expect(screen.getByText("Autofill")).toBeInTheDocument();
  });

  it("③ children 렌더", () => {
    render(
      <SettingsSection title="Security">
        <div data-testid="child-row">child content</div>
      </SettingsSection>,
    );
    expect(screen.getByTestId("child-row")).toHaveTextContent("child content");
  });

  it("④ 헤더는 간결한 왼쪽 정렬 명사형 제목", () => {
    render(<SettingsSection title="UI">x</SettingsSection>);
    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading.className).toContain("text-sm");
    expect(heading.className).toContain("font-semibold");
    expect(heading.className).toContain("text-[var(--color-text)]");
  });

  it("⑤ 단일 그룹 외곽과 행 사이 구분선 렌더", () => {
    const { container } = render(
      <SettingsSection title="Data">
        <div>r1</div>
        <div>r2</div>
      </SettingsSection>,
    );
    const innerContainer = container.querySelector("section > div.divide-y");
    expect(innerContainer).not.toBeNull();
    expect(innerContainer?.className).toContain("rounded-xl");
    expect(innerContainer?.className).toContain("border-[var(--color-border)]");
    expect(innerContainer?.children.length).toBe(2);
  });

  it("⑥ title이 없으면 <h2>를 렌더하지 않는다", () => {
    render(<SettingsSection>x</SettingsSection>);
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.getByText("x")).toBeInTheDocument();
  });
});
