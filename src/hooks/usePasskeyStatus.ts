import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import {
  PASSKEY_UNAVAILABLE,
  lastDeviceStatus,
  readPasskeyStatus,
  type PasskeyStatus,
} from "@/plugins/deviceStatus";

export function usePasskeyStatus(watchResume = false): PasskeyStatus | null {
  const android = Capacitor.getPlatform() === "android";
  const [status, setStatus] = useState(() => lastDeviceStatus.passkey);
  useEffect(() => {
    if (!android) return;
    let live = true;
    let sequence = 0;
    async function refresh() {
      const request = ++sequence;
      const next = await readPasskeyStatus();
      if (live && request === sequence) setStatus(next);
    }
    void refresh();
    const listener = watchResume ? App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) void refresh();
    }) : null;
    return () => {
      live = false;
      if (listener) void listener.then(handle => handle.remove()).catch(() => undefined);
    };
  }, [android, watchResume]);
  return android ? status : PASSKEY_UNAVAILABLE;
}
