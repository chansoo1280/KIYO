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
    <section data-guide="vault-pin" className="rounded-4xl border border-[var(--color-border)] bg-[var(--color-bg)] p-7 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-eyebrow text-[var(--color-accent)]">
        Step 2
      </p>
      <h2 className="mt-2 text-2xl font-semibold text-[var(--color-text-h)]">
        PIN 설정
      </h2>

      <p
        className="mt-3 text-sm leading-6 text-[var(--color-text)]"
        data-testid="create-vault-target-name"
      >
        파일:{" "}
        <span className="font-medium text-[var(--color-text-h)]">
          {fileName}.json
        </span>
      </p>

      <div className="mt-6">
        <label
          htmlFor="pin"
          className="block text-sm font-medium text-[var(--color-text)]"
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

      <div className="mt-3 text-center">
        <Button
          type="button"
          variant="ghost"
          onClick={onSkip}
          disabled={isSubmitting}
          data-testid="create-vault-skip-pin"
          className="!text-sm !text-[var(--color-text-muted)] !underline !underline-offset-2 hover:!text-[var(--color-text)]"
          label={<><LockOpen className="h-4 w-4" aria-hidden="true" />비밀번호 없이 만들기</>}
          aria-describedby="skip-pin-warning"
        />
        <p id="skip-pin-warning" className="mt-1 text-xs leading-5 text-[var(--color-text-muted)]">
          PIN 없이 만들면 파일이 암호화되지 않아요. 중요한 정보를 넣을 파일이면 PIN을 설정하세요.
        </p>
      </div>

      <div className="mt-4 flex justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          onClick={onBack}
          disabled={isSubmitting}
          data-testid="create-vault-back"
          className="!rounded-full !border !border-[var(--color-border)] !bg-[var(--color-bg)] !px-5 !py-3 !text-sm !font-semibold !text-[var(--color-text)] hover:!bg-[var(--color-code-bg)]"
          label="이전"
        />
        <Button
          type="button"
          variant="primary"
          onClick={onSubmit}
          loading={isSubmitting}
          disabled={!isPinValid}
          data-testid="create-vault-submit"
          className="!rounded-full !bg-[var(--color-accent)] !px-5 !py-3 !text-sm !font-semibold !text-white"
          label={isSubmitting ? "생성 중..." : "생성"}
        />
      </div>
    </section>
  );
};
