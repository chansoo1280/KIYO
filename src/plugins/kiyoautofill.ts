import { registerPlugin } from "@capacitor/core";

export interface AutofillStatus {
  enabled: boolean;
  hasService: boolean;
  servicePackageName: string | null;
  isOurService: boolean;
  isEnabled: boolean;
  hasEnabledServices: boolean;
  serviceClassName: string | null;
}

export interface AutofillServiceInfo {
  servicePackageName: string | null;
  isOurService: boolean;
  isEnabled: boolean;
  hasEnabledServices: boolean;
  serviceClassName: string | null;
}

export interface PingResponse {
  pong: boolean;
  timestamp: number;
  message: string;
}

export interface SyncAccountsResult {
  syncedCount: number;
  errorCount: number;
  success: boolean;
  authRequired?: boolean;
  securityDowngrade?: boolean;
  securityUpgrade?: boolean;
  message?: string;
  failedIds?: number[];
}

export type ChromeAutofillState = "notInstalled" | "unsupported" | "on" | "off" | "unknown";

export interface KiyoAutofillPlugin {
  isAutofillEnabled(): Promise<AutofillStatus>;
  requestAutofillEnable(): Promise<void>;
  openAppForAuth(): Promise<void>;
  ping(): Promise<PingResponse>;
  getAutofillServiceInfo(): Promise<AutofillServiceInfo>;
  syncAccountsFromReact(options: {
    accountsJson: string;
    promptAuth?: boolean;
  }): Promise<SyncAccountsResult>;
  getAccountCount(): Promise<CountResult>;
  clearAllAccounts(): Promise<ClearAccountsResult>;
  getChromeAutofillStatus(): Promise<{ status: ChromeAutofillState }>;
  openChromeAutofillSettings(): Promise<void>;
}

export interface CountResult {
  count: number;
  authRequired?: boolean;
  message?: string;
}

export interface ClearAccountsResult {
  deletedCount: number;
  success: boolean;
  authRequired?: boolean;
  message?: string;
}

export interface AutofillPlatformBridge {
  isAutofillEnabled(): Promise<AutofillStatus>;
  openAutofillSettings(): Promise<void>;
  deliverAccountsForAutofill(options: { accountsJson: string }): Promise<void>;
}

const KiyoAutofill = registerPlugin<KiyoAutofillPlugin>("KiyoAutofill", {
  web: () => import("./kiyoautofill.web").then((m) => new m.KiyoAutofillWeb()),
});

export { KiyoAutofill };
