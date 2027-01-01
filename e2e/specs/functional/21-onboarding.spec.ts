import { test, expect } from '@playwright/test';
import { clearIndexedDB } from '../../fixtures/indexeddb.fixture';
import { TEST_PIN } from '../../fixtures/test-data';
import { seedSingleAccount } from '../../utils/test-data-seed-indexeddb';
import { createVault } from '../../utils/vault-creation';

test.describe('온보딩 소개와 시작 안내', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await clearIndexedDB(page);
    await page.evaluate(() => localStorage.clear());
    await page.goto('/');
  });

  test('소개를 다 보고 시작하면 볼트 선택 화면에서 안내가 이어진다', async ({ page }) => {
    await expect(
      page.getByRole('heading', { name: 'KIYO를 소개합니다' }),
    ).toBeVisible();
    await expect(page.getByTestId('intro-progress')).toHaveText('1 / 3');
    await expect(page.getByRole('button', { name: '이전' })).toHaveCount(0);

    await page.getByRole('button', { name: '다음' }).click();
    await expect(page.getByRole('heading', { name: '파일 관리' })).toBeVisible();
    await expect(page.getByTestId('intro-progress')).toHaveText('2 / 3');

    await page.getByRole('button', { name: '이전' }).click();
    await expect(page.getByTestId('intro-progress')).toHaveText('1 / 3');
    await page.getByRole('button', { name: '다음' }).click();
    await expect(page.getByTestId('intro-progress')).toHaveText('2 / 3');

    await page.getByRole('button', { name: '다음' }).click();
    await expect(
      page.getByRole('heading', { name: '다양한 정보 관리' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '다음' })).toHaveCount(0);

    await page.getByRole('button', { name: '시작하기' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByTestId('guide-bubble')).toContainText(
      '먼저 정보를 담을 파일을 만드십시오',
    );

    await page.reload();
    await expect(page).toHaveURL(/\/home$/);
    await expect(
      page.getByRole('heading', { name: 'KIYO를 소개합니다' }),
    ).toHaveCount(0);
    await expect(page.getByTestId('guide-bubble')).toContainText(
      '먼저 정보를 담을 파일을 만드십시오',
    );
  });

  test('건너뛰기하면 바로 볼트 선택 화면으로 간다', async ({ page }) => {
    await page.getByRole('button', { name: '건너뛰기' }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByTestId('create-vault-link')).toBeVisible();
  });

  for (const viewport of [{ width: 384, height: 796 }, { width: 320, height: 568 }]) {
    test(`${viewport.width}x${viewport.height}: 안내 중에 모든 템플릿이 가려지지 않고 로그인 템플릿을 바로 고를 수 있다`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.getByRole('button', { name: '건너뛰기' }).click();
      await createVault(page, { fileName: 'guide-picker' });
      await page.getByRole('button', { name: '계정 추가' }).click();
      const picker = page.getByRole('dialog', { name: /템플릿 선택/ });
      await expect(picker.getByTestId('guide-bubble')).toContainText('어떤 정보를 넣을지');

      for (const name of ['직접 입력', '로그인', 'API 키', '신용/체크카드', '은행 계좌', 'Wi-Fi']) {
        await picker.getByRole('button', { name }).click({ trial: true });
      }
      await expect(async () => {
        const highlight = await page.getByTestId('guide-highlight').boundingBox();
        const target = await picker.getByRole('button', { name: '직접 입력' }).boundingBox();
        expect(Math.abs(highlight!.y + 8 - target!.y)).toBeLessThan(2);
      }).toPass({ timeout: 3000 });

      const lag = await page.evaluate(async () => {
        const popup = document.querySelector<HTMLElement>('[role="dialog"]')!;
        const target = document.querySelector('[data-guide="template-list"]')!;
        const highlight = document.querySelector('[data-testid="guide-highlight"]')!;
        const frame = () => new Promise(requestAnimationFrame);
        popup.style.transition = 'none';
        popup.style.transform = 'translateY(60px)';
        for (let index = 0; index < 4; index += 1) await frame();
        const distance = Math.abs(highlight.getBoundingClientRect().top + 8 - target.getBoundingClientRect().top);
        popup.style.removeProperty('transform');
        popup.style.removeProperty('transition');
        return distance;
      });
      expect(lag).toBeLessThan(2);

      await picker.getByRole('button', { name: '로그인' }).click();
      await expect(page).toHaveURL(/\/accounts\/new$/);
      await expect(page.getByTestId('guide-bubble')).toContainText('제목과 내용을 적으십시오');
    });
  }

  test('안내를 따라 첫 계정까지 만들면 준비 끝 안내가 뜬다', async ({ page }) => {
    await page.getByRole('button', { name: '건너뛰기' }).click();
    await page.getByTestId('create-vault-link').click();
    await expect(page.getByTestId('guide-bubble')).toContainText('이름은 나중에');

    await page.getByTestId('create-vault-next').click();
    await expect(page.getByTestId('guide-bubble')).toContainText('잊으면 되찾을 수 없');

    await page.getByTestId('create-vault-pin-input').fill(TEST_PIN);
    await page.getByTestId('create-vault-submit').click();
    await expect(page).toHaveURL(/\/accounts$/);
    await expect(page.getByTestId('guide-bubble')).toContainText("'계정 추가'를 누르십시오");

    await page.getByRole('button', { name: '계정 추가' }).click();
    await expect(page.getByTestId('guide-bubble')).toContainText('어떤 정보를 넣을지');

    await page.getByRole('button', { name: /직접 입력/ }).click();
    await expect(page).toHaveURL(/\/accounts\/new$/);
    await expect(page.getByTestId('guide-bubble')).toContainText('제목과 내용을 적으십시오');

    await page
      .getByTestId('guide-bubble')
      .getByRole('button', { name: '다음' })
      .click();
    await expect(page.getByTestId('guide-bubble')).toContainText("'저장'을 눌러");

    await page.getByRole('button', { name: '저장' }).click();
    await expect(page).toHaveURL(/\/accounts\/\d+$/);
    await page.getByRole('dialog').getByRole('button', { name: '닫기' }).click();
    await expect(page).toHaveURL(/\/accounts$/);
    await expect(page.getByTestId('guide-bubble')).toContainText('첫 계정이 저장되었습니다');
    await expect(page.getByTestId('guide-bubble')).toContainText('준비가 끝났습니다');

    await page
      .getByTestId('guide-bubble')
      .getByRole('button', { name: '확인' })
      .click();
    await expect(page.getByTestId('guide-bubble')).toHaveCount(0);
    await expect(
      await page.evaluate(() => localStorage.getItem('kiyo_onboarding')),
    ).toBe('done');

    await expect(page).toHaveURL(/\/accounts$/);
  });

  test('안내 그만 보기를 누르면 강조가 사라지고 화면은 그대로 쓸 수 있다', async ({ page }) => {
    await page.getByRole('button', { name: '건너뛰기' }).click();
    await page
      .getByTestId('guide-bubble')
      .getByRole('button', { name: '안내 그만 보기' })
      .click();
    await expect(page.getByTestId('guide-bubble')).toHaveCount(0);
    await expect(page.getByTestId('guide-highlight')).toHaveCount(0);

    await page.getByTestId('create-vault-link').click();
    await expect(page).toHaveURL(/\/create-vault$/);
    await expect(page.getByTestId('guide-bubble')).toHaveCount(0);
  });

  test('다른 대화상자가 열려 있으면 덮개가 보이지 않는다', async ({ page }) => {
    await page.getByRole('button', { name: '건너뛰기' }).click();
    await expect(page.getByTestId('guide-bubble')).toBeVisible();

    await page.getByRole('button', { name: /파일 선택/ }).click();
    const dialog = page.getByRole('dialog').filter({ hasText: '파일 열기' });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('guide-bubble')).toHaveCount(0);

    await dialog.getByRole('button', { name: '닫기' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('guide-bubble')).toBeVisible();
  });

  test('기존 사용자에게는 소개를 보여 주지 않고 본 것으로 기억한다', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('kiyo_onboarding', 'done'));
    await seedSingleAccount(page);
    await page.evaluate(() => localStorage.removeItem('kiyo_onboarding'));
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: 'KIYO를 소개합니다' }),
    ).toHaveCount(0);
    await expect(page.getByText('Account 1').first()).toBeVisible();
    await expect(
      await page.evaluate(() => localStorage.getItem('kiyo_onboarding')),
    ).toBe('done');
  });

  test('설정에서 소개를 다시 보고 가이드로 돌아온다', async ({ page }) => {
    await page.getByRole('button', { name: '건너뛰기' }).click();
    await createVault(page, { fileName: 'guide-vault' });

    const onboardingBefore = await page.evaluate(() =>
      localStorage.getItem('kiyo_onboarding'),
    );

    await page.locator('button[aria-label="설정"]').click();
    await page.getByRole('link', { name: '사용자 가이드' }).click();
    await page.getByRole('button', { name: '앱 소개 보기' }).click();
    await expect(
      page.getByRole('heading', { name: 'KIYO를 소개합니다' }),
    ).toBeVisible();

    await page.getByRole('button', { name: '건너뛰기' }).click();
    await expect(page).toHaveURL(/\/settings\/guide$/);
    await expect(page.getByTestId('guide-bubble')).toHaveCount(0);
    expect(
      await page.evaluate(() => localStorage.getItem('kiyo_onboarding')),
    ).toBe(onboardingBefore);
    await expect(
      page.getByRole('heading', { name: 'KIYO를 소개합니다' }),
    ).toHaveCount(0);
  });
});
