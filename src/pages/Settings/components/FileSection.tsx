import { useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import Button from "@/components/Button";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { VaultRenameDialog } from "./VaultRenameDialog";
import { closeDataFile, renameVault } from "@/persistence/vaultPersistence";
import { useNavigate } from "react-router-dom";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { useSessionStore } from "@/store/sessionStore";

export function FileSection() {
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [showMoveConfirm, setShowMoveConfirm] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const navigate = useNavigate();
  const activeFileName = useSessionStore((state) => state.activeFileName ?? "");

  const handleRenameClick = () => {
    setShowRenameDialog(true);
  };

  const handleRenameConfirm = async (newName: string) => {
    await renameVault(newName);
    setShowRenameDialog(false);
  };

  const handleFileChange = async () => {
    setIsMoving(true);
    try {
      await closeDataFile();
      navigate("/", { state: { selectFile: true }, replace: true });
    } finally {
      setIsMoving(false);
    }
  };

  const handleMoveConfirm = async () => {
    setShowMoveConfirm(false);
    setIsMoving(true);
    await handleFileChange();
  };

  useFileAuthGuard();

  return (
    <SettingsSection title="파일">
      <SettingsRow label="파일 이름 변경">
        <Button
          variant="primary"
          onClick={handleRenameClick}
          label="변경"
          data-testid="settings-rename-vault"
        />
      </SettingsRow>
      <SettingsRow label="다른 파일로 이동">
        <Button
          variant="primary"
          onClick={() => setShowMoveConfirm(true)}
          label={<ArrowRightLeft className="h-5 w-5" />}
          aria-label="이동"
        />
      </SettingsRow>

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
      />

      <VaultRenameDialog
        open={showRenameDialog}
        currentFileName={activeFileName}
        onClose={() => setShowRenameDialog(false)}
        onConfirm={handleRenameConfirm}
      />
    </SettingsSection>
  );
}

export default FileSection;
