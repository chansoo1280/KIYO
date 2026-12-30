import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "@capacitor/app";
import { AutofillSection } from "./AutofillSection";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import type { Account } from "@/models/account";
import { Capacitor } from "@capacitor/core";
import { KiyoAutofill } from "@/plugins/kiyoautofill";

const FIELDS = [
  { id: "u", label: "아이디", type: "email", value: "user@example.com", order: 1 },
  { id: "p", label: "비밀번호", type: "password", value: "pw", order: 2 },
];

const makeAccount = (overrides: Partial<Account> = {}): Account =>
  ({
    id: 1,
    templateId: "login",
    title: "테스트 계정",
    tags: [],
    favorite: false,
    fields: FIELDS,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  } as Account);

const setService = (isOurService: boolean) =>
  vi.mocked(KiyoAutofill.isAutofillEnabled).mockResolvedValue({
    enabled: isOurService,
    isOurService,
  } as never);

const renderSection = async () => {
  await act(async () => {
    render(
      <MemoryRouter>
        <AutofillSection />
      </MemoryRouter>,
    );
  });
};

const resumeApp = async () => {
  await act(async () => {
    vi.mocked(App.addListener).mock.calls.forEach(([event, callback]) => {
      if ((event as string) === "appStateChange") {
        (callback as unknown as (state: { isActive: boolean }) => void)({ isActive: true });
      }
    });
  });
};

describe("AutofillSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    setService(true);
    vi.mocked(KiyoAutofill.getChromeAutofillStatus).mockResolvedValue({ status: "notInstalled" });
    vi.mocked(KiyoAutofill.syncAccountsFromReact).mockReset().mockResolvedValue({
      success: true,
      syncedCount: 1,
      errorCount: 0,
    });
    useSettingsStore.setState({ autofillEnabledFiles: ["a.json"] });
    useSessionStore.setState({
      activeFileName: "a.json",
      salt: null,
      cryptoKey: null,
      initialized: true,
      autofillSource: "a.json",
      autofillPending: null,
      autofillSyncing: false,
      autofillFailedAccountIds: [],
      lastSyncTime: null,
    });
    useUnsavedChangesStore.getState().reset();
    useAccountStore.getState().init([
      makeAccount({ id: 1, title: "켜진 계정" }),
      makeAccount({ id: 2, title: "꺼진 계정", autofillEnabled: false }),
    ]);
  });

  it("꺼진 계정은 동기화 목록에서 빠진다", async () => {
    await renderSection();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /동기화/ }));
    });

    const syncMock = vi.mocked(KiyoAutofill.syncAccountsFromReact);
    expect(syncMock).toHaveBeenCalled();
    const parsed = JSON.parse(syncMock.mock.calls[0][0].accountsJson);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe(1);
    const result = screen.getByTestId("autofill-sync-message");
    expect(result).toHaveAttribute("role", "status");
    expect(result).toHaveTextContent("자동완성 계정 1개 동기화 완료");
    const lastSyncRow = screen.getByText("마지막 동기화").parentElement?.parentElement?.parentElement;
    expect(lastSyncRow).toContainElement(result);
    expect(lastSyncRow).toContainElement(screen.getByRole("button", { name: "동기화" }));
  });

  it("동기화되지 않는 계정 수를 보이고, 없으면 누를 수 없다", async () => {
    await renderSection();
    expect(screen.getByRole("link", { name: /동기화되지 않는 계정/ })).toHaveAttribute(
      "href",
      "/settings/autofill/unsynced",
    );
    expect(screen.getByText("1개")).toBeInTheDocument();

    act(() => useAccountStore.getState().init([makeAccount()]));
    expect(screen.queryByRole("link", { name: /동기화되지 않는 계정/ })).not.toBeInTheDocument();
    expect(screen.getByText("없음")).toBeInTheDocument();
  });

  it("다른 파일은 꺼져 있고, 켜면 그 파일만 켜지며 바로 동기화한다", async () => {
    useSessionStore.setState({ activeFileName: "b.json", autofillSource: null });
    await renderSection();
    const toggle = screen.getByRole("switch", { name: "자동완성 사용 꺼짐" });
    expect(screen.getByText(/지금 열린 파일에만 적용됩니다/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(toggle);
    });

    expect(useSettingsStore.getState().autofillEnabledFiles).toEqual(["a.json", "b.json"]);
    await waitFor(() => expect(useSessionStore.getState().autofillSource).toBe("b.json"));
  });

  it("끄면 자동완성 목록을 비운다", async () => {
    await renderSection();
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "자동완성 사용 켜짐" }));
    });
    expect(vi.mocked(KiyoAutofill.syncAccountsFromReact).mock.calls[0][0].accountsJson).toBe("[]");
    expect(useSessionStore.getState().autofillSource).toBeNull();
    expect(screen.getByText("자동완성에서 계정을 모두 지웠습니다.")).toBeInTheDocument();
  });

  it("반영 대기와 실패를 마지막 동기화 항목에 보인다", async () => {
    useSessionStore.setState({ autofillPending: "waiting" });
    await renderSection();
    expect(screen.getByText(/아직 자동완성에 반영되지 않은 변경이 있습니다/)).toBeInTheDocument();
    expect(KiyoAutofill.syncAccountsFromReact).not.toHaveBeenCalled();

    act(() => useSessionStore.setState({ autofillPending: "failed" }));
    expect(screen.getByText(/자동완성에 반영하지 못했습니다/)).toBeInTheDocument();
  });

  it("인증을 취소하면 알리고, 앱으로 돌아온 것만으로 다시 묻지 않는다", async () => {
    vi.mocked(KiyoAutofill.syncAccountsFromReact).mockResolvedValue({
      success: false,
      authRequired: true,
      syncedCount: 0,
      errorCount: 0,
    });
    await renderSection();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /동기화/ }));
    });
    expect(screen.getByText("인증이 취소되거나 실패했습니다.")).toBeInTheDocument();

    await resumeApp();
    expect(KiyoAutofill.syncAccountsFromReact).toHaveBeenCalledTimes(1);
  });

  it("꺼진 파일에 지우지 못한 계정이 남았으면 지우기 버튼을 보인다", async () => {
    useSessionStore.setState({ activeFileName: "b.json", autofillPending: "waiting" });
    await renderSection();
    expect(screen.getByText(/지우지 못한 계정이 남아 있습니다/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "지우기" }));
    });
    expect(screen.queryByText(/지우지 못한 계정이 남아 있습니다/)).not.toBeInTheDocument();
  });

  it("KIYO를 자동완성 서비스로 고르고 돌아오면 동기화하고 Chrome 항목이 나타난다", async () => {
    setService(false);
    useSessionStore.setState({ autofillSource: null });
    vi.mocked(KiyoAutofill.getChromeAutofillStatus).mockResolvedValue({ status: "off" });
    await renderSection();
    expect(screen.queryByText("Chrome 자동완성")).not.toBeInTheDocument();
    expect(KiyoAutofill.syncAccountsFromReact).not.toHaveBeenCalled();

    setService(true);
    await resumeApp();
    expect(screen.getByText(/Chrome에서는 KIYO 추천이 뜨지 않습니다/)).toBeInTheDocument();
    await waitFor(() => expect(useSessionStore.getState().autofillSource).toBe("a.json"));

    vi.mocked(KiyoAutofill.getChromeAutofillStatus).mockResolvedValue({ status: "on" });
    await resumeApp();
    expect(screen.getByText("Chrome에서 KIYO를 쓸 수 있습니다.")).toBeInTheDocument();
  });

  it("Chrome이 없거나 자동완성 사용이 꺼져 있으면 Chrome 항목이 없다", async () => {
    await renderSection();
    expect(screen.queryByText("Chrome 자동완성")).not.toBeInTheDocument();

    vi.mocked(KiyoAutofill.getChromeAutofillStatus).mockResolvedValue({ status: "on" });
    act(() => useSettingsStore.setState({ autofillEnabledFiles: [] }));
    await resumeApp();
    expect(screen.queryByText("Chrome 자동완성")).not.toBeInTheDocument();
  });

  it("Chrome 상태를 읽지 못하면 꺼짐으로 단정하지 않는다", async () => {
    vi.mocked(KiyoAutofill.getChromeAutofillStatus).mockRejectedValue(new Error("x"));
    await renderSection();
    expect(screen.getByText(/Chrome 설정 상태를 확인할 수 없습니다/)).toBeInTheDocument();
  });

  it("저장 물어보기 스위치는 Android 9 이상에서 자동완성이 켜져 있을 때만 보인다", async () => {
    await renderSection();
    expect(screen.queryByRole("switch", { name: /로그인할 때 저장 물어보기/ })).toBeNull();
    cleanup();

    vi.mocked(KiyoAutofill.isAutofillEnabled).mockResolvedValue({
      enabled: true,
      isOurService: true,
      saveSupported: true,
    } as never);
    await renderSection();
    fireEvent.click(screen.getByRole("switch", { name: /로그인할 때 저장 물어보기/ }));
    expect(useSettingsStore.getState().askToSaveLogins).toBe(false);
    cleanup();

    useSettingsStore.setState({ autofillEnabledFiles: [], askToSaveLogins: true });
    await renderSection();
    expect(screen.queryByRole("switch", { name: /로그인할 때 저장 물어보기/ })).toBeNull();
  });

  it("키보드 위에 추천 표시 스위치는 Android 11 이상에서 자동완성이 켜져 있을 때만 보인다", async () => {
    const findSwitch = () => screen.queryByRole("switch", { name: /키보드 위에 추천 표시/ });
    await renderSection();
    expect(findSwitch()).toBeNull();
    cleanup();

    vi.mocked(KiyoAutofill.isAutofillEnabled).mockResolvedValue({
      enabled: true,
      isOurService: true,
      keyboardSuggestionsSupported: true,
    } as never);
    await renderSection();
    expect(findSwitch()).toHaveAccessibleName("키보드 위에 추천 표시 켜짐");
    fireEvent.click(findSwitch()!);
    expect(useSettingsStore.getState().keyboardSuggestions).toBe(false);
    cleanup();

    useSettingsStore.setState({ autofillEnabledFiles: [], keyboardSuggestions: true });
    await renderSection();
    expect(findSwitch()).toBeNull();
  });

  describe("동기화 실패 안내", () => {
    const pressSync = () =>
      act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /동기화/ }));
      });
    const expectNoSuccess = () => expect(screen.queryByText(/동기화 완료/)).not.toBeInTheDocument();

    it.each([
      ["오류를 던지면", () => vi.mocked(KiyoAutofill.syncAccountsFromReact).mockRejectedValue(new Error("x"))],
      ["실패로 답하면", () => vi.mocked(KiyoAutofill.syncAccountsFromReact).mockResolvedValue({ success: false, syncedCount: 0, errorCount: 1 })],
      ["상태를 읽지 못하면", () => vi.mocked(KiyoAutofill.isAutofillEnabled).mockRejectedValue(new Error("x"))],
    ])("네이티브가 %s 실패를 알리고, 다시 성공하면 안내가 사라진다", async (_, fail) => {
      await renderSection();
      fail();
      await pressSync();
      expect(screen.getByText("동기화 실패")).toBeInTheDocument();
      expect(screen.getByText(/자동완성에 반영하지 못했습니다/)).toBeInTheDocument();
      expect(useSessionStore.getState().lastSyncTime).toBeNull();
      expectNoSuccess();

      setService(true);
      vi.mocked(KiyoAutofill.syncAccountsFromReact).mockResolvedValue({ success: true, syncedCount: 1, errorCount: 0 });
      await pressSync();
      expect(screen.queryByText("동기화 실패")).not.toBeInTheDocument();
      expect(screen.queryByText(/자동완성에 반영하지 못했습니다/)).not.toBeInTheDocument();
      expect(screen.getByText("자동완성 계정 1개 동기화 완료")).toBeInTheDocument();
    });

    it("저장하지 못한 변경이 있으면 동기화하지 않고 먼저 저장하라고 알린다", async () => {
      useUnsavedChangesStore.setState({ saveFailed: true });
      await renderSection();
      await pressSync();
      expect(screen.getByText(/저장하지 못한 변경이 있어 동기화하지 않았습니다/)).toBeInTheDocument();
      expect(KiyoAutofill.syncAccountsFromReact).not.toHaveBeenCalled();
      expectNoSuccess();
    });

    it("일부 계정만 실패하면 오류 개수를 알리고 다시 시도하라고 한다", async () => {
      vi.mocked(KiyoAutofill.syncAccountsFromReact).mockResolvedValue({
        success: false,
        syncedCount: 1,
        errorCount: 1,
        failedIds: [2],
      });
      await renderSection();
      await pressSync();
      expect(screen.getByText("동기화 완료 (1개 오류)")).toBeInTheDocument();
      expect(screen.getByText(/자동완성에 반영하지 못했습니다/)).toBeInTheDocument();
    });

    it("끄면서 목록을 비우지 못하면 실패를 알리고 남은 계정을 지울 버튼을 보인다", async () => {
      vi.mocked(KiyoAutofill.syncAccountsFromReact).mockRejectedValue(new Error("x"));
      await renderSection();
      await act(async () => {
        fireEvent.click(screen.getByRole("switch", { name: "자동완성 사용 켜짐" }));
      });
      expect(screen.getByText("동기화 실패")).toBeInTheDocument();
      expect(screen.queryByText("자동완성에서 계정을 모두 지웠습니다.")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "지우기" })).toBeInTheDocument();
    });
  });
});
