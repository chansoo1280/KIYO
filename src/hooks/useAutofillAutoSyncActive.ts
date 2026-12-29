import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  isActiveAutofillService,
  lastDeviceStatus,
  readAutofillStatus,
} from "@/plugins/deviceStatus";
import { useSessionStore } from "@/store/sessionStore";
import { isAutofillEnabledForFile, useSettingsStore } from "@/store/settingsStore";

export function useAutofillAutoSyncActive(): boolean | null {
  const activeFileName = useSessionStore((state) => state.activeFileName);
  const enabled = useSettingsStore((state) => isAutofillEnabledForFile(state, activeFileName));
  const canSync = enabled && Capacitor.getPlatform() === "android";
  const [isOurService, setIsOurService] = useState<boolean | null>(() =>
    lastDeviceStatus.autofill && isActiveAutofillService(lastDeviceStatus.autofill),
  );

  useEffect(() => {
    if (!canSync) return;
    let cancelled = false;
    readAutofillStatus()
      .then((status) => {
        if (!cancelled) setIsOurService(isActiveAutofillService(status));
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
