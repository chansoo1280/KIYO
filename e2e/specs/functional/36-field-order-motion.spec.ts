import { expect, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { createVault } from '../../utils/vault-creation';

const fieldNames = ['아이디/이메일', '비밀번호', '메모'];
const handle = (page: Page, name: string) => page.getByRole('button', { name: `${name} 순서 드래그`, exact: true });
const arrow = (page: Page, name: string, direction: '위로' | '아래로') =>
  page.getByRole('button', { name: `${name} ${direction} 이동`, exact: true });
const order = (page: Page) => page.getByRole('button', { name: / 순서 드래그$/ }).evaluateAll((nodes) =>
  nodes.map((node) => node.getAttribute('aria-label')?.replace(/ 순서 드래그$/, '')));

type Motion = { start: number[]; frames: number[][]; end: number[]; animations: number };

async function observeMotion(page: Page, action: () => Promise<void>): Promise<Motion> {
  const result = page.evaluate(async (names) => {
    const buttons = names.map((name) => document.querySelector<HTMLButtonElement>(`[aria-label="${name} 순서 드래그"]`)!);
    const positions = () => buttons.map((button) => button.getBoundingClientRect().top + window.scrollY);
    const start = positions();
    const frames: number[][] = [];
    let animations = 0;
    await new Promise<void>((resolve) => {
      const startTime = performance.now();
      const frame = () => {
        frames.push(positions());
        animations = Math.max(animations, ...buttons.map((button) => {
          let count = 0;
          for (let element: HTMLElement | null = button; element; element = element.parentElement) {
            count += element.getAnimations().filter((animation) =>
              animation.playState === 'running' && animation.effect instanceof KeyframeEffect &&
              animation.effect.getKeyframes().some((keyframe) => 'translate' in keyframe) &&
              Number(animation.effect.getTiming().duration) > 0).length;
          }
          return count;
        }));
        if (performance.now() - startTime < 700) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
    return { start, frames, end: positions(), animations };
  }, fieldNames.slice(0, 2));
  await action();
  return result;
}

function expectSwapMotion(motion: Motion) {
  expect(motion.animations).toBeGreaterThan(0);
  expect(motion.start[0]).toBeLessThan(motion.start[1]);
  expect(motion.end[0]).toBeGreaterThan(motion.end[1]);
  for (const index of [0, 1]) {
    const lo = Math.min(motion.start[index], motion.end[index]);
    const hi = Math.max(motion.start[index], motion.end[index]);
    expect(motion.frames.some((frame) => frame[index] > lo + 3 && frame[index] < hi - 3)).toBe(true);
  }
}

async function openLoginTemplate(page: Page) {
  await page.getByRole('button', { name: /로그인.*필드 3개/ }).click();
  await expect(page.getByRole('heading', { name: '템플릿 수정' })).toBeVisible();
}

async function prepareTemplate(page: Page) {
  await page.goto('/');
  await createVault(page, { fileName: 'order-motion-template', encrypted: false });
  await page.getByRole('button', { name: '템플릿', exact: true }).click();
  await openLoginTemplate(page);
  await expect.poll(() => order(page)).toEqual(fieldNames);
}

test.use({ viewport: { width: 820, height: 1250 }, colorScheme: 'light', reducedMotion: 'no-preference' });

test('템플릿 위아래 버튼은 두 항목이 움직이며 순서를 바꾸고 기본값과 포커스를 유지한다', async ({ page }) => {
  await prepareTemplate(page);
  await page.getByLabel('아이디/이메일 기본값', { exact: true }).fill('default@example.test');
  const down = arrow(page, fieldNames[0], '아래로');
  await expect(arrow(page, fieldNames[0], '위로')).toBeDisabled();
  await expect(arrow(page, fieldNames[2], '아래로')).toBeDisabled();
  await down.scrollIntoViewIfNeeded();
  expectSwapMotion(await observeMotion(page, () => down.click()));
  await expect.poll(() => order(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
  await expect(down).toBeFocused();
  await expect(page.getByLabel('아이디/이메일 기본값', { exact: true })).toHaveValue('default@example.test');

  await arrow(page, fieldNames[0], '위로').click();
  await expect.poll(() => order(page)).toEqual(fieldNames);
  await expect(arrow(page, fieldNames[0], '위로')).toBeDisabled();
  await expect(handle(page, fieldNames[0])).toBeFocused();
  // Keyboard operation and immediate save preserve the new order.
  await handle(page, fieldNames[0]).press('ArrowDown');
  await expect.poll(() => order(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
  await expect(handle(page, fieldNames[0])).toBeFocused();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await openLoginTemplate(page);
  await expect.poll(() => order(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
  await expect(page.getByLabel('아이디/이메일 기본값', { exact: true })).toHaveValue('default@example.test');
});

test('계정 필드 아래 버튼도 위치와 값을 유지하며 이동하고 저장된다', async ({ page }) => {
  await page.goto('/');
  await createVault(page, { fileName: 'order-motion-account', encrypted: false });
  await page.getByRole('button', { name: /계정 추가/ }).first().click();
  await page.getByRole('dialog').filter({ hasText: '템플릿 선택' }).getByRole('button', { name: '로그인' }).click();
  await expect.poll(() => order(page)).toEqual(fieldNames);
  await page.getByLabel('제목', { exact: true }).fill('순서 이동 검증');
  await page.getByLabel('아이디/이메일 내용', { exact: true }).fill('motion@example.test');
  await page.getByLabel('비밀번호 내용', { exact: true }).fill('synthetic-value');
  await page.getByLabel('메모 내용', { exact: true }).fill('합성 메모');
  const down = arrow(page, fieldNames[0], '아래로');
  await down.scrollIntoViewIfNeeded();
  expectSwapMotion(await observeMotion(page, () => down.click()));
  await expect.poll(() => order(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
  await expect(down).toBeFocused();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.getByRole('button', { name: '수정', exact: true }).click();
  await expect.poll(() => order(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
  await expect(page.getByLabel('아이디/이메일 내용', { exact: true })).toHaveValue('motion@example.test');
  await expect(page.getByLabel('비밀번호 내용', { exact: true })).toHaveValue('synthetic-value');
  await expect(page.getByLabel('메모 내용', { exact: true })).toHaveValue('합성 메모');
});

test('동작 줄이기가 켜진 경우 순서는 바뀌되 위치 이동 애니메이션은 생략한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await prepareTemplate(page);
  const down = arrow(page, fieldNames[0], '아래로');
  await down.scrollIntoViewIfNeeded();
  const motion = await observeMotion(page, () => down.click());
  expect(motion.animations).toBe(0);
  expect(motion.start[0]).toBeLessThan(motion.start[1]);
  expect(motion.end[0]).toBeGreaterThan(motion.end[1]);
  await expect.poll(() => order(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
});
