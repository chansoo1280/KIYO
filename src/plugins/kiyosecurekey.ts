import { registerPlugin } from "@capacitor/core";

export interface StoreKeyOptions {
  key: string;
}

export interface UnlockKeyResult {
  key: string;
}

export interface HasKeyResult {
  exists: boolean;
}

export interface BiometryAvailability {
  available: boolean;
  type: "fingerprint" | "face" | "none";
}

export interface KiyoSecureKeyPlugin {
  storeKey(options: StoreKeyOptions): Promise<void>;
  unlockKeyWithBiometric(): Promise<UnlockKeyResult>;
  deleteKey(): Promise<void>;
  hasKey(): Promise<HasKeyResult>;
  isBiometryAvailable(): Promise<BiometryAvailability>;
}

const KiyoSecureKey = registerPlugin<KiyoSecureKeyPlugin>("KiyoSecureKey", {
  web: () => import("./kiyosecurekey.web").then((m) => new m.KiyoSecureKeyWeb()),
});

export { KiyoSecureKey };