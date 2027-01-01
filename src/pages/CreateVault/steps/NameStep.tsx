import Button from "@/components/Button";
import { Input } from "@/components/inputs";
import { validateName } from "@/constants/fileName";

interface NameStepProps {
  fileName: string;
  defaultValue: string;
  onFileNameChange: (value: string) => void;
  onNext: () => void;
}

export const NameStep = ({
  fileName,
  defaultValue,
  onFileNameChange,
  onNext,
}: NameStepProps) => {
  const validation = validateName(fileName);
  const hasError = validation !== null;
  const effectiveValue = fileName.trim() === "" ? defaultValue : fileName;
  const effectiveValidation = validateName(effectiveValue);
  const isDisabled = effectiveValidation !== null;

  const handleNext = () => {
    if (fileName.trim() === "") {
      onFileNameChange(defaultValue);
    }
    onNext();
  };

  return (
    <section data-guide="vault-name" className="space-y-4 text-left">
      <h2 className="text-xl font-semibold text-[var(--color-text-h)]">
        새 파일 이름
      </h2>
      <p className="text-sm leading-relaxed text-[var(--color-text)]">
        계정 정보를 이 파일에 저장합니다. .json 확장자는 자동으로 붙습니다.
      </p>

      <div>
        <label
          htmlFor="vault-name"
          className="block text-sm font-medium text-[var(--color-text)]"
        >
          파일 이름
        </label>
        <div className="mt-2 flex items-center gap-2">
          <Input
            id="vault-name"
            value={fileName}
            onChange={(e) => onFileNameChange(e.target.value)}
            placeholder={defaultValue}
            variant={hasError ? "error" : "default"}
            errorId={hasError ? "vault-name-error" : undefined}
            data-testid="create-vault-name-input"
            className="min-w-0 flex-1"
          />
          <span className="text-sm text-[var(--color-text)]">.json</span>
        </div>

        {validation && (
          <p
            id="vault-name-error"
            role="alert"
            data-testid="create-vault-name-error"
            className="mt-2 text-sm text-[var(--color-error)]"
          >
            {validation}
          </p>
        )}
      </div>

      <div className="flex justify-end">
        <Button
          type="button"
          variant="primary"
          onClick={handleNext}
          disabled={isDisabled}
          data-testid="create-vault-next"
          className="min-h-[44px] min-w-[80px]"
          label="다음"
        />
      </div>
    </section>
  );
};
