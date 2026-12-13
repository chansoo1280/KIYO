import { Capacitor } from "@capacitor/core";
import { recordError } from "@/errorLog/errorLog";
import { KiyoSupport, type KiyoUncaughtRejection } from "@/plugins/kiyosupport";

let installed = false;

export function toNativeRejectionError(event: KiyoUncaughtRejection): { name: string; stack?: string } {
  const name = typeof event?.kind === "string" ? event.kind : "UNKNOWN";
  const frame = typeof event?.frame === "string" ? event.frame : "";
  return frame ? { name, stack: `${name}\n    at (${frame})` } : { name };
}

export function installGlobalErrorHandlers(target: Window = window): void {
  if (installed) return;
  installed = true;
  target.addEventListener("error", (event: ErrorEvent) => {
    recordError(event.error ?? { name: "ErrorEvent" }, "global");
  });
  target.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    recordError(event.reason, "unhandled-rejection");
  });
  if (Capacitor.isNativePlatform()) {
    KiyoSupport.addListener("uncaughtRejection", (event) => {
      recordError(toNativeRejectionError(event), "unhandled-rejection");
    }).catch(() => undefined);
  }
}

export function resetGlobalErrorHandlersForTest(): void {
  installed = false;
}
