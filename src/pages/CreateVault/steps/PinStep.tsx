import PinStrengthMeter from "@/components/inputs/PinStrengthMeter";
import { MIN_PIN_LENGTH } from "@/crypto/pinStrength";
import Button from "@/components/Button";
import { Input } from "@/components/inputs";
import { LockOpen } from "lucide-react";

interface PinStepProps {
  fileName: string;
  pin: string;
  onPinChange: (value: string) => void;
  onBack: () => void;
  onSubmit: () => void;
  onSkip: () => void;
  isSubmitting: boolean;
  error: string | null;
}

export const PinStep = ({
  fileName,
  pin,
  onPinChange,
  onBack,
  onSubmit,
  onSkip,
  isSubmitting,
  error,
}: PinStepProps) => {
  const isPinValid = pin.length >= MIN_PIN_LENGTH;

  return (
    <section data-guide="vault-pin" className="space-y-4 text-left">
      <h2 className="text-xl font-semibold text-[var(--color-text-h)]">
        PIN 설정
      </h2>

      <p
        className="text-sm leading-relaxed break-words text-[var(--color-text)]"
        data-testid="create-vault-target-name"
      >
        파일:{" "}
        <span className="font-medium text-[var(--color-text-h)]">
          {fileName}.json
        </span>
      </p>

      <div>
        <label
          htmlFor="pin"
          className="mb-1 block text-sm font-medium text-[var(--color-text)]"
        >
          PIN 번호
        </label>
        <Input
          id="pin"
          type="password"
          value={pin}
          onChange={(e) => onPinChange(e.target.value)}
          maxLength={20}
          placeholder="4~20자 PIN"
          data-testid="create-vault-pin-input"
          autoFocus
        />
        <PinStrengthMeter pin={pin} className="mt-2" />
      </div>

      {error && (
        <p
          role="alert"
          data-testid="create-vault-pin-error"
          className="mt-4 text-sm text-[var(--color-error)]"
        >
          {error}
        </p>
      )}

      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-code-bg)] px-3 py-2 text-left">
        <Button
          type="button"
          variant="ghost"
          onClick={onSkip}
          disabled={isSubmitting}
          data-testid="create-vault-skip-pin"
          className="min-h-[44px] !px-0 !text-sm !text-[var(--color-text)]"
          label={<><LockOpen className="h-4 w-4" aria-hidden="true" />비밀번호 없이 만들기</>}
          aria-describedby="skip-pin-warning"
        />
        <p id="skip-pin-warning" className="text-xs leading-5 text-[var(--color-text-muted)]">
          PIN 없이 만들면 파일이 암호화되지 않아요. 중요한 정보를 넣을 파일이면 PIN을 설정하세요.
        </p>
      </div>

      <div className="flex justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          onClick={onBack}
          disabled={isSubmitting}
          data-testid="create-vault-back"
          className="min-h-[44px] min-w-[80px] !border !border-[var(--color-border)]"
          label="이전"
        />
        <Button
          type="button"
          variant="primary"
          onClick={onSubmit}
          loading={isSubmitting}
          disabled={!isPinValid}
          data-testid="create-vault-submit"
          className="min-h-[44px] min-w-[80px]"
          label={isSubmitting ? "생성 중..." : "생성"}
        />
      </div>
    </section>
  );
};
