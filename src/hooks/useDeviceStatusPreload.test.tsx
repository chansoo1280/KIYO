import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { useDeviceStatusPreload } from "@/hooks/useDeviceStatusPreload";
import Settings from "@/pages/Settings";
import Auth from "@/pages/Auth";
import { AutofillSection } from "@/pages/Settings/components/AutofillSection";
import { SecuritySection } from "@/pages/Settings/components/SecuritySection";
import { deleteBiometricKey, lastDeviceStatus } from "@/plugins/deviceStatus";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import { KiyoPasskey } from "@/plugins/kiyopasskey";
import { KiyoSecureKey } from "@/plugins/kiyosecurekey";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";

vi.mock("@/hooks/useFileAuthGuard", () => ({ useFileAuthGuard: () => undefined }));
vi.mock("@/database/fileTable", () => ({
  fileTable: { getFileInfo: vi.fn().mockResolvedValue({ encrypted: true }) },
}));
vi.mock("@/plugins/kiyopasskey", () => ({ KiyoPasskey: { getStatus: vi.fn() } }));

const never = () => new Promise<never>(() => undefined);
const show = (page: React.ReactNode) => render(<MemoryRouter>{page}</MemoryRouter>);
const biometricSwitch = () => screen.getByRole("switch", { name: /생체인증 로그인/ });

const preload = () => act(async () => { renderHook(() => useDeviceStatusPreload()); });

const stopAnswering = () => {
  vi.mocked(KiyoSecureKey.hasKey).mockImplementation(never);
  vi.mocked(KiyoSecureKey.isBiometryAvailable).mockImplementation(never);
  vi.mocked(KiyoPasskey.getStatus).mockImplementation(never);
  vi.mocked(KiyoAutofill.isAutofillEnabled).mockImplementation(never);
};

describe("기기 상태 미리 읽기", () => {
  beforeEach(() => {
    Object.assign(lastDeviceStatus, {
      biometricKeyExists: null, biometry: null, passkey: null, autofill: null, chromeAutofill: null,
    });
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    vi.mocked(KiyoSecureKey.hasKey).mockResolvedValue({ exists: true });
    vi.mocked(KiyoSecureKey.isBiometryAvailable).mockResolvedValue({ available: true, type: "fingerprint" });
    vi.mocked(KiyoPasskey.getStatus).mockResolvedValue({ supported: true, enabled: true });
    vi.mocked(KiyoAutofill.isAutofillEnabled).mockResolvedValue({
      enabled: true, isOurService: true, saveSupported: true, keyboardSuggestionsSupported: true,
    } as never);
    vi.mocked(KiyoAutofill.getChromeAutofillStatus).mockResolvedValue({ status: "on" });
    useSessionStore.setState({ activeFileName: "a.json", cryptoKey: {} as CryptoKey, initialized: true });
    useSettingsStore.setState({ autofillEnabledFiles: ["a.json"] });
  });

  it("화면을 열면 기기의 새 응답을 기다리지 않고 이미 켜진 상태로 그린다", async () => {
    await preload();
    stopAnswering();

    const security = show(<SecuritySection />);
    expect(biometricSwitch()).toHaveAttribute("aria-checked", "true");
    security.unmount();

    const settings = show(<Settings />);
    expect(screen.getByRole("link", { name: "패스키" })).toBeInTheDocument();
    settings.unmount();

    const auth = show(<Auth />);
    expect(screen.getByRole("button", { name: "지문으로 로그인" })).toBeInTheDocument();
    auth.unmount();

    show(<AutofillSection />);
    expect(screen.getByText("KIYO 자동완성 활성화됨")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /로그인할 때 저장 물어보기/ })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /키보드 위에 추천 표시/ })).toBeInTheDocument();
    expect(screen.getByText("Chrome에서 KIYO를 쓸 수 있습니다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "설정" })).toBeEnabled();
  });

  it("아직 상태를 모르면 꺼짐으로 보여 주지 않는다", () => {
    stopAnswering();
    const security = show(<SecuritySection />);
    expect(biometricSwitch().parentElement).toHaveClass("invisible");
    security.unmount();

    show(<AutofillSection />);
    expect(screen.queryByText("자동완성이 비활성화되어 있습니다.")).not.toBeInTheDocument();
  });

  it("앱으로 돌아와 다시 읽는 중이면 자동완성 화면이 예전 상태를 보여 주지 않는다", async () => {
    vi.mocked(KiyoAutofill.isAutofillEnabled).mockResolvedValue({ enabled: false, isOurService: false } as never);
    await preload();
    let answer: (status: never) => void = () => undefined;
    vi.mocked(KiyoAutofill.isAutofillEnabled).mockImplementation(
      () => new Promise((resolve) => { answer = resolve; }),
    );
    await preload();
    const answerPreload = answer;
    show(<AutofillSection />);
    expect(screen.queryByText("자동완성이 비활성화되어 있습니다.")).not.toBeInTheDocument();

    const active = { enabled: true, isOurService: true } as never;
    await act(async () => { answerPreload(active); answer(active); });
    expect(screen.getByText("KIYO 자동완성 활성화됨")).toBeInTheDocument();
    expect(screen.getByText("Chrome에서 KIYO를 쓸 수 있습니다.")).toBeInTheDocument();
  });

  it("Chrome이 늦게 답해도 줄이 나중에 끼어들지 않고, 답이 없으면 1.5초 뒤 확인할 수 없다고 보인다", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(KiyoAutofill.getChromeAutofillStatus).mockImplementation(never);
      show(<AutofillSection />);
      await act(async () => { await vi.advanceTimersByTimeAsync(1400); });
      expect(screen.queryByText("자동완성 서비스")).not.toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(200); });
      expect(screen.getByText("자동완성 서비스")).toBeInTheDocument();
      expect(screen.getByText(/Chrome 설정 상태를 확인할 수 없습니다/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("생체인증 키를 지운 뒤 잠금 해제 화면을 열면 지문 버튼이 없다", async () => {
    await preload();
    await deleteBiometricKey();
    stopAnswering();
    show(<Auth />);
    expect(screen.queryByRole("button", { name: "지문으로 로그인" })).not.toBeInTheDocument();
  });

  it("Android가 아니면 기기에 묻지 않는다", async () => {
    vi.clearAllMocks();
    vi.mocked(Capacitor.getPlatform).mockReturnValue("web");
    await preload();
    expect(KiyoSecureKey.hasKey).not.toHaveBeenCalled();
  });
});
