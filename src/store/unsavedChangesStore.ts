import { create } from "zustand";

export interface UnsavedChangesState {
  saveFailed: boolean;
  saveError: string | null;
  failureCount: number;
  lostOnLock: boolean;
  markSaveFailed: (message: string) => void;
  markSaved: () => void;
  markLostOnLock: () => void;
  clearLostNotice: () => void;
  reset: () => void;
}

export const useUnsavedChangesStore = create<UnsavedChangesState>()((set) => ({
  saveFailed: false,
  saveError: null,
  failureCount: 0,
  lostOnLock: false,
  markSaveFailed: (message) =>
    set((state) => ({
      saveFailed: true,
      saveError: message,
      failureCount: state.failureCount + 1,
    })),
  markSaved: () => set({ saveFailed: false, saveError: null }),
  markLostOnLock: () => set({ saveFailed: false, saveError: null, lostOnLock: true }),
  clearLostNotice: () => set({ lostOnLock: false }),
  reset: () => set({ saveFailed: false, saveError: null, lostOnLock: false }),
}));
