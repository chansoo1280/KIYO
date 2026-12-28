import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { AccountPasskeys } from "@/pages/Accounts/components/AccountPasskeys";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { Account, AccountField } from "@/models/account";
import { useAccountStore } from "@/store/accountStore";
import { PasswordField } from "@/components/PasswordField";
import { CopyValueButton } from "@/components/CopyValueButton";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { ModalOverlay } from "@/components/dialogs/ModalOverlay";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import { BackButton } from "@/components/BackButton";
import { DeleteButton } from "@/components/DeleteButton";
import Button from "@/components/Button";
import { Star, Pencil } from "lucide-react";
import { TagChip } from "@/components/TagChip";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { AccountAvatar } from "@/components/AccountAvatar";
import { AccountAutofillInfo } from "@/pages/Accounts/components/AccountAutofillInfo";

function AccountDetailGuard() {
  useFileAuthGuard();
  return null;
}

const AccountDetailContent = ({ sheet = false }: { sheet?: boolean }) => {
  const passkeyStatus = usePasskeyStatus();
  const navigate = useNavigate();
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
  const { deleteAccount, updateAccount } = useAccountStore();

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (!sheet) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [sheet]);

  const handleBack = () => {
    if (sheet) navigate(-1);
    else navigate("/accounts");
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
      sheet ? <ModalOverlay className="fixed inset-x-0 top-0 bottom-[calc(28px+env(safe-area-inset-bottom))] z-50 flex items-end justify-center overflow-hidden bg-[var(--color-overlay)]" labelledBy="account-sheet-missing" onClose={handleBack}>
        <div className="w-full max-w-lg rounded-t-3xl bg-[var(--color-bg)] p-5 text-left" onClick={(event) => event.stopPropagation()}>
          <p id="account-sheet-missing">계정 정보를 찾을 수 없습니다.</p>
          <Button onClick={handleBack} label="닫기" variant="secondary" />
        </div>
      </ModalOverlay> : <PageShell>
        <div className="flex justify-start">
          <BackButton onClick={() => navigate(-1)} />
        </div>
        <p className="mt-4 text-[var(--color-text)]">계정 정보를 찾을 수 없습니다.</p>
      </PageShell>
    );
  }

  const sortedFields = [...account.fields].sort(
    (a, b) => a.order - b.order,
  );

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
    onClick={() => navigate(`/accounts/${account.id}/edit`)}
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
      {passkeyStatus?.supported && Boolean(account.passkeys?.length) && <div className="py-3"><AccountPasskeys key={account.id} account={account} onDialogOpenChange={sheet ? setPasskeyDialogOpen : undefined} /></div>}
    </div>
  </>;

  return (
    <>
      {sheet ? <div inert={showDeleteConfirm || passkeyDialogOpen} aria-hidden={showDeleteConfirm || passkeyDialogOpen || undefined}><ModalOverlay className="fixed inset-x-0 top-0 bottom-[calc(28px+env(safe-area-inset-bottom))] z-50 flex items-end justify-center overflow-hidden bg-[var(--color-overlay)]" labelledBy="account-sheet-title" onClose={handleBack}>
        <div className="flex max-h-[min(86svh,100%)] w-full max-w-lg flex-col rounded-t-3xl bg-[var(--color-bg)] px-5 pt-3 pb-3 text-left shadow-xl" onClick={(event) => event.stopPropagation()}>
          <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-[var(--color-border)]" />
          <header className="flex shrink-0 items-center justify-between gap-2 pb-3">
            <div className="flex min-w-0 items-center gap-3"><AccountAvatar account={account} /><h1 id="account-sheet-title" className="!m-0 !text-xl !font-semibold min-w-0 text-left [overflow-wrap:anywhere] text-[var(--color-text-h)]">{account.title}</h1></div>
            <div className="flex shrink-0 items-center gap-1">{favoriteButton}{editButton}</div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{fields}</div>
          <footer className="flex shrink-0 items-center justify-between border-t border-[var(--color-border)] pt-3">
            <button type="button" onClick={() => setShowDeleteConfirm(true)} aria-label="삭제" className="min-h-[44px] px-2 text-sm font-semibold text-[var(--color-error)]">계정 삭제</button>
            <Button onClick={handleBack} variant="ghost" label="닫기" className="!min-h-[44px] !border !border-[var(--color-border)]" />
          </footer>
        </div>
      </ModalOverlay></div> : <PageShell>
        <PageHeader
          title={account.title}
          titleVariant="full"
          leftActions={
            <BackButton onClick={handleBack} />
          }
          titleIcon={<AccountAvatar account={account} size="sm" />}
          actions={
            <div className="flex items-center gap-1">
              {editButton}
              <DeleteButton onClick={() => setShowDeleteConfirm(true)} />
            </div>
          }
        />

        <article><div className="flex justify-end">{favoriteButton}</div>{fields}</article>
      </PageShell>}

      <ConfirmDialog
        open={showDeleteConfirm}
        title="계정 삭제"
        message={"\"" + account.title + "\" 계정을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다." + (account.passkeys?.length ? " 이 계정의 패스키도 함께 삭제돼요." : "")}
        onClose={handleDeleteDialogClose}
        onConfirm={handleDelete}
        confirmLabel="삭제"
        variant="danger"
        error={deleteError}
      />
    </>
  );
};

export default function AccountDetail({ sheet = false }: { sheet?: boolean }) {
  return <>{!sheet && <AccountDetailGuard />}<AccountDetailContent sheet={sheet} /></>;
}
