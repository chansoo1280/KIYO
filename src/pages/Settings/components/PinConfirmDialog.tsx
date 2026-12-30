import { useState } from "react";
import { FormDialog } from "@/components/dialogs/FormDialog";
import { Input } from "@/components/inputs";
import Button from "@/components/Button";
import { Fingerprint } from "lucide-react";

interface PinConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  submitLabel?: string;
  onClose: () => void;
  onConfirmPin: (pin: string) => Promise<void>;
  onBiometric?: () => Promise<void>;
}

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
    if (!pin) throw new Error("PIN을 입력하십시오.");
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
      setBiometricError("생체인증에 실패했습니다. PIN을 입력하십시오.");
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
      <div className="mt-4 space-y-3">
        <label htmlFor="confirmPinInput" className="block text-sm font-medium text-[var(--color-text)]">
          PIN
        </label>
        <Input
          id="confirmPinInput"
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          maxLength={20}
          className="min-h-[44px]"
          autoFocus
        />
        {onBiometric && (
          <Button variant="ghost" type="button" onClick={handleBiometric} label={<><Fingerprint size={18} aria-hidden="true" />생체인증으로 확인</>} className="min-h-[44px] w-full !bg-[var(--color-utility-bg)]" />
        )}
      </div>
    </FormDialog>
  );
};

export default PinConfirmDialog;
