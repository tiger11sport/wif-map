import { test, expect } from './fixtures.js';

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true);
const satelliteShown = (page) =>
  page.evaluate(() => window.__map.getLayoutProperty('satellite', 'visibility') === 'visible');

test('the map opens on the drawn map, with satellite one tap away', async ({ page }) => {
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  expect(await satelliteShown(page)).toBe(false);
  await expect(page.getByRole('button', { name: 'Satellite' })).toHaveAttribute('aria-pressed', 'false');
});

test('switching to satellite shows imagery, credits it, and keeps the pitches and stories on top', async ({ page }) => {
  await page.goto('/#14/34.05/-118.24');
  await ready(page);
  await page.getByRole('button', { name: 'Satellite' }).click();
  expect(await satelliteShown(page)).toBe(true);
  await expect(page.getByRole('button', { name: 'Satellite' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('Esri');
  const order = await page.evaluate(() => window.__map.getStyle().layers.map((l) => l.id));
  expect(order.indexOf('satellite')).toBeLessThan(order.indexOf('pitches-dots'));
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap');
});

test('switching back hides the imagery', async ({ page }) => {
  await page.goto('/#3/34.05/-118.24');
  await ready(page);
  await page.getByRole('button', { name: 'Satellite' }).click();
  await page.getByRole('button', { name: 'Map' }).click();
  expect(await satelliteShown(page)).toBe(false);
});

test('?view=satellite opens straight into satellite', async ({ page }) => {
  await page.goto('/?view=satellite#13/34.05/-118.26');
  await ready(page);
  expect(await satelliteShown(page)).toBe(true);
});

test('the ASCII lens stays off over satellite, where sand and roofs would read as pitches', async ({ page }) => {
  await page.goto('/?view=satellite#11.5/34.05/-118.26');
  await ready(page);
  await page.mouse.move(600, 400);
  await page.mouse.move(606, 404);
  await page.waitForTimeout(250);
  const lit = await page.evaluate(() => window.__lens?.strength ?? 0);
  expect(lit).toBe(0);
});
