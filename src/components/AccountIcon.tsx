import { Suspense } from "react";
import { Landmark, Mail, Wallet, CreditCard, Wifi, ShoppingCart, Gamepad2, Briefcase, Heart, Globe, Smartphone, FileText, type LucideIcon } from "lucide-react";
import { ICON_COMPONENTS } from "./iconComponents";
import { getAccountIconOption } from "@/constants/accountIcons";

const GENERIC_ICON_COMPONENTS: Record<string, LucideIcon> = {
  "generic:bank": Landmark,
  "generic:mail": Mail,
  "generic:wallet": Wallet,
  "generic:card": CreditCard,
  "generic:wifi": Wifi,
  "generic:shopping": ShoppingCart,
  "generic:game": Gamepad2,
  "generic:work": Briefcase,
  "generic:health": Heart,
  "generic:web": Globe,
  "generic:phone": Smartphone,
  "generic:document": FileText,
};

interface AccountIconProps {
  iconId: string;
  size?: number;
  className?: string;
}

export function AccountIcon({ iconId, size = 24, className }: AccountIconProps) {
  const option = getAccountIconOption(iconId);
  if (!option) return null;

  if (option.kind === "service") {
    const Icon = ICON_COMPONENTS[iconId];
    if (!Icon) return null;
    return (
      <span role="img" aria-label={`${option.name} 아이콘`} className={`inline-flex items-center justify-center ${className ?? ""}`}>
        <Suspense fallback={<span style={{ width: size, height: size }} />}>
          <Icon width={size} height={size} fill="currentColor" className="text-[var(--color-text-h)]" aria-hidden="true" />
        </Suspense>
      </span>
    );
  }

  const Icon = GENERIC_ICON_COMPONENTS[iconId];
  if (!Icon) return null;
  return (
    <span role="img" aria-label={`${option.name} 아이콘`} className={`inline-flex items-center justify-center ${className ?? ""}`}>
      <Icon size={size} aria-hidden="true" />
    </span>
  );
}

export default AccountIcon;
