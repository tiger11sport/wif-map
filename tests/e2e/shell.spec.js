import { test, expect } from './fixtures.js';

// The page's own furniture: its fonts, its marks, and a layout that holds from a
// phone to a desktop. Later features fill this shell; they do not add to it.

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true);

test('no request goes to Google Fonts, and the serif face still loads', async ({ page }) => {
  const hosts = [];
  page.on('request', (r) => hosts.push(new URL(r.url()).host));
  await page.goto('/#5/34/-118');
  await ready(page);
  expect(hosts.filter((h) => /fonts\.(googleapis|gstatic)\.com/.test(h))).toEqual([]);
  // load() resolves with the faces it found: none means the family is unknown.
  const faces = await page.evaluate(async () => (await document.fonts.load('italic 15px Newsreader')).length);
  expect(faces).toBeGreaterThan(0);
});

test('map labels load from our own glyphs', async ({ page }) => {
  const glyphs = page.waitForResponse((r) => r.url().includes('/fonts/wif-serif/0-255.pbf'));
  await page.goto('/#5/34/-118');
  expect((await glyphs).status()).toBe(200);
  expect((await (await glyphs).body()).length).toBeGreaterThan(1000);
});

test("the wordmark is WIF's own, in the ink color, over the line under it", async ({ page }) => {
  await page.goto('/#5/34/-118');
  await ready(page);
  const mark = page.locator('.wif-brand svg');
  await expect(mark).toBeVisible();
  const [color, ink] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('.wif-brand svg')).color,
    getComputedStyle(document.documentElement).getPropertyValue('--wif-ink').trim(),
  ]);
  expect(color).toBe('rgb(244, 242, 238)');
  expect(ink.toLowerCase()).toBe('#f4f2ee');
  await expect(page.locator('.wif-brand')).toContainText('Every pitch on earth');
});

test('no horizontal scroll on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#5/34/-118');
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('on a desktop the panel is a fixed 340px column beside the map', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#5/34/-118');
  await ready(page);
  const box = await page.locator('#panel').boundingBox();
  expect(box).toMatchObject({ x: 0, y: 0, width: 340, height: 800 });
  await expect(page.locator('#panel-handle')).toBeHidden();
  await expect(page.locator('#stories')).toBeVisible();
  // The map's own center is the middle of what is left, not of the whole window.
  const mid = await page.evaluate(() => {
    const p = window.__map.project(window.__map.getCenter());
    return p.x;
  });
  expect(mid).toBeGreaterThan(340 + (1280 - 340) / 2 - 2);
  expect(mid).toBeLessThan(340 + (1280 - 340) / 2 + 2);
});

test('the phone drawer opens and closes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#5/34/-118');
  await ready(page);
  const handle = page.locator('#panel-handle');
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#stories')).toBeHidden();
  expect((await page.locator('#panel').boundingBox()).height).toBe(84);

  await handle.click();
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#stories')).toBeVisible();
  // The drawer slides open over 260ms, so wait for it to arrive.
  await expect.poll(async () => (await page.locator('#panel').boundingBox()).height).toBeCloseTo(844 * 0.72, 0);

  await handle.click();
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#stories')).toBeHidden();
});

test('the OSM credit sits above the drawer on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#5/34/-118');
  await ready(page);
  const [attribution, panel] = await Promise.all([
    page.locator('.maplibregl-ctrl-attrib').boundingBox(),
    page.locator('#panel').boundingBox(),
  ]);
  expect(attribution.y + attribution.height).toBeLessThanOrEqual(panel.y + 1);
});

test('the OSM credit rides up with the drawer instead of sitting on its list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#5/34/-118');
  await ready(page);
  await page.locator('#panel-handle').click();
  await expect.poll(async () => (await page.locator('#panel').boundingBox()).height).toBeCloseTo(844 * 0.72, 0);
  const [attribution, panel] = await Promise.all([
    page.locator('.maplibregl-ctrl-attrib').boundingBox(),
    page.locator('#panel').boundingBox(),
  ]);
  expect(attribution.y + attribution.height).toBeLessThanOrEqual(panel.y + 1);
});
