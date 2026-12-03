import {
  assessPasswordStrength,
  STRENGTH_COLORS,
  STRENGTH_LABELS,
} from "@/crypto/pinStrength";

interface PasswordStrengthMeterProps {
  password: string;
  className?: string;
}

/** 자동백업 비밀번호 강도 표시. 표시 전용이며 입력을 막지 않는다. */
const PasswordStrengthMeter = ({ password, className = "" }: PasswordStrengthMeterProps) => {
  const score = assessPasswordStrength(password);
  const color = STRENGTH_COLORS[score];
  const widthPercent = password.length === 0 ? 0 : ((score + 1) / 5) * 100;
  const weak = password.length > 0 && score <= 1;

  return (
    <div
      data-testid="backup-password-strength"
      className={`mt-1 ${className}`}
      aria-label={`비밀번호 강도: ${STRENGTH_LABELS[score]}`}
    >
      <div className="h-1 w-full overflow-hidden rounded-md bg-[var(--color-code-bg)]">
        <div
          className="h-full rounded-md transition-[width] duration-200"
          style={{ width: `${widthPercent}%`, backgroundColor: color }}
        />
      </div>
      <p className="mt-1 text-xs" style={{ color }}>
        {STRENGTH_LABELS[score]}
      </p>
      {weak && (
        <p className="mt-0.5 text-xs text-[var(--color-text)]" data-testid="backup-password-weak">
          약한 비밀번호예요. 백업 파일이 유출되면 쉽게 풀릴 수 있어요.
        </p>
      )}
    </div>
  );
};

export default PasswordStrengthMeter;
