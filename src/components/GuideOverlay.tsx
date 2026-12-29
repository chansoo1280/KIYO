import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import Button from "@/components/Button";
import { GUIDE_STEP_TEXT, resolveGuideStep } from "@/onboarding/guideSteps";
import type { GuideStepId } from "@/onboarding/guideSteps";
import { useOnboardingStore } from "@/onboarding/onboardingStore";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import { hasBottomTabs } from "@/utils/bottomTabs";

interface RectState {
  top: number;
  left: number;
  width: number;
  height: number;
}

const sameRect = (a: RectState | null, b: RectState | null) =>
  a !== null &&
  b !== null &&
  a.top === b.top &&
  a.left === b.left &&
  a.width === b.width &&
  a.height === b.height;

export function GuideOverlay() {
  const location = useLocation();
  const status = useOnboardingStore((s) => s.status);
  const doneNoticeVisible = useOnboardingStore((s) => s.doneNoticeVisible);
  const editStep = useOnboardingStore((s) => s.editStep);
  const accountCount = useAccountStore((s) => s.accounts.length);
  const [, setTick] = useState(0);
  const [rect, setRect] = useState<RectState | null>(null);
  const [bubbleHeight, setBubbleHeight] = useState(120);
  const bubbleRef = useRef<HTMLElement>(null);

  const active = status === "guide" || doneNoticeVisible;

  useEffect(() => {
    if (!active || !document.body) return;
    const observer = new MutationObserver(() => {
      setTick((current) => current + 1);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    queueMicrotask(() => {
      setTick((current) => current + 1);
    });
    return () => observer.disconnect();
  }, [active]);

  useEffect(() => {
    const unsubscribe = useSessionStore.subscribe((state, prev) => {
      if (prev.cryptoKey !== null && state.cryptoKey === null) {
        useOnboardingStore.getState().endGuide();
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (location.pathname === "/accounts/new") {
      useOnboardingStore.getState().setEditStep("fields");
    }
  }, [location.pathname]);

  const present = (id: string) =>
    document.querySelector(`[data-guide="${id}"]`) !== null;

  const step: GuideStepId | null =
    status === "guide"
      ? resolveGuideStep({
          pathname: location.pathname,
          present,
          accountCount,
          editStep,
        })
      : null;

  useEffect(() => {
    if (step === "done" && useOnboardingStore.getState().status === "guide") {
      useOnboardingStore.getState().finishWithNotice();
    }
  }, [step]);

  const targetId: string | null =
    step !== null && step !== "done" ? step : null;

  useEffect(() => {
    if (!targetId) {
      return;
    }
    const target = document.querySelector(
      `[data-guide="${targetId}"]`,
    ) as HTMLElement | null;
    if (!target) {
      queueMicrotask(() => {
        setRect(null);
      });
      return;
    }
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView?.({
      block: "center",
      behavior: reduced ? "auto" : "smooth",
    });
    if (targetId !== "vault-pin") {
      const focusable =
        target.tabIndex >= 0
          ? target
          : (target.querySelector(
              "button, input, [tabindex]",
            ) as HTMLElement | null);
      focusable?.focus({ preventScroll: true });
    }
  }, [targetId]);

  useEffect(() => {
    if (!targetId) return;
    const measure = () => {
      const target = document.querySelector(
        `[data-guide="${targetId}"]`,
      ) as HTMLElement | null;
      if (!target) {
        setRect((prev) => (prev === null ? prev : null));
        return;
      }
      const box = target.getBoundingClientRect();
      const next: RectState = {
        top: box.top,
        left: box.left,
        width: box.width,
        height: box.height,
      };
      setRect((prev) => (sameRect(prev, next) ? prev : next));
    };
    measure();
    let frame = 0;
    const followSheet = () => {
      measure();
      frame = requestAnimationFrame(followSheet);
    };
    if (targetId === "template-list") frame = requestAnimationFrame(followSheet);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    const target = document.querySelector(`[data-guide="${targetId}"]`);
    let resizeObserver: ResizeObserver | null = null;
    if (target && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(target);
      const slot = document.querySelector(`[data-guide-slot="${targetId}"]`);
      if (slot) resizeObserver.observe(slot);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
      resizeObserver?.disconnect();
    };
  }, [targetId]);

  useLayoutEffect(() => {
    const height = bubbleRef.current?.offsetHeight ?? 0;
    if (height > 0) {
      setBubbleHeight((prev) => (prev === height ? prev : height));
    }
  }, [step, doneNoticeVisible]);

  if (!active) return null;

  const dialogs = Array.from(
    document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
  );
  const blockedByDialog = dialogs.some(
    (dialog) => dialog.querySelector("[data-guide]") === null,
  );
  if (blockedByDialog) return null;

  const store = useOnboardingStore.getState();

  if (doneNoticeVisible) {
    return (
      <section
        ref={bubbleRef}
        aria-label="시작 안내"
        data-testid="guide-bubble"
        style={{ bottom: hasBottomTabs(location.pathname) ? "calc(96px + env(safe-area-inset-bottom))" : "calc(40px + env(safe-area-inset-bottom))" }}
        className="fixed left-1/2 z-[60] w-[min(352px,calc(100vw-32px))] -translate-x-1/2 rounded-xl border border-[var(--color-accent)] bg-[var(--color-bg)] p-4 text-left text-sm text-[var(--color-text-h)] shadow-md"
      >
        <p aria-live="polite">{GUIDE_STEP_TEXT.done}</p>
        <div className="mt-3 flex justify-end">
          <Button
            type="button"
            variant="primary"
            onClick={() => store.dismissDoneNotice()}
            label="확인"
            className="min-h-[44px]"
          />
        </div>
      </section>
    );
  }

  if (!targetId || !rect) return null;

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const bubbleWidth = Math.min(352, viewportWidth - 32);
  const spaceBelow = viewportHeight - (rect.top + rect.height + 8);
  const spaceAbove = rect.top - 8;
  let bubbleTop: number;
  if (spaceBelow >= bubbleHeight + 16) {
    bubbleTop = rect.top + rect.height + 16;
  } else if (spaceAbove >= bubbleHeight + 16) {
    bubbleTop = rect.top - bubbleHeight - 16;
  } else {
    bubbleTop = viewportHeight - bubbleHeight - 16;
  }
  bubbleTop = Math.max(16, bubbleTop);
  const center = rect.left + rect.width / 2;
  const bubbleLeft = Math.min(
    Math.max(center - bubbleWidth / 2, 16),
    Math.max(16, viewportWidth - bubbleWidth - 16),
  );

  const isTemplateStep = targetId === "template-list";
  const slot = document.querySelector(`[data-guide-slot="${targetId}"]`);

  const bubble = (
      <section
        ref={bubbleRef}
        aria-label="시작 안내"
        data-testid="guide-bubble"
        className={`rounded-xl border border-[var(--color-accent)] bg-[var(--color-bg)] p-4 text-left text-sm text-[var(--color-text-h)] ${
          slot
            ? "relative z-[60] mt-2 mb-4"
            : "fixed z-[60] max-w-[min(352px,calc(100vw-32px))] shadow-md"
        }`}
        style={slot ? undefined : { top: bubbleTop, left: bubbleLeft, width: bubbleWidth }}
      >
        <p aria-live="polite">{GUIDE_STEP_TEXT[step as GuideStepId]}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => store.endGuide()}
            label="안내 그만 보기"
            className="min-h-[44px]"
          />
          {step === "account-fields" && (
            <Button
              type="button"
              variant="primary"
              onClick={() => store.setEditStep("save")}
              label="다음"
              className="min-h-[44px]"
            />
          )}
        </div>
      </section>
  );

  return (
    <>
      <div
        data-testid="guide-highlight"
        aria-hidden="true"
        className={`pointer-events-none fixed rounded-2xl ${
          isTemplateStep ? "z-[55]" : "z-40 transition-all duration-200 motion-reduce:transition-none"
        }`}
        style={{
          top: rect.top - 8,
          left: rect.left - 8,
          width: rect.width + 16,
          height: rect.height + 16,
          boxShadow: isTemplateStep
            ? undefined
            : "0 0 0 9999px rgba(0,0,0,0.2)",
          outline: "2px solid var(--color-accent)",
        }}
      />
      {slot ? createPortal(bubble, slot) : bubble}
    </>
  );
}

export default GuideOverlay;
