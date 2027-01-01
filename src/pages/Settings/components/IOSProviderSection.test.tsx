import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { IOSProviderSection } from "./IOSProviderSection";
import { KiyoIOSProvider } from "@/plugins/kiyoiosprovider";
import { useSessionStore } from "@/store/sessionStore";
import { Capacitor } from "@capacitor/core";

vi.mock("@/plugins/kiyoiosprovider", () => ({ KiyoIOSProvider: {
  getStatus: vi.fn(), enable: vi.fn(), disable: vi.fn(), openSettings: vi.fn(), requestSystemEnable: vi.fn(),
} }));

describe("iOS Simulator provider configuration UI (mock bridge only)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(Capacitor.getPlatform).mockReturnValue("ios");
    useSessionStore.setState({ activeFileName: "synthetic.json", initialized: true,
      cryptoKey: await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]) });
    vi.mocked(KiyoIOSProvider.getStatus).mockResolvedValue({ available: false, enabled: false, osEnabled: false });
  });
  test("private build keeps provider unavailable and does not request system permissions", async () => {
    render(<IOSProviderSection />);
    expect(await screen.findByText("iOS 시스템 자동완성은 개발 검증 중입니다.")).toBeInTheDocument();
    expect(screen.getByText("iOS에서는 패스키를 사용할 수 없습니다. 백업에 포함된 패스키는 그대로 보존됩니다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "사용" })).not.toBeInTheDocument();
    expect(KiyoIOSProvider.enable).not.toHaveBeenCalled();
    expect(KiyoIOSProvider.requestSystemEnable).not.toHaveBeenCalled();
  });
  test("explicit current vault PIN precedes local enable, system state is read not assumed", async () => {
    vi.mocked(KiyoIOSProvider.getStatus).mockResolvedValue({ available: true, enabled: false, osEnabled: false });
    vi.mocked(KiyoIOSProvider.enable).mockImplementation(async () => {
      vi.mocked(KiyoIOSProvider.getStatus).mockResolvedValue({ available: true, enabled: true, osEnabled: false });
    });
    render(<IOSProviderSection />);
    fireEvent.click(await screen.findByRole("button", { name: "사용" }));
    const dialog = await screen.findByRole("dialog", { name: "자동완성 볼트 선택" });
    expect(KiyoIOSProvider.enable).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText("PIN"), { target: { value: "184726" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "사용" }));
    await waitFor(() => expect(KiyoIOSProvider.enable).toHaveBeenCalledWith({ name: "synthetic.json", pin: "184726" }));
    expect(await screen.findByRole("button", { name: "해제" })).toBeInTheDocument();
    expect(screen.getByText("시스템 비활성화됨")).toBeInTheDocument();
    expect(screen.getByText("iOS에서는 패스키를 사용할 수 없습니다. 백업에 포함된 패스키는 그대로 보존됩니다.")).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: /패스키/ })).not.toBeInTheDocument();
    expect(KiyoIOSProvider.requestSystemEnable).not.toHaveBeenCalled();
  });
});