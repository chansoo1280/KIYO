import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { App } from "@capacitor/app";
import Button from "@/components/Button";
import { PageShell } from "@/components/PageShell";
import { INTRO_SLIDES } from "@/onboarding/introSlides";
import { useOnboardingStore } from "@/onboarding/onboardingStore";
import { setBackButtonOverride } from "@/navigation/backButtonOverride";

export function IntroPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromSettings = searchParams.get("from") === "settings";
  const finishIntro = useOnboardingStore((s) => s.finishIntro);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pointerStartRef = useRef<number | null>(null);
  const mountedRef = useRef(false);

  const slide = INTRO_SLIDES[index];
  const isLast = index === INTRO_SLIDES.length - 1;

  useEffect(() => {
    indexRef.current = index;
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
  }, [index]);

  useEffect(() => {
    setBackButtonOverride(() => {
      if (indexRef.current > 0) {
        setIndex(indexRef.current - 1);
        return true;
      }
      if (fromSettings) {
        navigate("/settings/guide", { replace: true });
        return true;
      }
      void App.exitApp();
      return true;
    });
    return () => {
      setBackButtonOverride(null);
    };
  }, [fromSettings, navigate]);

  const finish = () => {
    if (fromSettings) {
      navigate("/settings/guide", { replace: true });
      return;
    }
    finishIntro();
    navigate("/home", { replace: true });
  };

  const goNext = () => {
    if (!isLast) setIndex((current) => current + 1);
  };

  const goPrev = () => {
    if (index > 0) setIndex((current) => current - 1);
  };

  const Icon = slide.Icon;

  return (
    <PageShell>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          onClick={finish}
          label="건너뛰기"
          className="text-sm text-[var(--color-text-muted)]"
        />
      </div>

      <section
        className="flex-1 overflow-y-auto [touch-action:pan-y]"
        onPointerDown={(event) => {
          pointerStartRef.current = event.clientX;
        }}
        onPointerUp={(event) => {
          const start = pointerStartRef.current;
          pointerStartRef.current = null;
          if (start === null) return;
          const diff = event.clientX - start;
          if (diff < -60) goNext();
          else if (diff > 60) goPrev();
        }}
      >
        <div
          key={index}
          className="flex flex-col items-center gap-6 py-8 text-center transition-opacity duration-200 motion-reduce:transition-none"
        >
          <Icon
            className="h-24 w-24 text-[var(--color-accent)]"
            aria-hidden="true"
          />
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-3xl font-semibold text-[var(--color-text-h)] outline-none"
          >
            {slide.title}
          </h1>
          <p className="text-lg font-medium text-[var(--color-accent)]">
            {slide.summary}
          </p>
          <div className="max-w-md space-y-3 text-base leading-7 text-[var(--color-text)]">
            {slide.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </div>
      </section>

      <div className="sr-only" aria-live="polite">
        {`${slide.title}, ${index + 1} / ${INTRO_SLIDES.length}`}
      </div>

      <div className="sticky bottom-0 flex flex-col items-center gap-4 bg-[var(--color-bg)] py-4">
        <div className="flex items-center gap-2" aria-hidden="true">
          {INTRO_SLIDES.map((item, itemIndex) => (
            <span
              key={item.title}
              className={
                itemIndex === index
                  ? "h-2 w-6 rounded-full bg-[var(--color-accent)]"
                  : "h-2 w-2 rounded-full bg-[var(--color-border)]"
              }
            />
          ))}
        </div>
        <p data-testid="intro-progress" className="text-sm text-[var(--color-text-muted)]">
          {`${index + 1} / ${INTRO_SLIDES.length}`}
        </p>
        <div className="flex w-full max-w-md items-center justify-between gap-3">
          {index > 0 ? (
            <Button
              type="button"
              variant="secondary"
              onClick={goPrev}
              label="이전"
              className="!rounded-full !px-6 !py-3"
            />
          ) : (
            <span aria-hidden="true" />
          )}
          {isLast ? (
            <Button
              type="button"
              variant="primary"
              onClick={finish}
              label="시작하기"
              className="!rounded-full !px-6 !py-3"
            />
          ) : (
            <Button
              type="button"
              variant="primary"
              onClick={goNext}
              label="다음"
              className="!rounded-full !px-6 !py-3"
            />
          )}
        </div>
      </div>
    </PageShell>
  );
}

export default IntroPage;
