export interface OssLicenseEntry {
  name: string;
  version?: string;
  license: string;
  group: "app" | "web" | "android" | "ios";
  notice?: string;
  textId: string;
}

export interface OssLicenseData {
  entries: OssLicenseEntry[];
  texts: Record<string, string>;
}
