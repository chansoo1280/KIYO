import { ArrowLeft } from "lucide-react";
import Button from "@/components/Button";

interface BackButtonProps {
  onClick: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  iconSize?: number;
}

export function BackButton({
  onClick,
  disabled = false,
  ariaLabel = "뒤로 가기",
  iconSize = 16,
}: BackButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      disabled={disabled}
      label={<ArrowLeft size={iconSize} strokeWidth={2.5} />}
      aria-label={ariaLabel}
      square
      className="min-w-[44px] min-h-[44px]"
    />
  );
}

export default BackButton;
