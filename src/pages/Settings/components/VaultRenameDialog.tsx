import { useEffect, useState } from "react";
import { FormDialog } from "@/components/dialogs/FormDialog";
import { Input } from "@/components/inputs";
import { validateName } from "@/constants/fileName";
import { normalizeDataFileName } from "@/files/externalFile";
import { fileTable } from "@/database/fileTable";

export const DUPLICATE_NAME_MESSAGE = "이미 같은 이름의 파일이 있습니다.";

interface VaultRenameDialogProps {
  open: boolean;
  currentFileName: string;
  onClose: () => void;
  onConfirm: (newName: string) => Promise<void>;
}

const stripJson = (name: string) => name.replace(/\.json$/, "");

export const VaultRenameDialog = ({
  open,
  currentFileName,
  onClose,
  onConfirm,
}: VaultRenameDialogProps) => {
  const [name, setName] = useState(stripJson(currentFileName));
  const [existingNames, setExistingNames] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    void fileTable.getAllFileNames().then((names) => {
      if (mounted) setExistingNames(names);
    });
    return () => {
      mounted = false;
    };
  }, [open]);

  const trimmed = name.trim();
  const normalized = trimmed ? normalizeDataFileName(trimmed) : "";
  const isUnchanged = normalized === currentFileName;
  const validation =
    validateName(name) ??
    (trimmed && !isUnchanged && existingNames.includes(normalized)
      ? DUPLICATE_NAME_MESSAGE
      : null);
  const isDisabled = !trimmed || isUnchanged || validation !== null;

  const handleSubmit = async () => {
    if (isDisabled) return;
    setIsSaving(true);
    try {
      await onConfirm(trimmed);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      title="파일 이름 변경"
      description="이 파일의 새 이름을 입력하십시오. JSON 확장자는 자동으로 붙습니다."
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel="변경"
      disabled={isDisabled}
      isLoading={isSaving}
    >
      <label
        htmlFor="vault-rename-input"
        className="mt-4 block text-sm font-medium text-[var(--color-text)]"
      >
        파일 이름
      </label>
      <div className="mt-2 flex items-center gap-2">
        <Input
          id="vault-rename-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          variant={validation ? "error" : "default"}
          errorId={validation ? "vault-rename-error" : undefined}
          data-testid="vault-rename-input"
          className="min-w-0 flex-1 min-h-[44px]"
          autoFocus
        />
        <span className="shrink-0 text-sm text-[var(--color-text-muted)]">.json</span>
      </div>
      {validation && (
        <p
          id="vault-rename-error"
          role="alert"
          data-testid="vault-rename-error"
          className="mt-2 text-sm text-[var(--color-error)]"
        >
          {validation}
        </p>
      )}
    </FormDialog>
  );
};

export default VaultRenameDialog;
