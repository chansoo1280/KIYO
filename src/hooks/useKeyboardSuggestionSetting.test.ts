import { act, renderHook } from "@testing-library/react";
import { Capacitor } from "@capacitor/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useKeyboardSuggestionSetting } from "@/hooks/useKeyboardSuggestionSetting";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import { useSettingsStore } from "@/store/settingsStore";

describe("useKeyboardSuggestionSetting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
    useSettingsStore.setState({ keyboardSuggestions: true });
  });

  it("앱을 열 때와 스위치를 바꿀 때 서비스가 읽을 값을 기기에 적는다", () => {
    renderHook(() => useKeyboardSuggestionSetting());
    expect(KiyoAutofill.setKeyboardSuggestionsAllowed).toHaveBeenLastCalledWith({ allowed: true });

    act(() => useSettingsStore.getState().setKeyboardSuggestions(false));
    expect(KiyoAutofill.setKeyboardSuggestionsAllowed).toHaveBeenLastCalledWith({ allowed: false });
  });
});
