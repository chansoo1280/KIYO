import { registerPlugin } from "@capacitor/core";

export interface IOSProviderStatus { available: boolean; enabled: boolean; osEnabled: boolean }
export const KiyoIOSProvider = registerPlugin<{
  getStatus(options: { name: string }): Promise<IOSProviderStatus>;
  enable(options: { name: string; pin: string }): Promise<void>;
  disable(): Promise<void>;
  openSettings(): Promise<void>;
  requestSystemEnable(): Promise<{ enabled: boolean }>;
}>("KiyoIOSProvider");