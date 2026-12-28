import { useEffect } from "react";
import { Spinner } from "@/components/feedback/Spinner";

export function SplashScreen() {
  useEffect(() => {
    const el = document.getElementById("splash");
    if (el) el.remove();
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="앱 초기화 중"
      className="flex min-h-svh items-center justify-center bg-[var(--color-bg)] text-[var(--color-text)]"
    >
      <div className="flex flex-col items-center gap-3">
        <Spinner size="lg" aria-hidden />
        <span className="text-sm font-semibold text-[var(--color-text-h)]">KIYO</span>
      </div>
    </div>
  );
}