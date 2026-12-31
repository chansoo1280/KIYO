// Share the lazy import between route rendering and idle warmup. Do not cache a rejected warmup.
let pending: Promise<typeof import("./AccountDetail")> | undefined;

export function loadAccountDetail() {
  return pending ??= import("./AccountDetail").catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
}

export function scheduleAccountDetailPreload(): () => void {
  const run = () => { void loadAccountDetail().catch(() => undefined); };
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(run, { timeout: 2000 });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(run, 250);
  return () => window.clearTimeout(timer);
}
