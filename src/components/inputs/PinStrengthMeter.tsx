import {
  assessPinStrength,
  STRENGTH_LABELS,
  STRENGTH_COLORS,
  MIN_PIN_LENGTH,
  type PinStrengthScore,
} from "@/crypto/pinStrength";

interface PinStrengthMeterProps {
  pin: string;
  className?: string;
  "data-testid"?: string;
}

const PinStrengthMeter = ({
  pin,
  className = "",
  "data-testid": testId = "pin-strength",
}: PinStrengthMeterProps) => {
  const score = assessPinStrength(pin);

  if (score === null) return null;

  const widthPercent =
    pin.length === 0
      ? 0
      : pin.length < MIN_PIN_LENGTH
        ? 10
        : ((score + 1) / 5) * 100;
  const label = STRENGTH_LABELS[score];
  const color = STRENGTH_COLORS[score as PinStrengthScore];
  const showMinHint = pin.length < MIN_PIN_LENGTH;

  return (
    <div
      data-testid={testId}
      className={`mt-1 ${className}`}
      aria-label={`PIN 강도: ${label}`}
    >
      <div className="h-1 w-full overflow-hidden rounded-md bg-[var(--color-code-bg)]">
        <div
          className="h-full rounded-md transition-[width] duration-200"
          data-testid={`${testId}-bar`}
          data-score={score}
          style={{
            width: `${widthPercent}%`,
            backgroundColor: color,
          }}
        />
      </div>
      <p
        className="mt-1 text-xs"
        data-testid={`${testId}-label`}
        style={{ color }}
      >
        {label}
      </p>
      {showMinHint && (
        <p
          className="mt-0.5 text-xs text-[var(--color-text)]"
          data-testid={`${testId}-hint`}
          data-pin-hint="min-length"
        >
          PIN을 {MIN_PIN_LENGTH}자 이상 입력하십시오
        </p>
      )}
    </div>
  );
};

export default PinStrengthMeter;