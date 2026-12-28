import { useCallback, useState } from "react";
import { BaseDialog } from "./BaseDialog";
import type { ReactNode } from "react";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import Button from "@/components/Button";
import { devLog } from "@/utils/devLog";

interface FormDialogProps {
  open: boolean;
  title: string;
  description?: string;
  children?: ReactNode;
  onClose: () => void;
  onSubmit: (event: React.FormEvent) => Promise<void>;
  submitLabel?: string;
  cancelLabel?: string;
  isLoading?: boolean;
  disabled?: boolean;
  errorMessage?: string;
  className?: string;
}

export const FormDialog = ({
  open,
  title,
  description,
  children,
  onClose,
  onSubmit,
  submitLabel = "확인",
  cancelLabel = "취소",
  isLoading = false,
  disabled = false,
  errorMessage,
  className = "",
}: FormDialogProps) => {
  const [internalError, setInternalError] = useState<string | null>(null);

  const handleClose = () => {
    setInternalError(null);
    onClose();
  };

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (disabled || isLoading) return;

      try {
        await onSubmit(event);
        setInternalError(null);
      } catch (error) {
        recordError(error, "form-submit");
        setInternalError(mapError(error));
        devLog.error("FormDialog submit error:", error);
      }
    },
    [disabled, isLoading, onSubmit]
  );

  const displayError = errorMessage ?? internalError;

  return (
    <BaseDialog
      open={open}
      title={title}
      description={description}
      onClose={handleClose}
      className={className}
    >
      <form onSubmit={handleSubmit}>
        {children}

        {displayError && (
          <p
            className="mt-4 text-sm font-medium text-[var(--color-error)]"
            data-testid="form-dialog-error"
            role="alert"
          >
            {displayError}
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
            disabled={isLoading}
            label={cancelLabel}
            className="min-h-[44px]"
          />

          <Button
            type="submit"
            variant="primary"
            loading={isLoading}
            disabled={disabled || isLoading}
            label={isLoading ? "처리 중..." : submitLabel}
            className="min-h-[44px]"
          />
        </div>
      </form>
    </BaseDialog>
  );
};

export default FormDialog;