import { useState } from "react";
import { FormDialog } from "@/components/dialogs/FormDialog";
import { Input } from "@/components/inputs";
import Button from "@/components/Button";

interface PinConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  submitLabel?: string;
  onClose: () => void;
  /** PIN 검증은 호출자가 한다. 틀리면 throw. */
  onConfirmPin: (pin: string) => Promise<void>;
  /** 지정하면 "생체인증" 버튼을 보여 준다. 실패 시 throw. */
  onBiometric?: () => Promise<void>;
}

/** 민감한 작업 전에 PIN(또는 생체인증)으로 한 번 더 확인한다. */
export const PinConfirmDialog = ({
  open,
  title,
  description,
  submitLabel = "확인",
  onClose,
  onConfirmPin,
  onBiometric,
}: PinConfirmDialogProps) => {
  const [pin, setPin] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [biometricError, setBiometricError] = useState<string | undefined>();

  const handleClose = () => {
    setPin("");
    setBiometricError(undefined);
    onClose();
  };

  const handleSubmit = async () => {
    if (!pin) throw new Error("PIN을 입력하세요.");
    setIsLoading(true);
    try {
      await onConfirmPin(pin);
      setPin("");
    } finally {
      setIsLoading(false);
    }
  };

  const handleBiometric = async () => {
    if (!onBiometric) return;
    setBiometricError(undefined);
    try {
      await onBiometric();
      setPin("");
    } catch {
      setBiometricError("생체인증에 실패했습니다. PIN을 입력하세요.");
    }
  };

  return (
    <FormDialog
      open={open}
      title={title}
      description={description}
      onClose={handleClose}
      onSubmit={handleSubmit}
      submitLabel={submitLabel}
      isLoading={isLoading}
      errorMessage={biometricError}
    >
      <div className="space-y-3">
        <label htmlFor="confirmPinInput" className="block text-sm font-medium text-[var(--color-text)]">
          PIN
        </label>
        <Input
          id="confirmPinInput"
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          maxLength={20}
          autoFocus
        />
        {onBiometric && (
          <Button variant="ghost" type="button" onClick={handleBiometric} label="생체인증으로 확인" />
        )}
      </div>
    </FormDialog>
  );
};

export default PinConfirmDialog;
