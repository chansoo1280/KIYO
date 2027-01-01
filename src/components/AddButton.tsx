import { Plus } from "lucide-react";
import Button from "@/components/Button";

interface AddButtonProps {
  label: string;
  onClick: () => void;
}

export function AddButton({ label, onClick }: AddButtonProps) {
  return (
    <Button
      variant="primary"
      onClick={onClick}
      className="!h-14 !w-14 shrink-0 !rounded-full !p-0 !shadow-md hover:!bg-[var(--color-action)]/80"
      label={<Plus className="h-6 w-6 shrink-0" aria-hidden="true" />}
      aria-label={label}
    />
  );
}

export default AddButton;
