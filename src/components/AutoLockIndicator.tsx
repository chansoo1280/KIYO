import { useLocation } from "react-router-dom";
import { hasBottomTabs } from "@/utils/bottomTabs";

export function AutoLockIndicator({ remainingSeconds }: { remainingSeconds: number }) {
  const { pathname } = useLocation();
  if (remainingSeconds <= 0) return null;
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const timeString = `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  const isWarning = remainingSeconds <= 10;
  const position = hasBottomTabs(pathname) ? "bottom-24" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]";
  return (
    <div
      className={`fixed ${position} right-4 z-40 rounded-md border px-3 py-1 text-xs transition-colors ${isWarning ? "bg-[var(--color-code-bg)] border-[var(--color-accent)] text-[var(--color-accent)]" : "bg-[var(--color-code-bg)] border-[var(--color-border)] text-[var(--color-text)]"}`}
      role="status"
      aria-live="polite"
      aria-label={`자동잠금까지 ${timeString} 남음`}
    >
      자동잠금: {timeString}
    </div>
  );
}