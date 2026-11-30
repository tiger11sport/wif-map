import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from './fixtures.js';

const STORIES = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../public/data/stories.json', import.meta.url)), 'utf8')
).filter((s) => s.precision === 'precise');

const ready = (page) =>
  page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);

/** Move the map to a story and click where its pin is drawn. */
async function clickPin(page, story, zoom = 12) {
  // Braces matter: jumpTo returns the map itself, and Playwright would try to
  // serialize that whole object back to the test.
  await page.evaluate(
    ([lon, lat, z]) => {
      window.__map.jumpTo({ center: [lon, lat], zoom: z });
    },
    [story.lon, story.lat, zoom]
  );
  // Wait for the one thing a click needs: a story pin drawn under that point.
  // Basemap tiles in a new city can take seconds and do not matter here. If no
  // pin ever appears there, the story is unreachable and the test says so.
  const drawn = await page
    .waitForFunction(
      // A symbol layer is queried against the last frame's placement, which after a
      // jump is still the old view: ask for this story's own pin, not any pin.
      ([lon, lat, slug]) => {
        const m = window.__map;
        const p = m.project([lon, lat]);
        return (
          !m.isMoving() &&
          m.queryRenderedFeatures([p.x, p.y], { layers: ['stories-photo'] }).some((f) => f.properties.slug === slug)
        );
      },
      [story.lon, story.lat, story.slug],
      { timeout: 8000 }
    )
    .then(() => true)
    .catch(() => false);
  if (!drawn) return false;
  const pt = await page.evaluate(([lon, lat]) => window.__map.project([lon, lat]), [story.lon, story.lat]);
  await page.mouse.click(pt.x, pt.y);
  return true;
}

test('every story pin opens its own story when clicked', async ({ page }) => {
  // Stories that share a city share a coordinate. Before the chooser, a click
  // only ever opened the top one, and 6 of 36 could never be reached.
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/#3/34.05/-118.24');
  await ready(page);

  const unreachable = [];
  for (const story of STORIES) {
    await page.keyboard.press('Escape');
    if (!(await clickPin(page, story))) {
      unreachable.push(story.slug);
      continue;
    }
    const chooser = page.locator(`[data-testid="chooser-item"][data-slug="${story.slug}"]`);
    if (await chooser.count()) await chooser.click();
    const title = await page.locator('[data-testid="card-title"]').textContent({ timeout: 1500 }).catch(() => null);
    if (title !== (story.title || story.location)) unreachable.push(story.slug);
  }
  expect(unreachable).toEqual([]);
});

test('stacked stories open a chooser listing each one once', async ({ page }) => {
  const la = STORIES.filter((s) => s.location === 'Los Angeles, CA, USA' || s.location === 'Los Angeles, Los Angeles, CA, USA');
  expect(la.length).toBeGreaterThan(1);
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  await clickPin(page, la[0], 15);
  const items = page.locator('[data-testid="chooser-item"]');
  await expect(items).toHaveCount(la.length);
});

test('card still opens with text when its image 404s', async ({ page }) => {
  await page.route('**/img/*.webp', (route) => route.fulfill({ status: 404 }));
  await page.goto('/#11.5/34.05/-118.26');
  await ready(page);
  await page.evaluate(() => window.__openFirstStory());
  await expect(page.locator('[data-testid="card-title"]')).not.toBeEmpty();
  await expect(page.locator('[data-testid="card-credit"]')).not.toBeEmpty();
  // A failed image leaves a flat panel, never the browser's broken-image icon.
  await expect(page.locator('[data-testid="card"] img')).toHaveCount(0);
});

test('a story with no image at all still opens a complete card', async ({ page }) => {
  // Cartagena's cover is a dead link on Exposure, so it ships with image: null.
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  await page.evaluate(() => window.__openStory('cartagena'));
  await expect(page.locator('[data-testid="card-title"]')).toHaveText(/Cartagena/i);
  await expect(page.locator('[data-testid="card-credit"]')).not.toBeEmpty();
  await expect(page.locator('[data-testid="card"] img')).toHaveCount(0);
});

test('a region-precision story never becomes a pin', async ({ page }) => {
  // The baker already drops these; route one in anyway so the layer's own
  // filter is what's being tested.
  await page.route('**/data/stories.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { slug: 'japan-region', title: 'Japan', location: 'Japan', lon: 139.24, lat: 36.57, precision: 'region', credit: 'x', image: null, url: 'https://www.whereisfootball.com/x' },
        { slug: 'havana', title: 'Havana', location: 'Havana, Cuba', lon: -82.36, lat: 23.14, precision: 'precise', credit: 'x', image: null, url: 'https://www.whereisfootball.com/y' },
      ]),
    })
  );
  await page.goto('/#5/36.57/139.24');
  await ready(page);
  // The source's own data, not querySourceFeatures, which only sees tiles
  // already loaded for the current view.
  const slugs = await page.evaluate(() =>
    window.__map.getSource('stories').serialize().data.features.map((f) => f.properties.slug)
  );
  expect(slugs).not.toContain('japan-region');
  expect(slugs).toContain('havana');
});

test('Escape closes the card and returns focus to where it was', async ({ page }) => {
  await page.goto('/#11.5/34.05/-118.26');
  await ready(page);
  await page.locator('#map canvas').focus();
  await page.evaluate(() => window.__openFirstStory());
  await expect(page.locator('[data-testid="card"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid="card"]')).toBeHidden();
  const focused = await page.evaluate(() => document.activeElement?.className || '');
  expect(focused).toContain('maplibregl-canvas');
});
