import { test, expect } from './fixtures.js';

/**
 * Count BRIGHT pixels on the overlay inside a box.
 *
 * Deliberately not "any non-transparent pixel": the lens also paints a dark
 * veil under its characters, and a veil-only render would satisfy that. The
 * characters are the only light thing drawn, so a luminance threshold is what
 * makes this test able to fail when the sampler reads an empty map canvas —
 * which is exactly the bug it was written for.
 */
async function glyphPixels(page, box) {
  return page.evaluate((b) => {
    const c = document.getElementById('ascii');
    const ctx = c.getContext('2d');
    const dpr = c.width / c.clientWidth;
    const { data } = ctx.getImageData(
      Math.round(b.x * dpr),
      Math.round(b.y * dpr),
      Math.round(b.w * dpr),
      Math.round(b.h * dpr)
    );
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 40) continue;
      const lum = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
      if (lum > 0.3) n++;
    }
    return n;
  }, box);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/?style=1#11.5/34.05/-118.26');
  await page.waitForFunction(() => window.__mapIdle === true);
});

test('the map is legible before the lens is ever used', async ({ page }) => {
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap');
  const dots = await page.evaluate(
    () => window.__map.queryRenderedFeatures({ layers: ['pitches'] }).length
  );
  expect(dots).toBeGreaterThan(0);
  // Nothing drawn on the overlay until the cursor moves.
  expect(await glyphPixels(page, { x: 0, y: 0, w: 1200, h: 800 })).toBe(0);
});

test('characters appear under the cursor and nowhere else', async ({ page }) => {
  await page.mouse.move(600, 400);
  await page.mouse.move(604, 402);
  await page.waitForTimeout(220);

  const near = await glyphPixels(page, { x: 520, y: 320, w: 160, h: 160 });
  const far = await glyphPixels(page, { x: 20, y: 20, w: 160, h: 160 });
  expect(near).toBeGreaterThan(400);
  expect(far).toBe(0);
});

test('the lens fades out when the cursor leaves', async ({ page }) => {
  await page.mouse.move(600, 400);
  await page.mouse.move(604, 402);
  await page.waitForTimeout(220);
  expect(await glyphPixels(page, { x: 520, y: 320, w: 160, h: 160 })).toBeGreaterThan(400);

  await page.evaluate(() => window.__lens.leave());
  await page.waitForTimeout(1600);
  expect(await glyphPixels(page, { x: 0, y: 0, w: 1200, h: 800 })).toBe(0);
});

test('the lens does not block panning the map', async ({ page }) => {
  const before = await page.evaluate(() => window.__map.getCenter().lng);
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(360, 400, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => window.__map.getCenter().lng);
  expect(Math.abs(after - before)).toBeGreaterThan(0.001);
});
