import { expect, type Page } from "@playwright/test";
import { test } from "../../fixtures/onboarding.fixture";

const title = "성능 측정용 계정 1";
type Timing = { first: number | null; settled: number; frameGaps: number[]; };

async function instrumentOpen(page: Page) {
  await page.evaluate(() => {
    const key = "__sheetTiming" as const;
    const timingWindow = window as Window & { [key]?: Timing };
    delete timingWindow[key];
    document.addEventListener("click", () => {
      const start = performance.now();
      let first: number | null = null;
      let last = start;
      const frameGaps: number[] = [];
      let ended = false;

      const finish = (event: TransitionEvent) => {
        const target = event.target;
        if (!(target instanceof HTMLElement) || target.getAttribute("role") !== "dialog" || event.propertyName !== "transform") return;
        ended = true;
        document.removeEventListener("transitionend", finish, true);
        // Include the elapsed time through the last frame of the transition.
        frameGaps.push(performance.now() - last);
        timingWindow[key] = { first, settled: performance.now() - start, frameGaps };
      };
      document.addEventListener("transitionend", finish, true);

      function sample() {
        const now = performance.now();
        frameGaps.push(now - last);
        last = now;
        if (first === null && document.querySelector('[role="dialog"]')) first = now - start;
        if (!ended && now - start < 10000) requestAnimationFrame(sample);
        else document.removeEventListener("transitionend", finish, true);
      }
      requestAnimationFrame(sample);
    }, { capture: true, once: true });
  });
}

async function openAndMeasure(page: Page): Promise<Timing> {
  await instrumentOpen(page);
  await page.getByText(title, { exact: true }).click();
  const dialog = page.getByRole("dialog", { name: title });
  await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
  await page.waitForFunction(() => Boolean((window as Window & { __sheetTiming?: Timing }).__sheetTiming), undefined, { timeout: 10000 });
  const timing = await page.evaluate(() => (window as Window & { __sheetTiming?: Timing }).__sheetTiming!);
  expect(timing.first).not.toBeNull();
  await dialog.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  return timing;
}

test.use({ viewport: { width: 384, height: 796 }, hasTouch: true });
test("100개 계정에서 상세 첫 열기와 반복 열기가 멈추지 않는다", async ({ page }, testInfo) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("button", { name: "파일 만들기" }).click();
  await page.getByRole("textbox").fill("sheet-perf-synthetic");
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByRole("button", { name: "비밀번호 없이 만들기" }).click();
  await page.waitForURL("**/accounts");
  await page.waitForFunction(() => window.__KIYO_DEBUG__?.getSession?.().initialized === true);
  await page.evaluate(async () => {
    const debug = window.__KIYO_DEBUG__!;
    const accounts = Array.from({ length: 100 }, (_, i) => ({
      id: i + 1, templateId: "default-template", title: "성능 측정용 계정 " + (i + 1),
      tags: [], favorite: false, createdAt: 1, updatedAt: 1,
      fields: Array.from({ length: 4 }, (_, j) => ({
        id: "field-" + i + "-" + j, accountId: i + 1,
        label: "항목 " + (j + 1), type: j === 0 ? "email" : j === 1 ? "password" : "text",
        value: "합성 값 " + j, order: j,
      })),
    }));
    debug.__seedAccounts(accounts);
    await debug.__requestSave();
    if (debug.getAccountStore?.().accountsCount !== 100) throw new Error("Synthetic seed failed");
  });
  await page.reload(); // A fresh document; idle warmup may finish before the first tap.
  await expect(page.getByText("계정 100개", { exact: true })).toBeVisible();
  const first = await openAndMeasure(page);
  const warm: Timing[] = [];
  for (let repeat = 0; repeat < 3; repeat += 1) warm.push(await openAndMeasure(page));
  const median = (values: number[]) => [...values].sort((a, b) => a - b)[1];
  const maxGaps = warm.map((timing) => Math.max(...timing.frameGaps));
  await testInfo.attach("sheet-open-timing", {
    body: JSON.stringify({ first, warm, medianWarmMs: median(warm.map(t => t.settled)), medianMaxGapMs: median(maxGaps) }),
    contentType: "application/json",
  });
  // Gross-stop guard only: dev compilation / shared CI resources are variable.
  // Deterministic React render-count regression is separately covered in AppRoutes.test.tsx.
  expect(first.settled).toBeLessThan(10000);
  expect(median(warm.map(timing => timing.settled))).toBeLessThan(3000);
  expect(median(maxGaps)).toBeLessThan(1500);
});


