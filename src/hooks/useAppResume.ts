import { useEffect, useRef } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

export function useAppResume(onResume: () => void): void {
  const callbackRef = useRef(onResume);

  useEffect(() => {
    callbackRef.current = onResume;
  }, [onResume]);

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android" && Capacitor.getPlatform() !== "ios") return;
    const listener = App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) callbackRef.current();
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, []);
}
