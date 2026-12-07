import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TagChip } from "@/components/TagChip";

describe("TagChip", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("표시용 칩: 버튼이 아니고 label만 보인다", () => {
    render(<TagChip label="work" testId="tag-chip-work" />);

    expect(screen.getByTestId("tag-chip-work").tagName).toBe("SPAN");
    expect(screen.getByText("work")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("삭제 가능 칩: x 버튼만 누를 수 있고 클릭 시 onRemove 호출", () => {
    const onRemove = vi.fn();
    render(<TagChip label="finance" onRemove={onRemove} />);

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName("finance 태그 삭제");

    fireEvent.click(screen.getByText("finance"));
    expect(onRemove).not.toHaveBeenCalled();

    fireEvent.click(buttons[0]);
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
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("선택된 칩의 점은 칩 바탕과 구분되는 페이지 배경색이다", () => {
    render(<TagChip label="work" onClick={vi.fn()} selected testId="chip" />);

    const dot = screen.getByTestId("chip").querySelector("span[aria-hidden='true']");
    expect(dot?.className).toContain("bg-[var(--color-bg)]");
  });
});
