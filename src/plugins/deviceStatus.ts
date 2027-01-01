import { Capacitor } from "@capacitor/core";
import {
  KiyoAutofill,
  type AutofillStatus,
  type ChromeAutofillState,
} from "@/plugins/kiyoautofill";
import { KiyoPasskey, type PasskeyAppList } from "@/plugins/kiyopasskey";
import { KiyoSecureKey, type BiometryAvailability } from "@/plugins/kiyosecurekey";

export interface PasskeyStatus {
  supported: boolean;
  enabled: boolean | null;
  appList?: PasskeyAppList | null;
}

interface DeviceStatus {
  biometricKeyExists: boolean | null;
  biometry: BiometryAvailability | null;
  passkey: PasskeyStatus | null;
  autofill: AutofillStatus | null;
  chromeAutofill: ChromeAutofillState | null;
}

export const PASSKEY_UNAVAILABLE: PasskeyStatus = { supported: false, enabled: null };

export const lastDeviceStatus: DeviceStatus = {
  biometricKeyExists: null,
  biometry: null,
  passkey: null,
  autofill: null,
  chromeAutofill: null,
};

export const isActiveAutofillService = (status: AutofillStatus | null): boolean =>
  !!status?.enabled && status.isOurService;

export async function readBiometricKeyExists(): Promise<boolean> {
  const { exists } = await KiyoSecureKey.hasKey();
  lastDeviceStatus.biometricKeyExists = exists;
  return exists;
}

export async function readBiometry(): Promise<BiometryAvailability> {
  const biometry = await KiyoSecureKey.isBiometryAvailable();
  lastDeviceStatus.biometry = biometry;
  return biometry;
}

export async function storeBiometricKey(key: string): Promise<void> {
  await KiyoSecureKey.storeKey({ key });
  lastDeviceStatus.biometricKeyExists = true;
}

export async function deleteBiometricKey(): Promise<void> {
  await KiyoSecureKey.deleteKey();
  lastDeviceStatus.biometricKeyExists = false;
}

export async function readPasskeyStatus(): Promise<PasskeyStatus> {
  try {
    const next = await KiyoPasskey.getStatus();
    lastDeviceStatus.passkey = next.supported ? next : PASSKEY_UNAVAILABLE;
    return lastDeviceStatus.passkey;
  } catch {
    return lastDeviceStatus.passkey?.supported
      ? { ...lastDeviceStatus.passkey, enabled: null }
      : PASSKEY_UNAVAILABLE;
  }
}

export async function readAutofillStatus(): Promise<AutofillStatus> {
  const status = await KiyoAutofill.isAutofillEnabled();
  lastDeviceStatus.autofill = status;
  return status;
}

const CHROME_STATUS_TIMEOUT_MS = 1500;

async function readChromeAutofillStatus(): Promise<ChromeAutofillState> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<ChromeAutofillState>((resolve) => {
    timer = setTimeout(
      () => resolve(lastDeviceStatus.chromeAutofill ?? "unknown"),
      CHROME_STATUS_TIMEOUT_MS,
    );
  });
  const answer = KiyoAutofill.getChromeAutofillStatus().then(
    ({ status }) => {
      lastDeviceStatus.chromeAutofill = status;
      return status;
    },
    () => "unknown" as const,
  );
  try {
    return await Promise.race([answer, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export interface AutofillState {
  status: AutofillStatus;
  chrome: ChromeAutofillState;
}

let autofillReads = 0;

export async function readAutofillState(): Promise<AutofillState> {
  autofillReads += 1;
  try {
    const status = await readAutofillStatus();
    const chrome = isActiveAutofillService(status) ? await readChromeAutofillStatus() : "notInstalled";
    return { status, chrome };
  } finally {
    autofillReads -= 1;
  }
}

export function knownAutofillState(): AutofillState | null {
  const { autofill: status, chromeAutofill } = lastDeviceStatus;
  if (autofillReads > 0 || !status) return null;
  if (!isActiveAutofillService(status)) return { status, chrome: "notInstalled" };
  return chromeAutofill && { status, chrome: chromeAutofill };
}

export function preloadDeviceStatus(): void {
  if (Capacitor.getPlatform() !== "android" && Capacitor.getPlatform() !== "ios") return;
  void Promise.allSettled([
    readBiometricKeyExists(),
    readBiometry(),
    readPasskeyStatus(),
    readAutofillState(),
  ]);
}
