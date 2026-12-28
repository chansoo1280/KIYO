import Button from "@/components/Button";
import { Trash2 } from "lucide-react";

interface DeleteButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  ariaLabel?: string;
}

export function DeleteButton({
  onClick,
  disabled = false,
  label = "삭제",
  ariaLabel,
}: DeleteButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      disabled={disabled}
      label={<Trash2 size={18} aria-hidden="true" />}
      aria-label={ariaLabel ?? label}
      className="!size-[44px] !p-0 !text-[var(--color-error)] hover:!bg-[var(--color-error-bg)]"
    />
  );
}

export default DeleteButton;
