import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import AccountDetail from "./AccountDetail";
import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
vi.mock("@/hooks/usePasskeyStatus", () => ({ usePasskeyStatus: vi.fn().mockReturnValue({ supported: false, enabled: null }) }));

vi.mock("@/plugins/kiyoclipboard", () => ({
  KiyoClipboard: { copy: vi.fn().mockResolvedValue(undefined), clear: vi.fn() },
}));

const { passkeys } = vi.hoisted(() => ({ passkeys: { present: false } }));
const mockDeleteAccount = vi.fn();
const mockUpdateAccount = vi.fn();

vi.mock("@/store/accountStore", () => ({
  useAccountStore: (selector?: (state: unknown) => unknown) => {
    const state = {
      accounts: [
        {
          id: 1,
          title: "Gmail",
          tags: ["email"],
          fields: [
            { label: "email", type: "email", value: "test@gmail.com" },
            { label: "password", type: "password", value: "secret", order: 1 },
          ],
          favorite: false,
          ...(passkeys.present ? { passkeys: [{ id: "synthetic" }] } : {}),
        },
      ],
      addAccount: () => undefined,
      updateAccount: mockUpdateAccount,
      deleteAccount: mockDeleteAccount,
    };
    if (typeof selector === "function") {
      return selector(state);
    }
    return state;
  },
}));

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

const renderDetail = () =>
  render(
    <MemoryRouter initialEntries={["/accounts/1"]}>
      <Routes>
        <Route path="/accounts/:id" element={<AccountDetail />} />
      </Routes>
    </MemoryRouter>,
  );

describe("AccountDetail (Plan-A1)", () => {
  beforeEach(() => {
    passkeys.present = false;
    vi.mocked(usePasskeyStatus).mockClear();
    mockDeleteAccount.mockReset();
    mockUpdateAccount.mockReset();
  });

  it("① 본체 렌더: Gmail 제목 + 수정/삭제/Favorite 버튼 표시", () => {
    renderDetail();
    expect(screen.getByRole("heading", { level: 1, name: "Gmail" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "수정" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "삭제" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "즐겨찾기" })).toBeInTheDocument();
  });

  it("패스키가 없는 계정은 기기 상태를 요청하지 않고, 있는 계정은 조회한다", () => {
    const view = renderDetail();
    expect(usePasskeyStatus).not.toHaveBeenCalled();
    view.unmount();
    passkeys.present = true;
    renderDetail();
    expect(usePasskeyStatus).toHaveBeenCalled();
  });

  it("② 삭제 버튼 클릭 → ConfirmDialog 열림", async () => {
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole("button", { name: "삭제" }));

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(/Gmail/);
  });

  it("③ 삭제 성공 → deleteAccount 호출", async () => {
    mockDeleteAccount.mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole("button", { name: "삭제" }));

    const dialog = await screen.findByRole("dialog");
    const dialogDeleteBtn = Array.from(dialog.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "삭제",
    );
    expect(dialogDeleteBtn).toBeDefined();
    await user.click(dialogDeleteBtn!);

    await waitFor(() => {
      expect(mockDeleteAccount).toHaveBeenCalledWith(1);
    });
  });

  it("④ 삭제 실패 → ConfirmDialog 닫히지 않고 에러 표시", async () => {
    mockDeleteAccount.mockRejectedValueOnce(new Error("fail"));
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole("button", { name: "삭제" }));

    const dialog = await screen.findByRole("dialog");
    const dialogDeleteBtn = Array.from(dialog.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "삭제",
    );
    expect(dialogDeleteBtn).toBeDefined();
    await user.click(dialogDeleteBtn!);

    await waitFor(() => {
      expect(screen.getByTestId("confirm-dialog-error")).toBeInTheDocument();
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("⑤ Favorite 버튼 클릭 → updateAccount 호출", async () => {
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole("button", { name: "즐겨찾기" }));

    await waitFor(() => {
      expect(mockUpdateAccount).toHaveBeenCalled();
    });
    const calledWith = mockUpdateAccount.mock.calls[0][0];
    expect(calledWith.favorite).toBe(true);
  });
  it("⑥ 텍스트 필드(이메일 등)에도 복사 버튼이 있다", async () => {
    renderDetail();
    const button = screen.getByRole("button", { name: "email 복사" });
    await userEvent.click(button);
    expect(button).toHaveAttribute("data-copied", "true");
  });
});

