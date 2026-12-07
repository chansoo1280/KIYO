import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, fireEvent, screen } from "@testing-library/react";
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

  it("엔터 후 포커스가 태그 입력칸에 남고 모바일 엔터 키 힌트는 enter", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;
    input.focus();

    fireEvent.change(input, { target: { value: "work" } });
    const notPrevented = fireEvent.keyDown(input, { key: "Enter" });

    expect(notPrevented).toBe(false);
    expect(input).toHaveAttribute("enterkeyhint", "enter");
    expect(document.activeElement).toBe(input);
  });

  it("한글 조합 중 엔터: 조합이 끝난 뒤 태그 한 번만 추가", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.change(input, { target: { value: "업무" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.compositionEnd(input);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["업무"]);
    expect(input.value).toBe("");
  });

  it("입력된 태그 칩은 입력칸 아래 줄에 표시", () => {
    const { container, getByTestId } = render(
      <TagInput tags={["work", "finance"]} onChange={vi.fn()} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;
    const chips = getByTestId("tag-input-chips");

    expect(chips.contains(input)).toBe(false);
    expect(input.compareDocumentPosition(chips) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chips).toContainElement(getByTestId("tag-chip-work"));
    expect(input).toHaveClass("w-full");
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

    const suggestions = container.querySelectorAll('[data-testid^="tag-suggest-"]');
    expect(suggestions).toHaveLength(8);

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

  it("붙여넣기: 쉼표가 없으면 입력칸에 그대로 들어가고 바로 확정하지 않는다", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    const notPrevented = fireEvent.paste(input, {
      clipboardData: { getData: () => "single" },
    });

    expect(notPrevented).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("붙여넣기: 기존 태그와 붙여넣은 값 안의 중복을 모두 거른다", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={["a"]} onChange={onChange} suggestions={[]} />,
    );
    const input = container.querySelector("input")!;

    fireEvent.paste(input, {
      clipboardData: { getData: () => "a, b, b, c" },
    });

    expect(onChange).toHaveBeenCalledWith(["a", "b", "c"]);
  });

  it("입력 중 추천을 눌러도 입력칸이 포커스를 잃지 않아 입력 중이던 글자가 태그로 확정되지 않는다", () => {
    const onChange = vi.fn();
    const { container } = render(
      <TagInput tags={[]} onChange={onChange} suggestions={["work"]} />,
    );
    const input = container.querySelector("input")!;
    fireEvent.change(input, { target: { value: "wo" } });

    const suggestion = screen.getByRole("button", { name: "태그 추가: work" });
    const notPrevented = fireEvent.mouseDown(suggestion);
    fireEvent.click(suggestion);

    expect(notPrevented).toBe(false);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(["work"]);
    expect(input.value).toBe("");
  });

  it("라벨이 입력칸과 연결된다", () => {
    render(<TagInput tags={[]} onChange={vi.fn()} suggestions={[]} />);

    expect(screen.getByLabelText("태그")).toHaveAttribute("placeholder", "태그 입력 후 엔터");
  });

  it("삭제 버튼으로 해당 태그만 지운다", () => {
    const onChange = vi.fn();
    render(<TagInput tags={["work", "finance"]} onChange={onChange} suggestions={[]} />);

    fireEvent.click(screen.getByRole("button", { name: "work 태그 삭제" }));

    expect(onChange).toHaveBeenCalledWith(["finance"]);
  });
});
