import { useEffect } from "react";
import { useAppResume } from "@/hooks/useAppResume";
import { preloadDeviceStatus } from "@/plugins/deviceStatus";

export function useDeviceStatusPreload(): void {
  useEffect(preloadDeviceStatus, []);
  useAppResume(preloadDeviceStatus);
}
