import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { KiyoAutofill } from "@/plugins/kiyoautofill";
import { useSessionStore } from "@/store/sessionStore";
import { isAutofillEnabledForFile, useSettingsStore } from "@/store/settingsStore";

export function useAutofillAutoSyncActive(): boolean | null {
  const activeFileName = useSessionStore((state) => state.activeFileName);
  const enabled = useSettingsStore((state) => isAutofillEnabledForFile(state, activeFileName));
  const canSync = enabled && Capacitor.getPlatform() === "android";
  const [isOurService, setIsOurService] = useState<boolean | null>(null);

  useEffect(() => {
    if (!canSync) return;
    let cancelled = false;
    KiyoAutofill.isAutofillEnabled()
      .then((status) => {
        if (!cancelled) setIsOurService(status.enabled && status.isOurService);
      })
      .catch(() => {
        if (!cancelled) setIsOurService(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canSync]);

  return canSync ? isOurService : false;
}
