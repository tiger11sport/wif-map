import { test, expect } from './fixtures.js';

// The real endorsements are WIF's own copy, written by hand; these tests run
// on a fixture so they never depend on, or invent, that editorial voice.
const FIXTURE = [
  { name: 'Fixture Pitch', note: 'A line of WIF copy.', lon: -118.24, lat: 34.05, source: 'stored' },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/data/endorsements.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FIXTURE) })
  );
});

const ready = (page) =>
  page.waitForFunction(() => window.__mapIdle === true && window.__endorsedReady === true);

test('endorsed marks are visible at city zoom and carry a note', async ({ page }) => {
  await page.goto('/#14/34.05/-118.24');
  await ready(page);
  const marks = await page.evaluate(() =>
    window.__map.queryRenderedFeatures({ layers: ['endorsed'] }).map((f) => f.properties)
  );
  expect(marks.length).toBeGreaterThan(0);
  expect(marks[0].note).toBeTruthy();
});

test('an endorsement opens a card with its name and note and no story link', async ({ page }) => {
  await page.goto('/#14/34.05/-118.24');
  await ready(page);
  await page.evaluate(() => window.__openEndorsement(0));
  await expect(page.locator('[data-testid="card-title"]')).toHaveText('Fixture Pitch');
  await expect(page.locator('[data-testid="card"]')).toContainText('A line of WIF copy.');
  await expect(page.locator('[data-testid="card-link"]')).toHaveCount(0);
});

test('an empty endorsement list leaves the map working', async ({ page }) => {
  await page.unroute('**/data/endorsements.json');
  await page.route('**/data/endorsements.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
  await page.goto('/#14/34.05/-118.24');
  await ready(page);
  const n = await page.evaluate(
    () => window.__map.queryRenderedFeatures({ layers: ['endorsed'] }).length
  );
  expect(n).toBe(0);
});
