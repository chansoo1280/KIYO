import { useState } from "react";
import { BaseDialog } from "./BaseDialog";
import Button from "@/components/Button";
import { useAccountStore } from "@/store/accountStore";
import { getLoginUsername } from "@/models/autofillSaveRequest";

interface SaveConflictDialogProps {
  accountIds: number[];
  onReplace: (accountId: number) => void;
  onSaveNew: () => void;
  onClose: () => void;
}

export function SaveConflictDialog({
  accountIds,
  onReplace,
  onSaveNew,
  onClose,
}: SaveConflictDialogProps) {
  const allAccounts = useAccountStore((state) => state.accounts);
  const accounts = allAccounts.filter((account) => accountIds.includes(account.id));
  const [pickedId, setPickedId] = useState<number | null>(null);
  const selectedId = accounts.length === 1 ? accounts[0].id : pickedId;

  return (
    <BaseDialog
      open
      title="같은 아이디의 계정이 있어요"
      description="기존 계정의 비밀번호를 바꿀까요, 새 계정으로 저장할까요?"
      onClose={onClose}
      showCloseButton={false}
    >
      <ul className="mt-4 space-y-2 text-left">
        {accounts.map((account) => (
          <li key={account.id}>
            <label className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] px-4 py-3">
              {accounts.length > 1 && (
                <input
                  type="radio"
                  name="save-conflict-account"
                  checked={selectedId === account.id}
                  onChange={() => setPickedId(account.id)}
                />
              )}
              <span className="min-w-0">
                <span className="block break-words font-medium text-[var(--color-text-h)]">
                  {account.title}
                </span>
                <span className="block break-words text-xs text-[var(--color-text-muted)]">
                  {getLoginUsername(account)}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-col gap-2">
        <Button
          type="button"
          variant="primary"
          disabled={selectedId === null}
          onClick={() => selectedId !== null && onReplace(selectedId)}
          label="비밀번호 바꾸기"
        />
        <Button type="button" variant="ghost" onClick={onSaveNew} label="새 계정으로 저장" />
        <Button type="button" variant="ghost" onClick={onClose} label="취소" />
      </div>
    </BaseDialog>
  );
}
