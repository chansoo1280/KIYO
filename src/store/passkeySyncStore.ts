import { create } from "zustand";

type Phase = "pending" | "synced" | "failed";
interface PasskeySync {
  phase: Phase;
  revision: number;
  retry: () => void;
}
export const usePasskeySyncStore = create<PasskeySync>()(set => ({
  phase: "pending",
  revision: 0,
  retry: () => set(s => ({ phase: "pending", revision: s.revision + 1 })),
}));
