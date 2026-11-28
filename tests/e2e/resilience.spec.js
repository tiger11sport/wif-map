import { test, expect } from './fixtures.js';

// One failed file should cost only what it carries.

test('if the pitch tiles fail, the basemap and the stories still load', async ({ page }) => {
  await page.unroute('**/data/pitches.pmtiles');
  await page.route('**/data/pitches.pmtiles', (route) => route.fulfill({ status: 404 }));
  await page.goto('/#11.5/34.05/-118.26');
  await page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true, null, { timeout: 30_000 });
  const stories = await page.evaluate(
    () => window.__map.queryRenderedFeatures({ layers: ['stories'] }).length
  );
  expect(stories).toBeGreaterThan(0);
});

test('if the stories fail, the endorsements still load', async ({ page }) => {
  await page.route('**/data/stories.json', (route) => route.fulfill({ status: 500 }));
  await page.route('**/data/endorsements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ name: 'Fixture Pitch', note: 'n', lon: -118.24, lat: 34.05, source: 'stored' }]),
    })
  );
  await page.goto('/#14/34.05/-118.24');
  await page.waitForFunction(() => window.__mapIdle === true && window.__endorsedReady === true, null, { timeout: 30_000 });
  const marks = await page.evaluate(
    () => window.__map.queryRenderedFeatures({ layers: ['endorsed'] }).length
  );
  expect(marks).toBe(1);
});
