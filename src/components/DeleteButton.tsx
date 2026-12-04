import Button from "@/components/Button";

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
      variant="danger"
      onClick={onClick}
      disabled={disabled}
      label={label}
      aria-label={ariaLabel ?? label}
      className="min-w-[60px]"
    />
  );
}

export default DeleteButton;
