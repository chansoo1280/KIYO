import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRightLeft, Pencil } from "lucide-react";
import Button from "@/components/Button";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import { MoveFileConfirmDialog } from "@/components/dialogs/MoveFileConfirmDialog";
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
    <>
      <SettingsSection>
      <SettingsRow label="파일 이름 변경">
          <Button
            variant="ghost"
            className="size-[44px] !p-0 !bg-[var(--color-utility-bg)]"
            onClick={handleRenameClick}
            label={<Pencil size={18} aria-hidden="true" />}
            aria-label="파일 이름 변경"
            data-testid="settings-rename-vault"
          />
        </SettingsRow>
        <SettingsRow label="다른 파일로 이동">
          <Button
            variant="ghost"
            className="size-[44px] !p-0 !bg-[var(--color-utility-bg)]"
            onClick={handleMoveClick}
            label={<ArrowRightLeft size={18} aria-hidden="true" />}
            aria-label="이동"
          />
        </SettingsRow>
      </SettingsSection>
      {fileMessage && (
        <p role="status" className="text-sm font-medium text-[var(--color-text)]">{fileMessage}</p>
      )}

      <UnsavedChangesDialog
        open={showUnsavedConfirm}
        onClose={() => setShowUnsavedConfirm(false)}
        onContinue={() => {
          setShowUnsavedConfirm(false);
          setShowMoveConfirm(true);
        }}
      />

      <MoveFileConfirmDialog
        open={showMoveConfirm}
        onClose={() => setShowMoveConfirm(false)}
        onConfirm={handleMoveConfirm}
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
    </>
  );
}

export default FileSection;
