import { create } from "zustand";
import { devtools } from "zustand/middleware";
import type { Account } from "@/models/account";
import { isAutofillEnabled } from "@/models/account";
import { selectAutofillSyncAccounts } from "@/models/autofillEligibility";
import { useSessionStore } from "@/store/sessionStore";
import { requestSave } from "@/persistence/persistencePort";
import { requestAutofillSync } from "@/persistence/autofillSyncPort";
import { Capacitor } from "@capacitor/core";
import { KiyoAutofill, type SyncAccountsResult } from "@/plugins/kiyoautofill";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import { devLog } from "@/utils/devLog";
import { nextAccountId, withoutPasskeys } from "@/models/passkey";

export interface AccountState {
  accounts: Account[];
  init: (accounts: Account[]) => void;
  getAll: () => Account[];
  addAccount: (account: Omit<Account, "id">, onAdded?: (id: number) => void) => Promise<Account>;
  updateAccount: (account: Account) => Promise<void>;
  deleteAccount: (id: number) => Promise<void>;
  getAccountById: (id: number) => Account | undefined;
  clearAccounts: () => Promise<void>;
  syncToAutofill: (options?: {
    clear?: boolean;
    promptAuth?: boolean;
  }) => Promise<SyncAccountsResult | null>;
  getAutofillAccounts(): Promise<{
    username: string;
    password: string;
    domain: string | null;
    title?: string;
    packageNames?: string[];
    packageName?: string | null;
  }[]>;
  syncStatus: "idle" | "syncing" | "synced" | "failed";
  syncError: string | null;
}

export const useAccountStore = create<AccountState>()(
  devtools(
    (set, get) => ({
      accounts: [],
      syncStatus: "idle",
      syncError: null,

      init: (accounts: Account[]) => {
        set({ accounts });
      },

      getAll: () => get().accounts,

      addAccount: async (account, onAdded) => {
        const newAccount = withoutPasskeys({
          ...account,
          id: nextAccountId(get().accounts),
        });
        set({ syncStatus: "syncing", syncError: null });
        try {
          set((state) => ({ accounts: [newAccount, ...state.accounts] }));
          onAdded?.(newAccount.id);
          await requestSave();
          set({ syncStatus: "synced", syncError: null });
          requestAutofillSync("change");
          return newAccount;
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
          set({ syncStatus: "failed", syncError: message });
          throw error;
        }
      },

      updateAccount: async (account) => {
        const updatedAccount = { ...withoutPasskeys(account), updatedAt: Date.now() };
        set({ syncStatus: "syncing", syncError: null });
        try {
          set((state) => ({
            accounts: state.accounts.map((a) =>
              a.id !== updatedAccount.id ? a : a.passkeys === undefined
                ? updatedAccount
                : { ...updatedAccount, passkeys: a.passkeys }
            ),
          }));
          await requestSave();
          set({ syncStatus: "synced", syncError: null });
          requestAutofillSync("change");
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
          set({ syncStatus: "failed", syncError: message });
          throw error;
        }
      },

      deleteAccount: async (id) => {
        set({ syncStatus: "syncing", syncError: null });
        try {
          set((state) => ({
            accounts: state.accounts.filter((a) => a.id !== id),
          }));
          await requestSave();
          set({ syncStatus: "synced", syncError: null });
          requestAutofillSync("change");
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
          set({ syncStatus: "failed", syncError: message });
          throw error;
        }
      },

      clearAccounts: async () => {
        set({ syncStatus: "syncing", syncError: null });
        try {
          set({ accounts: [] });
          await requestSave();
          set({ syncStatus: "synced", syncError: null });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "알 수 없는 오류가 발생했습니다.";
          set({ syncStatus: "failed", syncError: message });
          throw error;
        }
      },

      getAccountById: (id) => get().accounts.find((a) => a.id === id),

      syncToAutofill: async ({ clear = false, promptAuth = true } = {}) => {
        if (Capacitor.getPlatform() !== "android") return null;

        try {
          const accounts = clear ? [] : selectAutofillSyncAccounts(get().accounts);
          const result = await KiyoAutofill.syncAccountsFromReact({
            accountsJson: JSON.stringify(accounts.map(withoutPasskeys)),
            promptAuth,
          });
          devLog.log(
            `[Autofill] Synced ${result.syncedCount} accounts, ${result.errorCount} errors`
          );
          return result;
        } catch (error) {
          recordError(error, "autofill-sync");
          useSessionStore.getState().setSyncError(mapError(error));
          devLog.error(
            "[Autofill] Failed to sync accounts:",
            error instanceof Error ? error.message : String(error),
            error
          );
          return null;
        }
      },

      getAutofillAccounts: async () => {
        const accounts = get().accounts;
        const autofillAccounts = [];

        for (const account of accounts) {
          if (!isAutofillEnabled(account)) continue;
          let username = "";
          let password = "";

          for (const field of account.fields) {
            if (field.type === "email" || field.type === "text") {
              if (!username || field.type === "email") {
                username = field.value;
              }
            } else if (field.type === "password") {
              password = field.value;
            }
          }

          if (!username || !password) {
            continue;
          }

          let domain = account.domain ?? null;
          if (!domain && account.websiteUrl) {
            try {
              const url = new URL(account.websiteUrl);
              domain = url.hostname;
            } catch {
            }
          }

          const packageNames = account.packageNames ?? [];
          const packageName = account.packageName ?? null;

          autofillAccounts.push({
            username,
            password,
            domain,
            title: account.title,
            packageNames,
            packageName,
          });
        }

        return autofillAccounts;
      },
    }),
    { name: "AccountStore", enabled: false }
  )
);

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__KIYO_DEBUG__ = {
    ...((window as unknown as Record<string, unknown>).__KIYO_DEBUG__ ?? {}),
    getAccountStore: () => {
      const state = useAccountStore.getState();
      return {
        accountsCount: state.accounts.length,
        accounts: state.accounts.map(withoutPasskeys),
      };
    },
    __seedAccounts: (accounts: Account[]) => {
      useAccountStore.getState().init(accounts.map(withoutPasskeys));
    },
    __requestSave: () => requestSave(),
  };
}
