import { Capacitor } from "@capacitor/core";
import {
  KiyoAutofill,
  type AutofillStatus,
  type ChromeAutofillState,
} from "@/plugins/kiyoautofill";
import { KiyoPasskey } from "@/plugins/kiyopasskey";
import { KiyoSecureKey, type BiometryAvailability } from "@/plugins/kiyosecurekey";

export interface PasskeyStatus {
  supported: boolean;
  enabled: boolean | null;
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
      ? { supported: true, enabled: null }
      : PASSKEY_UNAVAILABLE;
  }
}

export async function readAutofillStatus(): Promise<AutofillStatus> {
  const status = await KiyoAutofill.isAutofillEnabled();
  lastDeviceStatus.autofill = status;
  return status;
}

export async function readChromeAutofillStatus(): Promise<ChromeAutofillState> {
  const { status } = await KiyoAutofill.getChromeAutofillStatus().catch(
    () => ({ status: "unknown" }) as const,
  );
  lastDeviceStatus.chromeAutofill = status;
  return status;
}

export function preloadDeviceStatus(): void {
  if (Capacitor.getPlatform() !== "android") return;
  const autofill = readAutofillStatus().then((status) =>
    isActiveAutofillService(status) ? readChromeAutofillStatus() : null,
  );
  void Promise.allSettled([readBiometricKeyExists(), readBiometry(), readPasskeyStatus(), autofill]);
}
