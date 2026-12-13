import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRightLeft, Pencil } from "lucide-react";
import Button from "@/components/Button";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { UnsavedChangesDialog } from "@/components/dialogs/UnsavedChangesDialog";
import { VaultRenameDialog } from "./VaultRenameDialog";
import { closeDataFile, renameVault } from "@/persistence/vaultPersistence";
import { useSessionStore } from "@/store/sessionStore";
import { useUnsavedChangesStore } from "@/store/unsavedChangesStore";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";

export function FileSection() {
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [showMoveConfirm, setShowMoveConfirm] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [fileMessage, setFileMessage] = useState("");
  const navigate = useNavigate();
  const activeFileName = useSessionStore((state) => state.activeFileName ?? "");

  const handleRenameClick = () => {
    setFileMessage("");
    setShowRenameDialog(true);
  };

  const handleRenameConfirm = async (newName: string) => {
    await renameVault(newName);
    setShowRenameDialog(false);
    setFileMessage("파일 이름이 변경되었습니다.");
  };

  const handleMoveClick = () => {
    setFileMessage("");
    setMoveError(null);
    if (useUnsavedChangesStore.getState().saveFailed) {
      setShowUnsavedConfirm(true);
      return;
    }
    setShowMoveConfirm(true);
  };

  const handleMoveConfirm = async () => {
    setIsMoving(true);
    setMoveError(null);
    try {
      await closeDataFile();
      navigate("/", { state: { selectFile: true }, replace: true });
    } catch (err) {
      recordError(err, "vault-close");
      setMoveError(mapError(err));
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <SettingsSection>
      <SettingsRow label="파일 이름 변경">
        <Button
          variant="primary"
          onClick={handleRenameClick}
          label={<Pencil className="h-5 w-5" />}
          aria-label="파일 이름 변경"
          data-testid="settings-rename-vault"
        />
      </SettingsRow>
      <SettingsRow label="다른 파일로 이동">
        <Button
          variant="primary"
          onClick={handleMoveClick}
          label={<ArrowRightLeft className="h-5 w-5" />}
          aria-label="이동"
        />
      </SettingsRow>
      {fileMessage && (
        <p className="text-sm font-medium text-[var(--color-accent)]">{fileMessage}</p>
      )}

      <UnsavedChangesDialog
        open={showUnsavedConfirm}
        onClose={() => setShowUnsavedConfirm(false)}
        onContinue={() => {
          setShowUnsavedConfirm(false);
          setShowMoveConfirm(true);
        }}
      />

      <ConfirmDialog
        open={showMoveConfirm}
        title="다른 파일로 이동"
        message="현재 파일이 잠기고 닫힙니다. 이 기기의 자동완성 계정과 생체인증 설정이 해제되어, 다시 열 때 생체인증을 새로 등록해야 합니다."
        onClose={() => setShowMoveConfirm(false)}
        onConfirm={handleMoveConfirm}
        confirmLabel="이동"
        cancelLabel="취소"
        variant="primary"
        isLoading={isMoving}
        error={moveError}
      />

      {showRenameDialog && (
        <VaultRenameDialog
          open
          currentFileName={activeFileName}
          onClose={() => setShowRenameDialog(false)}
          onConfirm={handleRenameConfirm}
        />
      )}
    </SettingsSection>
  );
}

export default FileSection;
