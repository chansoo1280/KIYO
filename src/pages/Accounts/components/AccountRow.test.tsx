import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AccountRow } from "./AccountRow";
import type { Account } from "@/models/account";
import type { FieldType } from "@/models/fieldTypes";

const makeAccount = (email: string | null, password: string | null): Account =>
  ({
    id: 1,
    templateId: "default",
    title: "Example",
    description: "",
    tags: [],
    favorite: false,
    fields: [
      ...(email === null
        ? []
        : [{ id: "e", label: "이메일", type: "text" as FieldType, value: email, order: 0 }]),
      ...(password === null
        ? []
        : [{ id: "p", label: "비밀번호", type: "password" as FieldType, value: password, order: 1 }]),
    ],
    createdAt: 0,
    updatedAt: 0,
  }) as Account;

const renderRow = (account: Account) =>
  render(<AccountRow account={account} onOpen={vi.fn()} onCopy={vi.fn()} isCopied={() => false} />);

describe("AccountRow copy buttons", () => {
  it("shows both copy buttons when email and password have values", () => {
    renderRow(makeAccount("a@example.com", "pw"));
    expect(screen.getByRole("button", { name: "비밀번호 복사" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "이메일 복사" })).toBeInTheDocument();
    expect(screen.getByText("a@example.com")).toBeInTheDocument();
  });

  it("hides both copy buttons when the account has no email or password field", () => {
    renderRow(makeAccount(null, null));
    expect(screen.queryByRole("button", { name: "비밀번호 복사" })).toBeNull();
    expect(screen.queryByRole("button", { name: "이메일 복사" })).toBeNull();
    expect(screen.getByText("No email")).toBeInTheDocument();
  });

  it("hides copy buttons for fields whose value is empty or blank", () => {
    renderRow(makeAccount("  ", ""));
    expect(screen.queryByRole("button", { name: "비밀번호 복사" })).toBeNull();
    expect(screen.queryByRole("button", { name: "이메일 복사" })).toBeNull();
    expect(screen.getByText("No email")).toBeInTheDocument();
  });

  it("shows only the copy button whose value exists", () => {
    renderRow(makeAccount(null, "pw"));
    expect(screen.getByRole("button", { name: "비밀번호 복사" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "이메일 복사" })).toBeNull();
  });
});
