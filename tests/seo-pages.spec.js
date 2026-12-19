const { test, expect } = require('@playwright/test');

test('song detail page renders published song metadata and MusicRecording structured data', async ({ page }) => {
  await page.route('https://oktaqblyphsgbmhxogfj.supabase.co/rest/v1/songs**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{id:123,title:'Test Song',artist:'Test Artist',genre:'Dancehall',lyrics:'First line',audio_url:'https://cdn.example.test/song.mp3',cover_url:'https://cdn.example.test/cover.jpg',release_date:'2026-12-01'}])
  }));
  await page.goto('/song.html?id=123');
  await expect(page.locator('#seo-title')).toHaveText('Test Song');
  await expect(page.locator('#seo-artist')).toHaveText('Test Artist');
  await expect(page).toHaveTitle(/Test Song.*Test Artist/);
  await expect(page.locator('#seo-player audio')).toHaveAttribute('src','https://cdn.example.test/song.mp3');
  const schema = await page.locator('#seo-structured-data').textContent();
  expect(JSON.parse(schema)['@type']).toBe('MusicRecording');
  expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toContain('song.html?id=123');
});

test('album detail page renders published track links and MusicAlbum structured data', async ({ page }) => {
  await page.route('https://oktaqblyphsgbmhxogfj.supabase.co/rest/v1/albums**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify([{id:45,title:'Test EP',artist:'Test Artist',release_type:'ep',genre:'Afrobeats',release_date:'2026-12-01',cover_path:'https://cdn.example.test/ep.jpg'}])
  }));
  await page.route('https://oktaqblyphsgbmhxogfj.supabase.co/rest/v1/album_tracks**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify([{song_id:123,track_number:1}])
  }));
  await page.route('https://oktaqblyphsgbmhxogfj.supabase.co/rest/v1/songs**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify([{id:123,title:'Test Song',artist:'Test Artist',audio_url:'https://cdn.example.test/song.mp3'}])
  }));
  await page.goto('/album.html?id=45');
  await expect(page.locator('#seo-title')).toHaveText('Test EP');
  await expect(page.locator('.seo-tracklist a')).toHaveAttribute('href', /song\.html\?id=123$/);
  const schema = await page.locator('#seo-structured-data').textContent();
  expect(JSON.parse(schema)['@type']).toBe('MusicAlbum');
  await expect(page).toHaveTitle(/Test EP.*Test Artist/);
});
