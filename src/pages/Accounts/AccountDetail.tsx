import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { AccountField } from "@/models/account";
import { useAccountStore } from "@/store/accountStore";
import { PasswordField } from "@/components/PasswordField";
import { FieldCard } from "@/components/FieldCard";
import { CopyValueButton } from "@/components/CopyValueButton";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { mapError } from "@/utils/mapError";
import { BackButton } from "@/components/BackButton";
import { DeleteButton } from "@/components/DeleteButton";
import Button from "@/components/Button";
import { Star } from "lucide-react";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";

const AccountDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const accountId = Number(id);
  const storedAccount = useAccountStore((state) =>
    Number.isInteger(accountId)
      ? state.accounts.find((item) => item.id === accountId)
      : undefined,
  );
  const account = storedAccount;
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const { deleteAccount, updateAccount } = useAccountStore();

  useFileAuthGuard();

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
        <div className="flex items-start justify-between gap-3">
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
      <PageShell>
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
    try {
      await deleteAccount(account.id);
      setDeleteError(null);
      setShowDeleteConfirm(false);
      navigate("/accounts");
    } catch (err) {
      setDeleteError(mapError(err));
    }
  };

  const handleDeleteDialogClose = () => {
    setDeleteError(null);
    setShowDeleteConfirm(false);
  };

  const handleBack = () => {
    navigate("/accounts");
  };

  return (
    <>
      <PageShell>
        <PageHeader
          title={account.title}
          leftActions={
            <BackButton onClick={handleBack} />
          }
          actions={
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="primary"
                onClick={() => navigate(`/accounts/${account.id}/edit`)}
                label="수정"
                className="min-w-[60px]"
              />
              <DeleteButton onClick={() => setShowDeleteConfirm(true)} />
            </div>
          }
        />

        <article className="mt-6 rounded-3xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="mt-3 flex flex-wrap gap-2">
                {account.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-[var(--color-accent-bg)] px-3 py-1 text-xs font-semibold uppercase tracking-chip text-[var(--color-accent)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void updateAccount({ ...account, favorite: !account.favorite })}
              aria-pressed={account.favorite}
              aria-label="즐겨찾기"
              className={`inline-flex items-center justify-center rounded-full border px-3 py-1 text-sm transition-colors ${
                account.favorite
                  ? "!border !border-[var(--color-accent)] !bg-[var(--color-accent-bg)] !text-[var(--color-accent)]"
                  : "!border !border-[var(--color-border)] !bg-[var(--color-bg)] !text-[var(--color-text-h)]"
              }`}
            >
              <Star
                fill={account.favorite ? "currentColor" : "none"}
                stroke={account.favorite ? "none" : "currentColor"}
                className="w-4 h-4"
              />
            </button>
          </div>

          <div className="mt-6 space-y-3">
            {sortedFields.map((field) => (
              <FieldCard key={field.id} label={field.label}>
                {renderFieldValue(field)}
              </FieldCard>
            ))}
          </div>
        </article>
      </PageShell>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="계정 삭제"
        message={"\"" + account.title + "\" 계정을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다."}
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