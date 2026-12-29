import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';
import { createVault } from '../../utils/vault-creation';
import { createAccount, ACCOUNT_DETAIL_URL } from '../../utils/account-helpers';

const synthetic = { title: '드래그 합성 계정', url: 'https://drag.example.test/login', username: 'drag@example.test', password: 'synthetic-drag-password', note: '합성 메모' };
const rows = (page: Page) => page.getByTestId('account-field-editor');
const row = (page: Page, label: string) => rows(page).filter({ has: page.getByRole('button', { name: `${label} 순서 드래그`, exact: true }) });
const order = (page: Page) => rows(page).evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.fieldLabel));
const ids = (page: Page) => rows(page).evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.fieldId));

async function bounds(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('Drag element not visible');
  return rect;
}

async function prepareEdit(page: Page) {
  await page.goto('/');
  await createVault(page, { fileName: 'drag-vault', encrypted: false });
  await createAccount(page, synthetic);
  await page.getByTestId('account-title').filter({ hasText: synthetic.title }).click();
  await page.getByRole('button', { name: '수정', exact: true }).click();
  await expect(rows(page)).toHaveCount(3);
}

async function expectValues(page: Page) {
  await expect(page.getByLabel('아이디/이메일 내용', { exact: true })).toHaveValue(synthetic.username);
  await expect(page.getByLabel('비밀번호 내용', { exact: true })).toHaveValue(synthetic.password);
  await expect(page.getByLabel('메모 내용', { exact: true })).toHaveValue(synthetic.note);
}

test.describe('계정 항목 드래그와 저장', () => {
  test.use({ viewport: { width: 820, height: 1100 }, colorScheme: 'light' });

  test('마우스 드래그 중 실제 항목이 움직이고 주변 항목도 자리 이동하며 저장·재편집 시 ID와 값이 유지된다', async ({ page }) => {
    await prepareEdit(page);
    const originalIds = await ids(page);
    const source = row(page, '아이디/이메일');
    const neighbor = row(page, '비밀번호');
    const handle = source.getByRole('button', { name: '아이디/이메일 순서 드래그' });
    await handle.scrollIntoViewIfNeeded();
    const a = await bounds(handle);
    const b = await bounds(neighbor);
    const start = await bounds(source);
    const startY = start.y;
    const gap = b.y - (start.y + start.height);
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + b.height, { steps: 18 });
    await expect(source).toHaveAttribute('data-dragging', 'true');
    await expect.poll(async () => (await bounds(source)).y).toBeGreaterThan(startY + 20);
    await expect.poll(async () => (await bounds(neighbor)).y).toBeLessThan(b.y - 20);
    const slot = page.locator('[data-drop-slot]');
    await expect.poll(async () => {
      const [empty, moved, last] = [await bounds(slot), await bounds(neighbor), await bounds(row(page, '메모'))];
      return Math.max(Math.abs(empty.y - (moved.y + moved.height) - gap), Math.abs(last.y - (empty.y + empty.height) - gap));
    }).toBeLessThan(1);
    await expect(rows(page)).toHaveCount(3);
    await expect(page.getByLabel('비밀번호 내용', { exact: true })).toHaveCount(1);
    await page.mouse.up();
    await expect(source).not.toHaveAttribute('data-dragging', 'true');
    await expect(slot).toHaveCount(0);
    await expect.poll(() => order(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
    await expectValues(page);
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page).toHaveURL(ACCOUNT_DETAIL_URL);
    await page.getByRole('button', { name: '수정', exact: true }).click();
    await page.reload();
    await expect.poll(() => ids(page)).toEqual([originalIds[1], originalIds[0], originalIds[2]]);
    await expectValues(page);
    await page.getByRole('button', { name: /자동완성 설정/ }).click();
    await expect(page.getByLabel('웹사이트 URL (자동완성용)', { exact: true })).toHaveValue(synthetic.url);
  });

  test('마우스 드래그 취소와 키보드 방향키 한 칸 이동에도 값과 ID가 유지된다', async ({ page }) => {
    await prepareEdit(page);
    const originalIds = await ids(page);
    const source = row(page, '아이디/이메일');
    const handle = source.getByRole('button', { name: '아이디/이메일 순서 드래그' });
    await handle.scrollIntoViewIfNeeded();
    const a = await bounds(handle);
    const b = await bounds(row(page, '비밀번호'));
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + b.height, { steps: 18 });
    await expect(source).toHaveAttribute('data-dragging', 'true');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(source).not.toHaveAttribute('data-dragging', 'true');
    await expect.poll(() => ids(page)).toEqual(originalIds);
    await handle.focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => order(page)).toEqual(['비밀번호', '아이디/이메일', '메모']);
    await expect(page.getByText('아이디/이메일: 2번째 항목으로 이동했습니다.')).toBeAttached();
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => ids(page)).toEqual(originalIds);
    await expectValues(page);
  });
  test('새 항목에 곧바로 이름을 입력하고 체크 없이 저장해 재편집한 값이 유지된다', async ({ page }) => {
    await prepareEdit(page);
    await page.getByRole('button', { name: '항목 추가' }).click();
    const added = rows(page).last();
    const name = added.getByLabel('항목 이름', { exact: true });
    await expect(name).toBeFocused();
    await name.fill('새 항목');
    await added.getByLabel('이름 없는 항목 내용').fill('합성 추가 값');
    await row(page, '메모').getByRole('button', { name: '메모 항목 수정' }).click();
    await row(page, '메모').getByLabel('항목 이름').fill('노트');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page).toHaveURL(ACCOUNT_DETAIL_URL);
    await page.getByRole('button', { name: '수정', exact: true }).click();
    await expect(page.getByLabel('새 항목 내용')).toHaveValue('합성 추가 값');
    await expect(page.getByLabel('노트 내용')).toHaveValue(synthetic.note);
  });
});

test.describe('터치 드래그와 라이선스', () => {
  test.use({ viewport: { width: 390, height: 840 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, colorScheme: 'light' });

  test('실제 터치 센서로 긴 목록을 드래그하면 자동 스크롤되며 새 순서가 반영된다', async ({ page }) => {
    await prepareEdit(page);
    for (let i = 0; i < 6; i++) {
      await page.getByRole('button', { name: '항목 추가' }).click();
      const added = rows(page).last();
      await added.getByLabel('항목 이름').fill(`추가 ${i + 1}`);
      await added.getByRole('button', { name: '항목 변경 완료' }).click();
    }
    const original = await ids(page);
    const source = row(page, '아이디/이메일');
    const handle = source.getByRole('button', { name: '아이디/이메일 순서 드래그' });
    await handle.scrollIntoViewIfNeeded();
    const a = await bounds(handle);
    const scrollBefore = await page.evaluate(() => scrollY);
    const cdp = await page.context().newCDPSession(page);
    const touchPoint = { x: Math.round(a.x + a.width / 2), y: Math.round(a.y + a.height / 2) };
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchPoint] });
      await expect(source).toHaveAttribute('data-dragging', 'true');
      for (let step = 1; step <= 10; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touchPoint.x, y: Math.round(touchPoint.y + (815 - touchPoint.y) * step / 10) }] });
      }
      await expect.poll(() => page.evaluate(() => scrollY), { timeout: 7000 }).toBeGreaterThan(scrollBefore + 60);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await cdp.detach();
    }
    await expect(source).not.toHaveAttribute('data-dragging', 'true');
    await expect.poll(() => ids(page)).not.toEqual(original);
    await expect.poll(async () => (await ids(page)).slice().sort()).toEqual(original.slice().sort());
    await expectValues(page);
  });

  test('새 직접 및 전이 의존성 라이선스 전문이 기존 고지 화면에 포함된다', async ({ page }) => {
    await page.goto('/');
    await createVault(page, { fileName: 'license-vault', encrypted: false });
    await page.getByRole('button', { name: '설정', exact: true }).click();
    await page.getByRole('link', { name: '앱 정보', exact: true }).click();
    await page.getByRole('button', { name: '오픈소스 라이선스 보기' }).click();
    const libraries = page.getByRole('region', { name: '앱 화면 라이브러리' });
    for (const name of ['@dnd-kit/react', '@dnd-kit/dom', '@dnd-kit/abstract', '@dnd-kit/collision', '@dnd-kit/geometry', '@dnd-kit/state', '@preact/signals-core']) {
      const entry = libraries.locator("summary").filter({ hasText: name });
      await expect(entry).toBeVisible();
      await entry.click();
      await expect(entry.locator('..').locator('pre')).toContainText('MIT License');
    }
  });
});
