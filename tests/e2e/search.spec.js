import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from './fixtures.js';

// One box for places (Photon, built on OpenStreetMap) and for WIF's own
// stories, which are searched here, locally, and never wait on the network.

const PHOTON = readFileSync(fileURLToPath(new URL('../fixtures/photon-manchester.json', import.meta.url)), 'utf8');
const CORS = { 'access-control-allow-origin': '*' };
const UNAVAILABLE = 'Place search is unavailable right now.';

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
const box = (page) => page.getByRole('combobox', { name: /search/i });
const options = (page) => page.getByRole('option');
/** Manchester, England: its detail line is exactly 'England, United Kingdom' (the stadium's starts with the city). */
const ukCity = (page) =>
  options(page).filter({ has: page.locator('.wif-search__detail', { hasText: /^England, United Kingdom$/ }) });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route('https://photon.komoot.io/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: PHOTON })
  );
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
});

test('typing a place offers places, and picking one flies there', async ({ page }) => {
  await box(page).fill('manch');
  await expect(ukCity(page)).toBeVisible();
  await ukCity(page).first().click();
  await expect.poll(() => page.evaluate(() => !window.__map.isMoving()), { timeout: 15_000 }).toBe(true);
  const [lng, lat] = await page.evaluate(() => window.__map.getCenter().toArray());
  expect(Math.abs(lng - -2.2451)).toBeLessThan(0.2);
  expect(Math.abs(lat - 53.4795)).toBeLessThan(0.2);
  // A city fits to its own extent, so the whole city is in view rather than a close-up.
  expect(await page.evaluate(() => window.__map.getZoom())).toBeLessThan(13);
  await expect(options(page)).toHaveCount(0);
});

test('place search works in a browser that has neither AbortSignal.any nor AbortSignal.timeout', async ({ page }) => {
  // Safari before 17.4, Firefox before 124 and Chrome before 116 lack any(), and
  // the call used to throw, leaving the box stuck on "searching" with no places.
  await page.addInitScript(() => {
    delete AbortSignal.any;
    delete AbortSignal.timeout;
  });
  await page.reload();
  await ready(page);
  await box(page).fill('manch');
  await expect(ukCity(page)).toBeVisible();
});

test('a place with no extent flies in to z13', async ({ page }) => {
  await box(page).fill('etihad');
  await options(page).filter({ hasText: 'Etihad Stadium' }).click();
  await expect.poll(() => page.evaluate(() => !window.__map.isMoving()), { timeout: 15_000 }).toBe(true);
  expect(await page.evaluate(() => window.__map.getZoom())).toBeCloseTo(13, 0);
});

test('stories match in the same box, ahead of places, and Enter opens one', async ({ page }) => {
  await box(page).fill('kerala');
  await expect(options(page).first()).toContainText('Kerala');
  await box(page).press('ArrowDown');
  await box(page).press('Enter');
  await expect(page.locator('[data-testid="card-title"]')).toContainText('Kerala');
});

test('stories come before places in the list', async ({ page }) => {
  await box(page).fill('manch');
  await expect(options(page).first()).toBeVisible();
  const kinds = await options(page).evaluateAll((els) => els.map((e) => e.dataset.kind));
  const firstPlace = kinds.indexOf('place');
  expect(firstPlace).toBeGreaterThanOrEqual(0);
  expect(kinds.slice(0, firstPlace).every((k) => k === 'story')).toBe(true);
  expect(kinds.slice(firstPlace).every((k) => k === 'place')).toBe(true);
});

test('when Photon fails, stories still match and the box says place search is unavailable', async ({ page }) => {
  await page.unroute('https://photon.komoot.io/**');
  await page.route('https://photon.komoot.io/**', (route) => route.abort());
  await box(page).fill('kerala');
  await expect(options(page).first()).toContainText('Kerala');
  await expect(page.getByText(UNAVAILABLE)).toBeVisible();
});

test('a Photon reply slower than four seconds ends in the same message', async ({ page }) => {
  await page.unroute('https://photon.komoot.io/**');
  await page.route('https://photon.komoot.io/**', async (route) => {
    await new Promise((r) => setTimeout(r, 6000));
    await route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: PHOTON }).catch(() => {});
  });
  await box(page).fill('kerala');
  await expect(options(page).first()).toContainText('Kerala');
  await expect(page.getByText(UNAVAILABLE)).toBeVisible({ timeout: 5500 });
});

test('a new keystroke cancels the question before it, and its late answer changes nothing', async ({ page }) => {
  const asked = [];
  const dropped = [];
  page.on('request', (r) => r.url().includes('photon.komoot.io') && asked.push(new URL(r.url()).searchParams.get('q')));
  page.on('requestfailed', (r) => r.url().includes('photon.komoot.io') && dropped.push(new URL(r.url()).searchParams.get('q')));
  await page.unroute('https://photon.komoot.io/**');
  await page.route('https://photon.komoot.io/**', async (route) => {
    const q = new URL(route.request().url()).searchParams.get('q');
    if (q === 'man') await new Promise((r) => setTimeout(r, 1500));
    const body = q === 'manch' ? PHOTON : JSON.stringify({ type: 'FeatureCollection', features: [] });
    await route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body }).catch(() => {});
  });
  await box(page).pressSequentially('man');
  await expect.poll(() => asked).toContain('man'); // past the debounce: 'man' is in flight and slow
  await box(page).pressSequentially('ch');
  await expect(ukCity(page)).toBeVisible();
  await page.waitForTimeout(1800); // the slow 'man' answer would land now
  await expect(ukCity(page)).toBeVisible();
  await expect(page.getByText(UNAVAILABLE)).toHaveCount(0);
  expect(asked).toEqual(['man', 'manch']);
  expect(dropped).toContain('man');
});

test('fewer than three letters ask Photon nothing', async ({ page }) => {
  let calls = 0;
  await page.unroute('https://photon.komoot.io/**');
  await page.route('https://photon.komoot.io/**', (route) => {
    calls++;
    return route.abort();
  });
  await box(page).fill('ke');
  await page.waitForTimeout(600);
  expect(calls).toBe(0);
  await expect(options(page).first()).toContainText('Kerala');
  await expect(page.getByText(UNAVAILABLE)).toHaveCount(0);
});

test('arrow keys move through the list, Enter picks, Escape closes', async ({ page }) => {
  const input = box(page);
  await input.fill('manch');
  await expect(ukCity(page)).toBeVisible();
  await expect(input).toHaveAttribute('aria-expanded', 'true');

  await input.press('ArrowDown');
  const first = options(page).first();
  await expect(first).toHaveAttribute('aria-selected', 'true');
  expect(await input.getAttribute('aria-activedescendant')).toBe(await first.getAttribute('id'));
  await input.press('ArrowDown');
  await expect(options(page).nth(1)).toHaveAttribute('aria-selected', 'true');
  await input.press('ArrowUp');
  await expect(first).toHaveAttribute('aria-selected', 'true');

  await input.press('Escape');
  await expect(options(page)).toHaveCount(0);
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  // The text stays, so it can be reopened by typing on.
  await expect(input).toHaveValue('manch');
});

test('nothing matching says so, without calling it an error', async ({ page }) => {
  await page.unroute('https://photon.komoot.io/**');
  await page.route('https://photon.komoot.io/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ type: 'FeatureCollection', features: [] }) })
  );
  await box(page).fill('zzzzzz');
  await expect(page.getByText('No matches.')).toBeVisible();
  await expect(page.getByText(UNAVAILABLE)).toHaveCount(0);
});

test('on a phone, using the search opens the drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await ready(page);
  await expect(page.locator('#panel-handle')).toHaveAttribute('aria-expanded', 'false');
  await box(page).focus();
  await expect(page.locator('#panel-handle')).toHaveAttribute('aria-expanded', 'true');
});
