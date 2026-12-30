import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Settings from "@/pages/Settings";
import nativeCatalog from "../../../android/app/src/main/res/raw/passkey_native_callers.json";
import { PASSKEY_FAQ } from "@/pages/Settings/guideFaq";
import PasskeyPage from "./PasskeyPage";
import { KiyoPasskey } from "@/plugins/kiyopasskey";
import { usePasskeySyncStore } from "@/store/passkeySyncStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";

let resume: (() => void) | undefined;
vi.mock("@capacitor/app", () => ({ App: {
  addListener: async (_: string, cb: (s: { isActive: boolean }) => void) => {
    resume = () => cb({ isActive: true });
    return { remove: async () => { resume = undefined; } };
  },
} }));
vi.mock("@/hooks/useFileAuthGuard", () => ({ useFileAuthGuard: () => undefined }));
vi.mock("@/plugins/kiyopasskey", () => ({ KiyoPasskey: { getStatus: vi.fn(), openSettings: vi.fn() } }));
const mount = (path = "/settings") => render(<MemoryRouter initialEntries={[path]}><Routes>
  <Route path="/settings" element={<Settings />} /><Route path="/settings/passkey" element={<PasskeyPage />} />
</Routes></MemoryRouter>);

describe("패스키 설정", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    usePasskeySyncStore.setState({ phase: "synced", revision: 0 });
    vi.mocked(KiyoPasskey.getStatus).mockResolvedValue({ supported: true, enabled: null });
    useSessionStore.setState({ initialized: true, activeFileName: "active.json", cryptoKey: {} as CryptoKey });
    useSettingsStore.setState({ passkeyDisabledFiles: ["untouched.json"], autofillEnabledFiles: ["other.json"] });
  });
  it("설정에서 들어가 개별 볼트만 끄고 Android 설정에서 돌아오면 실제 상태를 다시 표시한다", async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("link", { name: "패스키" }));
    const toggle = await screen.findByRole("switch", { name: "패스키 사용 켜짐" });
    expect(screen.getByRole("status")).toHaveTextContent("확인할 수 없습니다");
    expect(KiyoPasskey.openSettings).not.toHaveBeenCalled();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(useSettingsStore.getState().passkeyDisabledFiles).toEqual(["untouched.json", "active.json"]);
    expect(useSettingsStore.getState().autofillEnabledFiles).toEqual(["other.json"]);
    vi.mocked(KiyoPasskey.openSettings).mockResolvedValue({ accepted: false });
    await user.click(screen.getByRole("button", { name: "Android 설정 열기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("설정을 열지 못했습니다");
    vi.mocked(KiyoPasskey.getStatus).mockResolvedValue({ supported: true, enabled: false });
    await act(async () => resume?.());
    expect(screen.getByRole("status")).toHaveTextContent("꺼져 있");
    vi.mocked(KiyoPasskey.getStatus).mockResolvedValue({ supported: true, enabled: true });
    await act(async () => resume?.());
    expect(screen.getByRole("status")).toHaveTextContent("켜져 있");
  });
  it("운영체제 반영 실패와 대기를 구분하며 사용자의 꺼짐 선택을 되돌리지 않는다", async () => {
    useSettingsStore.getState().setPasskeyEnabled("active.json", false);
    usePasskeySyncStore.setState({ phase: "failed" });
    mount("/settings/passkey");
    expect(await screen.findByRole("alert")).toHaveTextContent("이전 항목이 남아");
    await userEvent.click(screen.getByRole("button", { name: "반영 다시 시도" }));
    expect(screen.getByRole("alert")).toHaveTextContent("이전 항목이 남아");
    expect(screen.getByRole("button", { name: "반영 다시 시도" })).toBeDisabled();
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "false");
    expect(usePasskeySyncStore.getState().revision).toBe(1);
    act(() => usePasskeySyncStore.setState({ phase: "synced" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("평소 반영하는 동안에는 문구를 넣지 않아 화면이 움직이지 않는다", async () => {
    mount("/settings/passkey");
    await screen.findByRole("switch");
    const before = document.body.innerHTML;
    act(() => usePasskeySyncStore.setState({ phase: "pending" }));
    expect(document.body.innerHTML).toBe(before);
  });
  it("지원 앱 추가 요청은 볼트 데이터 없이 공개 GitHub 이슈에 연결한다", async () => {
    mount();
    await userEvent.click(await screen.findByRole("link", { name: "패스키" }));
    const link = await screen.findByRole("link", { name: "지원 앱 추가 요청" });
    expect(link).toHaveAttribute("href", "https://github.com/chansoo1280/KIYO/issues/new?template=passkey-app-request.yml");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("미지원 앱")).toBeVisible();
    expect(screen.getAllByRole("heading").map(heading => heading.textContent)).toEqual(["패스키"]);
    expect(screen.queryByText(/공개 이슈에 민감한 정보는/)).not.toBeInTheDocument();
    expect(KiyoPasskey.openSettings).not.toHaveBeenCalled();
  });
  it("지원 앱 목록의 확인일을 보이고, 오래되면 경고 없이 업데이트를 안내한다", async () => {
    vi.mocked(KiyoPasskey.getStatus).mockResolvedValue({ supported: true, enabled: true, appList: { verifiedAt: "2026-12-30", stale: false, apps: ["네이버", "Discord"] } });
    mount("/settings/passkey");
    expect(await screen.findByText("2026년 12월 30일 기준")).toBeVisible();
    expect(screen.queryByText(/KIYO를 업데이트하십시오/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    vi.mocked(KiyoPasskey.getStatus).mockResolvedValue({ supported: true, enabled: true, appList: { verifiedAt: "2026-12-30", stale: true, apps: ["네이버", "Discord"] } });
    await act(async () => resume?.());
    expect(screen.getByText("2026년 12월 30일 기준")).toBeVisible();
    expect(screen.getByText(/KIYO를 업데이트하십시오. 앱에서 패스키는 계속 사용할 수 있습니다/)).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    vi.mocked(KiyoPasskey.getStatus).mockRejectedValue(new Error("bridge"));
    await act(async () => resume?.());
    expect(screen.getByText("2026년 12월 30일 기준")).toBeVisible();
  });
  it("지원 앱 목록의 보기를 누르면 앱 이름이 창으로 나온다", async () => {
    vi.mocked(KiyoPasskey.getStatus).mockResolvedValue({ supported: true, enabled: true, appList: { verifiedAt: "2026-12-30", stale: false, apps: ["네이버", "Discord"] } });
    mount("/settings/passkey");
    await userEvent.click(await screen.findByRole("button", { name: "지원 앱 목록 보기" }));
    const dialog = screen.getByRole("dialog", { name: "지원 앱 목록" });
    expect(within(dialog).getAllByRole("listitem").map(item => item.textContent)).toEqual(["네이버", "Discord"]);
    await userEvent.click(within(dialog).getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("사용자 가이드의 앱 이름이 실제 신뢰 목록과 같다", () => {
    const guide = PASSKEY_FAQ.answer.find(text => text.startsWith("공식 앱 서명이 확인된 앱은"));
    expect(guide).toContain(`앱은 ${nativeCatalog.entries.map(entry => entry.name).join(", ")}입니다.`);
  });
  it("PIN 없는 볼트에서는 이유를 표시하고 켤 수 없다", async () => {
    useSessionStore.setState({ cryptoKey: null });
    mount("/settings/passkey");
    expect(await screen.findByRole("switch")).toBeDisabled();
    expect(screen.getByText(/잠금·인증에서 PIN을 설정/)).toBeVisible();
  });
  it.each(["web", "android"])("미지원 %s의 직접 주소로 가도 설정 목록에만 머문다", async platform => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue(platform);
    vi.mocked(KiyoPasskey.getStatus).mockResolvedValue({ supported: false, enabled: false });
    mount("/settings/passkey");
    expect(await screen.findByRole("heading", { name: "설정" })).toBeVisible();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("link", { name: "패스키" })).toBeNull();
  });
});
