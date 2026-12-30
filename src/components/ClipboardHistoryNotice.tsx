import { useEffect } from "react";
import { X } from "lucide-react";
import { useClipboardNoticeStore } from "@/store/clipboardNoticeStore";

const VISIBLE_MS = 10_000;

export function ClipboardHistoryNotice() {
  const shownAt = useClipboardNoticeStore((state) => state.shownAt);
  const hide = useClipboardNoticeStore((state) => state.hide);

  useEffect(() => {
    if (shownAt === null) return;
    const timer = setTimeout(hide, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [shownAt, hide]);

  if (shownAt === null) return null;

  return (
    <div
      role="status"
      data-testid="clipboard-history-notice"
      className="fixed left-1/2 top-[calc(16px+env(safe-area-inset-top))] z-[60] flex w-[min(352px,calc(100vw-32px))] -translate-x-1/2 items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] py-2 pl-4 pr-1 text-left text-sm text-[var(--color-text-h)] shadow-md"
    >
      <p className="min-w-0 flex-1">
        삼성 키보드의 클립보드 기록에는 비밀번호가 남습니다. 쓴 뒤에 키보드에서 지워 주십시오.
      </p>
      <button
        type="button"
        onClick={hide}
        aria-label="클립보드 안내 닫기"
        className="grid size-[44px] shrink-0 place-items-center rounded-lg text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export default ClipboardHistoryNotice;
