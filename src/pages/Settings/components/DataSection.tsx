import { useState, useCallback, useEffect } from "react";
import { useSessionStore } from "@/store/sessionStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useNavigate } from "react-router-dom";
import Button from "@/components/Button";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";
import { isKiyoFile } from "@/database/fileStorage";
import { backupDataFile, openImportedDataFile, saveStoresToFile } from "@/persistence/vaultPersistence";
import { checkBackupFolder, pickBackupFolder, releaseBackupFolder } from "@/database/fileExport";
import FileCreateDialog from "@/components/dialogs/FileCreateDialog";
import FileOpenDialog from "@/components/dialogs/FileOpenDialog";
import { isNativeFileStorageAvailable } from "@/database/fileExport";
import { fileTable } from "@/database/fileTable";
import { verifyPin } from "@/crypto/encryption";
import { SecureKey } from "@/plugins/kiyosecurekey";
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

/** 현재 볼트의 PIN이 맞는지 확인한다. 틀리면 throw. */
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

  // 설정에 들어올 때 폴더 권한과 비밀번호가 아직 있는지 확인한다(스펙 미결 이슈 5, 8).
  useEffect(() => {
    if (!autoBackupEnabled) return;
    void verifyAutoBackupFolder().then(() => checkAutoBackupPassword());
  }, [autoBackupEnabled]);

  useEffect(() => {
    SecureKey.hasKey()
      .then((r) => setHasBiometricKey(r.exists))
      .catch(() => setHasBiometricKey(false));
  }, []);

  // 화면을 벗어나면 보여 준 비밀번호를 지운다.
  useEffect(() => {
    if (!revealedPassword) return;
    const timer = setTimeout(() => setRevealedPassword(null), 30_000);
    return () => clearTimeout(timer);
  }, [revealedPassword]);

  const nativeAvailable = isNativeFileStorageAvailable();
  
  // 자동 백업은 암호화된 볼트에서만 가능 (cryptoKey가 있을 때만)
  const isEncryptedVault = !!cryptoKey;

  const handleBackup = useCallback(async ({
    fileName: backupFileName,
    encrypted,
    pin,
  }: {
    fileName: string;
    encrypted: boolean;
    pin: string;
  }) => {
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
        return;
      }
    }
    if (encrypted && !pin) {
      throw new Error("핀번호를 입력하세요");
    }
    await backupDataFile(backupFileName, pin);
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
      // 켜기 전에 자동백업 비밀번호부터 정한다. 이후 폴더 선택/첫 백업으로 이어진다.
      setDataMessage("");
      setPasswordDialogMode("set");
    } else {
      // 해제 시 URI와 비밀번호, 볼트별 백업 키도 함께 지우고 폴더 권한을 반납한다.
      await disableAutoBackup("user");
      setRevealedPassword(null);
    }
  };

  const continueAutoBackupSetup = async () => {
    // URI가 남아 있어도 그 폴더에 쓸 수 있는지부터 확인한다(스펙 미결 이슈 5).
    const uri = useSettingsStore.getState().autoBackupUri;
    const folder = uri ? await checkBackupFolder(uri) : null;
    if (folder !== "ok") {
      if (uri) {
        await setAutoBackupUri(null);
        await releaseBackupFolder(uri);
      }
      // 폴더 선택 다이얼로그 표시
      setShowAutoBackupFolderDialog(true);
    } else {
      await setAutoBackupEnabled(true);
      // 이미 URI가 있는 상태에서 재활성화 시에도 첫 백업 수행
      try {
        const { activeFileName, cryptoKey, salt } = useSessionStore.getState();
        if (activeFileName && cryptoKey && salt) {
          await saveStoresToFile();
        }
      } catch (e) {
        console.warn("Initial auto-backup failed:", e);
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
      // 즉시 첫 백업 수행 (PR 1: persistVaultSnapshot → saveStoresToFile로 대체)
      try {
        const { activeFileName, cryptoKey, salt } = useSessionStore.getState();
        if (activeFileName && cryptoKey && salt) {
          await saveStoresToFile();
          setDataMessage("자동 백업 위치가 설정되고 첫 백업이 완료되었습니다.");
        }
      } catch (e) {
        console.warn("Initial auto-backup failed:", e);
      }
    } else {
      // 사용자 취소(또는 영구 권한을 못 받음) 시 토글도 false로, 방금 만든 비밀번호/키도 지운다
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
      // 새 비밀번호로 백업 파일을 다시 쓴다.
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
    await SecureKey.unlockKeyWithBiometric();
    await revealPassword();
  };

  const handleBackupConfirm = async (options: { fileName: string; encrypted: boolean; pin: string }) => {
    await handleBackup(options);
    setDataMessage("백업 파일을 저장했습니다.");
    setShowBackupDialog(false);
  };

  const handleRestoreConfirm = async (options: { file: File; pin: string; backupPassword?: string }) => {
    await handleRestore(options);
    setDataMessage(`${options.file.name} 파일을 복원했습니다.`);
    setShowRestoreDialog(false);
  };

  // 자동 백업 상태 텍스트
  const getAutoBackupStatus = () => {
    if (!nativeAvailable) {
      return "자동 백업: 지원 안 함 (웹)";
    } else if (!isEncryptedVault) {
      return "자동 백업: 암호화된 볼트에서만 가능";
    } else if (autoBackupEnabled && autoBackupUri) {
      // URI 표시 (너무 길면 앞뒤만)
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
      <SettingsSection title="Data">
        <SettingsRow label="백업">
          <Button variant="primary" onClick={handleBackupClick} label="저장" className="min-w-[60px]" />
        </SettingsRow>
        <SettingsRow label="복원">
          <Button variant="ghost" onClick={handleRestoreClick} label="불러오기" />
        </SettingsRow>
        {/* 자동 백업 상태: 경로가 길면 줄넘김 (SettingsRow 건드리지 않고 이 행만 예외 처리) */}
        <div className="flex items-center justify-between gap-3 min-w-0 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-4 text-sm text-[var(--color-text)]">
          <div className="break-words min-w-0 max-w-full">{getAutoBackupStatus()}</div>
          <div className="flex-shrink-0">
            <Button
              variant="ghost"
              onClick={() => handleAutoBackupToggle(!autoBackupEnabled)}
              disabled={!nativeAvailable || !isEncryptedVault}
              label={autoBackupEnabled ? "해제" : "켜기"}
            />
          </div>
        </div>
        {autoBackupEnabled && isEncryptedVault && nativeAvailable && (
          <>
            <SettingsRow label="자동백업 비밀번호">
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  onClick={() => setShowRevealDialog(true)}
                  label="보기"
                />
                <Button
                  variant="ghost"
                  onClick={() => setPasswordDialogMode("change")}
                  label="변경"
                />
              </div>
            </SettingsRow>
            {backupStatus !== "idle" && backupStatus !== "ok" && (
              <div
                className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] px-4 py-4 text-sm text-[var(--color-error)]"
                data-testid="auto-backup-status-warning"
                role="status"
              >
                <span className="min-w-0 break-words">{AUTO_BACKUP_STATUS_TEXT[backupStatus]}</span>
                {backupStatus === "passwordMissing" && (
                  <Button
                    variant="primary"
                    onClick={() => setPasswordDialogMode("set")}
                    label="다시 설정"
                  />
                )}
              </div>
            )}
            {revealedPassword && (
              <div
                className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-code-bg)] px-4 py-3 text-sm"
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
        <p className="text-sm font-medium text-[var(--color-accent)]">
          {dataMessage}
        </p>
      )}

      <FileCreateDialog
        open={showBackupDialog}
        title="백업 파일 저장"
        description="백업 JSON 파일의 이름을 입력하세요."
        defaultValue={`${(fileName ?? "kiyo").replace(/\.json$/, "")}-backup.json`}
        confirmLabel="저장"
        onClose={() => setShowBackupDialog(false)}
        onConfirm={handleBackupConfirm}
      />
      <FileOpenDialog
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-[var(--color-bg)] rounded-2xl p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-semibold mb-2">자동 백업 폴더 선택</h3>
            <p className="text-sm text-[var(--color-text-muted)] mb-4">
              자동 백업이 저장될 폴더를 선택하세요. 한 번 선택하면 이후 자동으로 백업됩니다.
            </p>
            <div className="flex gap-3 justify-end">
              <Button variant="ghost" onClick={handleFolderDialogCancel} label="취소" />
              <Button variant="primary" onClick={handlePickFolderConfirm} label="폴더 선택" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}