import { test, expect } from './fixtures.js';

test('map renders pitch dots and keeps the OSM credit visible', async ({ page }) => {
  await page.goto('/#3/34.05/-118.24');
  await page.waitForFunction(() => window.__mapIdle === true);
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap');
  const count = await page.evaluate(
    () => window.__map.queryRenderedFeatures({ layers: ['pitches-dots'] }).length
  );
  expect(count).toBeGreaterThan(0);
});

test('pitch dots draw from the manifest tiles', async ({ page }) => {
  await page.goto('/#11/34.05/-118.26');
  await page.waitForFunction(() => window.__mapIdle === true);
  const count = await page.evaluate(
    () => window.__map.queryRenderedFeatures({ layers: ['pitches-dots'] }).length
  );
  expect(count).toBeGreaterThan(50);
  const manifest = await page.evaluate(() => window.__manifest);
  expect(manifest.files.pitches).toBe('/data/fixture/pitches.pmtiles');
  expect(await page.evaluate(() => window.__pitchCount)).toBe(manifest.count);
});

test('an old ?style=2 link renders the one map without complaint', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?style=2#11/34.05/-118.26');
  await page.waitForFunction(() => window.__mapIdle === true);
  expect(await page.evaluate(() => window.__map.getLayer('pitches-dots') !== undefined)).toBe(true);
  expect(errors).toEqual([]);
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
  await page.goto('/#3/34.05/-118.24');
  await page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
  expect(await attributionUncovered(page)).toBe(true);

  await page.evaluate(() => window.__openFirstStory());
  await expect(page.locator('[data-testid="card"]')).toBeVisible();
  expect(await attributionUncovered(page)).toBe(true);
});

test('the credit stays uncovered on a phone in satellite view, where it runs to two lines', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?view=satellite#13/34.05/-118.26');
  await page.waitForFunction(() => window.__mapIdle === true);
  const covered = await page.evaluate(() => {
    const a = document.querySelector('.maplibregl-ctrl-attrib').getBoundingClientRect();
    const c = document.querySelector('.wif-brand').getBoundingClientRect();
    return c.bottom > a.top && c.top < a.bottom && c.right > a.left && c.left < a.right;
  });
  expect(covered).toBe(false);
});

test('the basemap credit names OpenMapTiles as its tiles ask', async ({ page }) => {
  await page.goto('/#3/34.05/-118.24');
  await page.waitForFunction(() => window.__mapIdle === true);
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenMapTiles');
});

test('no horizontal scroll at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#3/34.05/-118.24');
  await page.waitForFunction(() => window.__mapIdle === true);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBe(0);
});
