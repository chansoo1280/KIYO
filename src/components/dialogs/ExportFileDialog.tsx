import { useState } from "react";
import { FormDialog } from "./FormDialog";
import PasswordStrengthMeter from "@/components/inputs/PasswordStrengthMeter";
import { Input, Checkbox } from "@/components/inputs";
import {
  EXPORT_PASSWORD_MAX_LENGTH,
  EXPORT_PASSWORD_MIN_LENGTH,
  isValidExportPassword,
} from "@/crypto/exportEncryption";

interface ExportFileDialogProps {
  open: boolean;
  defaultValue: string;
  passkeyCount?: number;
  onConfirm: (options: { fileName: string; encrypted: boolean; password: string }) => Promise<void>;
  onClose: () => void;
}

const ExportFileDialog = ({ open, defaultValue, passkeyCount = 0, onConfirm, onClose }: ExportFileDialogProps) => {
  const initialName = defaultValue.replace(/\.json$/, "");
  const [fileName, setFileName] = useState(initialName);
  const [encrypted, setEncrypted] = useState(true);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const tooShort = password.length > 0 && !isValidExportPassword(password);
  const mismatch = confirm.length > 0 && password !== confirm;
  const confirmDisabled =
    !fileName.trim() ||
    (encrypted && (!isValidExportPassword(password) || password !== confirm));

  const handleClose = () => {
    setFileName(initialName);
    setEncrypted(true);
    setPassword("");
    setConfirm("");
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!fileName.trim()) {
      throw new Error("파일 이름을 입력해주세요.");
    }
    if (encrypted && !isValidExportPassword(password)) {
      throw new Error(
        `비밀번호는 ${EXPORT_PASSWORD_MIN_LENGTH}~${EXPORT_PASSWORD_MAX_LENGTH}자로 입력해 주세요.`,
      );
    }
    if (encrypted && password !== confirm) {
      throw new Error("비밀번호가 일치하지 않습니다.");
    }
    await onConfirm({
      fileName: `${fileName.trim()}.json`,
      encrypted,
      password: encrypted ? password : "",
    });
    handleClose();
  };

  return (
    <FormDialog
      open={open}
      title="백업 파일 저장"
      description="백업 JSON 파일의 이름을 입력하세요."
      onClose={handleClose}
      onSubmit={handleSubmit}
      submitLabel="저장"
      disabled={confirmDisabled}
    >
      <label htmlFor="export-name-input" className="mt-5 block text-sm font-medium text-[var(--color-text)]">
        파일 이름
      </label>
      <div className="mt-2 flex items-center gap-2">
        <Input
          id="export-name-input"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
          className="flex-1"
        />
        <span className="text-sm text-[var(--color-text)]">.json</span>
      </div>

      <label className="mt-5 flex items-center gap-3 text-sm font-medium text-[var(--color-text)]" htmlFor="export-encrypt-checkbox">
        <Checkbox
          label="파일 암호화 사용"
          id="export-encrypt-checkbox"
          checked={encrypted}
          onChange={(e) => setEncrypted(e.target.checked)}
        />
      </label>

      {!encrypted && passkeyCount > 0 && <p role="status" className="mt-3 text-sm">패스키 {passkeyCount}개는 암호화하지 않은 파일에 들어가지 않아요.</p>}
      {encrypted && (
        <div className="mt-4">
          <label htmlFor="export-password-input" className="block text-sm font-medium text-[var(--color-text)]">
            내보내기 비밀번호
          </label>
          <Input
            id="export-password-input"
            type="password"
            maxLength={EXPORT_PASSWORD_MAX_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`${EXPORT_PASSWORD_MIN_LENGTH}~${EXPORT_PASSWORD_MAX_LENGTH}자 비밀번호`}
            className="mt-2"
            data-testid="export-password"
          />
          <PasswordStrengthMeter password={password} className="mt-2" />
          {tooShort && (
            <p className="mt-2 text-xs text-[var(--color-error)]" data-testid="export-password-length">
              {EXPORT_PASSWORD_MIN_LENGTH}자 이상 입력해 주세요.
            </p>
          )}

          <label htmlFor="export-password-confirm" className="mt-4 block text-sm font-medium text-[var(--color-text)]">
            비밀번호 확인
          </label>
          <Input
            id="export-password-confirm"
            type="password"
            maxLength={EXPORT_PASSWORD_MAX_LENGTH}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="한 번 더 입력"
            className="mt-2"
            data-testid="export-password-confirm"
          />
          {mismatch && (
            <p className="mt-2 text-xs text-[var(--color-error)]" data-testid="export-password-mismatch">
              비밀번호가 일치하지 않습니다.
            </p>
          )}
          <p className="mt-3 text-xs text-[var(--color-text-muted)]">
            파일이 기기 밖으로 나가도 안전하도록 PIN보다 긴 비밀번호를 써요. 가져올 때 이 비밀번호가 그 볼트의 PIN이 돼요.
          </p>
        </div>
      )}
    </FormDialog>
  );
};

export default ExportFileDialog;
