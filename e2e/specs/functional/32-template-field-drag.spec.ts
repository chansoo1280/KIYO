import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { createVault } from '../../utils/vault-creation';

const rows = (page: Page) => page.getByTestId('template-field-editor');
const labels = (page: Page) => rows(page).evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.fieldLabel));
const handleOf = (page: Page, label: string) => page.getByRole('button', { name: `${label} 순서 드래그`, exact: true });
const rowOf = (page: Page, label: string) => rows(page).filter({ has: handleOf(page, label) });

async function bounds(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Drag element not visible');
  return rect;
}

async function dragDownOne(page: Page, label: string, nextLabel: string) {
  const source = rowOf(page, label);
  const handle = handleOf(page, label);
  await handle.scrollIntoViewIfNeeded();
  const from = await bounds(handle);
  const next = await bounds(rowOf(page, nextLabel));
  const start = await bounds(source);
  const gap = next.y - (start.y + start.height);
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 18; step++) {
    await page.mouse.move(x, y + (next.height * step) / 18);
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await expect(source).toHaveAttribute('data-dragging', 'true');
  await expect.poll(async () => (await bounds(rowOf(page, nextLabel))).y).toBeLessThan(next.y - 20);
  const slot = page.locator('[data-drop-slot]');
  await expect(slot).toHaveCount(1);
  await expect.poll(async () => {
    const [empty, moved] = [await bounds(slot), await bounds(rowOf(page, nextLabel))];
    return Math.abs(empty.y - (moved.y + moved.height) - gap);
  }).toBeLessThan(1);
  expect((await bounds(slot)).height).toBeCloseTo((await bounds(source)).height, 0);
  await page.mouse.up();
  await expect(source).not.toHaveAttribute('data-dragging', 'true');
  await expect(slot).toHaveCount(0);
}

async function openTemplate(page: Page, name: RegExp) {
  await page.getByRole('button', { name }).click();
  await expect(page.getByRole('heading', { name: '템플릿 수정' })).toBeVisible();
}

async function prepareEdit(page: Page, name: RegExp) {
  await page.goto('/');
  await createVault(page, { fileName: 'template-drag-vault', encrypted: false });
  await page.getByRole('button', { name: '템플릿', exact: true }).click();
  await openTemplate(page, name);
}

test.describe('템플릿 필드 드래그 (마우스)', () => {
  test.use({ viewport: { width: 820, height: 1400 } });

  test('핸들을 거듭 끌어도 놓은 자리로 한 칸씩 옮겨지고 기본값이 함께 옮겨지고 저장 뒤에도 유지된다', async ({ page }) => {
    await prepareEdit(page, /로그인/);
    await expect.poll(() => labels(page)).toEqual(['아이디/이메일', '비밀번호', '메모']);
    await page.getByLabel('아이디/이메일 기본값', { exact: true }).fill('default@example.test');

    await dragDownOne(page, '아이디/이메일', '비밀번호');
    await expect.poll(() => labels(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
    await dragDownOne(page, '비밀번호', '아이디/이메일');
    await expect.poll(() => labels(page)).toEqual(['아이디/이메일', '비밀번호', '메모']);
    await dragDownOne(page, '아이디/이메일', '비밀번호');
    await expect.poll(() => labels(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);

    await page.getByRole('button', { name: '저장', exact: true }).click();
    await openTemplate(page, /로그인/);
    await expect.poll(() => labels(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
    await expect(page.getByLabel('아이디/이메일 기본값', { exact: true })).toHaveValue('default@example.test');
  });
});

test.describe('템플릿 필드 드래그 (터치)', () => {
  test.use({ viewport: { width: 390, height: 840 }, isMobile: true, hasTouch: true });

  test('휴대폰 화면에서 손가락으로 끌면 화면이 스크롤되며 순서가 바뀐다', async ({ page }) => {
    await prepareEdit(page, /신용\/체크카드/);
    const original = await labels(page);
    const source = rowOf(page, '카드명');
    const handle = handleOf(page, '카드명');
    await handle.scrollIntoViewIfNeeded();
    const from = await bounds(handle);
    const scrollBefore = await page.evaluate(() => scrollY);
    const x = Math.round(from.x + from.width / 2);
    const y = Math.round(from.y + from.height / 2);
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await expect(source).toHaveAttribute('data-dragging', 'true');
      for (let step = 1; step <= 10; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(y + (815 - y) * step / 10) }] });
      }
      await expect.poll(() => page.evaluate(() => scrollY), { timeout: 7000 }).toBeGreaterThan(scrollBefore + 60);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await cdp.detach();
    }
    await expect(source).not.toHaveAttribute('data-dragging', 'true');
    await expect.poll(async () => (await labels(page)).indexOf('카드명')).toBeGreaterThan(0);
    expect((await labels(page)).filter((label) => label !== '카드명')).toEqual(original.filter((label) => label !== '카드명'));
  });
});
