import { useMemo } from "react";
import { BaseDialog } from "@/components/dialogs/BaseDialog";
import Button from "@/components/Button";
import { AccountIcon } from "@/components/AccountIcon";
import { ACCOUNT_ICON_OPTIONS } from "@/constants/accountIcons";
import { Scan } from "lucide-react";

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
      className={`flex min-h-[68px] min-w-0 w-full flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] ${
        isSelected(option.id)
          ? "border-[var(--color-accent)] bg-[var(--color-accent-bg)]"
          : "border-transparent bg-transparent hover:bg-[var(--color-utility-bg)]"
      }`}
    >
      {option.id === "auto" ? (
        <>
          <span role="img" aria-label="자동 아이콘" className="inline-flex items-center justify-center">
            <Scan width={24} height={24} aria-hidden="true" />
          </span>
        </>
      ) : (
        <AccountIcon iconId={option.id} size={24} />
      )}
      <span className="w-full [overflow-wrap:anywhere] text-center text-xs text-[var(--color-text)]">{option.name}</span>
    </button>
  );

  return (
    <BaseDialog
      open={open}
      title="아이콘 선택"
      description="계정에 표시할 아이콘을 선택하십시오. 자동을 선택하면 웹사이트 도메인에 맞는 아이콘이 자동으로 적용됩니다."
      onClose={onClose}
      showCloseButton={false}
    >
      <div className="mt-3 max-h-[56svh] space-y-4 overflow-y-auto overscroll-contain text-left">
        <div className="grid grid-cols-3 gap-1 min-[390px]:grid-cols-4">
          {renderOption(options.autoOption, "auto")}
          {options.serviceOptions.map((option) => renderOption(option, "service"))}
        </div>

        <div>
          <p className="!mb-2 text-sm font-semibold text-[var(--color-text)] text-left">일반</p>
          <div className="grid grid-cols-3 gap-1 min-[390px]:grid-cols-4">
            {options.genericOptions.map((option) => renderOption(option, "generic"))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex justify-end">
        <Button type="button" variant="ghost" onClick={onClose} label="닫기" />
      </div>
    </BaseDialog>
  );
};

export default AccountIconPicker;
