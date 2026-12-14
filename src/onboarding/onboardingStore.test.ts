import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  ONBOARDING_STORAGE_KEY,
  readOnboardingStatus,
  useOnboardingStore,
} from "@/onboarding/onboardingStore";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  useOnboardingStore.setState({
    status: "intro",
    editStep: "fields",
    doneNoticeVisible: false,
  });
});

describe("readOnboardingStatus", () => {
  it("값이 없으면 intro", () => {
    expect(readOnboardingStatus()).toBe("intro");
  });

  it("이상한 값이면 intro", () => {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "unknown");
    expect(readOnboardingStatus()).toBe("intro");
  });

  it("guide와 done을 그대로 읽는다", () => {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "guide");
    expect(readOnboardingStatus()).toBe("guide");
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "done");
    expect(readOnboardingStatus()).toBe("done");
  });

  it("localStorage 접근이 throw하면 done", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(readOnboardingStatus()).toBe("done");
  });
});

describe("useOnboardingStore", () => {
  it("finishIntro는 guide를 저장한다", () => {
    useOnboardingStore.getState().finishIntro();
    expect(useOnboardingStore.getState().status).toBe("guide");
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("guide");
  });

  it("endGuide는 done을 저장하고 알림을 끈다", () => {
    useOnboardingStore.setState({ status: "guide", doneNoticeVisible: true });
    useOnboardingStore.getState().endGuide();
    expect(useOnboardingStore.getState().status).toBe("done");
    expect(useOnboardingStore.getState().doneNoticeVisible).toBe(false);
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("done");
  });

  it("finishWithNotice는 done과 알림 true를 한 번만 켠다", () => {
    useOnboardingStore.setState({ status: "guide" });
    useOnboardingStore.getState().finishWithNotice();
    expect(useOnboardingStore.getState().status).toBe("done");
    expect(useOnboardingStore.getState().doneNoticeVisible).toBe(true);
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("done");
    useOnboardingStore.getState().dismissDoneNotice();
    useOnboardingStore.getState().finishWithNotice();
    expect(useOnboardingStore.getState().doneNoticeVisible).toBe(false);
  });

  it("이미 done이면 finishWithNotice가 알림을 켜지 않는다", () => {
    useOnboardingStore.setState({ status: "done", doneNoticeVisible: false });
    useOnboardingStore.getState().finishWithNotice();
    expect(useOnboardingStore.getState().doneNoticeVisible).toBe(false);
  });

  it("localStorage.setItem이 throw해도 상태는 바뀐다", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    useOnboardingStore.getState().finishIntro();
    expect(useOnboardingStore.getState().status).toBe("guide");
  });
});
