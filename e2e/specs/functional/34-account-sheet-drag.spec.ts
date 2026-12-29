import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { seedPlainVault } from '../../fixtures/seed-plain-vault';

const account = (id: number, fieldCount: number) => ({
  id,
  templateId: 'default-template',
  title: `합성 계정 ${id}`,
  description: '',
  tags: [],
  favorite: false,
  createdAt: 1,
  updatedAt: 1,
  fields: Array.from({ length: fieldCount }, (_, index) => ({
    id: `f${id}-${index}`, accountId: id, label: `항목 ${index + 1}`, type: 'text', value: `값 ${index + 1}`, order: index,
  })),
});

const sheet = (page: Page, id: number) => page.getByRole('dialog', { name: `합성 계정 ${id}`, exact: true });
const header = (page: Page, id: number) => sheet(page, id).getByRole('heading', { level: 1 });
const top = async (locator: Locator) => (await locator.boundingBox())!.y;

const openSheet = async (page: Page, id: number) => {
  await page.locator(`article[data-account-row-id="${id}"]`).click();
  await expect(sheet(page, id)).toBeVisible();
};

const settledTop = async (page: Page, id: number) => {
  let previous = -1;
  await expect.poll(async () => {
    const current = await top(header(page, id));
    const settled = current === previous;
    previous = current;
    return settled;
  }, { intervals: [100] }).toBe(true);
  return previous;
};

const drag = async (page: Page, from: { x: number; y: number }, distance: number, { release = true, stepMs = 40 } = {}) => {
  const client = await page.context().newCDPSession(page);
  const start = Date.now();
  const steps = 10;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', step: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      timestamp: (start + step * stepMs) / 1000,
      touchPoints: type === 'touchEnd' ? [] : [{ x: from.x, y: from.y + (distance * step) / steps }],
    });
  await send('touchStart', 0);
  for (let step = 1; step <= steps; step += 1) await send('touchMove', step);
  const end = () => send('touchEnd', steps + 1);
  if (release) await end();
  return end;
};

const center = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const recordTops = (page: Page, selector: string) => page.evaluate((target) => {
  const seen: number[] = [];
  Object.assign(window, { seenSheetTops: seen });
  const sample = () => {
    const title = document.querySelector(target);
    if (title) seen.push(title.getBoundingClientRect().top);
    requestAnimationFrame(sample);
  };
  sample();
}, selector);

const expectRose = async (page: Page, resting: number) => {
  const tops = await page.evaluate(() => (window as unknown as { seenSheetTops: number[] }).seenSheetTops);
  expect(tops[0]).toBeGreaterThan(resting + 100);
  expect(tops.filter((value) => value > resting + 5 && value < tops[0] - 5).length).toBeGreaterThan(2);
};

test.use({ viewport: { width: 384, height: 796 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('create-vault-link')).toBeVisible();
  await seedPlainVault(page, [account(1, 4), account(2, 30)]);
});

test.describe('계정 상세 시트의 움직임과 드래그', () => {
  test('계정을 누르면 시트가 아래에서 올라온다', async ({ page }) => {
    await recordTops(page, '#account-sheet-title');
    await openSheet(page, 1);
    const resting = await settledTop(page, 1);
    await expectRose(page, resting);
  });

  test('시트 윗부분을 끌면 손가락을 따라오고, 충분히 내려 놓으면 닫힌다', async ({ page }) => {
    await openSheet(page, 1);
    const resting = await settledTop(page, 1);
    const release = await drag(page, await center(header(page, 1)), 350, { release: false });
    expect(await top(header(page, 1))).toBeGreaterThan(resting + 300);
    await release();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/accounts$/);
    await page.locator('article[data-account-row-id="2"]').click();
    await expect(sheet(page, 2)).toBeVisible();
  });

  test('짧게 빨리 쓸어내려도 닫힌다', async ({ page }) => {
    await openSheet(page, 1);
    await settledTop(page, 1);
    await drag(page, await center(header(page, 1)), 120, { stepMs: 12 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/accounts$/);
  });

  test('조금만 끌었다 놓으면 제자리로 돌아온다', async ({ page }) => {
    await openSheet(page, 1);
    const resting = await settledTop(page, 1);
    await drag(page, await center(header(page, 1)), 40);
    expect(await settledTop(page, 1)).toBeCloseTo(resting, 0);
    await expect(page).toHaveURL(/\/accounts\/1$/);
  });

  test('내용을 스크롤한 상태에서 아래로 끌면 닫히지 않고 내용이 스크롤된다', async ({ page }) => {
    await openSheet(page, 2);
    const resting = await settledTop(page, 2);
    await sheet(page, 2).getByText('값 30', { exact: true }).scrollIntoViewIfNeeded();
    const last = sheet(page, 2).getByText('값 28', { exact: true });
    const before = await top(last);
    await drag(page, await center(last), 200);
    expect(await top(last)).toBeGreaterThan(before + 100);
    expect(await top(header(page, 2))).toBeCloseTo(resting, 0);
    await expect(sheet(page, 2)).toBeVisible();
  });

  test('시트 위에 삭제 확인을 열었다 Escape로 닫아도 시트가 남고, Tab은 시트 안에서 돈다', async ({ page }) => {
    await openSheet(page, 1);
    await page.getByRole('button', { name: '삭제', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '계정 삭제' })).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]')?.textContent)).toContain('되돌릴 수 없습니다');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '계정 삭제' })).toHaveCount(0);
    await expect(sheet(page, 1)).toBeVisible();

    const names: string[] = [];
    for (let index = 0; index < 20; index += 1) {
      await page.keyboard.press('Tab');
      names.push(await page.evaluate(() => {
        const active = document.activeElement;
        const inside = Boolean(active?.closest('[role="dialog"]'));
        return inside && active?.tagName === 'BUTTON' ? 'button' : `${active?.tagName} ${inside}`;
      }));
    }
    expect(new Set(names)).toEqual(new Set(['button']));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/accounts$/);
  });

  test('어두운 바깥을 누르면 닫힌다', async ({ page }) => {
    await openSheet(page, 1);
    await page.mouse.click(190, 60);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/accounts$/);
  });

  test('동작 줄이기가 켜져 있으면 움직임 없이 열리고 닫힌다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSheet(page, 1);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('템플릿 선택 시트의 움직임과 드래그', () => {
  const picker = (page: Page) => page.getByRole('dialog', { name: '계정 생성 - 템플릿 선택' });
  const title = (page: Page) => picker(page).getByRole('heading', { level: 2 });
  const settled = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  const openPicker = async (page: Page) => {
    await page.getByTestId('add-account-inline').click();
    await expect(picker(page)).toBeVisible();
  };

  test('아래에서 올라오고, 윗부분을 끌어내리면 닫히고 연 버튼으로 포커스가 돌아온다', async ({ page }) => {
    await recordTops(page, '#template-picker-title');
    await openPicker(page);
    await settled(page);
    const resting = await top(title(page));
    await expectRose(page, resting);

    await drag(page, await center(title(page)), 40);
    await settled(page);
    expect(await top(title(page))).toBeCloseTo(resting, 0);

    await drag(page, await center(title(page)), 120, { stepMs: 12 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('add-account-inline')).toBeFocused();

    await openPicker(page);
    await picker(page).getByRole('button', { name: /직접 입력/ }).click();
    await expect(page).toHaveURL(/\/accounts\/new$/);
  });

  test('X 버튼과 바깥 누르기로도 닫힌다', async ({ page }) => {
    await openPicker(page);
    await page.getByRole('button', { name: '템플릿 선택 닫기' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await openPicker(page);
    await page.mouse.click(190, 20);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
