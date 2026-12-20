const { test, expect } = require('@playwright/test');

test('unified audio engine updates playback controls and progress', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('script[src*="audio-playback-engine.js"]')).toHaveCount(1);
  await page.evaluate(() => {
    const card = document.createElement('article');
    card.className = 'music-card';
    card.id = 'audio-engine-control-test';
    card.innerHTML = '<audio class="song-audio" src="https://example.test/song.mp3"></audio><div class="custom-player"><button class="player-play" type="button">▶</button><input class="player-progress" type="range" min="0" max="100" value="0"><span class="current-time">0:00</span><span class="total-time">0:00</span></div>';
    document.body.append(card);
    const audio = card.querySelector('audio');
    let paused = true;
    let currentTime = 0;
    Object.defineProperty(audio, 'paused', { configurable: true, get: () => paused });
    Object.defineProperty(audio, 'duration', { configurable: true, get: () => 120 });
    Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => currentTime, set: value => { currentTime = value; } });
    audio.play = async () => {
      paused = false;
      audio.dispatchEvent(new Event('play'));
      audio.dispatchEvent(new Event('playing'));
    };
    audio.pause = () => {
      paused = true;
      audio.dispatchEvent(new Event('pause'));
    };
  });
  const button = page.locator('#audio-engine-control-test .player-play');
  await page.waitForFunction(() => Boolean(window.LOUSIC_AUDIO_ENGINE_API));
  await page.evaluate(() => {
    const audio = document.querySelector('#audio-engine-control-test audio');
    return window.LOUSIC_AUDIO_ENGINE_API.retry(audio);
  });
  await expect(button).toHaveAttribute('aria-label', 'Pause song');
  await page.evaluate(() => {
    const audio = document.querySelector('#audio-engine-control-test audio');
    audio.currentTime = 30;
    audio.dispatchEvent(new Event('timeupdate'));
  });
  await expect(page.locator('#audio-engine-control-test .current-time')).toHaveText('0:30');
  await expect(page.locator('#audio-engine-control-test .player-progress')).toHaveValue('25');
});

test('unified audio engine shows a clear message for missing audio sources', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const card = document.createElement('article');
    card.className = 'music-card';
    card.id = 'audio-engine-missing-test';
    card.innerHTML = '<audio class="song-audio"></audio><div class="custom-player"><button class="player-play" type="button">▶</button></div>';
    document.body.append(card);
  });
  await page.locator('#audio-engine-missing-test .player-play').evaluate(button => button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
  await expect(page.locator('#audio-engine-missing-test .playback-error')).toContainText('does not have a valid audio file');
});

test('unified audio engine reports a mid-song stall and marks the control as loading', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const card = document.createElement('article');
    card.className = 'music-card';
    card.id = 'audio-engine-stall-test';
    card.innerHTML = '<audio class="song-audio" src="https://example.test/song.mp3"></audio><div class="custom-player"><button class="player-play" type="button">▶</button></div>';
    document.body.append(card);
    const audio = card.querySelector('audio');
    Object.defineProperty(audio, 'paused', { configurable: true, get: () => false });
    Object.defineProperty(audio, 'ended', { configurable: true, get: () => false });
    Object.defineProperty(audio, 'readyState', { configurable: true, get: () => 1 });
    Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => 42 });
    audio.dispatchEvent(new Event('stalled', { bubbles: true }));
  });
  const button = page.locator('#audio-engine-stall-test .player-play');
  await expect(button).toHaveAttribute('aria-label', 'Loading song');
  await expect(button).toHaveAttribute('aria-busy', 'true');
});
