import { useMemo } from "react";
import { BaseDialog } from "@/components/dialogs/BaseDialog";
import Button from "@/components/Button";
import { AccountIcon } from "@/components/AccountIcon";
import { ACCOUNT_ICON_OPTIONS } from "@/constants/accountIcons";
import { Sparkles } from "lucide-react";

interface AccountIconPickerProps {
  open: boolean;
  onClose: () => void;
  selectedIconId?: string;
  onSelect: (iconId: string | undefined) => void;
}

const AccountIconPicker = ({
  open,
  onClose,
  selectedIconId,
  onSelect,
}: AccountIconPickerProps) => {
  const options = useMemo(() => {
    const autoOption = { id: "auto", name: "자동", kind: "service" as const };
    const serviceOptions = ACCOUNT_ICON_OPTIONS.filter((o) => o.kind === "service");
    const genericOptions = ACCOUNT_ICON_OPTIONS.filter((o) => o.kind === "generic");
    return { autoOption, serviceOptions, genericOptions };
  }, []);

  const handleSelect = (iconId: string | undefined) => {
    onSelect(iconId);
    onClose();
  };

  const isSelected = (iconId: string | undefined) => {
    if (iconId === "auto") return !selectedIconId;
    return iconId === selectedIconId;
  };

  const renderOption = (option: { id: string; name: string; kind: "service" | "generic" }, keyPrefix: string) => (
    <button
      key={`${keyPrefix}-${option.id}`}
      type="button"
      onClick={() => handleSelect(option.id === "auto" ? undefined : option.id)}
      aria-label={option.name}
      aria-pressed={isSelected(option.id)}
      className={`w-full aspect-square flex flex-col items-center justify-center gap-1 rounded-2xl border transition-colors ${
        isSelected(option.id)
          ? "border-[var(--color-accent)] bg-[var(--color-accent-bg)]"
          : "border-[var(--color-border)] bg-[var(--color-code-bg)] hover:bg-[var(--color-border)]"
      }`}
    >
      {option.id === "auto" ? (
        <>
          <span role="img" aria-label="자동 아이콘" className="inline-flex items-center justify-center">
            <Sparkles width={24} height={24} aria-hidden="true" />
          </span>
        </>
      ) : (
        <AccountIcon iconId={option.id} size={24} />
      )}
      <span className="text-xs truncate w-full text-center">{option.name}</span>
    </button>
  );

  return (
    <BaseDialog
      open={open}
      title="아이콘 선택"
      description="계정에 표시할 아이콘을 선택하세요. 자동을 선택하면 웹사이트 도메인에 맞는 아이콘이 자동으로 적용됩니다."
      onClose={onClose}
      showCloseButton={false}
    >
      <div className="space-y-6 max-h-[70vh] overflow-y-auto">
        <div className="grid grid-cols-4 gap-2">
          {renderOption(options.autoOption, "auto")}
          {options.serviceOptions.map((option) => renderOption(option, "service"))}
        </div>

        <div className="pt-4 border-t border-[var(--color-border)]">
          <p className="mb-3 text-sm font-semibold text-[var(--color-text-muted)] text-left">일반</p>
          <div className="grid grid-cols-4 gap-2">
            {options.genericOptions.map((option) => renderOption(option, "generic"))}
          </div>
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <Button type="button" variant="ghost" onClick={onClose} label="닫기" />
      </div>
    </BaseDialog>
  );
};

export default AccountIconPicker;
