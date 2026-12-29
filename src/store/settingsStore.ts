import { create } from "zustand";
import { persist, createJSONStorage, devtools } from "zustand/middleware";
import type { FontSize } from "@/models/account";

export type AutoLockTimeout = "none" | "1m" | "10m" | "30m";

export interface SettingsState {
  theme: "light" | "dark";
  fontSize: FontSize;
  autoLockTimeout: AutoLockTimeout;
  autofillEnabledFiles: string[];
  passkeyDisabledFiles: string[];
  askToSaveLogins: boolean;
  keyboardSuggestions: boolean;
  autoBackupEnabled: boolean;
  autoBackupUri: string | null;
  autoBackupNotice: "permissionRevoked" | null;
  setTheme: (theme: "light" | "dark") => Promise<void>;
  toggleTheme: () => Promise<void>;
  setFontSize: (fontSize: FontSize) => Promise<void>;
  setAutoLockTimeout: (timeout: AutoLockTimeout) => Promise<void>;
  setAutofillEnabled: (fileName: string, enabled: boolean) => void;
  setAskToSaveLogins: (ask: boolean) => void;
  setKeyboardSuggestions: (enabled: boolean) => void;
  setPasskeyEnabled: (fileName: string, enabled: boolean) => void;
  renamePasskeyFile: (oldName: string, newName: string) => void;
  renameAutofillFile: (oldName: string, newName: string) => void;
  setAutoBackupEnabled: (enabled: boolean) => Promise<void>;
  setAutoBackupUri: (uri: string | null) => Promise<void>;
  setAutoBackupNotice: (notice: "permissionRevoked" | null) => void;
}

export const isAutofillEnabledForFile = (
  state: Pick<SettingsState, "autofillEnabledFiles">,
  fileName: string | null,
): boolean => fileName !== null && state.autofillEnabledFiles.includes(fileName);

export const isPasskeyEnabledForFile = (
  state: Pick<SettingsState, "passkeyDisabledFiles">,
  fileName: string | null,
): boolean => fileName !== null && !state.passkeyDisabledFiles.includes(fileName);

const readActiveFileName = (): string | null => {
  try {
    const name: unknown = JSON.parse(localStorage.getItem("kiyo-session") ?? "null")?.state
      ?.activeFileName;
    return typeof name === "string" ? name : null;
  } catch {
    return null;
  }
};

// 참고: docs/specs/016-autofill-auto-sync/spec.md FR-013
const migrateAutofillEnabled = (persisted: unknown): unknown => {
  if (!persisted || typeof persisted !== "object" || "autofillEnabledFiles" in persisted) {
    return persisted;
  }
  const { autofillEnabled, ...rest } = persisted as Record<string, unknown>;
  const activeFileName = autofillEnabled === true ? readActiveFileName() : null;
  return { ...rest, autofillEnabledFiles: activeFileName ? [activeFileName] : [] };
};

const systemTheme = (): "light" | "dark" =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";

const applyThemeClass = (theme: "light" | "dark") => {
  const html = document.documentElement;
  html.classList.remove("light", "dark");
  html.classList.add(theme);
};

export const useSettingsStore = create<SettingsState>()(
  devtools(
    persist(
      (set, get) => ({
        theme: systemTheme(),
        fontSize: "medium" as FontSize,
        autoLockTimeout: "30m" as AutoLockTimeout,
        autofillEnabledFiles: [],
        passkeyDisabledFiles: [],
        askToSaveLogins: true,
        keyboardSuggestions: true,
        autoBackupEnabled: false,
        autoBackupUri: null,
        autoBackupNotice: null,

        setTheme: async (theme: "light" | "dark") => {
          set({ theme });
          applyThemeClass(theme);
        },

        toggleTheme: async () => {
          const newTheme = get().theme === "light" ? "dark" : "light";
          await get().setTheme(newTheme);
        },

        setFontSize: async (fontSize: FontSize) => {
          set({ fontSize });
          const fontSizeClass =
            fontSize === "small" ? "sm" : fontSize === "medium" ? "base" : "lg";
          document.documentElement.classList.remove(
            "text-size-sm",
            "text-size-base",
            "text-size-lg",
          );
          document.documentElement.classList.add(`text-size-${fontSizeClass}`);
        },

        setAutoLockTimeout: async (timeout: AutoLockTimeout) => {
          set({ autoLockTimeout: timeout });
        },

        setAutofillEnabled: (fileName, enabled) => {
          const others = get().autofillEnabledFiles.filter((name) => name !== fileName);
          set({ autofillEnabledFiles: enabled ? [...others, fileName] : others });
        },

        setPasskeyEnabled: (fileName, enabled) => {
          const others = get().passkeyDisabledFiles.filter((name) => name !== fileName);
          set({ passkeyDisabledFiles: enabled ? others : [...others, fileName] });
        },

        renamePasskeyFile: (oldName, newName) => set((state) => {
          const rest = state.passkeyDisabledFiles.filter(name => name !== oldName && name !== newName);
          return { passkeyDisabledFiles: state.passkeyDisabledFiles.includes(oldName) ? [...rest, newName] : rest };
        }),

        setAskToSaveLogins: (ask) => {
          set({ askToSaveLogins: ask });
        },

        setKeyboardSuggestions: (enabled) => {
          set({ keyboardSuggestions: enabled });
        },

        renameAutofillFile: (oldName, newName) => {
          const enabled = get().autofillEnabledFiles.includes(oldName);
          get().setAutofillEnabled(oldName, false);
          get().setAutofillEnabled(newName, enabled);
        },

        setAutoBackupEnabled: async (enabled: boolean) => {
          set({ autoBackupEnabled: enabled });
        },

        setAutoBackupUri: async (uri: string | null) => {
          set({ autoBackupUri: uri });
        },

        setAutoBackupNotice: (notice: "permissionRevoked" | null) => {
          set({ autoBackupNotice: notice });
        },
      }),
      {
        name: "kiyo-settings",
        version: 1,
        migrate: migrateAutofillEnabled as (state: unknown) => SettingsState,
        storage: createJSONStorage(() => localStorage),
        onRehydrateStorage: () => (state) => {
          if (state) {
            applyThemeClass(state.theme);
            const fontSize = state.fontSize;
            const fontSizeClass =
              fontSize === "small"
                ? "sm"
                : fontSize === "medium"
                  ? "base"
                  : "lg";
            document.documentElement.classList.remove(
              "text-size-sm",
              "text-size-base",
              "text-size-lg",
            );
            document.documentElement.classList.add(
              `text-size-${fontSizeClass}`,
            );
          }
        },
        partialize: (state) => ({
          theme: state.theme,
          fontSize: state.fontSize,
          autoLockTimeout: state.autoLockTimeout,
          autofillEnabledFiles: state.autofillEnabledFiles,
          passkeyDisabledFiles: state.passkeyDisabledFiles,
          askToSaveLogins: state.askToSaveLogins,
          keyboardSuggestions: state.keyboardSuggestions,
          autoBackupEnabled: state.autoBackupEnabled,
          autoBackupUri: state.autoBackupUri,
          autoBackupNotice: state.autoBackupNotice,
        }),
      },
    ),
    { name: "settings-store" },
  ),
);