import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TemplateFieldEditor } from "./TemplateFieldEditor";
import type { TemplateField } from "@/models/template";

const renderEditor = (field: TemplateField, onChange = vi.fn()) => {
  render(
    <TemplateFieldEditor
      fieldKey="field-1"
      field={field}
      index={0}
      onChange={onChange}
      onDelete={vi.fn()}
      fieldCount={1}
      isDuplicateLabel={false}
    />,
  );
  return onChange;
};

describe("TemplateFieldEditor - 선택 타입 기본값", () => {
  it("선택 타입이면 기본값을 선택 옵션 중에서 고른다", () => {
    const onChange = renderEditor({ label: "등급", type: "select", options: ["골드", "실버"] });
    const select = screen.getByLabelText("등급 기본값") as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["기본값 없음", "골드", "실버"]);
    expect(screen.queryByPlaceholderText("기본값 (선택)")).not.toBeInTheDocument();
    fireEvent.change(select, { target: { value: "실버" } });
    expect(onChange).toHaveBeenCalledWith(0, { defaultValue: "실버" });
  });

  it("기본값이 옵션에서 빠지면 기본값을 비운다", () => {
    const onChange = renderEditor({ label: "등급", type: "select", options: ["골드", "실버"], defaultValue: "실버" });
    fireEvent.change(screen.getByPlaceholderText(/옵션1/), { target: { value: "골드\n브론즈" } });
    expect(onChange).toHaveBeenCalledWith(0, { options: ["골드", "브론즈"], defaultValue: "" });
  });

  it("기본값이 옵션에 남아 있으면 그대로 둔다", () => {
    const onChange = renderEditor({ label: "등급", type: "select", options: ["골드", "실버"], defaultValue: "골드" });
    fireEvent.change(screen.getByPlaceholderText(/옵션1/), {
      target: { value: "골드\n브론즈" },
    });
    expect(onChange).toHaveBeenCalledWith(0, { options: ["골드", "브론즈"] });
  });

  it("중복 항목 이름 변경 시 오류 표시가 갱신된다", () => {
    const props = { fieldKey: "field-1", field: { label: "메모", type: "text" } as TemplateField, index: 0, onChange: vi.fn(), onDelete: vi.fn(), fieldCount: 2 };
    const { rerender } = render(<TemplateFieldEditor {...props} isDuplicateLabel={true} />);
    expect(screen.getByLabelText("항목 이름")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("중복된 항목 이름입니다")).toBeVisible();
    rerender(<TemplateFieldEditor {...props} isDuplicateLabel={false} />);
    expect(screen.getByLabelText("항목 이름")).not.toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByText("중복된 항목 이름입니다")).not.toBeInTheDocument();
  });

  it("텍스트 타입은 기존처럼 자유 입력이다", () => {
    renderEditor({ label: "메모", type: "text" });
    expect(screen.getByPlaceholderText("기본값 (선택)")).toBeInTheDocument();
  });
});
