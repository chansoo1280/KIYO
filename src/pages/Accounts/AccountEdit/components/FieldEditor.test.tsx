import { useState } from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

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
    fireEvent.click(screen.getByRole("button", { name: "필드 항목 수정" }));
    expect(optionValues()).toContain("secret");
    expect(optionValues()).not.toContain("totp");
  });

  it("이미 TOTP인 필드는 TOTP 종류와 값을 그대로 보여 준다", () => {
    render(
      <FieldEditor field={{ ...baseField, type: "totp", value: "123456" }} onUpdate={vi.fn()} onRemove={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "필드 항목 수정" }));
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

describe("FieldEditor - 종류 변경", () => {
  function Editor({ initial }: { initial: Partial<AccountField> }) {
    const [field, setField] = useState<AccountField>({ ...baseField, label: "연락처", ...initial });
    return (
      <FieldEditor
        field={field}
        onUpdate={(_, patch) => setField((current) => ({ ...current, ...patch }))}
        onRemove={vi.fn()}
      />
    );
  }
  const value = () => screen.getByLabelText<HTMLInputElement>("연락처 내용").value;
  const changeType = (type: string) => {
    fireEvent.click(screen.getByRole("button", { name: "연락처 항목 수정" }));
    fireEvent.change(screen.getByLabelText("연락처 종류"), { target: { value: type } });
    fireEvent.click(screen.getByRole("button", { name: "항목 변경 완료" }));
  };

  it("글자를 담는 종류끼리는 값을 그대로 둔다", () => {
    render(<Editor initial={{ type: "email", value: "me@example.test" }} />);
    for (const type of ["text", "password", "secret", "url", "textarea", "email"]) {
      changeType(type);
      expect(value()).toBe("me@example.test");
    }
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("담을 수 없는 종류로 바꾸면 비웠다고 알리고, 되돌리면 값이 돌아온다", () => {
    render(<Editor initial={{ type: "email", value: "me@example.test" }} />);
    changeType("number");
    expect(value()).toBe("");
    expect(screen.getByRole("status")).toHaveTextContent("종류를 되돌리면 이전 값이 다시 나옵니다");
    changeType("date");
    changeType("email");
    expect(value()).toBe("me@example.test");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("비운 뒤 새로 입력한 값은 예전 값으로 덮지 않는다", () => {
    render(<Editor initial={{ type: "text", value: "예전 값" }} />);
    changeType("number");
    fireEvent.change(screen.getByLabelText("연락처 내용"), { target: { value: "42" } });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    changeType("text");
    expect(value()).toBe("42");
  });

  it("여러 줄 값은 한 줄 종류로 바꿔도 잃지 않는다", () => {
    render(<Editor initial={{ type: "textarea", value: "첫 줄\n둘째 줄" }} />);
    changeType("text");
    expect(value()).toBe("");
    changeType("textarea");
    expect(value()).toBe("첫 줄\n둘째 줄");
  });
});

describe("FieldEditor metadata", () => {
  it("기본 표시에서 이름과 종류가 읽기 전용이며 취소하면 원래 값 유지", () => {
    const onUpdate = vi.fn();
    render(<FieldEditor field={baseField} onUpdate={onUpdate} onRemove={vi.fn()} />);
    expect(screen.queryByLabelText("항목 이름")).not.toBeInTheDocument();
    expect(screen.getByText("숨김 텍스트")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "필드 항목 수정" }));
    fireEvent.change(screen.getByLabelText("항목 이름"), { target: { value: "새 이름" } });
    fireEvent.change(screen.getByLabelText("필드 종류"), { target: { value: "text" } });
    fireEvent.click(screen.getByRole("button", { name: "항목 변경 취소" }));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.getByText("숨김 텍스트")).toBeInTheDocument();
  });
});