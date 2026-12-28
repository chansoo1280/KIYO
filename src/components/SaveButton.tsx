import Button from "@/components/Button";

interface SaveButtonProps {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  label?: string;
  loadingLabel?: string;
}

export function SaveButton({
  onClick,
  disabled = false,
  loading = false,
  label = "저장",
  loadingLabel = "저장 중...",
}: SaveButtonProps) {
  return (
    <Button
      type="button"
      variant="primary"
      onClick={onClick}
      disabled={disabled || loading}
      loading={loading}
      label={loading ? loadingLabel : label}
      className="min-w-[60px] min-h-[44px]"
    />
  );
}

export default SaveButton;
