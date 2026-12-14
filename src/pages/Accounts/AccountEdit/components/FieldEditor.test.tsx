import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/plugins/kiyoclipboard", () => ({
  KiyoClipboard: { copy: vi.fn().mockResolvedValue(undefined), clear: vi.fn() },
}));

import { FieldEditor } from "./FieldEditor";
import type { AccountField } from "@/models/account";

const baseField: AccountField = { id: "f1", label: "필드", type: "secret", value: "4111", order: 1 };

describe("FieldEditor - 숨김 텍스트", () => {
  it("값을 가리고 보이기 버튼은 있지만 비밀번호 생성 버튼은 없다", () => {
    render(
      <FieldEditor field={baseField} onUpdate={vi.fn()} onRemove={vi.fn()} onGeneratePassword={vi.fn()} />,
    );
    const input = document.querySelector('input[data-field-value="true"]');
    expect(input).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "값 보이기" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "비밀번호 생성" })).not.toBeInTheDocument();
  });

  it("비밀번호 필드는 생성 버튼을 유지한다", () => {
    render(
      <FieldEditor
        field={{ ...baseField, type: "password" }}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onGeneratePassword={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "비밀번호 생성" })).toBeInTheDocument();
  });
});

describe("FieldEditor - 종류 선택", () => {
  const optionValues = () =>
    Array.from(document.querySelectorAll("select option")).map((o) => (o as HTMLOptionElement).value);

  it("새 필드에는 TOTP 종류를 보여 주지 않는다", () => {
    render(<FieldEditor field={{ ...baseField, type: "text" }} onUpdate={vi.fn()} onRemove={vi.fn()} />);
    expect(optionValues()).toContain("secret");
    expect(optionValues()).not.toContain("totp");
  });

  it("이미 TOTP인 필드는 TOTP 종류와 값을 그대로 보여 준다", () => {
    render(
      <FieldEditor field={{ ...baseField, type: "totp", value: "123456" }} onUpdate={vi.fn()} onRemove={vi.fn()} />,
    );
    expect(optionValues()).toContain("totp");
    expect(screen.getByDisplayValue("123456")).toBeInTheDocument();
  });
});

describe("FieldEditor - 선택 필드 값", () => {
  const valueSelect = () => document.querySelector('select[data-field-value="true"]') as HTMLSelectElement;

  it("값이 비어 있으면 '선택 안 함'이 보여 화면과 저장 값이 같다", () => {
    render(
      <FieldEditor
        field={{ ...baseField, type: "select", value: "", options: ["A", "B"] }}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    const select = valueSelect();
    expect(select.value).toBe("");
    expect(select.selectedOptions[0]?.textContent).toBe("선택 안 함");
  });

  it("옵션에 없는 값도 그대로 보여 준다", () => {
    render(
      <FieldEditor
        field={{ ...baseField, type: "select", value: "옛값", options: ["A", "B"] }}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    expect(valueSelect().value).toBe("옛값");
  });
});
