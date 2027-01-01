import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { AccountPasskeys } from "@/pages/Accounts/components/AccountPasskeys";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import type { Account, AccountField } from "@/models/account";
import { useAccountStore } from "@/store/accountStore";
import { PasswordField } from "@/components/PasswordField";
import { CopyValueButton } from "@/components/CopyValueButton";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { BottomSheet } from "@/components/dialogs/BottomSheet";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import Button from "@/components/Button";
import { Star, Pencil } from "lucide-react";
import { TagChip } from "@/components/TagChip";
import { AccountAvatar } from "@/components/AccountAvatar";
import { AccountAutofillInfo } from "@/pages/Accounts/components/AccountAutofillInfo";

// Only a real passkey section needs the Android status check and its own
// asynchronous re-render. All native authorization still happens natively.
function DetailPasskeys({ account, onDialogOpenChange }: {
  account: Account;
  onDialogOpenChange: (open: boolean) => void;
}) {
  const passkeyStatus = usePasskeyStatus();
  return passkeyStatus?.supported
    ? <div className="py-3"><AccountPasskeys account={account} onDialogOpenChange={onDialogOpenChange} /></div>
    : null;
}

const AccountDetail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const accountId = Number(id);
  const storedAccount = useAccountStore((state) =>
    Number.isInteger(accountId)
      ? state.accounts.find((item) => item.id === accountId)
      : undefined,
  );
  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null);
  const account = storedAccount ?? (deletingAccount?.id === accountId ? deletingAccount : undefined);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [passkeyDialogOpen, setPasskeyDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deleteAccount = useAccountStore((state) => state.deleteAccount);
  const updateAccount = useAccountStore((state) => state.updateAccount);
  const accountFields = account?.fields;
  const sortedFields = useMemo(
    () => accountFields ? [...accountFields].sort((a, b) => a.order - b.order) : [],
    [accountFields],
  );

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const handleBack = () => {
    if (window.history.state?.idx === 0) navigate("/accounts", { replace: true });
    else navigate(-1);
  };

  const renderFieldValue = (field: AccountField) => {
    if (field.type === "password") {
      return (
        <PasswordField
          mode="view"
          value={field.value}
        />
      );
    }

    if (field.type === "secret") {
      return (
        <PasswordField
          mode="view"
          value={field.value}
          valueName="값"
        />
      );
    }

    if (field.type === "textarea") {
      return (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm font-semibold text-[var(--color-text-h)]">
            {field.value}
          </p>
          <CopyValueButton value={field.value} label={field.label} />
        </div>
      );
    }

    return (
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 flex-1 break-words text-sm font-semibold text-[var(--color-text-h)]">
          {field.value}
        </span>
        <CopyValueButton value={field.value} label={field.label} />
      </div>
    );
  };

  if (!account) {
    return (
      <BottomSheet key="missing" labelledBy="account-sheet-missing" onClosed={handleBack}>
        {(close) => <>
          <p id="account-sheet-missing">계정 정보를 찾을 수 없습니다.</p>
          <Button onClick={close} label="닫기" variant="secondary" />
        </>}
      </BottomSheet>
    );
  }

  const handleDelete = async () => {
    setDeletingAccount(account);
    try {
      await deleteAccount(account.id);
      if (!mountedRef.current) return;
      setDeleteError(null);
      setShowDeleteConfirm(false);
      handleBack();
    } catch (err) {
      recordError(err, "account-delete");
      if (!mountedRef.current) return;
      setDeleteError(mapError(err));
    }
  };

  const handleDeleteDialogClose = () => {
    setDeleteError(null);
    setShowDeleteConfirm(false);
    if (!storedAccount) handleBack();
  };

  const favoriteButton = <button
    type="button"
    onClick={() => void updateAccount({ ...account, favorite: !account.favorite })}
    aria-pressed={account.favorite}
    aria-label="즐겨찾기"
    className={`inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--color-code-bg)] ${account.favorite ? "text-[var(--color-warning)]" : "text-[var(--color-text)]"}`}
  ><Star size={18} fill={account.favorite ? "currentColor" : "none"} /></button>;
  const editButton = <Button
    type="button"
    variant="ghost"
    onClick={() => navigate(`/accounts/${account.id}/edit`, { state: { sheetToken: location.state?.sheetToken } })}
    label={<Pencil size={18} />}
    aria-label="수정"
    className="!h-[44px] !w-[44px] !p-0 !rounded-lg !bg-[var(--color-utility-bg)] !text-[var(--color-text)]"
  />;
  const fields = <>
    {account.tags.length > 0 && <div className="flex flex-wrap gap-2 pb-2">{account.tags.map((tag) => (<TagChip key={tag} label={tag} testId={`tag-chip-${tag}`} />))}</div>}
    <div className="divide-y divide-[var(--color-border)]">
      {sortedFields.map((field) => <div key={field.id} className="py-3 text-left">
        <p className="!mb-1 text-xs font-medium text-[var(--color-text)]">{field.label}</p>
        {renderFieldValue(field)}
      </div>)}
      <div className="py-3"><AccountAutofillInfo account={account} /></div>
      {Boolean(account.passkeys?.length) && <DetailPasskeys key={account.id} account={account} onDialogOpenChange={setPasskeyDialogOpen} />}
    </div>
  </>;

  return (
    <>
      <BottomSheet labelledBy="account-sheet-title" covered={showDeleteConfirm || passkeyDialogOpen} onClosed={handleBack}>
        {(close) => <>
          <header className="flex shrink-0 items-center justify-between gap-2 pb-3">
            <div className="flex min-w-0 items-center gap-3"><AccountAvatar account={account} /><h1 id="account-sheet-title" className="!m-0 !text-xl !font-semibold min-w-0 text-left [overflow-wrap:anywhere] text-[var(--color-text-h)]">{account.title}</h1></div>
            <div className="flex shrink-0 items-center gap-1">{favoriteButton}{editButton}</div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{fields}</div>
          <footer className="flex shrink-0 items-center justify-between border-t border-[var(--color-border)] pt-3">
            <button type="button" onClick={() => setShowDeleteConfirm(true)} aria-label="삭제" className="min-h-[44px] px-2 text-sm font-semibold text-[var(--color-error)]">계정 삭제</button>
            <Button onClick={close} variant="ghost" label="닫기" className="!min-h-[44px] !border !border-[var(--color-border)]" />
          </footer>
        </>}
      </BottomSheet>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="계정 삭제"
        message={"\"" + account.title + "\" 계정을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다." + (account.passkeys?.length ? " 이 계정의 패스키도 함께 삭제됩니다." : "")}
        onClose={handleDeleteDialogClose}
        onConfirm={handleDelete}
        confirmLabel="삭제"
        variant="danger"
        error={deleteError}
      />
    </>
  );
};

export default AccountDetail;
