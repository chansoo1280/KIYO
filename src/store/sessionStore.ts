import { create } from "zustand";
import { persist, createJSONStorage, devtools } from "zustand/middleware";
import { fromBase64 } from "@/crypto/crypto.utils";
import { importKey } from "@/crypto/encryption";

type CryptoKey = globalThis.CryptoKey;

const UNKNOWN_AUTOFILL_SOURCE = "";

const migrateSession = (state: unknown): unknown => {
  if (!state || typeof state !== "object") return state;
  const s = state as Record<string, unknown>;
  if ("lastAutofillAccountCount" in s && !("lastSyncedAutofillCount" in s)) {
    s.lastSyncedAutofillCount = s.lastAutofillAccountCount;
    delete s.lastAutofillAccountCount;
  }
  if (!("autofillSource" in s)) {
    s.autofillSource = s.lastSyncTime ? UNKNOWN_AUTOFILL_SOURCE : null;
  }
  return state;
};

export type LockReason = "auto";

export type AutofillPending = "waiting" | "failed";

export interface AutofillSyncState {
  autofillSource: string | null;
  autofillPending: AutofillPending | null;
  autofillSyncing: boolean;
  autofillFailedAccountIds: number[];
}

export interface SessionState extends AutofillSyncState {
  activeFileName: string | null;
  cryptoKey: CryptoKey | null;
  salt: Uint8Array | null;
  initialized: boolean;
  lockReason: LockReason | null;
  lastSyncError: string | null;
  lastSyncErrorTime: number | null;
  lastSyncTime: number | null;
  lastSyncedAutofillCount: number | null;
  setSession: ({
    fileName,
    cryptoKey,
    salt,
  }: {
    fileName: string | null;
    cryptoKey?: CryptoKey;
    salt?: Uint8Array;
  }) => Promise<void>;
  setCryptoKey: (key: CryptoKey, salt: Uint8Array) => Promise<void>;
  setCryptoKeyFromBase64: (keyBase64: string, salt: Uint8Array) => Promise<void>;
  clearCryptoKey: (reason?: LockReason) => Promise<void>;
  clearSession: () => Promise<void>;
  setSyncError: (error: string | null) => void;
  clearSyncError: () => void;
  setLastSyncTime: (time: number | null) => void;
  setLastSyncedAutofillCount: (count: number | null) => void;
  setAutofillState: (patch: Partial<AutofillSyncState>) => void;
}

export const useSessionStore = create<SessionState>()(
  devtools(
    persist(
      (set) => ({
        activeFileName: null,
        cryptoKey: null,
        salt: null,
        initialized: false,
        lockReason: null,
        lastSyncError: null,
        lastSyncErrorTime: null,
        lastSyncTime: null,
        lastSyncedAutofillCount: null,
        autofillSource: null,
        autofillPending: null,
        autofillSyncing: false,
        autofillFailedAccountIds: [],

        setSession: async ({ fileName, cryptoKey, salt }) => {
          set((state) => ({
            activeFileName: fileName,
            cryptoKey: cryptoKey ?? state.cryptoKey,
            salt: salt ?? state.salt,
            lockReason: cryptoKey ? null : state.lockReason,
            autofillFailedAccountIds:
              fileName === state.activeFileName ? state.autofillFailedAccountIds : [],
          }));
        },

        setCryptoKey: async (key, salt) => {
          set({ cryptoKey: key, salt, lockReason: null });
        },

        setCryptoKeyFromBase64: async (keyBase64, salt) => {
          const keyData = fromBase64(keyBase64);
          const key = await importKey(keyData, "AES-GCM", ["encrypt", "decrypt"]);
          set({ cryptoKey: key, salt, lockReason: null });
        },

        clearCryptoKey: async (reason) => {
          set({ cryptoKey: null, lockReason: reason ?? null, autofillFailedAccountIds: [] });
        },

        clearSession: async () => {
          set({ activeFileName: null, cryptoKey: null, salt: null, initialized: false, lockReason: null, autofillFailedAccountIds: [] });
        },

        setSyncError: (error: string | null) => {
          set({
            lastSyncError: error,
            lastSyncErrorTime: error ? Date.now() : null,
          });
        },

        clearSyncError: () => {
          set({ lastSyncError: null, lastSyncErrorTime: null });
        },

        setLastSyncTime: (time: number | null) => {
          set({ lastSyncTime: time });
        },

        setLastSyncedAutofillCount: (count: number | null) => {
          set({ lastSyncedAutofillCount: count });
        },

        setAutofillState: (patch) => {
          set(patch);
        },
      }),

      {
        name: "kiyo-session",
        storage: createJSONStorage(() => localStorage),
        partialize: (state) => ({
          activeFileName: state.activeFileName,
          salt: state.salt,
          lastSyncTime: state.lastSyncTime,
          lastSyncedAutofillCount: state.lastSyncedAutofillCount,
          autofillSource: state.autofillSource,
          autofillPending: state.autofillPending,
        }),
        version: 1,
        migrate: migrateSession as (state: unknown) => SessionState,
      },
    ),
    { name: "session-store" },
  ),
);

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__KIYO_DEBUG__ = {
    ...((window as unknown as Record<string, unknown>).__KIYO_DEBUG__ ?? {}),
    getSession: () => {
      const state = useSessionStore.getState();
      return {
        activeFileName: state.activeFileName,
        hasCryptoKey: !!state.cryptoKey,
        hasSalt: !!state.salt,
        initialized: state.initialized,
      };
    },
    __setSession: (session: Partial<SessionState>) => {
      useSessionStore.setState((state) => ({ ...state, ...session }));
    },
  };
}