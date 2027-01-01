import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import UnsyncedAccountsPage from "./UnsyncedAccountsPage";
import AccountEdit from "@/pages/Accounts/AccountEdit";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import type { Account } from "@/models/account";

vi.mock("@/hooks/useFileAuthGuard", () => ({ useFileAuthGuard: () => undefined }));

const USER = { id: "u", label: "아이디", type: "email", value: "secret-user@example.com", order: 1 };
const PASSWORD = { id: "p", label: "비밀번호", type: "password", value: "secret-pw", order: 2 };

const account = (id: number, title: string, overrides: Partial<Account> = {}): Account =>
  ({
    id,
    templateId: "login",
    title,
    tags: [],
    favorite: false,
    createdAt: 0,
    updatedAt: 0,
    fields: [USER, PASSWORD],
    ...overrides,
  }) as Account;

const renderPage = async () => {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={["/settings/autofill/unsynced"]}>
        <Routes>
          <Route path="/settings/autofill" element={<p>자동완성 설정</p>} />
          <Route path="/settings/autofill/unsynced" element={<UnsyncedAccountsPage />} />
          <Route path="/accounts/:id/edit" element={<AccountEdit />} />
          <Route path="/accounts/:id" element={<p>계정 상세</p>} />
        </Routes>
      </MemoryRouter>,
    );
  });
};

describe("UnsyncedAccountsPage", () => {
  beforeEach(() => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue("web");
    useSessionStore.setState({ activeFileName: "a.json", initialized: true, autofillFailedAccountIds: [4] });
    useSettingsStore.setState({ autofillEnabledFiles: ["a.json"] });
    useAccountStore.getState().init([
      account(1, "정상"),
      account(2, "끈 계정", { autofillEnabled: false }),
      account(3, "빈 계정", { fields: [] }),
      account(4, "실패한 계정"),
    ]);
  });

  it("빠지는 계정만 사유와 함께 순서대로 보이고 필드 값은 보이지 않는다", async () => {
    await renderPage();
    const items = screen.getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("실패한 계정"),
      expect.stringContaining("빈 계정"),
      expect.stringContaining("끈 계정"),
    ]);
    expect(within(items[1]).getByText(/아이디가 없습니다/)).toBeInTheDocument();
    expect(within(items[1]).getByText(/비밀번호가 없습니다/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("secret");
  });

  it("고쳐서 저장하면 목록으로 돌아오고 그 계정이 빠진다", async () => {
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("link", { name: /끈 계정/ }));
    });
    expect(screen.getByRole("heading", { name: "계정 수정" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    fireEvent.click(screen.getByRole("switch", { name: /자동완성 사용/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "저장" }));
    });
    expect(await screen.findByRole("heading", { name: "동기화되지 않는 계정" })).toBeInTheDocument();
    expect(screen.queryByText("끈 계정")).not.toBeInTheDocument();
  });

  it("뒤로 가기는 자동완성 설정으로 간다", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "뒤로 가기" }));
    expect(screen.getByText("자동완성 설정")).toBeInTheDocument();
  });

  it("안내는 자동 동기화가 동작하지 않을 때만 보인다", async () => {
    await renderPage();
    expect(screen.getByText(/'동기화'를 눌러야 자동완성에 반영됩니다/)).toBeInTheDocument();
  });

  it("자동 동기화가 동작하면 안내가 없다", async () => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    vi.mocked(KiyoAutofill.isAutofillEnabled).mockResolvedValue({ enabled: true, isOurService: true } as never);
    await renderPage();
    expect(screen.queryByText(/'동기화'를 눌러야/)).not.toBeInTheDocument();
  });
});
