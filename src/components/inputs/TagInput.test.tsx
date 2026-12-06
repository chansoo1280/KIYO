import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { TagInput } from "@/components/inputs/TagInput";

const renderTagInput = (props: Partial<Parameters<typeof TagInput>[0]> = {}) =>
  render(
    <TagInput
      tags={[]}
      onChange={vi.fn()}
      suggestions={["work", "finance", "personal", "shopping", "travel", "food", "health", "study", "music", "movie"]}
      {...props}
    />,
  );

describe("TagInput", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("엔터로 태그 추가: onChange 호출 + 입력칸 비움", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.change(input, { target: { value: "work" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith(["work"]);
    expect(input.value).toBe("");
  });

  it("쉼표로 태그 추가: onChange 호출 + 입력칸 비움", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.change(input, { target: { value: "finance" } });
    fireEvent.keyDown(input, { key: "," });

    expect(onChange).toHaveBeenCalledWith(["finance"]);
    expect(input.value).toBe("");
  });

  it("붙여넣기로 쉼표 구분 태그 여러 개 추가", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.change(input, { target: { value: "" } });
    fireEvent.paste(input, {
      clipboardData: { getData: () => "a, b, c" },
    } as unknown as React.ClipboardEvent<HTMLInputElement>);

    expect(onChange).toHaveBeenCalledWith(["a", "b", "c"]);
  });

  it("중복 태그는 추가되지 않음", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={["work"]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.change(input, { target: { value: "work" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).not.toHaveBeenCalled();
  });

  it("빈 입력칸에서 Backspace로 마지막 태그 삭제", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={["work", "finance"]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.keyDown(input, { key: "Backspace" });

    expect(onChange).toHaveBeenCalledWith(["work"]);
  });

  it("blur 시 남은 글자 태그로 확정", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.change(input, { target: { value: "travel" } });
    fireEvent.blur(input);

    expect(onChange).toHaveBeenCalledWith(["travel"]);
    expect(input.value).toBe("");
  });

  it("추천 필터링: 입력 글자로 시작하는 것만, 최대 8개", () => {
    const { container } = renderTagInput();
    const input = container.querySelector("input")!;

    // 글자 비어 있으면 앞에서 8개
    const suggestions = container.querySelectorAll('[data-testid^="tag-suggest-"]');
    expect(suggestions).toHaveLength(8);

    // "w"로 시작하는 것만
    fireEvent.change(input, { target: { value: "w" } });
    const filtered = container.querySelectorAll('[data-testid^="tag-suggest-"]');
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toHaveTextContent("work");
  });

  it("추천 클릭 시 태그 추가 + aria-label은 '태그 추가: ${tag}'", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={["work"]} />,
    );
    const suggestion = container.querySelector(
      '[data-testid^="tag-suggest-"]',
    ) as HTMLElement;

    expect(suggestion).toHaveAttribute("aria-label", "태그 추가: work");

    fireEvent.click(suggestion);

    expect(onChange).toHaveBeenCalledWith(["work"]);
  });

  it("입력값 trim: 앞뒤 공백 제거 후 추가", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.change(input, { target: { value: "  work  " } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onChange).toHaveBeenCalledWith(["work"]);
  });
});
