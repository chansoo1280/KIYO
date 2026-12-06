import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { AutofillSection } from "./AutofillSection";
import { useAccountStore } from "@/store/accountStore";
import { useSettingsStore } from "@/store/settingsStore";
import type { Account } from "@/models/account";
import { Capacitor } from "@capacitor/core";
import { KiyoAutofill } from "@/plugins/kiyoautofill";

const makeAccount = (overrides: Partial<Account> = {}): Account =>
  ({
    id: 1,
    templateId: "login",
    title: "테스트 계정",
    tags: [],
    favorite: false,
    fields: [],
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  } as Account);

describe("AutofillSection.syncAccounts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (Capacitor.getPlatform as ReturnType<typeof vi.fn>).mockReturnValue(
      "android"
    );
    useSettingsStore.getState().setAutofillEnabled(true);
    useAccountStore.getState().init([
      makeAccount({ id: 1, title: "켜진 계정" }),
      makeAccount({ id: 2, title: "꺼진 계정", autofillEnabled: false }),
    ]);
  });

  it("꺼진 계정은 동기화 목록에서 빠진다", async () => {
    await act(async () => {
      render(<AutofillSection />);
    });

    const button = screen.getByRole("button", { name: /동기화/ });

    await act(async () => {
      fireEvent.click(button);
    });

    const syncMock = vi.mocked(KiyoAutofill.syncAccountsFromReact);
    expect(syncMock).toHaveBeenCalled();
    const call = syncMock.mock.calls[0][0];
    const parsed = JSON.parse(call.accountsJson);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe(1);
  });
});
