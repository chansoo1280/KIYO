import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TagChip } from "@/components/TagChip";

describe("TagChip", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("기본 칩: label만 표시, aria-label은 label 그대로", () => {
    render(<TagChip label="work" />);

    const button = screen.getByRole("button", { name: "work" });
    expect(button).toBeInTheDocument();
    expect(button.getAttribute("aria-pressed")).toBeNull();
  });

  it("삭제 가능 칩: x 버튼 클릭 시 onRemove 호출, aria-label에 '태그 삭제'", () => {
    const onRemove = vi.fn();
    render(<TagChip label="finance" onRemove={onRemove} />);

    const button = screen.getByRole("button", { name: "finance 태그 삭제" });
    expect(button).toBeInTheDocument();

    fireEvent.click(button);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("클릭 가능 칩(필터): aria-label에 '태그 필터:', aria-pressed로 selected 반영", () => {
    render(
      <TagChip label="work" onClick={vi.fn()} selected={true} testId="tag-filter-work" />,
    );

    const button = screen.getByTestId("tag-filter-work");
    expect(button).toHaveAttribute("aria-label", "태그 필터: work");
    expect(button).toHaveAttribute("aria-pressed", "true");
  });

  it("선택 해제된 칩: aria-pressed는 false", () => {
    const onClick = vi.fn();
    render(<TagChip label="work" onClick={onClick} selected={false} />);

    const button = screen.getByRole("button", { name: "태그 필터: work" });
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  it("onClick과 onRemove 모두 없으면 role이 button이 아님", () => {
    render(<TagChip label="work" />);

    const el = screen.getByText("work");
    expect(el.getAttribute("role")).toBeNull();
  });
});
