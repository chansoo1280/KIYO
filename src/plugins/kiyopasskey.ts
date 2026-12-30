import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";

interface RequestBase {
  id: string;
  rpId: string;
  remainingMs: number;
  epoch: string | null;
}

export type PasskeyRequest =
  | (RequestBase & { kind: "create"; rpName: string; userHandle: string; userName: string; excludedIds: string[] })
  | (RequestBase & { kind: "get"; credentialId: string; signatureBase: string })
  | (RequestBase & { kind: "unlock" });

export type PasskeyFailure =
  | "duplicate" | "locked" | "vaultChanged" | "noPin" | "noVault" | "disabled"
  | "noCredential" | "cancelled" | "timeout" | "saveFailed" | "signFailed" | "invalidRequest";

export interface PasskeyIndex {
  state: "off" | "ready" | "noPin" | "noVault";
  open: boolean;
  epoch: string;
  entries: { rpId: string; id: string; userName: string }[];
}

interface Result { accepted: boolean }
export type PasskeyOutcome = "pending" | "completed" | "rejected" | "unknown";
export interface PasskeyResult extends Result { outcome: PasskeyOutcome }
interface Completion { id: string; epoch: string }

export interface PasskeyAppList { expiresAt: string; expired: boolean; apps: string[] }

export interface KiyoPasskeyPlugin {
  getStatus(): Promise<{ supported: boolean; enabled: boolean | null; appList?: PasskeyAppList | null }>;
  openSettings(): Promise<Result>;
  getPendingRequest(): Promise<{ request: PasskeyRequest | null }>;
  getRequestOutcome(options: { id: string }): Promise<{ outcome: PasskeyOutcome }>;
  publishVaultState(options: PasskeyIndex): Promise<Result>;
  completeCreate(options: Completion & { credentialId: string; publicX: string; publicY: string }): Promise<PasskeyResult>;
  completeGet(options: Completion & { userHandle: string; signature: string }): Promise<PasskeyResult>;
  completeUnlock(options: Completion): Promise<PasskeyResult>;
  failRequest(options: { id: string; code: PasskeyFailure }): Promise<PasskeyResult>;
  cancelRequest(options: { id: string }): Promise<PasskeyResult>;
  addListener(eventName: "passkeyRequest", listener: () => void): Promise<PluginListenerHandle>;
}

export const KiyoPasskey = registerPlugin<KiyoPasskeyPlugin>("KiyoPasskey");
