export interface WebsitePreset {
  id: string;
  name: string;
  aliases: string[];
  icon?: string;
  websiteUrl: string;
  domain: string;
  category?: string;
  packageNames?: string[];
}

export type AccountIconKind = "service" | "generic";

export interface AccountIconOption {
  id: string;
  name: string;
  kind: AccountIconKind;
}
