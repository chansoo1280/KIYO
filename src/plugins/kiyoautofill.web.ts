import { WebPlugin } from "@capacitor/core";
import type {
  KiyoAutofillPlugin,
  AutofillStatus,
  AutofillServiceInfo,
  PingResponse,
  SyncAccountsResult,
  CountResult,
  ClearAccountsResult,
  ChromeAutofillState,
  AutofillSaveRequest,
} from "@/plugins/kiyoautofill";
import { devLog } from "@/utils/devLog";

export class KiyoAutofillWeb extends WebPlugin implements KiyoAutofillPlugin {
  async isAutofillEnabled(): Promise<AutofillStatus> {
    devLog.warn("KiyoAutofill: isAutofillEnabled not available on web");
    return {
      enabled: false,
      hasService: false,
      servicePackageName: null,
      isOurService: false,
      isEnabled: false,
      hasEnabledServices: false,
      serviceClassName: null,
    };
  }

  async requestAutofillEnable(): Promise<void> {
    devLog.warn("KiyoAutofill: requestAutofillEnable not available on web");
  }

  async openAppForAuth(): Promise<void> {
    devLog.warn("KiyoAutofill: openAppForAuth not available on web");
  }

  async ping(): Promise<PingResponse> {
    return {
      pong: true,
      timestamp: Date.now(),
      message: "KiyoAutofill web fallback - plugin not available on web",
    };
  }

  async getAutofillServiceInfo(): Promise<AutofillServiceInfo> {
    devLog.warn("KiyoAutofill: getAutofillServiceInfo not available on web");
    return {
      servicePackageName: null,
      isOurService: false,
      isEnabled: false,
      hasEnabledServices: false,
      serviceClassName: null,
    };
  }

  async syncAccountsFromReact(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- 웹 폴백은 네이티브와 같은 시그니처만 맞춘다
    { accountsJson: _accountsJson }: { accountsJson: string },
  ): Promise<SyncAccountsResult> {
    devLog.warn("KiyoAutofill: syncAccountsFromReact not available on web");
    return {
      syncedCount: 0,
      errorCount: 0,
      success: false,
    };
  }

  async getAccountCount(): Promise<CountResult> {
    devLog.warn("KiyoAutofill: getAccountCount not available on web");
    return { count: 0 };
  }

  async clearAllAccounts(): Promise<ClearAccountsResult> {
    devLog.warn("KiyoAutofill: clearAllAccounts not available on web");
    return { deletedCount: 0, success: false };
  }

  async getChromeAutofillStatus(): Promise<{ status: ChromeAutofillState }> {
    return { status: "notInstalled" };
  }

  async openChromeAutofillSettings(): Promise<void> {
    devLog.warn("KiyoAutofill: openChromeAutofillSettings not available on web");
  }

  async setSavePromptAllowed(): Promise<void> {}

  async setKeyboardSuggestionsAllowed(): Promise<void> {}

  async getSaveRequest(): Promise<{ id: string | null; expired: boolean }> {
    return { id: null, expired: false };
  }

  async takeSaveRequest(): Promise<{ request: AutofillSaveRequest | null; remainingMs: number }> {
    return { request: null, remainingMs: 0 };
  }

  async discardSaveRequest(): Promise<void> {}
}
