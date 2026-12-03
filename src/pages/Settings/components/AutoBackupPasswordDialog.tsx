import { useState } from "react";
import { FormDialog } from "@/components/dialogs/FormDialog";
import { Input } from "@/components/inputs";
import PasswordStrengthMeter from "@/components/inputs/PasswordStrengthMeter";

interface AutoBackupPasswordDialogProps {
  open: boolean;
  mode: "set" | "change";
  onClose: () => void;
  /** PIN 검증과 키 생성은 호출자가 한다. 실패 시 throw하면 다이얼로그에 표시된다. */
  onConfirm: (options: { pin: string; password: string }) => Promise<void>;
}

/**
 * 자동백업 비밀번호 설정/변경.
 * 자동백업 파일은 PIN + 이 비밀번호를 함께 써야 열 수 있다.
 */
export const AutoBackupPasswordDialog = ({
  open,
  mode,
  onClose,
  onConfirm,
}: AutoBackupPasswordDialogProps) => {
  const [pin, setPin] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleClose = () => {
    setPin("");
    setPassword("");
    setConfirm("");
    onClose();
  };

  const handleSubmit = async () => {
    if (!pin) throw new Error("현재 PIN을 입력하세요.");
    if (!password) throw new Error("자동백업 비밀번호를 입력하세요.");
    if (password !== confirm) throw new Error("자동백업 비밀번호가 일치하지 않습니다.");
    setIsLoading(true);
    try {
      await onConfirm({ pin, password });
      handleClose();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <FormDialog
      open={open}
      title={mode === "set" ? "자동백업 비밀번호 설정" : "자동백업 비밀번호 변경"}
      description="자동백업 파일은 PIN과 이 비밀번호를 함께 입력해야 열 수 있어요."
      onClose={handleClose}
      onSubmit={handleSubmit}
      submitLabel={mode === "set" ? "설정" : "변경"}
      isLoading={isLoading}
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="autoBackupPin" className="block text-sm font-medium text-[var(--color-text)]">
            현재 PIN
          </label>
          <Input
            id="autoBackupPin"
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="mt-1"
            maxLength={20}
            autoFocus
          />
        </div>
        <div>
          <label htmlFor="autoBackupPassword" className="block text-sm font-medium text-[var(--color-text)]">
            자동백업 비밀번호
          </label>
          <Input
            id="autoBackupPassword"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1"
            autoComplete="new-password"
          />
          <PasswordStrengthMeter password={password} className="mt-2" />
        </div>
        <div>
          <label htmlFor="autoBackupPasswordConfirm" className="block text-sm font-medium text-[var(--color-text)]">
            비밀번호 확인
          </label>
          <Input
            id="autoBackupPasswordConfirm"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="mt-1"
            autoComplete="new-password"
          />
        </div>
        <p className="rounded-xl bg-[var(--color-code-bg)] p-3 text-xs text-[var(--color-text)]" data-testid="backup-password-notice">
          이 비밀번호는 설정에서 다시 볼 수 있지만, 기기를 잃어버리면 볼 수 없어요.
          새 기기에서 복원하려면 꼭 필요하니 종이나 다른 곳에 따로 적어 두세요.
        </p>
      </div>
    </FormDialog>
  );
};

export default AutoBackupPasswordDialog;
