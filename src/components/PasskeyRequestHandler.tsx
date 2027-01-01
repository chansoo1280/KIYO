import { usePasskeyRequest } from "@/hooks/usePasskeyRequest";

export function PasskeyRequestHandler() {
  const { progress, notice, cancel, closeNotice } = usePasskeyRequest();
  const message = progress === "creating" ? "패스키를 저장하고 있습니다."
    : progress === "signing" ? "패스키로 로그인하고 있습니다."
      : progress === "unlocking" ? "패스키를 확인하고 있습니다." : null;

  return (
    <>
      {message && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--color-overlay)] p-4">
          <section role="dialog" aria-modal="true" aria-label="패스키 요청" className="w-full max-w-sm rounded-xl bg-[var(--color-bg)] p-[18px] text-center shadow-md">
            <p role="status" className="mb-4 font-medium">{message}</p>
            <button type="button" onClick={cancel} className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-4 py-2 text-[var(--color-text-h)]">취소</button>
          </section>
        </div>
      )}
      {progress === "waiting" && (
        <div role="status" className="fixed inset-x-4 bottom-[calc(16px+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-[var(--color-action)] p-3 text-white shadow-md">
          <span className="flex-1">패스키를 사용하려면 볼트 잠금을 풀어 주십시오.</span>
          <button type="button" onClick={cancel} className="min-h-[44px] shrink-0 rounded-lg border border-white/60 px-3 py-1">취소</button>
        </div>
      )}
      {notice && (
        <div role="alert" className="fixed inset-x-4 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-[var(--color-action)] p-3 text-white shadow-md">
          <span className="flex-1">{notice}</span>
          <button type="button" aria-label="패스키 안내 닫기" onClick={closeNotice} className="grid size-[44px] shrink-0 place-items-center rounded-lg hover:bg-white/20">×</button>
        </div>
      )}
    </>
  );
}
