import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from './fixtures.js';

// Stories as photo pins up close, and every story in a list beside the map.

const STORIES = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../public/data/stories.json', import.meta.url)), 'utf8')
);
const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
const items = (page) => page.locator('[data-testid="story-item"]');

/** Pins drawn on screen, by slug. */
const pinsAt = (page, layer) =>
  page.evaluate((l) => window.__map.queryRenderedFeatures({ layers: [l] }).map((f) => f.properties.slug), layer);

test('a precise story with a thumbnail is a photo pin from z10, and a ring below it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#11/34.06/-118.27');
  await ready(page);
  await expect.poll(() => pinsAt(page, 'stories-photo')).toEqual(expect.arrayContaining(['futuro-sagrado', 'janella']));
  expect(await page.evaluate(() => window.__map.hasImage('thumb-futuro-sagrado'))).toBe(true);
  // The ring is what shows lower down, and the photo takes over from z10.
  expect(await page.evaluate(() => window.__map.getLayer('stories').maxzoom)).toBe(10);
  expect(await page.evaluate(() => window.__map.getLayer('stories-photo').minzoom)).toBe(10);
});

test('a story whose thumbnail will not load is still a pin at z11, and still opens', async ({ page }) => {
  await page.route('**/img/thumb/janella.webp', (route) => route.fulfill({ status: 404 }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#13/34.0618/-118.3054');
  await ready(page);
  await expect.poll(() => pinsAt(page, 'stories-photo')).toContain('janella');
  const [x, y] = await page.evaluate(() => {
    const p = window.__map.project([-118.305447, 34.0617936]);
    return [p.x, p.y];
  });
  await page.mouse.click(x, y);
  await expect(page.locator('[data-testid="card-title"]')).toContainText('Janella');
});

test('the list holds all 43 stories, grouped by country', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  await expect(items(page)).toHaveCount(STORIES.length);
  expect(STORIES).toHaveLength(43);
  const headings = await page.locator('.wif-stories__country').allTextContents();
  expect(headings).toEqual([...headings].sort((a, b) => a.localeCompare(b)));
  expect(headings).toEqual(expect.arrayContaining(['Japan', 'United States of America']));
  // Titles run A to Z inside a country.
  const us = await page
    .locator('.wif-stories__group', { has: page.getByRole('heading', { name: 'United States of America' }) })
    .locator('[data-testid="story-item"] .wif-stories__title')
    .allTextContents();
  expect(us.length).toBeGreaterThan(5);
  expect(us).toEqual([...us].sort((a, b) => a.localeCompare(b)));
});

test('picking a region story flies to its country and opens its card', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  await page.locator('[data-testid="story-item"][data-slug="torii-for-goalposts"]').click();
  await expect(page.locator('[data-testid="card-title"]')).toContainText('Torii');
  await expect
    .poll(() => page.evaluate(() => window.__map.getZoom()), { timeout: 10_000 })
    .toBeGreaterThan(3.5);
  await expect.poll(() => page.evaluate(() => !window.__map.isMoving()), { timeout: 10_000 }).toBe(true);
  const [zoom, [lng, lat]] = await page.evaluate(() => [window.__map.getZoom(), window.__map.getCenter().toArray()]);
  expect(zoom).toBeGreaterThanOrEqual(3.5);
  expect(zoom).toBeLessThanOrEqual(4.5);
  expect(lng).toBeGreaterThan(122);
  expect(lng).toBeLessThan(146);
  expect(lat).toBeGreaterThan(24);
  expect(lat).toBeLessThan(46);
});

test('picking a precise story flies to z12 and opens its card', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  await page.locator('[data-testid="story-item"][data-slug="janella"]').click();
  await expect(page.locator('[data-testid="card-title"]')).toContainText('Janella');
  await expect.poll(() => page.evaluate(() => !window.__map.isMoving()), { timeout: 10_000 }).toBe(true);
  expect(await page.evaluate(() => window.__map.getZoom())).toBeCloseTo(12, 0);
});

test('the list works from the keyboard, and Escape comes back to the item', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  const first = items(page).first();
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-testid="card"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid="card"]')).toBeHidden();
  await expect(first).toBeFocused();
});

test('on a wide desktop the card is a side panel with the credit under the image', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  await page.evaluate(() => window.__openStory('futuro-sagrado'));
  const card = page.locator('[data-testid="card"]');
  await expect(card).toBeVisible();
  // The card slides in over a fifth of a second: measure it once it has landed.
  await expect.poll(async () => { const b = await card.boundingBox(); return b.x + b.width; }).toBeCloseTo(1440, 0);
  const box = await card.boundingBox();
  expect(box.width).toBeGreaterThan(419);
  expect(box.width).toBeLessThan(421);
  const figure = card.locator('figure');
  await expect(figure.locator('figcaption')).toContainText('Where Is Football');
  const [img, caption] = await Promise.all([figure.locator('img').boundingBox(), figure.locator('figcaption').boundingBox()]);
  expect(caption.y).toBeGreaterThanOrEqual(img.y + img.height - 1);
  // The map controls step aside rather than sit on the panel.
  const controls = await page.locator('.wif-controls').boundingBox();
  expect(controls.x + controls.width).toBeLessThanOrEqual(box.x);
});

test('the map shifts to keep the story clear of the card, and back when it closes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#12/34.0537/-118.2428');
  await ready(page);
  const before = await page.evaluate(() => window.__map.project([-118.2428, 34.0537]).x);
  await page.evaluate(() => window.__openStory('futuro-sagrado'));
  await expect.poll(() => page.evaluate(() => window.__map.project([-118.2428, 34.0537]).x)).toBeLessThan(before - 150);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__map.project([-118.2428, 34.0537]).x)).toBeCloseTo(before, -1);
});

test.describe('endorsements', () => {
  const ENDORSED = [{ name: 'Fixture Pitch', note: 'A line of WIF copy.', lon: -118.24, lat: 34.05, source: 'stored' }];

  test('lead the list as their own group when there are any', async ({ page }) => {
    await page.route('**/data/endorsements.json', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENDORSED) })
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#3/34.05/-118.24');
    await page.waitForFunction(() => window.__endorsedReady === true && window.__storiesReady === true);
    const headings = await page.locator('.wif-stories__country').allTextContents();
    expect(headings[0]).toBe('Pitches we vouch for');
    await page.getByRole('button', { name: /Fixture Pitch/ }).click();
    await expect(page.locator('[data-testid="card-title"]')).toHaveText('Fixture Pitch');
  });

  test('are absent from the list when there are none', async ({ page }) => {
    await page.route('**/data/endorsements.json', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#3/34.05/-118.24');
    await page.waitForFunction(() => window.__endorsedReady === true && window.__storiesReady === true);
    expect(await page.locator('.wif-stories__country').allTextContents()).not.toContain('Pitches we vouch for');
  });
});
