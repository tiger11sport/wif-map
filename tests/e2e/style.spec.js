import { test, expect } from './fixtures.js';

test('map renders pitch dots and keeps the OSM credit visible', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__mapIdle === true);
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap');
  const count = await page.evaluate(
    () => window.__map.queryRenderedFeatures({ layers: ['pitches'] }).length
  );
  expect(count).toBeGreaterThan(0);
});

/** Is the attribution's middle actually the topmost thing on screen there? */
const attributionUncovered = (page) =>
  page.evaluate(() => {
    const a = document.querySelector('.maplibregl-ctrl-attrib');
    const r = a.getBoundingClientRect();
    // Sample the start, where © sits, and the middle.
    return [r.left + 6, r.left + r.width / 2].every((x) => {
      const hit = document.elementFromPoint(x, r.top + r.height / 2);
      return !!hit && !!hit.closest('.maplibregl-ctrl-attrib');
    });
  });

test('the OSM credit is never covered at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
  expect(await attributionUncovered(page)).toBe(true);

  await page.evaluate(() => window.__openFirstStory());
  await expect(page.locator('[data-testid="card"]')).toBeVisible();
  expect(await attributionUncovered(page)).toBe(true);
});

test('the basemap credit names OpenMapTiles as its tiles ask', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__mapIdle === true);
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenMapTiles');
});

test('no horizontal scroll at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForFunction(() => window.__mapIdle === true);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBe(0);
});
