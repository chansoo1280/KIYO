import { recordError } from "@/errorLog/errorLog";

let installed = false;

export function installGlobalErrorHandlers(target: Window = window): void {
  if (installed) return;
  installed = true;
  target.addEventListener("error", (event: ErrorEvent) => {
    recordError(event.error ?? { name: "ErrorEvent" }, "global");
  });
  target.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    recordError(event.reason, "unhandled-rejection");
  });
}

export function resetGlobalErrorHandlersForTest(): void {
  installed = false;
}
