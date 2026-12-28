import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";
import { useAccountStore } from "@/store/accountStore";
import { useState, useCallback, useEffect } from "react";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useNavigate } from "react-router-dom";
import { ModalOverlay } from "@/components/dialogs/ModalOverlay";
import Button from "@/components/Button";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import { Switch } from "@/components/Switch";
import { Download, Upload, Eye, Pencil, RotateCw, FolderOpen } from "lucide-react";
import { isKiyoFile } from "@/persistence/vaultEnvelope";
import { backupDataFile, openImportedDataFile, saveStoresToFile } from "@/persistence/vaultPersistence";
import { checkBackupFolder, pickBackupFolder, releaseBackupFolder } from "@/files/externalFile";
import ExportFileDialog from "@/components/dialogs/ExportFileDialog";
import FileOpenDialog from "@/components/dialogs/FileOpenDialog";
import { isNativeFileStorageAvailable } from "@/files/externalFile";
import { FileExportErrorCode, getFileExportErrorCode } from "@/files/externalFile.error";
import { fileTable } from "@/database/fileTable";
import { verifyPin } from "@/crypto/encryption";
import { KiyoSecureKey } from "@/plugins/kiyosecurekey";
import {
  clearBackupSecrets,
  getBackupPassword,
  setBackupPassword,
} from "@/persistence/backupSecrets";
import {
  checkAutoBackupPassword,
  disableAutoBackup,
  verifyAutoBackupFolder,
} from "@/persistence/autoBackup";
import {
  AUTO_BACKUP_STATUS_TEXT,
  useAutoBackupStatusStore,
} from "@/store/autoBackupStatusStore";
import AutoBackupPasswordDialog from "./AutoBackupPasswordDialog";
import PinConfirmDialog from "./PinConfirmDialog";
import { devLog } from "@/utils/devLog";

const FIRST_BACKUP_MISSING_MESSAGE =
  "자동 백업 위치는 설정했지만 첫 백업은 아직 하지 못했어요.";

async function assertActivePin(pin: string): Promise<string> {
  const activeFileName = useSessionStore.getState().activeFileName;
  if (!activeFileName) throw new Error("활성 데이터 파일이 없습니다.");
  const { fileData } = await fileTable.getFileInfo(activeFileName);
  if (!fileData || !(await verifyPin(fileData, pin))) {
    throw new Error("PIN이 올바르지 않습니다.");
  }
  return activeFileName;
}

export function DataSection() {
  const passkeyStatus = usePasskeyStatus();
  const passkeyCount = useAccountStore(s => s.accounts.reduce((n, a) => n + (a.passkeys?.length ?? 0), 0));
  const [dataMessage, setDataMessage] = useState("");
  const [showBackupDialog, setShowBackupDialog] = useState(false);
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);
  const [showAutoBackupFolderDialog, setShowAutoBackupFolderDialog] = useState(false);
  const { activeFileName: fileName, cryptoKey } = useSessionStore();
  const { autoBackupEnabled, autoBackupUri, setAutoBackupEnabled, setAutoBackupUri } = useSettingsStore();
  const navigate = useNavigate();
  const [passwordDialogMode, setPasswordDialogMode] = useState<"set" | "change" | null>(null);
  const [showRevealDialog, setShowRevealDialog] = useState(false);
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const [hasBiometricKey, setHasBiometricKey] = useState(false);
  const backupStatus = useAutoBackupStatusStore((state) => state.status);

  useEffect(() => {
    if (!autoBackupEnabled) return;
    void verifyAutoBackupFolder().then(() => checkAutoBackupPassword());
  }, [autoBackupEnabled]);

  useEffect(() => {
    KiyoSecureKey.hasKey()
      .then((r) => setHasBiometricKey(r.exists))
      .catch(() => setHasBiometricKey(false));
  }, []);

  useEffect(() => {
    if (!revealedPassword) return;
    const timer = setTimeout(() => setRevealedPassword(null), 30_000);
    return () => clearTimeout(timer);
  }, [revealedPassword]);

  const nativeAvailable = isNativeFileStorageAvailable();
  
  const isEncryptedVault = !!cryptoKey;

  const handleBackup = useCallback(async ({
    fileName: backupFileName,
    encrypted,
    password,
  }: {
    fileName: string;
    encrypted: boolean;
    password: string;
  }): Promise<"saved" | "cancelled"> => {
    const currentActiveFileName = useSessionStore.getState().activeFileName;
    if (!currentActiveFileName) {
      throw new Error("활성 데이터 파일이 없습니다.");
    }
    const exists = currentActiveFileName === backupFileName;
    if (exists) {
      const overwrite = window.confirm(
        `${backupFileName} 파일이 이미 존재합니다. 덮어쓰시겠습니까?`,
      );

      if (!overwrite) {
        return "cancelled";
      }
    }
    if (encrypted && !password) {
      throw new Error("비밀번호를 입력하세요");
    }
    try {
      await backupDataFile(backupFileName, encrypted ? password : undefined);
    } catch (error) {
      if (getFileExportErrorCode(error) === FileExportErrorCode.USER_CANCELLED) return "cancelled";
      throw error;
    }
    return "saved";
  }, []);

  const handleRestore = useCallback(async ({
    file,
    pin,
    backupPassword,
  }: {
    file: File;
    pin: string;
    backupPassword?: string;
  }) => {
    const data = await openImportedDataFile(await file.text(), pin, file.name, backupPassword);
    if (!data) {
      throw new Error("PIN 번호가 올바르지 않습니다.");
    }

    if (!isKiyoFile(data)) {
      throw new Error("지원하지 않는 파일 형식입니다.");
    }
    try {
      navigate("/accounts", { replace: true });
    } catch (cause) {
      throw new Error(cause instanceof Error ? cause.message : "파일을 복원하지 못했습니다.", { cause });
    }
  }, [navigate]);

  const handleBackupClick = () => {
    setDataMessage("");
    setShowBackupDialog(true);
  };

  const handleRestoreClick = () => {
    setDataMessage("");
    setShowRestoreDialog(true);
  };

  const handleAutoBackupToggle = async (enabled: boolean) => {
    if (enabled) {
      setDataMessage("");
      setPasswordDialogMode("set");
    } else {
      await disableAutoBackup("user");
      setRevealedPassword(null);
    }
  };

  const continueAutoBackupSetup = async () => {
    const uri = useSettingsStore.getState().autoBackupUri;
    const folder = uri ? await checkBackupFolder(uri) : null;
    if (folder !== "ok") {
      if (uri) {
        await setAutoBackupUri(null);
        await releaseBackupFolder(uri);
      }
      setShowAutoBackupFolderDialog(true);
    } else {
      await setAutoBackupEnabled(true);
      try {
        const { activeFileName, cryptoKey, salt } = useSessionStore.getState();
        if (activeFileName && cryptoKey && salt) {
          await saveStoresToFile();
        }
      } catch (e) {
        devLog.warn("Initial auto-backup failed:", e);
      }
    }
  };

  const handlePickFolderConfirm = async () => {
    const previousUri = useSettingsStore.getState().autoBackupUri;
    const result = await pickBackupFolder();
    if (result.success && result.uri) {
      if (previousUri && previousUri !== result.uri) {
        await releaseBackupFolder(previousUri);
      }
      await setAutoBackupUri(result.uri);
      await setAutoBackupEnabled(true);
      setDataMessage("자동 백업 위치가 설정되었습니다.");
      try {
        const { activeFileName, cryptoKey, salt } = useSessionStore.getState();
        if (activeFileName && cryptoKey && salt) {
          useAutoBackupStatusStore.getState().setStatus("idle");
          await saveStoresToFile();
          setDataMessage(
            useAutoBackupStatusStore.getState().status === "ok"
              ? "자동 백업 위치가 설정되고 첫 백업이 완료되었습니다."
              : FIRST_BACKUP_MISSING_MESSAGE,
          );
        }
      } catch (e) {
        setDataMessage(FIRST_BACKUP_MISSING_MESSAGE);
        devLog.warn("Initial auto-backup failed:", e);
      }
    } else {
      await setAutoBackupEnabled(false);
      await clearBackupSecrets();
      if (result.errorCode === "PERSIST_FAILED") {
        setDataMessage("이 폴더에는 계속 쓸 수 있는 권한을 받지 못했어요. 다른 폴더를 골라 주세요.");
      }
    }
    setShowAutoBackupFolderDialog(false);
  };

  const handleFolderDialogCancel = async () => {
    setShowAutoBackupFolderDialog(false);
    if (!useSettingsStore.getState().autoBackupEnabled) {
      await clearBackupSecrets();
    }
  };

  const handlePasswordConfirm = async ({ pin, password }: { pin: string; password: string }) => {
    const activeFileName = await assertActivePin(pin);
    await setBackupPassword(activeFileName, pin, password);
    useAutoBackupStatusStore.getState().setStatus("idle");
    setRevealedPassword(null);
    if (passwordDialogMode === "set") {
      setPasswordDialogMode(null);
      await continueAutoBackupSetup();
    } else {
      setPasswordDialogMode(null);
      await saveStoresToFile().catch(() => {});
      setDataMessage("자동백업 비밀번호를 바꿨습니다. 다른 볼트는 다음에 PIN으로 열 때 새 비밀번호가 적용됩니다.");
    }
  };

  const revealPassword = async () => {
    const password = await getBackupPassword();
    if (!password) throw new Error("저장된 자동백업 비밀번호가 없습니다.");
    setRevealedPassword(password);
    setShowRevealDialog(false);
  };

  const handleRevealWithPin = async (pin: string) => {
    await assertActivePin(pin);
    await revealPassword();
  };

  const handleRevealWithBiometric = async () => {
    await KiyoSecureKey.unlockKeyWithBiometric();
    await revealPassword();
  };

  const handleBackupConfirm = async (options: { fileName: string; encrypted: boolean; password: string }) => {
    const outcome = await handleBackup(options);
    if (outcome === "saved") setDataMessage("백업 파일을 저장했습니다.");
    setShowBackupDialog(false);
  };

  const handleRestoreConfirm = async (options: { file: File; pin: string; backupPassword?: string }) => {
    await handleRestore(options);
    setDataMessage(`${options.file.name} 파일을 복원했습니다.`);
    setShowRestoreDialog(false);
  };

  const getAutoBackupStatus = () => {
    if (!nativeAvailable) {
      return "자동 백업: 지원 안 함 (웹)";
    } else if (!isEncryptedVault) {
      return "자동 백업: 암호화된 볼트에서만 가능";
    } else if (autoBackupEnabled && autoBackupUri) {
      const displayUri = autoBackupUri.length > 50
        ? autoBackupUri.substring(0, 30) + "..." + autoBackupUri.substring(autoBackupUri.length - 15)
        : autoBackupUri;
      return `자동 백업: 켜짐 (${displayUri})`;
    } else if (autoBackupEnabled && !autoBackupUri) {
      return "자동 백업: 위치 미설정";
    } else {
      return "자동 백업: 꺼짐";
    }
  };

  return (
    <>
      <SettingsSection>
        <SettingsRow label="백업">
          <Button variant="ghost" onClick={handleBackupClick} label={<Download size={18} aria-hidden="true" />} aria-label="저장" className="size-[44px] !p-0 !bg-[var(--color-utility-bg)]" />
        </SettingsRow>
        <SettingsRow label="복원">
          <Button variant="ghost" onClick={handleRestoreClick} label={<><Upload size={18} aria-hidden="true" />불러오기</>} className="min-h-[44px] !bg-[var(--color-utility-bg)]" />
        </SettingsRow>
        <SettingsRow label={
          <>
            <span title={autoBackupUri ?? undefined} className="break-words">{getAutoBackupStatus()}</span>
            {nativeAvailable && !isEncryptedVault && (
              <p className="mt-1 text-xs text-[var(--color-text-muted)]" data-testid="auto-backup-pin-hint">
                PIN 없이 만든 파일은 자동 백업을 켤 수 없어요. 설정의 잠금·인증에서 PIN을 정하면 켤 수 있습니다.
              </p>
            )}
          </>
        }>
          <Switch
            label="자동 백업"
            checked={autoBackupEnabled}
            disabled={!nativeAvailable || !isEncryptedVault}
            onChange={handleAutoBackupToggle}
          />
        </SettingsRow>
        {autoBackupEnabled && isEncryptedVault && nativeAvailable && (
          <>
            <SettingsRow label="자동백업 비밀번호">
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setShowRevealDialog(true)} label={<Eye size={18} aria-hidden="true" />} aria-label="보기" className="size-[44px] !p-0 !bg-[var(--color-utility-bg)]" />
                <Button variant="ghost" onClick={() => setPasswordDialogMode("change")} label={<Pencil size={18} aria-hidden="true" />} aria-label="변경" className="size-[44px] !p-0 !bg-[var(--color-utility-bg)]" />
              </div>
            </SettingsRow>
            {backupStatus !== "idle" && backupStatus !== "ok" && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 text-sm text-[var(--color-error)]"
                data-testid="auto-backup-status-warning"
                role="status"
              >
                <span className="min-w-0 break-words">{AUTO_BACKUP_STATUS_TEXT[backupStatus]}</span>
                {backupStatus === "passwordMissing" && (
                  <Button variant="primary" onClick={() => setPasswordDialogMode("set")} label={<><RotateCw size={16} aria-hidden="true" />다시 설정</>} className="min-h-[44px]" />
                )}
              </div>
            )}
            {revealedPassword && (
              <div
                className="bg-[var(--color-code-bg)] px-3 py-3 text-sm"
                data-testid="revealed-backup-password"
              >
                <p className="break-all font-mono text-[var(--color-text-h)]">{revealedPassword}</p>
                <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                  기기를 잃어버리면 이 비밀번호를 다시 볼 수 없어요. 따로 적어 두세요. (30초 뒤 숨김)
                </p>
              </div>
            )}
          </>
        )}
      </SettingsSection>
      {dataMessage && (
        <p role="status" className="text-sm font-medium text-[var(--color-text)]">
          {dataMessage}
        </p>
      )}

      <ExportFileDialog
        passkeyCount={passkeyCount}
        open={showBackupDialog}
        defaultValue={`${(fileName ?? "kiyo").replace(/\.json$/, "")}-backup.json`}
        onClose={() => setShowBackupDialog(false)}
        onConfirm={handleBackupConfirm}
      />
      <FileOpenDialog
        showPasskeyNotice={!!passkeyStatus?.supported}
        open={showRestoreDialog}
        onClose={() => setShowRestoreDialog(false)}
        onConfirm={handleRestoreConfirm}
      />
      <AutoBackupPasswordDialog
        open={passwordDialogMode !== null}
        mode={passwordDialogMode ?? "set"}
        onClose={() => setPasswordDialogMode(null)}
        onConfirm={handlePasswordConfirm}
      />
      <PinConfirmDialog
        open={showRevealDialog}
        title="자동백업 비밀번호 보기"
        description="PIN이나 생체인증으로 한 번 더 확인합니다."
        submitLabel="보기"
        onClose={() => setShowRevealDialog(false)}
        onConfirmPin={handleRevealWithPin}
        onBiometric={hasBiometricKey ? handleRevealWithBiometric : undefined}
      />
      {showAutoBackupFolderDialog && (
        <ModalOverlay
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay)] p-4"
          labelledBy="auto-backup-folder-title"
          onClose={() => void handleFolderDialogCancel()}
          closeOnBackdrop={false}
        >
          <div className="bg-[var(--color-bg)] rounded-xl p-5 w-full max-w-sm max-h-[calc(100dvh-32px)] overflow-y-auto">
            <h3 id="auto-backup-folder-title" className="text-lg font-semibold mb-2">자동 백업 폴더 선택</h3>
            <p className="text-sm text-[var(--color-text-muted)] mb-4">
              자동 백업이 저장될 폴더를 선택하세요. 한 번 선택하면 이후 자동으로 백업됩니다.
            </p>
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" onClick={handleFolderDialogCancel} label="취소" className="min-h-[44px]" />
              <Button variant="primary" onClick={handlePickFolderConfirm} label={<><FolderOpen size={16} aria-hidden="true" />폴더 선택</>} className="min-h-[44px]" />
            </div>
          </div>
        </ModalOverlay>
      )}
    </>
  );
}