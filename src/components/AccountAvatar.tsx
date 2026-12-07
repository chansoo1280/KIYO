import { AccountIcon } from "./AccountIcon";
import { resolveAccountIconId } from "@/utils/accountIcon";
import type { Account } from "@/models/account";

interface AccountAvatarProps {
  account: Pick<Account, "title" | "iconId" | "domain" | "websiteUrl">;
  size?: "sm" | "md";
  children?: React.ReactNode;
  className?: string;
}

export function AccountAvatar({
  account,
  size = "md",
  children,
  className,
}: AccountAvatarProps) {
  const iconId = resolveAccountIconId(account);
  const avatarSize = size === "sm" ? 32 : 40;
  const iconSize = size === "sm" ? 16 : 20;

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-xl bg-[var(--color-accent-second-bg)] text-[var(--color-accent-second)] font-semibold ${className ?? ""}`}
      style={{ width: avatarSize, height: avatarSize }}
    >
      {iconId ? (
        <AccountIcon iconId={iconId} size={iconSize} />
      ) : (
        <span data-testid="account-initial">{account.title.charAt(0).toUpperCase()}</span>
      )}
      {children}
    </div>
  );
}

export default AccountAvatar;
