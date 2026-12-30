import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SecuritySection } from "./SecuritySection";
import { useSessionStore } from "@/store/sessionStore";

vi.mock("@/plugins/kiyosecurekey", () => ({
  KiyoSecureKey: {
    hasKey: vi.fn().mockResolvedValue({ exists: false }),
    isBiometryAvailable: vi.fn().mockResolvedValue({ available: false, type: "none" }),
    deleteKey: vi.fn(),
    storeKey: vi.fn(),
  },
}));

vi.mock("./PinChangeDialog", () => ({
  PinChangeDialog: () => null,
}));

describe("SecuritySection 자동잠금", () => {
  beforeEach(() => {
    useSessionStore.setState({ cryptoKey: null });
  });

  it("PIN이 없으면 자동잠금을 비활성화하고 안내 문구를 보여 준다", () => {
    render(<SecuritySection />);
    expect((screen.getByLabelText("자동잠금 시간 선택") as HTMLSelectElement).disabled).toBe(true);
    expect(screen.getByTestId("autolock-pin-hint").textContent).toBe("PIN을 설정한 파일에서만 쓸 수 있습니다.");
  });

  it("PIN이 없을 때 자동잠금을 누르면 PIN 설정 방법을 알려 준다", () => {
    render(<SecuritySection />);
    fireEvent.click(screen.getByTestId("autolock-control"));
    expect(screen.getByText(/자동잠금은 PIN을 설정한 파일에서만 쓸 수 있습니다/)).toBeTruthy();
  });

  it("PIN이 있으면 안내 없이 자동잠금을 바꿀 수 있다", () => {
    useSessionStore.setState({ cryptoKey: {} as CryptoKey });
    render(<SecuritySection />);
    const select = screen.getByLabelText("자동잠금 시간 선택") as HTMLSelectElement;
    expect(select.disabled).toBe(false);
    expect(screen.queryByTestId("autolock-pin-hint")).toBeNull();
    fireEvent.change(select, { target: { value: "10m" } });
    expect(screen.getByText("자동잠금: 10분로 설정되었습니다.")).toBeTruthy();
  });
});

describe("SecuritySection 안내 메시지 위치", () => {
  it("안내 메시지는 생체인증 로그인 항목 아래에 나온다", () => {
    useSessionStore.setState({ cryptoKey: {} as CryptoKey });
    render(<SecuritySection />);
    fireEvent.change(screen.getByLabelText("자동잠금 시간 선택"), { target: { value: "10m" } });
    const message = screen.getByText("자동잠금: 10분로 설정되었습니다.");
    const biometricSwitch = screen.getByRole("switch", { name: /생체인증 로그인/ });
    expect(biometricSwitch.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
