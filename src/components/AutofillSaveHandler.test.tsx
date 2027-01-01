import { useEffect } from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { AutofillSaveHandler } from "@/components/AutofillSaveHandler";
import { KiyoAutofill, type AutofillSaveRequest } from "@/plugins/kiyoautofill";
import { registerSaveHandler } from "@/persistence/persistencePort";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useTemplateStore } from "@/store/templateStore";
import type { Account } from "@/models/account";

const SALT = new Uint8Array([1]);
const KEY = {} as CryptoKey;
const REQUEST: AutofillSaveRequest = {
  username: "me",
  password: "marker-pw",
  webDomain: null,
  packageName: "com.shop",
  appName: "쇼핑",
};

const existing = (id: number, title: string, password = "old-pw"): Account => ({
  id,
  templateId: "1",
  title,
  tags: [],
  favorite: false,
  fields: [
    { id: "u", label: "아이디", type: "email", value: "me", order: 1 },
    { id: "p", label: "비밀번호", type: "password", value: password, order: 2 },
  ],
  createdAt: 0,
  updatedAt: 0,
  packageNames: ["com.shop"],
});

let pending: { id: string; request: AutofillSaveRequest } | null = null;
let expired = false;
let remainingMs = 300_000;
const navigation: { go: NavigateFunction | null } = { go: null };
const save = vi.fn<() => Promise<void>>();

const arrive = (id: string, request: Partial<AutofillSaveRequest> = {}) => {
  pending = { id, request: { ...REQUEST, ...request } };
};

const Path = () => {
  const navigate = useNavigate();
  useEffect(() => {
    navigation.go = navigate;
  }, [navigate]);
  return <div data-testid="path">{useLocation().pathname}</div>;
};

const renderAt = async (path: string) => {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Path />
        <AutofillSaveHandler />
      </MemoryRouter>,
    );
  });
};

const fireRequest = () =>
  act(async () => {
    vi.mocked(KiyoAutofill.addListener).mock.calls.at(-1)?.[1]();
  });

const unlock = () =>
  act(async () => {
    useSessionStore.setState({ cryptoKey: KEY, initialized: true });
  });

const go = (path: string) => act(async () => void navigation.go?.(path));

const path = () => screen.getByTestId("path").textContent;
const notice = () => screen.queryByTestId("autofill-save-notice")?.textContent ?? null;
const accounts = () => useAccountStore.getState().accounts;
const passwordOf = (id: number) =>
  accounts().find((a) => a.id === id)?.fields.find((f) => f.type === "password")?.value;

describe("AutofillSaveHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pending = null;
    expired = false;
    remainingMs = 300_000;
    save.mockReset().mockResolvedValue(undefined);
    registerSaveHandler(save);
    vi.mocked(Capacitor.getPlatform).mockReturnValue("android");
    vi.mocked(KiyoAutofill.getSaveRequest).mockImplementation(async () => ({
      id: pending?.id ?? null,
      expired,
    }));
    vi.mocked(KiyoAutofill.takeSaveRequest).mockImplementation(async ({ id }) => {
      const request = pending?.id === id ? pending.request : null;
      if (request) pending = null;
      return { request, remainingMs };
    });
    vi.mocked(KiyoAutofill.discardSaveRequest).mockImplementation(async () => {
      pending = null;
      expired = false;
    });
    useSettingsStore.setState({ autofillEnabledFiles: ["a.json"], askToSaveLogins: true });
    useSessionStore.setState({
      activeFileName: "a.json",
      salt: SALT,
      cryptoKey: KEY,
      initialized: true,
    });
    useTemplateStore.setState({ templates: [] });
    useAccountStore.setState({ accounts: [] });
  });

  it("열린 파일이면 바로 저장하고 상세 화면과 안내를 보인다", async () => {
    arrive("r1");
    await renderAt("/accounts");

    await waitFor(() => expect(path()).toBe("/accounts/1"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(accounts()).toHaveLength(1);
    expect(passwordOf(1)).toBe("marker-pw");
    expect(notice()).toContain("계정을 저장했습니다.");

    await go("/accounts");
    expect(notice()).toBeNull();
  });

  it("설정 화면에서 저장하면 상세 시트를 닫았을 때 목록이 나온다", async () => {
    arrive("r1");
    await renderAt("/settings");
    await waitFor(() => expect(path()).toBe("/accounts/1"));

    await act(async () => void navigation.go?.(-1));

    expect(path()).toBe("/accounts");
  });

  it("잠겨 있으면 잠금 화면을 보이고, 풀기 전에는 값을 꺼내지 않는다", async () => {
    useSessionStore.setState({ cryptoKey: null, initialized: false });
    arrive("r1");
    await renderAt("/error-log");

    await waitFor(() => expect(path()).toBe("/auth"));
    expect(KiyoAutofill.takeSaveRequest).not.toHaveBeenCalled();

    await unlock();
    expect(KiyoAutofill.takeSaveRequest).not.toHaveBeenCalled();
    await go("/accounts");

    await waitFor(() => expect(path()).toBe("/accounts/1"));
    expect(accounts()).toHaveLength(1);
  });

  it("잠금 화면에서 파일을 바꾸면 버리고 알린다", async () => {
    useSessionStore.setState({ cryptoKey: null, initialized: false });
    arrive("r1");
    await renderAt("/auth");

    await act(() => useSessionStore.getState().clearSession());

    expect(KiyoAutofill.discardSaveRequest).toHaveBeenCalled();
    expect(notice()).toContain("다른 파일로 바꿔서");
    expect(pending).toBeNull();
    expect(accounts()).toHaveLength(0);
  });

  it("시간이 지난 요청은 저장하지 않고 알린다", async () => {
    expired = true;
    await renderAt("/accounts");

    await waitFor(() => expect(notice()).toContain("시간이 지나"));
    expect(accounts()).toHaveLength(0);
  });

  it("KIYO가 떠 있을 때 온 요청도 처리한다", async () => {
    await renderAt("/accounts");
    arrive("r2");
    await fireRequest();

    await waitFor(() => expect(path()).toBe("/accounts/1"));
  });

  it("아이디를 모르면 비운 채 저장하고 넣어 달라고 알린다", async () => {
    arrive("r1", { username: null });
    await renderAt("/accounts");

    await waitFor(() => expect(notice()).toContain("아이디는 읽지 못했으니"));
    expect(accounts()[0].fields[0].value).toBe("");
  });

  it("아이디와 비밀번호가 같으면 바꾸지 않고 그 계정을 보인다", async () => {
    useAccountStore.setState({ accounts: [existing(7, "쇼핑", "marker-pw")] });
    arrive("r1");
    await renderAt("/accounts");

    await waitFor(() => expect(path()).toBe("/accounts/7"));
    expect(notice()).toContain("이미 저장된 계정");
    expect(save).not.toHaveBeenCalled();
  });

  it("같은 아이디가 있으면 묻고, 비밀번호 바꾸기를 고를 때만 바꾼다", async () => {
    useAccountStore.setState({ accounts: [existing(7, "내 쇼핑")] });
    arrive("r1");
    await renderAt("/accounts");

    await screen.findByText("내 쇼핑");
    expect(passwordOf(7)).toBe("old-pw");
    await act(async () => fireEvent.click(screen.getByText("비밀번호 바꾸기")));

    expect(passwordOf(7)).toBe("marker-pw");
    expect(accounts()).toHaveLength(1);
    expect(path()).toBe("/accounts/7");
    expect(notice()).toContain("비밀번호를 바꿨습니다.");
  });

  it("여러 개면 고른 계정만 바꾸고, 고르기 전에는 바꿀 수 없다", async () => {
    useAccountStore.setState({ accounts: [existing(7, "첫째"), existing(8, "둘째")] });
    arrive("r1");
    await renderAt("/accounts");

    const replace = (await screen.findByText("비밀번호 바꾸기")).closest("button")!;
    expect(replace).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/둘째/));
    await act(async () => fireEvent.click(replace));

    expect([passwordOf(7), passwordOf(8)]).toEqual(["old-pw", "marker-pw"]);
  });

  const naverAccount = (id: number, username: string, password = "old-pw"): Account => ({
    ...existing(id, `네이버 계정 ${id}`, password),
    domain: "naver.com", websiteUrl: "https://naver.com", packageNames: [],
    fields: existing(id, "", password).fields.map((field, i) => i === 0 ? { ...field, value: username } : field),
  });
  const naverRequest = (username: string): Partial<AutofillSaveRequest> => ({ webDomain: "nid.naver.com", packageName: null, username });

  it.each([["fixture-id", "fixture-id@naver.com"], ["fixture-id@naver.com", "fixture-id"]])(
    "네이버 %s → %s 같은 비밀번호는 이미 저장됨 안내로 끝난다", async (saved, incoming) => {
      const prior = naverAccount(7, saved, "marker-pw");
      useAccountStore.setState({ accounts: [prior] });
      arrive("r1", naverRequest(incoming));
      await renderAt("/accounts");
      await screen.findByText("이미 저장된 계정입니다.");
      expect(accounts()).toEqual([prior]);
      expect(save).not.toHaveBeenCalled();
    },
  );

  it("네이버 별칭으로 여러 후보가 있으면 고른 계정의 비밀번호만 변경한다", async () => {
    const a = naverAccount(7, "fixture-id");
    const b = naverAccount(8, "fixture-id@naver.com");
    useAccountStore.setState({ accounts: [a, b] });
    arrive("r1", naverRequest("fixture-id@naver.com"));
    await renderAt("/accounts");
    const replace = (await screen.findByText("비밀번호 바꾸기")).closest("button")!;
    expect(replace).toBeDisabled();
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/네이버 계정 7/));
    await act(async () => fireEvent.click(replace));
    expect(passwordOf(7)).toBe("marker-pw");
    expect(accounts().find((account) => account.id === 8)).toEqual(b);
    expect(accounts().find((account) => account.id === 7)?.fields[0].value).toBe("fixture-id");
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("선택 중 다른 계정의 별칭 후보가 추가되면 기존 비밀번호를 바꾸지 않는다", async () => {
    const a = naverAccount(7, "fixture-id");
    useAccountStore.setState({ accounts: [a] });
    arrive("r1", naverRequest("fixture-id@naver.com"));
    await renderAt("/accounts");
    const replace = await screen.findByText("비밀번호 바꾸기");
    await act(() => useAccountStore.setState({ accounts: [a, naverAccount(8, "fixture-id@naver.com")] }));
    await act(async () => fireEvent.click(replace));
    expect([passwordOf(7), passwordOf(8)]).toEqual(["old-pw", "old-pw"]);
    expect(save).not.toHaveBeenCalled();
    expect(notice()).toContain("계정이 변경되어");
  });

  it("선택 중 동일 ID의 계정이 변경되거나 다른 파일로 넘어가면 덮어쓰지 않는다", async () => {
    useAccountStore.setState({ accounts: [naverAccount(7, "fixture-id")] });
    arrive("r1", naverRequest("fixture-id@naver.com"));
    await renderAt("/accounts");
    const replace = await screen.findByText("비밀번호 바꾸기");
    await act(() => useAccountStore.setState({ accounts: [naverAccount(7, "different-id")] }));
    await act(async () => fireEvent.click(replace));
    expect(passwordOf(7)).toBe("old-pw");
    expect(save).not.toHaveBeenCalled();
    useAccountStore.setState({ accounts: [naverAccount(7, "fixture-id")] });
    arrive("r2", naverRequest("fixture-id@naver.com"));
    await fireRequest();
    await screen.findByText("비밀번호 바꾸기");
    await act(() => useSessionStore.setState({ activeFileName: "b.json" }));
    expect(screen.queryByText("비밀번호 바꾸기")).toBeNull();
    expect(notice()).toContain("다른 파일로 바꿔서");
    expect(save).not.toHaveBeenCalled();
  });

  it("선택 중 이미 같은 비밀번호가 저장되면 새 계정 버튼으로도 중복 저장하지 않는다", async () => {
    useAccountStore.setState({ accounts: [naverAccount(7, "fixture-id")] });
    arrive("r1", naverRequest("fixture-id@naver.com"));
    await renderAt("/accounts");
    const add = await screen.findByText("새 계정으로 저장");
    const prior = naverAccount(7, "fixture-id", "marker-pw");
    await act(() => useAccountStore.setState({ accounts: [prior] }));
    await act(async () => fireEvent.click(add));
    expect(accounts()).toEqual([prior]);
    expect(save).not.toHaveBeenCalled();
    expect(notice()).toContain("이미 저장된 계정입니다.");
  });

  it("새 계정으로 저장하면 기존 계정은 그대로다", async () => {
    useAccountStore.setState({ accounts: [existing(7, "쇼핑")] });
    arrive("r1");
    await renderAt("/accounts");

    await act(async () => fireEvent.click(await screen.findByText("새 계정으로 저장")));

    expect(accounts()).toHaveLength(2);
    expect(passwordOf(7)).toBe("old-pw");
    expect(path()).toBe("/accounts/8");
  });

  it("고르지 않고 닫거나 잠기면 아무것도 바꾸지 않고 알린다", async () => {
    useAccountStore.setState({ accounts: [existing(7, "쇼핑")] });
    arrive("r1");
    await renderAt("/accounts");
    await act(async () => fireEvent.click(await screen.findByText("취소")));
    expect(notice()).toContain("저장하지 않았습니다");

    arrive("r2");
    await fireRequest();
    await screen.findByText("비밀번호 바꾸기");
    await act(() => useSessionStore.getState().clearCryptoKey("auto"));

    expect(screen.queryByText("비밀번호 바꾸기")).toBeNull();
    expect(notice()).toContain("잠겨서");
    expect(save).not.toHaveBeenCalled();
    expect(passwordOf(7)).toBe("old-pw");
  });

  it("고르지 않고 남은 시간이 지나면 버린다", async () => {
    remainingMs = 20;
    useAccountStore.setState({ accounts: [existing(7, "쇼핑")] });
    arrive("r1");
    await renderAt("/accounts");

    await waitFor(() => expect(notice()).toContain("시간이 지나"));
    expect(screen.queryByText("비밀번호 바꾸기")).toBeNull();
  });

  it("다른 계정을 고치는 중이면 저장만 하고 화면을 옮기지 않는다", async () => {
    useAccountStore.setState({ accounts: [{ ...existing(3, "다른"), packageNames: ["com.x"] }] });
    arrive("r1");
    await renderAt("/accounts/3/edit");

    await waitFor(() => expect(notice()).toContain("계정을 저장했습니다."));
    expect(path()).toBe("/accounts/3/edit");
    expect(accounts()).toHaveLength(2);
  });

  it("같은 계정을 고치는 중이면 고치기를 마친 뒤에 묻는다", async () => {
    useAccountStore.setState({ accounts: [existing(7, "쇼핑")] });
    arrive("r1");
    await renderAt("/accounts/7/edit");
    await waitFor(() => expect(KiyoAutofill.takeSaveRequest).toHaveBeenCalled());
    expect(screen.queryByText("비밀번호 바꾸기")).toBeNull();

    await go("/accounts/7");
    expect(screen.getByText("비밀번호 바꾸기")).toBeInTheDocument();
  });

  it("파일 저장이 실패하면 저장했다고 알리지 않는다", async () => {
    save.mockRejectedValue(new Error("disk"));
    arrive("r1");
    await renderAt("/accounts");

    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(path()).toBe("/accounts");
    expect(notice()).toBeNull();
  });

  it("비밀번호를 localStorage에 남기지 않는다", async () => {
    useAccountStore.setState({ accounts: [existing(7, "쇼핑")] });
    arrive("r1");
    await renderAt("/accounts");
    await act(async () => fireEvent.click(await screen.findByText("취소")));

    expect(JSON.stringify({ ...localStorage })).not.toContain("marker-pw");
  });

  it("파일의 자동완성과 저장 물어보기가 모두 켜져 있을 때만 저장 창을 허용한다", async () => {
    const lastAllowed = () =>
      vi.mocked(KiyoAutofill.setSavePromptAllowed).mock.calls.at(-1)?.[0].allowed;
    await renderAt("/accounts");
    expect(lastAllowed()).toBe(true);

    act(() => useSettingsStore.getState().setAskToSaveLogins(false));
    expect(lastAllowed()).toBe(false);

    act(() => useSettingsStore.getState().setAskToSaveLogins(true));
    expect(lastAllowed()).toBe(true);
    act(() => useSettingsStore.getState().setAutofillEnabled("a.json", false));
    expect(lastAllowed()).toBe(false);
  });

  it("파일을 닫으면 저장 창을 허용하지 않는다", async () => {
    await renderAt("/accounts");
    await act(() => useSessionStore.getState().clearSession());

    expect(KiyoAutofill.setSavePromptAllowed).toHaveBeenLastCalledWith({ allowed: false });
  });
});
