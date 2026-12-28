import { useAutofillSaveRequest } from "@/hooks/useAutofillSaveRequest";
import { SaveConflictDialog } from "@/components/dialogs/SaveConflictDialog";

export function AutofillSaveHandler() {
  const { choice, notice, closeNotice, replaceExisting, saveAsNew, dismissChoice } =
    useAutofillSaveRequest();

  return (
    <>
      {notice && (
        <div
          role="status"
          data-testid="autofill-save-notice"
          className="fixed inset-x-4 bottom-[calc(96px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-[var(--color-action)] px-4 py-3 text-left text-sm font-medium text-white shadow-md"
        >
          <span className="flex-1">{notice}</span>
          <button
            type="button"
            onClick={closeNotice}
            aria-label="저장 안내 닫기"
            className="inline-flex size-[44px] shrink-0 items-center justify-center rounded-md text-white transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white"
          >
            ×
          </button>
        </div>
      )}
      {choice && (
        <SaveConflictDialog
          accountIds={choice.accountIds}
          onReplace={(accountId) => void replaceExisting(accountId)}
          onSaveNew={() => void saveAsNew()}
          onClose={dismissChoice}
        />
      )}
    </>
  );
}
