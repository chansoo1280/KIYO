import { useRef, useState } from "react";
import { FormDialog } from "./FormDialog";
import { MIN_PIN_LENGTH } from "@/crypto/pinStrength";
import { Input } from "@/components/inputs";
import { isEncryptedKiyoBackupData } from "@/crypto/backupEncryption";
import { isEncryptedKiyoVaultData } from "@/crypto/encryption";
import { isKiyoFile } from "@/database/fileStorage";

/**
 * 고른 파일의 형식. 실제 복원(openImportedDataFile)과 같은 판정 함수를 쓴다.
 * - autoBackup: 자동백업 파일(`protection: "pin+backup-password"`). PIN + 자동백업 비밀번호
 * - encrypted: 일반 암호화 볼트. PIN
 * - plain: 평문 볼트. 입력 없음
 */
type PickedFileKind = "autoBackup" | "encrypted" | "plain";

const detectFileKind = (json: unknown): PickedFileKind | null => {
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
  onConfirm: (options: { file: File; pin: string; backupPassword?: string }) => Promise<void>;
  onClose: () => void;
}

const FileOpenDialog = ({
  open,
  title = "파일 열기",
  onConfirm,
  onClose,
}: FileOpenDialogProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [pin, setPin] = useState("");
  const [encrypted, setEncrypted] = useState(false);
  // 자동백업 파일은 PIN과 자동백업 비밀번호가 모두 필요하다.
  const [isAutoBackupFile, setIsAutoBackupFile] = useState(false);
  const [backupPassword, setBackupPassword] = useState("");
  const [passwordSetAt, setPasswordSetAt] = useState<number | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const confirmDisabled =
    !file ||
    !!fileError ||
    (encrypted && pin.length < MIN_PIN_LENGTH) ||
    (isAutoBackupFile && !backupPassword);

  const handleClose = () => {
    setFile(null);
    setPin("");
    setEncrypted(false);
    setIsAutoBackupFile(false);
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
      throw new Error("파일을 선택해주세요.");
    }

    if (encrypted && pin.length < MIN_PIN_LENGTH) {
      throw new Error(`PIN은 ${MIN_PIN_LENGTH}자 이상 입력해주세요.`);
    }

    await onConfirm({
      file,
      pin,
      backupPassword: isAutoBackupFile ? backupPassword : undefined,
    });

    handleClose();
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];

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

    setEncrypted(kind === "autoBackup" || kind === "encrypted");
    setIsAutoBackupFile(kind === "autoBackup");
    if (kind === "autoBackup" && isEncryptedKiyoBackupData(json) && typeof json.passwordSetAt === "number") {
      setPasswordSetAt(json.passwordSetAt);
    }
    if (!kind) {
      setFileError("지원하지 않는 형식이에요. KIYO 볼트 파일이나 백업 파일을 골라 주세요.");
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
      {/* 파일 선택 */}
      <input
        ref={inputRef}
        type="file"
        accept=".json"
        hidden
        onChange={handleFileSelect}
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="mt-5 w-full rounded-2xl bg-[var(--color-code-bg)] px-4 py-3 text-sm font-semibold text-[var(--color-text)] hover:bg-[var(--color-border)]"
      >
        파일 선택
      </button>

      {file && (
        <div className="mt-5 rounded-2xl bg-[var(--color-code-bg)] p-4 text-sm text-[var(--color-text)]">
          <div>
            <span className="font-semibold">파일명:</span> {file.name}
          </div>

          <div className="mt-2">
            <span className="font-semibold">위치:</span> 내보낸 파일
          </div>

          {!fileError && (
            <div className="mt-2">
              <span className="font-semibold">암호화:</span>{" "}
              {isAutoBackupFile ? "자동백업 (PIN + 자동백업 비밀번호)" : encrypted ? "사용" : "사용 안 함"}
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

      {encrypted && (
        <div className="mt-5">
          <label className="text-sm font-medium text-[var(--color-text)]">PIN 번호</label>

          <Input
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
              <label className="mt-4 block text-sm font-medium text-[var(--color-text)]">
                자동백업 비밀번호
              </label>
              <Input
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
                  {formatPasswordSetAt(passwordSetAt)}에 설정한 자동백업 비밀번호로 만든 파일이에요.
                </p>
              )}
            </>
          )}
          {/* PIN 강도 표시는 의도적으로 생략 — 이 다이얼로그는 기존 PIN 인증용이며
              강도 평가는 신규/변경 PIN 입력에서만 의미 있음 (CreateVaultPage, PinChangeDialog). */}
        </div>
      )}
    </FormDialog>
  );
};

export default FileOpenDialog;