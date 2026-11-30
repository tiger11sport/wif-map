import { test, expect } from './fixtures.js';

// "Near me" asks for the visitor's location only when the button is pressed.

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
const DENIED = 'Location is off for this site. You can search for a place instead.';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#3/40/-100');
  await ready(page);
});

test('the browser is not asked for a location until the button is pressed', async ({ page }) => {
  // Wrapped before any of the page's own code runs, then the page is loaded afresh.
  await page.addInitScript(() => {
    window.__asked = 0;
    for (const name of ['getCurrentPosition', 'watchPosition']) {
      const real = navigator.geolocation[name].bind(navigator.geolocation);
      navigator.geolocation[name] = (...args) => {
        window.__asked++;
        return real(...args);
      };
    }
  });
  await page.reload();
  await ready(page);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__asked)).toBe(0);
  await page.getByRole('button', { name: 'Near me' }).click();
  await expect.poll(() => page.evaluate(() => window.__asked)).toBeGreaterThan(0);
});

test.describe('with permission', () => {
  test.use({ geolocation: { latitude: 34.0522, longitude: -118.2437 }, permissions: ['geolocation'] });

  test('near me flies to the visitor and marks where they are', async ({ page }) => {
    await page.getByRole('button', { name: 'Near me' }).click();
    await expect.poll(() => page.evaluate(() => !window.__map.isMoving()), { timeout: 15_000 }).toBe(true);
    const [lng, lat] = await page.evaluate(() => window.__map.getCenter().toArray());
    expect(Math.abs(lng - -118.2437)).toBeLessThan(0.01);
    expect(Math.abs(lat - 34.0522)).toBeLessThan(0.01);
    expect(await page.evaluate(() => window.__map.getZoom())).toBeCloseTo(13, 0);
    await expect(page.locator('.wif-you')).toBeVisible();
  });

  test('pressing it twice leaves one marker', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Near me' });
    await button.click();
    await expect(page.locator('.wif-you')).toHaveCount(1);
    await button.click();
    await page.waitForTimeout(500);
    await expect(page.locator('.wif-you')).toHaveCount(1);
  });
});

test.describe('without permission', () => {
  test.use({ permissions: [] });

  test('a refused location leaves the map where it is and says so', async ({ page }) => {
    await page.context().clearPermissions();
    const before = await page.evaluate(() => window.__map.getCenter().toArray());
    await page.getByRole('button', { name: 'Near me' }).click();
    await expect(page.getByText(DENIED)).toBeVisible();
    expect(await page.evaluate(() => window.__map.getCenter().toArray())).toEqual(before);
    await expect(page.locator('.wif-you')).toHaveCount(0);
  });
});
