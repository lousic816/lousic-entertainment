const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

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
  await page.locator('.music-card .player-play').last().evaluate(button => button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
  await expect(page.locator('.music-card .playback-error').last()).toContainText('does not have a valid audio file');
});

test('song playback does not force a reload immediately before play', async () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  expect(source).toContain('await audio.play();');
  expect(source).toContain('audio.playsInline = true;');
  expect(source).not.toMatch(/audio\.load\(\);\s*await audio\.play\(\);/);
  expect(source).toContain('error.name === "NotAllowedError"');
});
