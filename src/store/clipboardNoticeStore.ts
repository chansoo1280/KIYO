import { create } from "zustand";

interface ClipboardNoticeState {
  shownAt: number | null;
  show: () => void;
  hide: () => void;
}

export const useClipboardNoticeStore = create<ClipboardNoticeState>()((set) => ({
  shownAt: null,
  show: () => set({ shownAt: Date.now() }),
  hide: () => set({ shownAt: null }),
}));
