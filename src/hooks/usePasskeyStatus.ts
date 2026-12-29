import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { KiyoPasskey } from "@/plugins/kiyopasskey";

type Status = { supported: boolean; enabled: boolean | null };
const unavailable: Status = { supported: false, enabled: null };

export function usePasskeyStatus(watchResume = false): Status | null {
  const android = Capacitor.getPlatform() === "android";
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    if (!android) return;
    let live = true;
    let sequence = 0;
    async function refresh() {
      const request = ++sequence;
      try {
        const next = await KiyoPasskey.getStatus();
        if (live && request === sequence) setStatus(next.supported ? next : unavailable);
      } catch {
        if (live && request === sequence) setStatus(previous => previous?.supported ? { supported: true, enabled: null } : unavailable);
      }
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
  return android ? status : unavailable;
}
