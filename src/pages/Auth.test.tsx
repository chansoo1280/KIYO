import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";

vi.mock("@/database/fileTable", () => ({
  fileTable: { getFileInfo: vi.fn().mockResolvedValue({ encrypted: true }) },
}));

vi.mock("@/plugins/kiyosecurekey", () => ({
  KiyoSecureKey: { hasKey: vi.fn().mockResolvedValue({ exists: false }) },
}));

const unlockVaultMock = vi.fn();
vi.mock("@/persistence/vaultPersistence", () => ({
  unlockVault: (...args: unknown[]) => unlockVaultMock(...args),
  closeDataFile: vi.fn(),
  loadVaultToStores: vi.fn(),
}));

import Auth from "./Auth";
import { FileStorageError, FileStorageErrorCode } from "@/database/fileStorage.error";
import { PIN_ATTEMPTS_STORAGE_KEY, recordPinFailure } from "@/security/pinAttemptLimiter";

const renderAuth = () =>
  render(
    <MemoryRouter initialEntries={["/auth"]}>
      <Auth />
    </MemoryRouter>,
  );

describe("Auth 자동 잠금 안내", () => {
  beforeEach(() => {
    useSessionStore.setState({ activeFileName: "vault.json", cryptoKey: null, lockReason: null });
  });

  it("자동 잠금으로 들어오면 안내 문구를 보여 준다", async () => {
    useSessionStore.setState({ lockReason: "auto" });
    renderAuth();
    expect(await screen.findByTestId("auto-lock-notice")).toHaveTextContent("자동으로 잠겼습니다");
  });

  it("그 외에는 안내 문구를 보여 주지 않는다", () => {
    renderAuth();
    expect(screen.queryByTestId("auto-lock-notice")).not.toBeInTheDocument();
  });
});

describe("Auth PIN 실패 대기", () => {
  beforeEach(() => {
    localStorage.clear();
    unlockVaultMock.mockReset();
    useSessionStore.setState({ activeFileName: "vault.json", cryptoKey: null, lockReason: null });
  });

  const submitPin = async (pin: string) => {
    fireEvent.change(screen.getByLabelText("PIN 번호"), { target: { value: pin } });
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
  };

  it("5번 틀리면 대기 안내를 보여 주고 확인 버튼을 막는다", async () => {
    unlockVaultMock.mockRejectedValue(
      FileStorageError.create(FileStorageErrorCode.PIN_MISMATCH, "PIN 불일치"),
    );
    renderAuth();

    for (let i = 0; i < 5; i += 1) {
      await submitPin("0000");
      await waitFor(() => expect(unlockVaultMock).toHaveBeenCalledTimes(i + 1));
    }

    expect(await screen.findByTestId("pin-lockout")).toHaveTextContent("30초");
    expect(screen.getByRole("button", { name: "확인" })).toBeDisabled();
  });

  it("PIN이 틀린 게 아닌 오류는 실패로 세지 않는다", async () => {
    unlockVaultMock.mockRejectedValue(new Error("File not found"));
    renderAuth();

    for (let i = 0; i < 5; i += 1) {
      await submitPin("0000");
      await waitFor(() => expect(unlockVaultMock).toHaveBeenCalledTimes(i + 1));
    }

    expect(screen.queryByTestId("pin-lockout")).not.toBeInTheDocument();
  });

  it("맞는 PIN으로 열면 실패 기록을 지운다", async () => {
    for (let i = 0; i < 3; i += 1) recordPinFailure();
    unlockVaultMock.mockResolvedValue({ accounts: [] });
    renderAuth();

    await submitPin("1111");

    await waitFor(() => expect(localStorage.getItem(PIN_ATTEMPTS_STORAGE_KEY)).toBeNull());
  });

  it("대기 중에 다시 열어도 안내가 남아 있다", async () => {
    for (let i = 0; i < 5; i += 1) recordPinFailure();
    renderAuth();

    expect(await screen.findByTestId("pin-lockout")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "확인" })).toBeDisabled();
  });
});
