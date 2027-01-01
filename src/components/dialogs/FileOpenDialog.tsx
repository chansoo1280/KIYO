import { useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { KiyoFile } from "@/plugins/kiyofile";
import { FormDialog } from "./FormDialog";
import { MIN_PIN_LENGTH } from "@/crypto/pinStrength";
import { Input } from "@/components/inputs";
import { isEncryptedKiyoBackupData } from "@/crypto/backupEncryption";
import {
  EXPORT_PASSWORD_MAX_LENGTH,
  EXPORT_PASSWORD_MIN_LENGTH,
  isEncryptedKiyoExportData,
} from "@/crypto/exportEncryption";
import { isEncryptedKiyoVaultData } from "@/crypto/encryption";
import { isKiyoFile } from "@/persistence/vaultEnvelope";

type PickedFileKind = "export" | "autoBackup" | "encrypted" | "plain";

const detectFileKind = (json: unknown): PickedFileKind | null => {
  if (isEncryptedKiyoExportData(json)) return "export";
  if (isEncryptedKiyoBackupData(json)) return "autoBackup";
  if (isEncryptedKiyoVaultData(json)) return "encrypted";
  if (isKiyoFile(json)) return "plain";
  return null;
};

const formatPasswordSetAt = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

interface FileOpenDialogProps {
  open: boolean;
  title?: string;
  showPasskeyNotice?: boolean;
  onConfirm: (options: { file: File; pin: string; backupPassword?: string }) => Promise<void>;
  onClose: () => void;
}

const FileOpenDialog = ({
  open,
  title = "파일 열기",
  showPasskeyNotice = false,
  onConfirm,
  onClose,
}: FileOpenDialogProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [pin, setPin] = useState("");
  const [encrypted, setEncrypted] = useState(false);
  const [isAutoBackupFile, setIsAutoBackupFile] = useState(false);
  const [isExportFile, setIsExportFile] = useState(false);
  const [backupPassword, setBackupPassword] = useState("");
  const [passwordSetAt, setPasswordSetAt] = useState<number | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const minSecretLength = isExportFile ? EXPORT_PASSWORD_MIN_LENGTH : MIN_PIN_LENGTH;
  const confirmDisabled =
    !file ||
    !!fileError ||
    (encrypted && pin.length < minSecretLength) ||
    (isAutoBackupFile && !backupPassword);

  const handleClose = () => {
    setFile(null);
    setPin("");
    setEncrypted(false);
    setIsAutoBackupFile(false);
    setIsExportFile(false);
    setBackupPassword("");
    setPasswordSetAt(null);
    setFileError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) {
      throw new Error("파일을 선택해 주십시오.");
    }

    if (encrypted && pin.length < minSecretLength) {
      throw new Error(
        isExportFile
          ? `비밀번호는 ${EXPORT_PASSWORD_MIN_LENGTH}자 이상 입력해 주십시오.`
          : `PIN은 ${MIN_PIN_LENGTH}자 이상 입력해 주십시오.`,
      );
    }

    try {
      await onConfirm({
        file,
        pin,
        backupPassword: isAutoBackupFile ? backupPassword : undefined,
      });
    } catch (error) {
      // Never retain rejected secret input; users can retry without selecting or trimming it.
      setPin("");
      setBackupPassword("");
      throw error;
    }

    handleClose();
  };

  const acceptFile = async (selected: File | undefined) => {

    if (!selected) return;

    setFile(selected);
    setPin("");
    setBackupPassword("");
    setPasswordSetAt(null);
    setFileError(null);

    let kind: PickedFileKind | null;
    let json: unknown = null;
    try {
      json = JSON.parse(await selected.text());
      kind = detectFileKind(json);
    } catch {
      kind = null;
    }

    setEncrypted(kind === "export" || kind === "autoBackup" || kind === "encrypted");
    setIsAutoBackupFile(kind === "autoBackup");
    setIsExportFile(kind === "export");
    if (kind === "autoBackup" && isEncryptedKiyoBackupData(json) && typeof json.passwordSetAt === "number") {
      setPasswordSetAt(json.passwordSetAt);
    }
    if (!kind) {
      setFileError("지원하지 않는 형식입니다. KIYO 볼트 파일이나 백업 파일을 골라 주십시오.");
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    void acceptFile(event.target.files?.[0]);
  };
  const openPicker = async () => {
    if (Capacitor.getPlatform() !== "ios") { inputRef.current?.click(); return; }
    try {
      const result = await KiyoFile.openFile({ mimeType: "application/json" });
      if (result.cancelled) return;
      if (!result.success) throw new Error("FILE_OPEN_FAILED");
      await acceptFile(new File([result.data], result.uri, { type: "application/json" }));
    } catch {
      setFileError("파일을 읽을 수 없습니다.");
    }
  };

  return (
    <FormDialog
      open={open}
      title={title}
      onClose={handleClose}
      onSubmit={handleSubmit}
      submitLabel="열기"
      disabled={confirmDisabled}
    >
      {showPasskeyNotice && <p className="mt-3 text-sm">백업한 뒤에 만든 패스키는 이 파일에 없습니다.</p>}
      <input
        ref={inputRef}
        type="file"
        accept=".json"
        hidden
        onChange={handleFileSelect}
      />

      <button
        type="button"
        onClick={() => void openPicker()}
        className="mt-3 min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-utility-bg)] px-3 py-2 text-sm font-semibold text-[var(--color-text)] hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
      >
        파일 선택
      </button>

      {file && (
        <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-code-bg)] p-3 text-sm text-[var(--color-text)]">
          <div>
            <span className="font-semibold">파일명:</span> <span className="break-all">{file.name}</span>
          </div>

          <div className="mt-2">
            <span className="font-semibold">위치:</span> 내보낸 파일
          </div>

          {!fileError && (
            <div className="mt-2">
              <span className="font-semibold">암호화:</span>{" "}
              {isExportFile
                ? "내보내기 비밀번호"
                : isAutoBackupFile
                  ? "자동백업 (PIN + 자동백업 비밀번호)"
                  : encrypted
                    ? "사용"
                    : "사용 안 함"}
            </div>
          )}
        </div>
      )}

      {fileError && (
        <p
          role="alert"
          className="mt-3 text-sm text-[var(--color-error)]"
          data-testid="restore-file-error"
        >
          {fileError}
        </p>
      )}

      {isExportFile && (
        <div className="mt-5">
          <label htmlFor="restore-export-password" className="text-sm font-medium text-[var(--color-text)]">
            내보내기 비밀번호
          </label>
          <Input
            id="restore-export-password"
            type="password"
            maxLength={EXPORT_PASSWORD_MAX_LENGTH}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="내보낼 때 정한 비밀번호"
            className="mt-2"
            data-testid="restore-export-password"
          />
          <p className="mt-2 text-xs text-[var(--color-text-muted)]" data-testid="restore-export-pin-hint">
            가져오면 이 비밀번호가 볼트 PIN이 됩니다. 설정 &gt; 보안 &gt; PIN 변경에서 짧은 PIN으로 바꿀 수 있습니다.
          </p>
        </div>
      )}

      {encrypted && !isExportFile && (
        <div className="mt-5">
          <label htmlFor="restore-pin" className="text-sm font-medium text-[var(--color-text)]">PIN 번호</label>

          <Input
                  id="restore-pin"
                  type="password"
                  inputMode="text"
                  maxLength={20}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="4~20자 PIN"
                  className="mt-2"
                />
          {isAutoBackupFile && (
            <>
              <label htmlFor="restore-auto-backup-secret" className="mt-4 block text-sm font-medium text-[var(--color-text)]">
                자동백업 비밀번호
              </label>
              <Input
                id="restore-auto-backup-secret"
                type="password"
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                placeholder="자동백업을 켤 때 정한 비밀번호"
                className="mt-2"
                data-testid="restore-backup-password"
              />
              {passwordSetAt !== null && (
                <p
                  className="mt-2 text-xs text-[var(--color-text-muted)]"
                  data-testid="restore-backup-password-hint"
                >
                  {formatPasswordSetAt(passwordSetAt)}에 설정한 자동백업 비밀번호로 만든 파일입니다.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </FormDialog>
  );
};

export default FileOpenDialog;