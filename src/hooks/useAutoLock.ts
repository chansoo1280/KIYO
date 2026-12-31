import { useEffect, useRef, useState, useCallback } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useSettingsStore } from "@/store/settingsStore";
import { useSessionStore } from "@/store/sessionStore";
import { lockVault } from "@/persistence/vaultPersistence";
import type { AutoLockTimeout } from "@/store/settingsStore";

const TIMEOUT_MAP: Record<AutoLockTimeout, number> = {
  none: 0,
  "1m": 60,
  "10m": 600,
  "30m": 1800,
};

export function useAutoLock() {
  const autoLockTimeout = useSettingsStore((state) => state.autoLockTimeout);
  const cryptoKey = useSessionStore((state) => state.cryptoKey);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastActivityTime = useRef<number | null>(null);
  const isActiveRef = useRef(false);
  const startedRef = useRef(false);
  const lockedRef = useRef(false);

  const tick = useCallback(() => {
    if (lockedRef.current) return;

    const lastActivity = lastActivityTime.current;
    if (lastActivity === null) return;

    const timeoutSeconds = TIMEOUT_MAP[autoLockTimeout];
    const timeoutMs = timeoutSeconds * 1000;
    const elapsedMs = Date.now() - lastActivity;

    const remainingSeconds = Math.max(
      0,
      Math.ceil(timeoutSeconds - elapsedMs / 1000)
    );

    setRemainingSeconds(remainingSeconds);

    if (elapsedMs >= timeoutMs) {
      lockedRef.current = true;
      Promise.resolve(lockVault("auto")).catch(() => {
        lockedRef.current = false;
      });
    }
  }, [autoLockTimeout]);

  const startTimer = useCallback(() => {
    if (lockedRef.current) return;

    if (startedRef.current && timerRef.current) return;

    if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    const timeout = TIMEOUT_MAP[autoLockTimeout];

    if (timeout === 0 || !cryptoKey) {
      setRemainingSeconds(0);
      isActiveRef.current = false;
      startedRef.current = false;
      return;
    }

    setRemainingSeconds(timeout);
    isActiveRef.current = true;
    startedRef.current = true;

    timerRef.current = setInterval(tick, 1000);
  }, [autoLockTimeout, cryptoKey, tick]);

  useEffect(() => {
    if (lockedRef.current) return;

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    startedRef.current = false;
    startTimer();
  }, [autoLockTimeout, cryptoKey, startTimer]);

  useEffect(() => {
    if (!isActiveRef.current || autoLockTimeout === "none" || !cryptoKey) return;

    const handleActivity = () => {
      if (lockedRef.current) return;
      lastActivityTime.current = Date.now();
    };

    const events = ["click", "keydown", "touchstart", "scroll"];
    events.forEach((event) => {
      document.addEventListener(event, handleActivity, { passive: true });
    });

    return () => {
      events.forEach((event) => {
        document.removeEventListener(event, handleActivity);
      });
    };
  }, [autoLockTimeout, cryptoKey]);

  useEffect(() => {
    if (cryptoKey) {
      lastActivityTime.current = Date.now();
      lockedRef.current = false;
    }
  }, [cryptoKey]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (Capacitor.getPlatform() !== "ios" || !cryptoKey || autoLockTimeout === "none") return;
    const listener = App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) tick();
    });
    return () => { void listener.then((handle) => handle.remove()); };
  }, [cryptoKey, autoLockTimeout, tick]);

  return {
    remainingSeconds,
    startTimer,
    stopTimer: () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      isActiveRef.current = false;
      startedRef.current = false;
      setRemainingSeconds(0);
    },
  };
}
