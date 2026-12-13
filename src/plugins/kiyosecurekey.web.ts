import { WebPlugin } from "@capacitor/core";
import type {
  KiyoSecureKeyPlugin,
  StoreKeyOptions,
  UnlockKeyResult,
  HasKeyResult,
  BiometryAvailability,
} from "@/plugins/kiyosecurekey";
import { devLog } from "@/utils/devLog";

export class KiyoSecureKeyWeb extends WebPlugin implements KiyoSecureKeyPlugin {
  async storeKey(_options: StoreKeyOptions): Promise<void> {
    void _options;
    devLog.warn("KiyoSecureKey: storeKey not available on web");
  }

  async unlockKeyWithBiometric(): Promise<UnlockKeyResult> {
    devLog.warn("KiyoSecureKey: unlockKeyWithBiometric not available on web");
    throw new Error("Biometric authentication not available on web");
  }

  async deleteKey(): Promise<void> {
    devLog.warn("KiyoSecureKey: deleteKey not available on web");
  }

  async hasKey(): Promise<HasKeyResult> {
    devLog.warn("KiyoSecureKey: hasKey not available on web");
    return { exists: false };
  }

  async isBiometryAvailable(): Promise<BiometryAvailability> {
    devLog.warn("KiyoSecureKey: isBiometryAvailable not available on web");
    return { available: false, type: "none" };
  }
}