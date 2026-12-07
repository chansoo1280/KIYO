import type { AccountIconKind, AccountIconOption } from "@/models/websitePreset";
import { getPresetById } from "./websitePresets";

export type { AccountIconKind, AccountIconOption };

const SERVICE_ICON_IDS = [
  "google",
  "naver",
  "kakao",
  "apple",
  "github",
  "discord",
  "instagram",
  "facebook",
  "twitter",
  "netflix",
  "steam",
  "amazon",
  "dropbox",
] as const;

export const ACCOUNT_ICON_OPTIONS: AccountIconOption[] = [
  ...SERVICE_ICON_IDS.map((id) => {
    const preset = getPresetById(id);
    if (!preset) {
      throw new Error(`Preset not found for service icon id: ${id}`);
    }
    return { id: preset.id, name: preset.name, kind: "service" as AccountIconKind };
  }),
  { id: "generic:bank", name: "은행", kind: "generic" },
  { id: "generic:mail", name: "메일", kind: "generic" },
  { id: "generic:wallet", name: "지갑", kind: "generic" },
  { id: "generic:card", name: "카드", kind: "generic" },
  { id: "generic:wifi", name: "Wi-Fi", kind: "generic" },
  { id: "generic:shopping", name: "쇼핑", kind: "generic" },
  { id: "generic:game", name: "게임", kind: "generic" },
  { id: "generic:work", name: "업무", kind: "generic" },
  { id: "generic:health", name: "건강", kind: "generic" },
  { id: "generic:web", name: "웹", kind: "generic" },
  { id: "generic:phone", name: "휴대폰", kind: "generic" },
  { id: "generic:document", name: "문서", kind: "generic" },
];

export function getAccountIconOption(id: string): AccountIconOption | undefined {
  return ACCOUNT_ICON_OPTIONS.find((o) => o.id === id);
}
