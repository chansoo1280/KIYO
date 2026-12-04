import { useEffect, useState } from "react";
import { FormDialog } from "@/components/dialogs/FormDialog";
import { Input } from "@/components/inputs";
import { validateName } from "@/constants/fileName";
import { normalizeDataFileName } from "@/database/fileExport";
import { fileTable } from "@/database/fileTable";

export const DUPLICATE_NAME_MESSAGE = "이미 같은 이름의 파일이 있습니다.";

interface VaultRenameDialogProps {
  open: boolean;
  /** 현재 파일 이름 (예: "my-accounts.json") */
  currentFileName: string;
  onClose: () => void;
  /** 확장자 없는 새 이름을 넘긴다. 실패하면 throw → FormDialog가 메시지를 보여준다. */
  onConfirm: (newName: string) => Promise<void>;
}

const stripJson = (name: string) => name.replace(/\.json$/, "");

/**
 * 설정 > 파일 이름 변경 다이얼로그.
 * PIN은 묻지 않는다(이미 잠금 해제 상태). 같은 이름의 파일이 있으면 저장을 막는다.
 * 입력값은 마운트할 때 현재 이름으로 채운다. 열 때마다 새로 채우려면 호출처에서 열릴 때만 렌더링한다.
 */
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
      description="이 파일의 새 이름을 입력하세요. JSON 확장자는 자동으로 붙습니다."
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel="변경"
      disabled={isDisabled}
      isLoading={isSaving}
    >
      <label
        htmlFor="vault-rename-input"
        className="block text-sm font-medium text-[var(--color-text)]"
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
          className="flex-1"
          autoFocus
        />
        <span className="text-sm text-[var(--color-text)]">.json</span>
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
