import { expect } from '@playwright/test';
import { test } from '../../fixtures/onboarding.fixture';

test('앱 정보의 개발 후원은 외부 새 탭만 열고 볼트에는 영향을 주지 않는다', async ({ page, context }) => {
  const destination = 'https://github.com/sponsors/chansoo1280';
  await context.route('https://github.com/**', route =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<h1>합성 후원 페이지</h1>' }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: '파일 만들기', exact: true }).click();
  await page.getByLabel('파일 이름', { exact: true }).fill('sponsor-link-fixture');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  await page.getByLabel('PIN 번호', { exact: true }).fill('1234');
  await page.getByRole('button', { name: '생성', exact: true }).click();
  await expect(page.getByRole('heading', { name: '계정', exact: true })).toBeVisible();
  await expect(page.getByText('계정이 없습니다.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '설정', exact: true }).click();

  await expect(page.getByText('개발 후원', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: '앱 정보', exact: true }).click();
  await expect(page.getByRole('heading', { name: '앱 정보', exact: true })).toBeVisible();
  await expect(page.getByText('iOS 앱 출시를 위해 후원을 받고 있습니다.', { exact: true })).toBeVisible();
  const link = page.getByRole('link', { name: '개발 후원하기', exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', destination);
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(link).toHaveAttribute('target', '_blank');
  const [popup, request] = await Promise.all([
    page.waitForEvent('popup'),
    context.waitForEvent('request', { predicate: request => request.url() === destination }),
    link.click(),
  ]);
  expect(request.method()).toBe('GET');
  expect(request.postData()).toBeNull();
  expect(await request.headerValue('referer')).toBeNull();
  await expect(popup).toHaveURL(destination);
  await expect(popup.getByRole('heading', { name: '합성 후원 페이지' })).toBeVisible();
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  await popup.close();
  await expect(page.getByRole('heading', { name: '앱 정보', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/about$/);
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '계정', exact: true }).click();
  await expect(page.getByText('계정이 없습니다.', { exact: true })).toBeVisible();
});
