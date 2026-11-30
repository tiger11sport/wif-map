import { test, expect } from './fixtures.js';

// Filters read the packed flags every pitch carries in the tiles: bit 0 lit,
// bits 1-2 surface (1 grass, 2 artificial, 3 other).

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true);

/** Wait for the map to finish drawing what was just changed. (`__mapIdle` is set once, at load, and stays true.) */
const settled = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const map = window.__map;
        // Two frames after our own tiles are in and nothing moves; the basemap's can take seconds and do not matter here.
        const check = () =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => (map.isSourceLoaded('pitches') && !map.isMoving() ? resolve() : check()))
          );
        map.triggerRepaint();
        check();
      })
  );
const dots = (page) =>
  page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['pitches-dots'] }).map((f) => f.properties.f));

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/#10.5/34.05/-118.26');
  await settled(page);
});

test('Floodlit leaves only lit pitches', async ({ page }) => {
  const before = await dots(page);
  expect(before.some((f) => f % 2 === 0)).toBe(true);

  await page.getByRole('button', { name: 'Floodlit', exact: true }).click();
  await settled(page);
  const lit = await dots(page);
  expect(lit.length).toBeGreaterThan(0);
  expect(lit.length).toBeLessThan(before.length);
  expect(lit.every((f) => f % 2 === 1)).toBe(true);

  await page.getByRole('button', { name: 'Floodlit', exact: true }).click();
  await settled(page);
  expect((await dots(page)).length).toBe(before.length);
});

test('Artificial leaves only artificial surfaces', async ({ page }) => {
  await page.getByRole('button', { name: 'Artificial', exact: true }).click();
  await settled(page);
  const found = await dots(page);
  expect(found.length).toBeGreaterThan(0);
  expect(found.every((f) => Math.floor(f / 2) % 4 === 2)).toBe(true);
});

test('Grass and Other each leave their own surface, and All brings back every pitch', async ({ page }) => {
  const all = (await dots(page)).length;
  await page.getByRole('button', { name: 'Grass', exact: true }).click();
  await settled(page);
  const grass = await dots(page);
  expect(grass.every((f) => Math.floor(f / 2) % 4 === 1)).toBe(true);

  await page.getByRole('button', { name: 'Other', exact: true }).click();
  await settled(page);
  const other = await dots(page);
  expect(other.every((f) => Math.floor(f / 2) % 4 === 3)).toBe(true);

  await page.getByRole('button', { name: 'All', exact: true }).click();
  await settled(page);
  expect((await dots(page)).length).toBe(all);
});

test('floodlit and a surface together keep only pitches that are both', async ({ page }) => {
  await page.getByRole('button', { name: 'Floodlit', exact: true }).click();
  await page.getByRole('button', { name: 'Grass', exact: true }).click();
  await settled(page);
  const found = await dots(page);
  expect(found.length).toBeGreaterThan(0);
  expect(found.every((f) => f % 2 === 1 && Math.floor(f / 2) % 4 === 1)).toBe(true);
});

test('the chosen filters are shown as pressed', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Floodlit', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Floodlit', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Grass', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Grass', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('the untagged layer loads only when switched on', async ({ page }) => {
  // The page has already loaded without it.
  const asked = [];
  page.on('request', (r) => {
    if (r.url().includes('untagged.pmtiles')) asked.push(r.url());
  });
  expect(await page.evaluate(() => window.__map.getLayer('untagged-dots') === undefined)).toBe(true);

  await page.getByRole('button', { name: /untagged/i }).click();
  await settled(page);
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  await expect
    .poll(() => page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ['untagged-dots'] }).length))
    .toBeGreaterThan(0);

  // Off hides it again without throwing the source away.
  await page.getByRole('button', { name: /untagged/i }).click();
  expect(await page.evaluate(() => window.__map.getLayoutProperty('untagged-dots', 'visibility'))).toBe('none');
});

test('untagged pitches draw neutral, never amber, under the amber ones', async ({ page }) => {
  await page.getByRole('button', { name: /untagged/i }).click();
  await settled(page);
  const order = await page.evaluate(() => window.__map.getStyle().layers.map((l) => l.id));
  expect(order.indexOf('untagged-dots')).toBeLessThan(order.indexOf('pitches-dots'));
  const color = await page.evaluate(() => window.__map.getPaintProperty('untagged-dots', 'circle-color'));
  expect(color).not.toBe(await page.evaluate(() => window.__map.getPaintProperty('pitches-dots', 'circle-color')));
});

test('Public only puts the private-access test on every pitch layer, and lifts it again', async ({ page }) => {
  await page.goto('/#12/34.05/-118.25');
  await page.waitForFunction(() => window.__mapIdle === true);
  const filters = () =>
    page.evaluate(() =>
      ['pitches-dots', 'pitches-fill', 'pitches-edge', 'pitches-hit-areas', 'pitches-hit-points']
        .filter((id) => window.__map.getLayer(id))
        .map((id) => String(JSON.stringify(window.__map.getFilter(id))))
    );
  // The private test is the only place f is divided by 16.
  const withTest = (list) => list.filter((f) => f.includes('["get","f"],16]'));
  expect(withTest(await filters())).toHaveLength(0);
  const chip = page.getByRole('button', { name: 'Public only', exact: true });
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  const on = await filters();
  expect(on.length).toBeGreaterThan(3);
  expect(withTest(on)).toHaveLength(on.length);
  await chip.click();
  expect(withTest(await filters())).toHaveLength(0);
});
