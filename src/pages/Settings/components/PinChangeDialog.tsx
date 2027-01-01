import { useState } from "react";
import { FormDialog } from "@/components/dialogs/FormDialog";
import { fileTable } from "@/database/fileTable";
import { verifyPin } from "@/crypto/encryption";
import PinStrengthMeter from "@/components/inputs/PinStrengthMeter";
import { Input } from "@/components/inputs";

interface PinChangeDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (newPin: string) => Promise<void>;
  isEncrypted?: boolean;
  fileName: string;
}

export const PinChangeDialog = ({
  open,
  onClose,
  onConfirm,
  isEncrypted = true,
  fileName,
}: PinChangeDialogProps) => {
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const handleClose = () => {
    setCurrentPin("");
    setNewPin("");
    setConfirmPin("");
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (isEncrypted && !currentPin) {
      throw new Error("현재 PIN을 입력하십시오.");
    }

    if (!newPin) {
      throw new Error("새 PIN을 입력하십시오.");
    }

    if (newPin.length < 4 || newPin.length > 20) {
      throw new Error("PIN은 4~20자로 입력해 주십시오.");
    }

    if (newPin !== confirmPin) {
      throw new Error("새 PIN이 일치하지 않습니다.");
    }

    if (isEncrypted && currentPin === newPin) {
      throw new Error("현재 PIN과 다른 PIN을 입력하십시오.");
    }

    const { fileData } = await fileTable.getFileInfo(fileName);
    if (!fileData) {
      throw new Error("활성 데이터 파일이 없습니다.");
    }
    if (isEncrypted && !(await verifyPin(fileData, currentPin))) {
      throw new Error("현재 PIN이 올바르지 않습니다.");
    }

    await onConfirm(newPin);
    handleClose();
  };

  return (
    <FormDialog
      open={open}
      title={isEncrypted ? "PIN 변경" : "PIN 설정"}
      description={
        isEncrypted
          ? "현재 PIN을 확인하고 새 PIN을 설정하십시오."
          : "새 PIN을 설정하여 암호화를 활성화하십시오."
      }
      onClose={handleClose}
      onSubmit={handleSubmit}
      submitLabel={isEncrypted ? "변경" : "설정"}
    >
      <div className="mt-4 space-y-3">
        {isEncrypted && (
          <div>
            <label
              htmlFor="currentPin"
              className="block text-sm font-medium text-[var(--color-text)]"
            >
              현재 PIN
            </label>
            <Input
              id="currentPin"
              type="password"
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value)}
              className="mt-1 min-h-[44px]"
              placeholder="현재 PIN 입력"
              autoFocus
            />
          </div>
        )}

        <div>
          <label
            htmlFor="newPin"
            className="block text-sm font-medium text-[var(--color-text)]"
          >
            {isEncrypted ? "새 PIN" : "PIN"}
          </label>
          <Input
            id="newPin"
            type="password"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            className="mt-1 min-h-[44px]"
            placeholder={
              isEncrypted
                ? "새 PIN 입력 (4~20자)"
                : "PIN 입력 (4~20자)"
            }
            maxLength={20}
            autoFocus={!isEncrypted}
          />
          <PinStrengthMeter pin={newPin} className="mt-2" />
        </div>

        <div>
          <label
            htmlFor="confirmPin"
            className="block text-sm font-medium text-[var(--color-text)]"
          >
            PIN 확인
          </label>
          <Input
            id="confirmPin"
            type="password"
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value)}
            className="mt-1 min-h-[44px]"
            placeholder={isEncrypted ? "새 PIN 재입력" : "PIN 재입력"}
            maxLength={20}
          />
        </div>
      </div>
    </FormDialog>
  );
};

export default PinChangeDialog;