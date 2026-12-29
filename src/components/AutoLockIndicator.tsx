import { useLocation } from "react-router-dom";
import { Lock } from "lucide-react";
import { useSessionStore } from "@/store/sessionStore";

export function AutoLockIndicator({ remainingSeconds }: { remainingSeconds: number }) {
  const { pathname } = useLocation();
  const fileName = useSessionStore((state) => state.activeFileName);
  const initialized = useSessionStore((state) => state.initialized);
  const key = useSessionStore((state) => state.cryptoKey);
  const salt = useSessionStore((state) => state.salt);
  const locked = useSessionStore((state) => state.lockReason);
  const visibleRoute = /^\/(accounts|templates|settings)(\/|$)/.test(pathname);
  if (!visibleRoute || !initialized || !fileName || locked || (salt && !key)) return null;
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const timeString = `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  const isWarning = remainingSeconds > 0 && remainingSeconds <= 10;
  const lastDot = fileName.lastIndexOf(".");
  const baseName = lastDot > 0 ? fileName.slice(0, lastDot) : fileName;
  const suffix = lastDot > 0 ? fileName.slice(lastDot) : "";

  return (
    <div data-testid="vault-status-strip" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 bg-[var(--color-bg)] pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex h-[28px] max-w-3xl items-center justify-between gap-3 px-5 text-xs text-[var(--color-text)]">
        <span className="pointer-events-auto flex min-w-0 max-w-[65%] items-center" title={fileName} aria-label={fileName} data-testid="active-vault-name">
          <span className="min-w-0 truncate">{baseName}</span><span className="shrink-0">{suffix}</span>
        </span>
        {remainingSeconds > 0 && (
          <span role="timer" aria-live="off" aria-label={`자동잠금까지 ${timeString} 남음`} className={`ml-auto flex shrink-0 items-center gap-1 tabular-nums ${isWarning ? "text-[var(--color-accent)] font-semibold" : ""}`}>
            <Lock size={12} aria-hidden="true" /> 자동잠금: {timeString}
          </span>
        )}
        <span role="status" aria-live="polite" className="sr-only">{isWarning ? "자동잠금까지 10초 이하 남았습니다." : ""}</span>
      </div>
    </div>
  );
}
