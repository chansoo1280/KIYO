import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AccountAutofillInfo } from "./AccountAutofillInfo";
import type { Account } from "@/models/account";

const account = (overrides: Partial<Account> = {}): Account => ({
  id: 1,
  templateId: "login",
  title: "네이버",
  tags: [],
  favorite: false,
  createdAt: 0,
  updatedAt: 0,
  fields: [
    { id: "u", label: "아이디", type: "text", value: "user", order: 1 },
    { id: "p", label: "비밀번호", type: "password", value: "pw", order: 2 },
  ],
  ...overrides,
});

describe("AccountAutofillInfo", () => {
  it("켜져 있으면 대상 웹사이트와 앱을 보인다", () => {
    render(
      <AccountAutofillInfo
        account={account({
          websiteUrl: "https://nid.naver.com/login",
          packageNames: ["com.nhn.android.search", "com.example.app"],
        })}
      />,
    );
    expect(screen.getByText("켜짐")).toBeInTheDocument();
    expect(screen.getByText("nid.naver.com")).toBeInTheDocument();
    expect(screen.getByText("Naver (com.nhn.android.search)")).toBeInTheDocument();
    expect(screen.getByText("com.example.app")).toBeInTheDocument();
    expect(screen.queryByText(/추천이 뜨지 않습니다/)).not.toBeInTheDocument();
  });

  it("꺼져 있으면 대상을 보이지 않는다", () => {
    render(<AccountAutofillInfo account={account({ autofillEnabled: false, domain: "naver.com" })} />);
    expect(screen.getByText("꺼짐")).toBeInTheDocument();
    expect(screen.queryByText("naver.com")).not.toBeInTheDocument();
  });

  it("대상이나 비밀번호가 없으면 추천되지 않는 이유를 알린다", () => {
    render(<AccountAutofillInfo account={account({ fields: [] })} />);
    expect(screen.getByText(/웹사이트나 앱이 없어 추천이 뜨지 않습니다/)).toBeInTheDocument();
    expect(screen.getByText(/비밀번호가 없습니다/)).toBeInTheDocument();
  });

  it("패스키만 있는 계정에는 비밀번호를 넣으라고 안내하지 않는다", () => {
    const passkeys = [{
      id: "synthetic", privateKey: "synthetic", rpId: "example.test", rpName: "Example",
      userHandle: "dGVzdA", userName: "user", createdAt: 0,
    }];
    const { rerender } = render(<AccountAutofillInfo account={account({ fields: [], domain: "example.test", passkeys })} />);
    expect(screen.getByText("example.test")).toBeInTheDocument();
    expect(screen.queryByText(/없습니다/)).not.toBeInTheDocument();
    rerender(<AccountAutofillInfo account={account({ passkeys })} />);
    expect(screen.getByText(/웹사이트나 앱이 없어 추천이 뜨지 않습니다/)).toBeInTheDocument();
  });
});
