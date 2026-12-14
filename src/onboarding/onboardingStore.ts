import { create } from "zustand";

export type OnboardingStatus = "intro" | "guide" | "done";
export type EditGuideStep = "fields" | "save";
export const ONBOARDING_STORAGE_KEY = "kiyo_onboarding";

interface OnboardingState {
  status: OnboardingStatus;
  editStep: EditGuideStep;
  doneNoticeVisible: boolean;
  finishIntro: () => void;
  endGuide: () => void;
  finishWithNotice: () => void;
  dismissDoneNotice: () => void;
  setEditStep: (step: EditGuideStep) => void;
}

export function readOnboardingStatus(): OnboardingStatus {
  try {
    const value = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (value === "guide" || value === "done") {
      return value;
    }
    return "intro";
  } catch {
    return "done";
  }
}

function persistStatus(status: OnboardingStatus): void {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, status);
  } catch {
    return;
  }
}

export const useOnboardingStore = create<OnboardingState>()((set) => ({
  status: readOnboardingStatus(),
  editStep: "fields",
  doneNoticeVisible: false,
  finishIntro: () => {
    persistStatus("guide");
    set({ status: "guide" });
  },
  endGuide: () => {
    set((state) => {
      if (state.status === "done") {
        return state;
      }
      persistStatus("done");
      return { status: "done", doneNoticeVisible: false };
    });
  },
  finishWithNotice: () => {
    set((state) => {
      if (state.status === "done") {
        return state;
      }
      persistStatus("done");
      return { status: "done", doneNoticeVisible: true };
    });
  },
  dismissDoneNotice: () => {
    set({ doneNoticeVisible: false });
  },
  setEditStep: (step) => {
    set({ editStep: step });
  },
}));
