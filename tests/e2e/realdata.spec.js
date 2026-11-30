import { test, expect } from '@playwright/test';

// The monthly refresh's last check before it deploys: the real planet build,
// served by the built site, driven in a browser. Every other spec imports
// ./fixtures.js and is handed the Los Angeles slice, which cannot notice a
// planet build that lost London, drew nothing in São Paulo, or grew a world
// view too heavy for a phone. This file imports Playwright directly, so no
// route is faked and the pages read whatever /data/manifest.json names.
//
//   REAL_DATA=1 PLAYWRIGHT_BASE_URL=http://localhost:4173 npx playwright test realdata
//
// Without REAL_DATA it skips: a fresh checkout has no planet data to read.

test.skip(!process.env.REAL_DATA, 'needs the real planet data: set REAL_DATA=1');

const WORLD_BUDGET = 300_000;
const FALLBACK_TITLE = 'Football pitch';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
});

const settled = (page) =>
  page.waitForFunction(
    () => window.__mapIdle === true && window.__map.isSourceLoaded('pitches') && !window.__map.isMoving()
  );

const go = async (page, hash) => {
  await page.goto(`/${hash}`);
  await settled(page);
};

test('the world view fetches at most 300 KB of pitch data', async ({ page }) => {
  let bytes = 0;
  let responses = 0;
  page.on('response', async (res) => {
    if (!new URL(res.url()).pathname.endsWith('/pitches.pmtiles')) return;
    responses++;
    bytes += (await res.body()).length;
  });
  await go(page, '#1/20/0');
  // Let the tiles still in flight land before counting.
  await page.waitForTimeout(1500);
  // Zero responses would pass the budget trivially: the tiles must have been read.
  expect(responses).toBeGreaterThan(0);
  expect(bytes).toBeGreaterThan(5_000);
  expect(bytes).toBeLessThanOrEqual(WORLD_BUDGET);
});

for (const [place, lat, lon] of [
  ['London', 51.5074, -0.1278],
  ['Los Angeles', 34.0522, -118.2437],
  ['São Paulo', -23.5505, -46.6333],
]) {
  test(`pitch dots draw at street-network zoom over ${place}`, async ({ page }) => {
    await go(page, `#11/${lat}/${lon}`);
    const dots = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pitches-dots'] }).length);
    expect(dots).toBeGreaterThan(20);
  });
}

test('the middle of England reads "England"', async ({ page }) => {
  await go(page, '#6/52.5/-1.5');
  await expect(page.locator('.wif-readout__name .is-shown')).toHaveText('England');
});

test('a London pitch opens a card with a name', async ({ page }) => {
  test.setTimeout(120_000);
  // Below 1100px the card floats over the map instead of pushing it aside, so
  // the dots stay where they were measured while cards open and close.
  await page.setViewportSize({ width: 1000, height: 800 });
  await go(page, '#12/51.51/-0.1');
  // Most pitches carry no name, so walk the dots until one does.
  const spots = await page.evaluate(() => {
    const m = window.__map;
    const seen = new Set();
    const out = [];
    for (const f of m.queryRenderedFeatures({ layers: ['pitches-dots'] })) {
      const key = f.geometry.coordinates.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      const p = m.project(f.geometry.coordinates);
      // Stay inside the map, clear of the panel on the left.
      if (p.x > 380 && p.x < 960 && p.y > 40 && p.y < 760) out.push([p.x, p.y]);
    }
    return out.slice(0, 60);
  });
  expect(spots.length, 'no pitch dots on screen over London').toBeGreaterThan(10);

  const title = page.locator('[data-testid="card-title"]');
  let named = null;
  for (const [x, y] of spots) {
    await page.mouse.click(x, y);
    const text = await title.textContent({ timeout: 1500 }).catch(() => null);
    // Close it, so the next click is read against an empty slot, not this card.
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="card"]')).toBeHidden();
    if (text && text.trim() && text.trim() !== FALLBACK_TITLE) {
      named = text.trim();
      break;
    }
  }
  expect(named, `none of ${spots.length} London pitches opened a card with a name`).not.toBeNull();
});
