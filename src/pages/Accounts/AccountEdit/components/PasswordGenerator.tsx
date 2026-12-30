import { useState, useCallback, useEffect } from "react";
import { FormDialog } from "@/components/dialogs/FormDialog";
import { useClipboard } from "@/hooks/useClipboard";
import {
  DEFAULT_SYMBOLS,
  generatePassword as generateSecurePassword,
  normalizeSymbols,
  readSavedSymbols,
  saveSymbols,
  type CharSetOptions,
} from "@/crypto/passwordGenerator";

interface PasswordGeneratorProps {
  open: boolean;
  onClose: () => void;
  onApply: (password: string) => void;
}

export const PasswordGenerator = ({
  open,
  onClose,
  onApply,
}: PasswordGeneratorProps) => {
  const [length, setLength] = useState(16);
  const [charSets, setCharSets] = useState<CharSetOptions>({
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
  });
  const [symbols, setSymbols] = useState(readSavedSymbols);
  const [generatedPassword, setGeneratedPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const { copy, copied, remainingTime } = useClipboard();

  const generatePassword = useCallback(() => {
    setErrorMessage("");
    const hasAnyCharSet = Object.values(charSets).some((enabled) => enabled);
    if (!hasAnyCharSet) {
      setErrorMessage("최소 한 가지 문자 종류를 선택해 주십시오.");
      setGeneratedPassword("");
      return;
    }
    if (charSets.symbols && symbols.length === 0) {
      setErrorMessage("사용할 특수문자를 한 개 이상 입력해 주십시오.");
      setGeneratedPassword("");
      return;
    }

    const password = generateSecurePassword(length, charSets, symbols);
    setGeneratedPassword(password);
  }, [length, charSets, symbols]);

  const handleCharSetChange = (key: keyof CharSetOptions) => {
    setCharSets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (generatedPassword) {
      onApply(generatedPassword);
      onClose();
    }
  };

  const handleSymbolsChange = (value: string) => {
    const normalized = normalizeSymbols(value);
    setSymbols(normalized);
    saveSymbols(normalized);
  };

  const handleClose = () => {
    setGeneratedPassword("");
    setSymbols(readSavedSymbols());
    setErrorMessage("");
    onClose();
  };

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 생성기를 열 때마다 새 비밀번호를 만든다
      generatePassword();
    }
  }, [open, generatePassword]);

  const charSetOptions: Array<{ key: keyof CharSetOptions; label: string }> = [
    { key: "uppercase", label: "영대문자 (A-Z)" },
    { key: "lowercase", label: "영소문자 (a-z)" },
    { key: "numbers", label: "숫자 (0-9)" },
    { key: "symbols", label: "특수문자" },
  ];

  return (
    <FormDialog
      open={open}
      title="비밀번호 생성기"
      description="강력한 비밀번호를 생성하여 계정 보안을 강화하십시오."
      onClose={handleClose}
      onSubmit={handleApply}
      submitLabel="적용"
      disabled={!generatedPassword}
    >
      <div className="mt-3 space-y-3 text-left">
        <div>
          <div className="flex items-center justify-between">
          <label htmlFor="password-generator-length" className="text-sm font-medium text-[var(--color-text-h)]">
            길이: {length}자
          </label>
          </div>
          <input
            id="password-generator-length"
            type="range"
            min="8"
            max="32"
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
            className="block h-[44px] w-full accent-[var(--color-accent)]"
          />
          <div className="-mt-2 flex justify-between text-xs text-[var(--color-text)]">
            <span>8자</span>
            <span>32자</span>
          </div>
        </div>

        <div>
          <p className="!mb-2 text-sm font-medium text-[var(--color-text-h)]">문자 종류</p>
          <div className="grid grid-cols-2 gap-2">
            {charSetOptions.map(({ key, label }) => (
              <label
                key={key}
                className="flex min-h-[44px] min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] px-2 py-1.5 text-xs text-[var(--color-text-h)] hover:bg-[var(--color-utility-bg)]"
              >
                <input
                  type="checkbox"
                  checked={charSets[key]}
                  onChange={() => handleCharSetChange(key)}
                  className="h-[18px] w-[18px] shrink-0 accent-[var(--color-action)]"
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
              </label>
            ))}
          </div>
        </div>

        {charSets.symbols && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="password-generator-symbols" className="text-sm font-medium text-[var(--color-text)]">
                사용할 특수문자
              </label>
              <button
                type="button"
                onClick={() => handleSymbolsChange(DEFAULT_SYMBOLS)}
                disabled={symbols === DEFAULT_SYMBOLS}
                className="min-h-[44px] rounded-lg px-2 text-xs font-semibold text-[var(--color-text)] hover:bg-[var(--color-utility-bg)] disabled:opacity-40"
              >
                기본값
              </button>
            </div>
            <input
              id="password-generator-symbols"
              type="text"
              value={symbols}
              onChange={(e) => handleSymbolsChange(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm font-mono text-[var(--color-text-h)] outline-none focus:border-[var(--color-accent)]"
            />
            <p className="!mt-1 text-xs text-[var(--color-text)]">
              사이트가 받지 않는 문자는 지워 주십시오. 영문, 숫자, 공백은 넣을 수 없습니다.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={generatePassword}
          className="min-h-[44px] w-full rounded-lg bg-[var(--color-utility-bg)] px-4 text-sm font-semibold text-[var(--color-text-h)] hover:opacity-90 transition-colors"
        >
          새로 생성
        </button>

        {generatedPassword && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[var(--color-text)]">생성된 비밀번호</span>
              <span className="text-xs text-[var(--color-text)]">{generatedPassword.length}자</span>
            </div>
            <div className="flex min-w-0 items-stretch gap-2">
              <input
                type="text"
                value={generatedPassword}
                readOnly
                aria-label="생성된 비밀번호"
                className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm font-mono text-[var(--color-text-h)] outline-none"
              />
              <button
                type="button"
                onClick={() => copy(generatedPassword, { secret: true })}
                className="min-h-[44px] min-w-[44px] max-w-[46%] shrink-0 rounded-lg bg-[var(--color-utility-bg)] px-2 text-xs font-semibold text-[var(--color-text-h)] hover:opacity-90 transition-colors disabled:opacity-70"
                disabled={copied}
              >
                {copied ? (
                  <>
                    복사됨 {remainingTime > 0 && `(${remainingTime}s)`}
                  </>
                ) : (
                  "복사"
                )}
              </button>
            </div>
          </div>
        )}

        {errorMessage && (
          <p role="alert" className="text-sm font-medium text-[var(--color-error)]">{errorMessage}</p>
        )}

        <p className="text-xs text-[var(--color-text)]">
          생성된 비밀번호는 브라우저의 암호화된 난수 생성기(crypto.getRandomValues)를 사용하여 안전하게 생성됩니다.
        </p>
      </div>
    </FormDialog>
  );
};

export default PasswordGenerator;
