const { test, expect } = require('@playwright/test');

test('new mixed-design stylesheet and playback diagnostics are loaded', async ({ page }) => {
  const response = await page.goto('/');
  expect(response && response.ok()).toBeTruthy();
  await expect(page.locator('link[href*="lousic-rebrand-v5.css"]')).toHaveCount(1);
  await expect(page.locator('script[src*="playback-reliability.js"]')).toHaveCount(1);

  const styles = await page.evaluate(() => {
    const link = [...document.styleSheets].find(sheet => sheet.href && sheet.href.includes('lousic-rebrand-v5.css'));
    return { loaded: !!link, disabled: link?.disabled ?? true };
  });
  expect(styles.loaded).toBeTruthy();
  expect(styles.disabled).toBeFalsy();
});

test('play button reports a missing audio source instead of silently doing nothing', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const card = document.createElement('article');
    card.className = 'music-card';
    card.innerHTML = '<audio class="song-audio"></audio><div class="custom-player"><button class="player-play" type="button">Play</button></div>';
    document.body.append(card);
  });
  await page.locator('.music-card .player-play').last().click();
  await expect(page.locator('.music-card .playback-error').last()).toContainText('no playable audio file');
});
