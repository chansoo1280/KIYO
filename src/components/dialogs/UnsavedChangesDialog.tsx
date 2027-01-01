import { useState } from "react";
import { BaseDialog } from "./BaseDialog";
import Button from "@/components/Button";
import { saveStoresToFile } from "@/persistence/vaultPersistence";
import { mapError } from "@/utils/mapError";

interface UnsavedChangesDialogProps {
  open: boolean;
  onClose: () => void;
  onContinue: () => void;
}

export function UnsavedChangesDialog({ open, onClose, onContinue }: UnsavedChangesDialogProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRetry = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveStoresToFile();
      onContinue();
    } catch (err) {
      setError(mapError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BaseDialog open={open} title="저장되지 않은 변경이 사라집니다" onClose={onClose} showCloseButton={false}>
      <p className="mt-4 text-[var(--color-text)]">
        마지막으로 바꾼 내용을 저장하지 못했습니다. 지금 계속하면 그 변경은 사라집니다. 다시 저장하시겠습니까?
      </p>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-[var(--color-error)]/20 bg-[var(--color-error)]/10 px-3 py-2 text-sm font-medium text-[var(--color-error)]"
        >
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose} disabled={saving} label="취소" className="min-h-[44px]" />
        <Button type="button" variant="danger" onClick={onContinue} disabled={saving} label="버리고 계속" className="min-h-[44px]" />
        <Button
          type="button"
          variant="primary"
          onClick={() => void handleRetry()}
          loading={saving}
          disabled={saving}
          label={saving ? "저장 중…" : "다시 저장"} className="min-h-[44px]"
        />
      </div>
    </BaseDialog>
  );
}

export default UnsavedChangesDialog;
