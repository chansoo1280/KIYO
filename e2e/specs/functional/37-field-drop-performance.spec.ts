import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "../../fixtures/onboarding.fixture";

const handle = (page: Page, name: string) => page.getByRole("button", { name: name + " 순서 드래그", exact: true });

async function prepareVault(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "파일 만들기", exact: true }).click();
  await page.getByLabel("파일 이름", { exact: true }).fill("drop-performance");
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByRole("button", { name: "비밀번호 없이 만들기", exact: true }).click();
}

async function prepareAccount(page: Page, fieldCount = 3) {
  await prepareVault(page);
  await page.getByRole("button", { name: "계정 추가", exact: true }).first().click();
  await page.getByRole("dialog").filter({ hasText: "템플릿 선택" }).getByRole("button", { name: /^로그인 / }).click();
  await page.getByLabel("제목", { exact: true }).fill("드롭 성능 합성 계정");
  await page.getByLabel("아이디/이메일 내용", { exact: true }).fill("test@example.test");
  await page.getByLabel("비밀번호 내용", { exact: true }).fill("synthetic-only");
  for (let i = 3; i < fieldCount; i++) {
    await page.getByRole("button", { name: "항목 추가", exact: true }).click();
    await page.getByLabel("항목 이름", { exact: true }).fill("합성 항목 " + (i + 1));
    await page.getByRole("button", { name: "항목 변경 완료", exact: true }).click();
  }
}

async function prepareTemplate(page: Page) {
  await prepareVault(page);
  await page.getByRole("button", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: /로그인/ }).click();
  await expect(page.getByRole("heading", { name: "템플릿 수정" })).toBeVisible();
}

async function cardGeometry(locator: Locator) {
  return locator.evaluate((button) => {
    const card = button.parentElement!;
    const slot = card.parentElement!;
    const c = card.getBoundingClientRect();
    const s = slot.getBoundingClientRect();
    return { top: c.top, left: c.left, height: c.height, slotTop: s.top, slotLeft: s.left, position: getComputedStyle(card).position };
  });
}

interface DropSample { elapsed: number; maxFrameGap: number; durations: number[]; stationary: boolean }

async function moveAndRelease(page: Page, offset: number, cpuRate = 1): Promise<DropSample> {
  const source = handle(page, "아이디/이메일");
  const neighbor = handle(page, "비밀번호");
  await source.scrollIntoViewIfNeeded();
  await source.evaluate((button) => window.scrollBy(0, button.getBoundingClientRect().top - 240));
  const from = await source.boundingBox();
  if (!from) throw new Error("Drag handle not visible");
  const first = await cardGeometry(source);
  const next = await cardGeometry(neighbor);
  const x = Math.round(from.x + from.width / 2);
  const y = Math.round(from.y + from.height / 2);
  const cdp = await page.context().newCDPSession(page);
  try {
    if (cpuRate > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await expect.poll(async () => (await cardGeometry(source)).position).toBe("fixed");
    let currentY = y;
    const distance = next.top - first.top;
    for (let step = 1; step <= 12; step++) {
      currentY = Math.round(y + distance * step / 12);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: currentY }] });
    }
    await expect.poll(async () => (await cardGeometry(source)).slotTop - first.slotTop).toBeGreaterThan(20);
    // Align the visible card to the final slot, or leave a genuine small offset.
    let currentX = x;
    for (let attempt = 0; attempt < 6; attempt++) {
      await page.evaluate(() => new Promise(requestAnimationFrame));
      const g = await cardGeometry(source);
      const dx = g.slotLeft - g.left;
      const dy = g.slotTop - g.top + offset;
      if (Math.max(Math.abs(dx), Math.abs(dy)) <= 1) break;
      currentX = Math.round(currentX + dx);
      currentY = Math.round(currentY + dy);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: currentX, y: currentY }] });
    }
    await expect.poll(async () => {
      const geom = await cardGeometry(source);
      return Math.max(Math.abs(geom.top - geom.slotTop - offset), Math.abs(geom.left - geom.slotLeft));
    }).toBeLessThanOrEqual(1);

    // Observe the actual feedback card, not private React state or fake timers.
    await source.evaluate((button) => {
      const card = button.parentElement!;
      const w = window as Window & { dropSample?: Promise<DropSample> };
      w.dropSample = new Promise((resolve) => {
        document.addEventListener("touchend", () => {
          const start = performance.now();
          let last = start;
          let maxFrameGap = 0;
          let stationary = false;
          const durations = new Set<number>();
          function frame(now: number) {
            maxFrameGap = Math.max(maxFrameGap, now - last);
            last = now;
            for (const animation of card.getAnimations()) {
              if (!(animation.effect instanceof KeyframeEffect)) continue;
              const keys = animation.effect.getKeyframes();
              if (!keys.some((key) => "translate" in key)) continue;
              const duration = animation.effect.getComputedTiming().duration;
              if (typeof duration === "number") durations.add(duration);
              if (keys.length > 1 && keys[0].translate === keys.at(-1)?.translate && typeof duration === "number" && duration > 0) stationary = true;
            }
            if (getComputedStyle(card).position !== "fixed" || now - start > 2000) {
              resolve({ elapsed: now - start, maxFrameGap, durations: [...durations], stationary });
            } else requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        }, { once: true, capture: true });
      });
    });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const sample = await page.evaluate(async () => {
      const pending = (window as Window & { dropSample?: Promise<DropSample> }).dropSample;
      if (!pending) throw new Error("Drop sample was not registered");
      return pending;
    });
    await expect.poll(async () => (await cardGeometry(source)).position).not.toBe("fixed");
    expect(await handle(page, "비밀번호").evaluate((b) => b.getBoundingClientRect().top)).toBeLessThan(await source.evaluate((b) => b.getBoundingClientRect().top));
    return sample;
  } finally {
    if (cpuRate > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await cdp.detach();
  }
}

test.describe("필드 드롭 성능 회귀", () => {
  test.use({ viewport: { width: 390, height: 840 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });

  test("계정: 도착한 위치에서 놓으면 불필요한 애니메이션이 없고 값은 보존된다", async ({ page }, testInfo) => {
    await prepareAccount(page);
    const sample = await moveAndRelease(page, 0);
    await testInfo.attach("drop-timing", { body: JSON.stringify(sample), contentType: "application/json" });
    expect(sample.stationary).toBe(false);
    expect(sample.durations).toEqual([]);
    // Timing guard is deliberately loose on shared CI; the animation budget
    // above is deterministic and catches the old 250ms wait independently.
    expect(sample.elapsed).toBeLessThan(350);
    await expect(page.getByLabel("아이디/이메일 내용", { exact: true })).toHaveValue("test@example.test");
    await expect(page.getByLabel("비밀번호 내용", { exact: true })).toHaveValue("synthetic-only");
  });

  test("템플릿: 자리와 어긋나게 놓으면 130ms 이내의 실제 이동만 실행한다", async ({ page }, testInfo) => {
    await prepareTemplate(page);
    await page.getByLabel("아이디/이메일 기본값", { exact: true }).fill("test@example.test");
    const sample = await moveAndRelease(page, -25);
    await testInfo.attach("drop-timing", { body: JSON.stringify(sample), contentType: "application/json" });
    expect(sample.stationary).toBe(false);
    expect(sample.durations.length).toBeGreaterThan(0);
    expect(Math.max(...sample.durations)).toBeLessThanOrEqual(130);
    expect(sample.elapsed).toBeLessThan(500);
    await expect(page.getByLabel("아이디/이메일 기본값", { exact: true })).toHaveValue("test@example.test");
  });

  for (const fieldCount of [9, 30]) {
    test("저성능 환경: " + fieldCount + "개 항목에서도 제자리 드롭을 기다리지 않는다", async ({ page }, testInfo) => {
      test.setTimeout(90_000);
      await prepareAccount(page, fieldCount);
      const sample = await moveAndRelease(page, 0, 4);
      await testInfo.attach("drop-timing", { body: JSON.stringify(sample), contentType: "application/json" });
      expect(sample.stationary).toBe(false);
      expect(sample.durations).toEqual([]);
      // Slow CPU / shared runner can stretch RAF; assert the invariant and a
      // broad hang guard rather than fragile device-specific frame rates.
      expect(sample.elapsed).toBeLessThan(1000);
      await expect(page.getByLabel("아이디/이메일 내용", { exact: true })).toHaveValue("test@example.test");
      await expect(page.getByRole("button", { name: "합성 항목 " + fieldCount + " 순서 드래그", exact: true })).toHaveCount(1);
    });
  }

  test("동작 줄이기: 이동량이 있어도 드롭 애니메이션을 생략한다", async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await prepareTemplate(page);
    const sample = await moveAndRelease(page, -25);
    await testInfo.attach("drop-timing", { body: JSON.stringify(sample), contentType: "application/json" });
    expect(sample.durations.filter((ms) => ms > 0)).toEqual([]);
    expect(sample.elapsed).toBeLessThan(350);
  });
});
