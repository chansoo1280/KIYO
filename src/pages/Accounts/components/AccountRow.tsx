import { memo, type HTMLAttributes, type ReactNode } from "react";
import { Star, KeyRound, AtSign, Check } from "lucide-react";
import type { Account } from "@/models/account";
import { AccountAvatar } from "@/components/AccountAvatar";
import Button from "@/components/Button";
import { findEmailField } from "../findEmailField";

const COPY_BUTTON_CLASS =
  "!min-h-[44px] !min-w-[44px] !rounded-lg !border-0 !bg-transparent !p-2 !text-xs !text-[var(--color-text)] hover:!bg-[var(--color-code-bg)]";

export interface AccountRowProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "onClick" | "onCopy"
> {
  account: Account;
  onOpen: (account: Account) => void;
  onCopy: (target: string, value: string, secret?: boolean) => void;
  isCopied: (target: string) => boolean;
  role?: "button" | "listitem";
}

function copyLabel(copied: boolean, icon: ReactNode) {
  return copied ? (
    <>
      <Check size={14} strokeWidth={2} />
      복사됨
    </>
  ) : (
    icon
  );
}

export const AccountRow = memo(function AccountRow({
  account,
  onOpen,
  onCopy,
  isCopied,
  role = "button",
  onKeyDown,
  className = "",
  ...rest
}: AccountRowProps) {
  const email = findEmailField(account.fields)?.value ?? "";
  const password =
    account.fields.find((field) => field.type === "password")?.value ?? "";
  const hasEmail = email.trim() !== "";
  const hasPassword = password.trim() !== "";
  const passwordTarget = `${account.id}:password`;
  const emailTarget = `${account.id}:email`;

  return (
    <article
      role={role}
      tabIndex={0}
      data-account-row-id={account.id}
      onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        onOpen(account);
      }}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          onOpen(account);
          return;
        }
        onKeyDown?.(event);
      }}
      className={`flex min-h-[64px] scroll-mt-4 w-full min-w-0 cursor-pointer items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-bg)] py-2 transition hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] ${className}`}
      {...rest}
    >
      <div className="flex min-w-0 items-center gap-3">
        <AccountAvatar account={account}>
          {account.favorite && (
            <Star
              role="img"
              aria-label="즐겨찾기"
              size={14}
              fill="currentColor"
              className="absolute -top-1.5 -left-1.5 text-[var(--color-warning)]"
            />
          )}
        </AccountAvatar>
        <div className="min-w-0 flex-1 text-left">
          <p
            className="truncate text-base font-semibold text-[var(--color-text-h)]"
            data-testid="account-title"
          >
            {account.title}
          </p>
          <p className="truncate text-sm text-[var(--color-text)]">
            {hasEmail ? email : "No email"}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {hasPassword && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={(event) => {
              event.stopPropagation();
              onCopy(passwordTarget, password, true);
            }}
            className={COPY_BUTTON_CLASS}
            label={copyLabel(
              isCopied(passwordTarget),
              <KeyRound size={16} strokeWidth={2} />,
            )}
            aria-label="비밀번호 복사"
            data-copied={isCopied(passwordTarget) ? "true" : undefined}
          />
        )}
        {hasEmail && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={(event) => {
              event.stopPropagation();
              onCopy(emailTarget, email);
            }}
            className={COPY_BUTTON_CLASS}
            label={copyLabel(
              isCopied(emailTarget),
              <AtSign size={16} strokeWidth={2} />,
            )}
            aria-label="이메일 복사"
            data-copied={isCopied(emailTarget) ? "true" : undefined}
          />
        )}
      </div>
    </article>
  );
});
