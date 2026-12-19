const { test, expect } = require('@playwright/test');

test('desktop homepage loads with primary navigation and no page exceptions', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  const response = await page.goto('/');
  expect(response && response.ok()).toBeTruthy();
  await expect(page).toHaveTitle(/Lousic Entertainment/i);
  await expect(page.locator('.public-rail')).toBeVisible();
  await expect(page.locator('#platform-search-input')).toBeVisible();
  await expect(page.locator('#discover')).toBeAttached();
  await expect(page.locator('#artists')).toBeAttached();
  await expect(page.locator('#albums')).toBeAttached();
  await expect(page.locator('#charts')).toBeAttached();

  await page.waitForTimeout(1500);
  expect(pageErrors, 'Uncaught browser exceptions').toEqual([]);
});

test('mobile layout exposes mobile navigation without horizontal page overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  const response = await page.goto('/');
  expect(response && response.ok()).toBeTruthy();
  await expect(page.locator('.public-mobile-nav')).toBeVisible();
  await expect(page.locator('#platform-search-input')).toBeVisible();
  await expect(page.locator('#home')).toBeAttached();

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);

  await page.waitForTimeout(1500);
  expect(pageErrors, 'Uncaught mobile browser exceptions').toEqual([]);
});
