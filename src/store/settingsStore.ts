import { create } from "zustand";
import { persist, createJSONStorage, devtools } from "zustand/middleware";
import type { FontSize } from "@/models/account";

export type AutoLockTimeout = "none" | "1m" | "10m" | "30m";

export interface SettingsState {
  theme: "light" | "dark";
  fontSize: FontSize;
  autoLockTimeout: AutoLockTimeout;
  autofillEnabled: boolean;
  autoBackupEnabled: boolean;
  autoBackupUri: string | null;
  autoBackupNotice: "permissionRevoked" | null;
  setTheme: (theme: "light" | "dark") => Promise<void>;
  toggleTheme: () => Promise<void>;
  setFontSize: (fontSize: FontSize) => Promise<void>;
  setAutoLockTimeout: (timeout: AutoLockTimeout) => Promise<void>;
  setAutofillEnabled: (enabled: boolean) => Promise<void>;
  setAutoBackupEnabled: (enabled: boolean) => Promise<void>;
  setAutoBackupUri: (uri: string | null) => Promise<void>;
  setAutoBackupNotice: (notice: "permissionRevoked" | null) => void;
}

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
        autofillEnabled: false,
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

        setAutofillEnabled: async (enabled: boolean) => {
          set({ autofillEnabled: enabled });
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
          autofillEnabled: state.autofillEnabled,
          autoBackupEnabled: state.autoBackupEnabled,
          autoBackupUri: state.autoBackupUri,
          autoBackupNotice: state.autoBackupNotice,
        }),
      },
    ),
    { name: "settings-store" },
  ),
);