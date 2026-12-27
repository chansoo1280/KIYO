import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import { useSettingsStore } from "@/store/settingsStore";
import { recordError } from "@/errorLog";

export function useKeyboardSuggestionSetting(): void {
  const allowed = useSettingsStore((state) => state.keyboardSuggestions);

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return;
    KiyoAutofill.setKeyboardSuggestionsAllowed({ allowed }).catch((error: unknown) =>
      recordError(error, "autofill-settings"),
    );
  }, [allowed]);
}
