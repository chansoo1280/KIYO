import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useSessionStore } from "@/store/sessionStore";

vi.mock("@/database/fileTable", () => ({
  fileTable: { getFileInfo: vi.fn().mockResolvedValue({ encrypted: true }) },
}));

const secureKeyMock = vi.hoisted(() => ({
  hasKey: vi.fn(),
  isBiometryAvailable: vi.fn(),
  unlockKeyWithBiometric: vi.fn(),
}));
vi.mock("@/plugins/kiyosecurekey", () => ({ KiyoSecureKey: secureKeyMock }));

const appMock = vi.hoisted(() => {
  const state = { isActive: true, listeners: [] as Array<(s: { isActive: boolean }) => void> };
  return {
    state,
    App: {
      getState: vi.fn(async () => ({ isActive: state.isActive })),
      addListener: vi.fn(async (_event: string, cb: (s: { isActive: boolean }) => void) => {
        state.listeners.push(cb);
        return { remove: async () => {
          state.listeners = state.listeners.filter((l) => l !== cb);
        } };
      }),
    },
  };
});
vi.mock("@capacitor/app", () => ({ App: appMock.App }));

const setAppActive = (isActive: boolean) => {
  appMock.state.isActive = isActive;
  appMock.state.listeners.forEach((cb) => cb({ isActive }));
};

const unlockVaultMock = vi.fn();
const unlockBiometricMock = vi.fn();
const closeDataFileMock = vi.hoisted(() => vi.fn());
vi.mock("@/persistence/vaultPersistence", () => ({
  unlockVault: (...args: unknown[]) => unlockVaultMock(...args),
  closeDataFile: closeDataFileMock,
  unlockVaultWithBiometric: (...args: unknown[]) => unlockBiometricMock(...args),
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

beforeEach(() => {
  unlockBiometricMock.mockReset().mockResolvedValue({ accounts: [] });
  secureKeyMock.hasKey.mockReset().mockResolvedValue({ exists: false });
  secureKeyMock.isBiometryAvailable.mockReset().mockResolvedValue({ available: false, type: "none" });
  secureKeyMock.unlockKeyWithBiometric.mockReset().mockRejectedValue(new Error("not mocked"));
  appMock.state.isActive = true;
  appMock.state.listeners = [];
});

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

  it("틀린 PIN만 초기화하여 새 PIN을 안전하게 다시 입력할 수 있다", async () => {
    unlockVaultMock.mockRejectedValueOnce(FileStorageError.create(FileStorageErrorCode.PIN_MISMATCH, "PIN 불일치"));
    unlockVaultMock.mockResolvedValueOnce({ accounts: [] });
    renderAuth();
    await submitPin("0000");
    await waitFor(() => expect(screen.getByLabelText("PIN 번호")).toHaveValue(""));
    await submitPin("1111");
    await waitFor(() => expect(unlockVaultMock).toHaveBeenLastCalledWith("vault.json", "1111"));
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

describe("Auth 생체인증 자동 요청", () => {
  const biometricError = (errorCode: number) =>
    Object.assign(new Error("Biometric authentication failed"), { data: { errorCode, biometricError: true } });

  beforeEach(() => {
    useSessionStore.setState({ activeFileName: "vault.json", cryptoKey: null, lockReason: null });
    secureKeyMock.hasKey.mockResolvedValue({ exists: true });
    secureKeyMock.isBiometryAvailable.mockResolvedValue({ available: true, type: "fingerprint" });
  });


  it("정상 생체 인증 결과는 선택한 파일과 캡처한 세션으로 Coordinator에만 전달한다", async () => {
    secureKeyMock.unlockKeyWithBiometric.mockResolvedValue({ key: "synthetic-fixture-key" });
    renderAuth();
    await waitFor(() => expect(unlockBiometricMock).toHaveBeenCalledWith(
      "vault.json", expect.any(Number), "synthetic-fixture-key",
    ));
  });
  it("생체인증을 쓸 수 있으면 들어오자마자 한 번 요청한다", async () => {
    secureKeyMock.unlockKeyWithBiometric.mockRejectedValue(biometricError(10));
    renderAuth();

    await waitFor(() => expect(secureKeyMock.unlockKeyWithBiometric).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("alert")).toHaveTextContent("PIN으로 로그인해 주십시오");
  });

  it("저장한 키가 없으면 요청하지 않는다", async () => {
    secureKeyMock.hasKey.mockResolvedValue({ exists: false });
    renderAuth();

    await waitFor(() => expect(secureKeyMock.hasKey).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(secureKeyMock.unlockKeyWithBiometric).not.toHaveBeenCalled();
  });

  it("앱이 보이지 않을 때 들어오면 보일 때 요청한다", async () => {
    appMock.state.isActive = false;
    renderAuth();

    expect(await screen.findByText("지문으로 로그인")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(secureKeyMock.unlockKeyWithBiometric).not.toHaveBeenCalled();

    act(() => setAppActive(true));
    await waitFor(() => expect(secureKeyMock.unlockKeyWithBiometric).toHaveBeenCalledTimes(1));
  });

  it("사용자가 취소하면 앱이 다시 보여도 다시 요청하지 않는다", async () => {
    secureKeyMock.unlockKeyWithBiometric.mockRejectedValue(biometricError(10));
    renderAuth();

    expect(await screen.findByRole("alert")).toHaveTextContent("생체인증에 실패했습니다");
    act(() => {
      setAppActive(false);
      setAppActive(true);
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(secureKeyMock.unlockKeyWithBiometric).toHaveBeenCalledTimes(1);
  });

  it("시스템이 창을 닫으면 문구 없이 앱이 다시 보일 때 한 번 더 요청한다", async () => {
    secureKeyMock.unlockKeyWithBiometric.mockRejectedValue(biometricError(5));
    renderAuth();

    await waitFor(() => expect(secureKeyMock.unlockKeyWithBiometric).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText("지문으로 로그인").closest("button")).not.toBeDisabled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    secureKeyMock.unlockKeyWithBiometric.mockRejectedValue(biometricError(10));
    act(() => {
      setAppActive(false);
      setAppActive(true);
    });
    await waitFor(() => expect(secureKeyMock.unlockKeyWithBiometric).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("alert")).toHaveTextContent("생체인증에 실패했습니다");

    act(() => setAppActive(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(secureKeyMock.unlockKeyWithBiometric).toHaveBeenCalledTimes(2);
  });
});

describe("Auth 헤더 뒤로 가기", () => {
  beforeEach(() => {
    closeDataFileMock.mockReset().mockResolvedValue(undefined);
    useSessionStore.setState({ activeFileName: "vault.json", cryptoKey: null, lockReason: null });
  });

  const renderFrom = (state?: unknown) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: "/auth", state }]}>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/" element={<p>home-page</p>} />
        </Routes>
      </MemoryRouter>,
    );

  it("볼트 목록에서 골라 들어왔으면 확인 없이 닫고 돌아간다", async () => {
    renderFrom({ from: "vault-list" });
    fireEvent.click(screen.getByRole("button", { name: "첫 화면으로 돌아가기" }));
    expect(await screen.findByText("home-page")).toBeInTheDocument();
    expect(closeDataFileMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("앱 시작이나 잠금으로 들어왔으면 확인을 거치고, 취소하면 그대로 남는다", async () => {
    renderFrom();
    fireEvent.click(screen.getByRole("button", { name: "첫 화면으로 돌아가기" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("다른 파일로 이동");
    expect(closeDataFileMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(closeDataFileMock).not.toHaveBeenCalled();
    expect(screen.queryByText("home-page")).not.toBeInTheDocument();
  });

  it("확인하면 닫고 첫 화면으로 간다", async () => {
    renderFrom();
    fireEvent.click(screen.getByRole("button", { name: "첫 화면으로 돌아가기" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "이동" }));
    expect(await screen.findByText("home-page")).toBeInTheDocument();
    expect(closeDataFileMock).toHaveBeenCalledTimes(1);
  });
});
