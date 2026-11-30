import { test, expect } from './fixtures.js';

// Every view is a link: the camera in the hash, plus ?story, ?pitch and ?view.

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
const params = (page) => page.evaluate(() => Object.fromEntries(new URLSearchParams(location.search)));

test('?story= opens that story\'s card, and lands at its place when no hash says otherwise', async ({ page }) => {
  await page.goto('/?story=futuro-sagrado');
  await page.waitForFunction(() => window.__storiesReady === true);
  await expect(page.locator('[data-testid="card-title"]')).toHaveText('Futuro Sagrado');
  const [lng, lat] = await page.evaluate(() => window.__map.getCenter().toArray());
  expect(lng).toBeCloseTo(-118.24, 1);
  expect(lat).toBeCloseTo(34.05, 1);
});

test('?story= with a hash opens the card and keeps the camera the link carried', async ({ page }) => {
  await page.goto('/?story=futuro-sagrado#5/40/-100');
  await page.waitForFunction(() => window.__storiesReady === true);
  await expect(page.locator('[data-testid="card-title"]')).toHaveText('Futuro Sagrado');
  const [lng, lat] = await page.evaluate(() => window.__map.getCenter().toArray());
  expect(lng).toBeCloseTo(-100, 1);
  expect(lat).toBeCloseTo(40, 1);
});

test('an unknown ?story is dropped, and no card opens', async ({ page }) => {
  await page.goto('/?story=no-such-story#4/34/-118');
  await ready(page);
  await expect(page.locator('[data-testid="card"]')).toHaveCount(0);
  expect(await params(page)).not.toHaveProperty('story');
});

test('opening a story writes ?story, and closing it takes it away', async ({ page }) => {
  await page.goto('/#12/34.05/-118.24');
  await ready(page);
  await page.evaluate(() => window.__openStory('futuro-sagrado'));
  await expect(page.locator('[data-testid="card"]')).toBeVisible();
  expect(await params(page)).toMatchObject({ story: 'futuro-sagrado' });
  expect(page.url()).toContain('#12/34.05/-118.24');

  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid="card"]')).toHaveCount(0);
  expect(await params(page)).not.toHaveProperty('story');
  expect(page.url()).toContain('#12/34.05/-118.24');
});

test('the view toggle writes ?view=satellite and back', async ({ page }) => {
  await page.goto('/#12/34.05/-118.24');
  await ready(page);
  await page.getByRole('button', { name: 'Satellite' }).click();
  expect(await params(page)).toMatchObject({ view: 'satellite' });
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  expect(await params(page)).not.toHaveProperty('view');
});

test('share copies the link on a desktop, and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#12/34.05/-118.24');
  await ready(page);
  await page.getByRole('button', { name: 'Share' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
});

test('when the clipboard refuses, the link is shown to copy by hand', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } });
  });
  await page.goto('/#12/34.05/-118.24');
  await ready(page);
  await page.getByRole('button', { name: 'Share' }).click();
  const field = page.locator('.wif-toast input');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue(page.url());
});
