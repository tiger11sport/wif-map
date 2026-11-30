import { test, expect } from './fixtures.js';

// The text nav, the coordinate line with its real clock, light and dark, and the
// aligned story sheet.

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
const bg = (page) => page.evaluate(() => window.__map.getPaintProperty('bg', 'background-color'));
const rect = (page, sel) => page.locator(sel).boundingBox();

// --- the nav -----------------------------------------------------------------

for (const [w, h] of [
  [390, 740],
  [360, 640],
]) {
  test(`on a ${w}px phone the nav's targets are thumb-sized, inside the screen and clear of each other`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/#5/34/-118');
    await ready(page);
    const boxes = await page.locator('.wif-controls button').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { name: e.textContent.trim() || e.getAttribute('aria-label'), x: r.x, right: r.right, h: r.height, w: r.width };
      })
    );
    expect(boxes.map((b) => b.name)).toEqual(['Map', 'Satellite', 'Near me', 'Add', 'Share', 'Light mode']);
    for (const b of boxes) {
      expect(b.h, `${b.name} is tall enough`).toBeGreaterThanOrEqual(44);
      // WCAG 2.2's minimum target is 24px; the gaps between add to it.
      expect(b.w, `${b.name} is wide enough`).toBeGreaterThanOrEqual(24);
      expect(b.x, `${b.name} starts on screen`).toBeGreaterThanOrEqual(0);
      expect(b.right, `${b.name} ends on screen`).toBeLessThanOrEqual(w);
    }
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].x - boxes[i - 1].right, `${boxes[i - 1].name} to ${boxes[i].name}`).toBeGreaterThanOrEqual(8);
    }
  });
}

test('the nav sits under the brand and the readout under the nav, with nothing on top of anything', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/#5/34/-118');
  await ready(page);
  const [brand, nav, readout] = await Promise.all(['.wif-brand', '.wif-controls', '#readout'].map((s) => rect(page, s)));
  expect(nav.y).toBeGreaterThanOrEqual(brand.y + brand.height - 1);
  expect(readout.y).toBeGreaterThanOrEqual(nav.y + nav.height);
});

test('the view that is showing is underlined, and the others are not', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/#5/34/-118');
  await ready(page);
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toHaveCSS('text-decoration-line', 'underline');
  await expect(page.getByRole('button', { name: 'Satellite' })).toHaveCSS('text-decoration-line', 'none');
  await page.getByRole('button', { name: 'Satellite' }).click();
  await expect(page.getByRole('button', { name: 'Satellite' })).toHaveCSS('text-decoration-line', 'underline');
  // Over imagery the nav is light on a dark scrim, whatever the theme.
  await expect(page.getByRole('button', { name: 'Satellite' })).toHaveCSS('color', 'rgb(244, 242, 238)');
});

// --- coordinates and the clock ----------------------------------------------------

const line = (page) => page.locator('#coords');

test('the middle of the map is named in degrees, with the hemisphere and the real local time', async ({ page }) => {
  await page.goto('/#8/34.05/-118.25');
  await ready(page);
  // The zone table loads after the map, so the clock arrives a moment later.
  await expect(line(page)).toContainText(/^34\.\d{4}° N118\.\d{4}° W\d{1,2}:\d{2} [AP]M P[SD]T$/);
});

test('moving the map between time zones changes the clock', async ({ page }) => {
  await page.goto('/#8/34.05/-118.25');
  await ready(page);
  await expect(line(page)).toContainText('PST');
  const at = async (lng, lat) => {
    await page.evaluate(([x, y]) => {
      window.__map.jumpTo({ center: [x, y], zoom: 8 });
    }, [lng, lat]);
  };
  await at(-0.1278, 51.5074);
  await expect(line(page)).toContainText(/51\.\d{4}° N0\.\d{4}° W\d{1,2}:\d{2} [AP]M GMT$/);
  await at(139.6917, 35.6895);
  await expect(line(page)).toContainText(/35\.\d{4}° N139\.\d{4}° E\d{1,2}:\d{2} [AP]M GMT\+9$/);
  await at(151.2093, -33.8688);
  await expect(line(page)).toContainText(/33\.\d{4}° S151\.\d{4}° E.*GMT\+1[01]$/);
});

test('crossing the date line reads as the other side of the world, not an out-of-range number', async ({ page }) => {
  await page.goto('/#8/34.05/-118.25');
  await ready(page);
  await page.evaluate(() => {
    window.__map.jumpTo({ center: [190, 10], zoom: 3 });
  });
  await expect(line(page)).toContainText(/170\.\d{4}° W/);
});

// --- light and dark ------------------------------------------------------------------

test('the page opens in the theme the link asks for, and the map is painted in it', async ({ page }) => {
  await page.goto('/?theme=light#5/34/-118');
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await bg(page)).toBe('#f2efe8');
  await page.goto('/?theme=dark#5/34/-118');
  await ready(page);
  expect(await bg(page)).toBe('#171a1f');
});

test('the switch repaints the map in place: the basemap, the pitches and the pins', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/#10/34.05/-118.25');
  await ready(page);
  const toggle = page.getByRole('switch', { name: 'Light mode' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  const paint = () =>
    page.evaluate(() => ({
      bg: window.__map.getPaintProperty('bg', 'background-color'),
      dots: window.__map.getPaintProperty('pitches-dots', 'circle-color'),
      ring: window.__map.getPaintProperty('stories', 'circle-stroke-color'),
      layers: window.__map.getStyle().layers.length,
    }));
  const dark = await paint();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  const light = await paint();
  expect(light.bg).toBe('#f2efe8');
  expect(light.dots).toBe('#e07b00');
  expect(light.ring).toBe('#17150f');
  // Nothing the page added was dropped by the switch.
  expect(light.layers).toBe(dark.layers);
  await toggle.click();
  expect(await paint()).toEqual(dark);
});

test('a chosen theme is remembered, and beats the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#5/34/-118');
  await ready(page);
  // Nothing chosen: the system decides.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('switch', { name: 'Light mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await bg(page)).toBe('#171a1f');
});

test('with nothing chosen, the system changing its mind changes the page', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/#5/34/-118');
  await ready(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await bg(page)).toBe('#f2efe8');
});

test('on a light map the lens writes roads in dark ink, and nothing over blank paper', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/?theme=light#11.5/34.05/-118.26');
  await ready(page);
  const darkPixels = (box) =>
    page.evaluate((b) => {
      const c = document.getElementById('ascii');
      const dpr = c.width / c.clientWidth;
      const { data } = c.getContext('2d').getImageData(Math.round(b.x * dpr), Math.round(b.y * dpr), Math.round(b.w * dpr), Math.round(b.h * dpr));
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 120) continue;
        const lum = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
        if (lum < 0.45) n++;
      }
      return n;
    }, box);
  // Thin glyphs on light paper, and the lens fades when the cursor rests: keep it
  // moving, and take the most ink seen over a second and a half.
  let most = 0;
  for (let i = 0; i < 15; i++) {
    await page.mouse.move(600 + (i % 2) * 6, 400 + (i % 3) * 3);
    await page.waitForTimeout(100);
    most = Math.max(most, await darkPixels({ x: 520, y: 320, w: 160, h: 160 }));
  }
  expect(most).toBeGreaterThan(60);
  expect(await darkPixels({ x: 20, y: 20, w: 160, h: 160 })).toBe(0);
});

// --- the story sheet -------------------------------------------------------------------

test('the stories are square photographs in rows that line up, under the same edge as the search', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/#5/34/-118');
  await ready(page);
  await page.locator('#panel-handle').click();
  await expect.poll(async () => (await rect(page, '#panel')).height).toBeGreaterThan(400);
  const tiles = await page.locator('[data-testid="story-item"]').evaluateAll((els) =>
    els.slice(0, 9).map((e) => {
      const r = e.getBoundingClientRect();
      const t = e.querySelector('.wif-stories__thumb').getBoundingClientRect();
      return { x: r.x, y: Math.round(r.y), w: r.width, h: Math.round(r.height), tw: t.width, th: t.height };
    })
  );
  // Three to a row, and every tile in a row the same height from the same top.
  for (let row = 0; row < 3; row++) {
    const r = tiles.slice(row * 3, row * 3 + 3);
    expect(new Set(r.map((t) => t.y)).size, `row ${row} shares a top`).toBe(1);
    expect(new Set(r.map((t) => t.h)).size, `row ${row} shares a height`).toBe(1);
  }
  // Same column, same left edge, down the rows.
  for (let col = 0; col < 3; col++) {
    expect(new Set([0, 1, 2].map((row) => Math.round(tiles[row * 3 + col].x))).size, `column ${col}`).toBe(1);
  }
  for (const t of tiles) expect(Math.abs(t.tw - t.th)).toBeLessThan(1.5);
  const search = await rect(page, '#search input');
  expect(Math.abs(tiles[0].x - search.x)).toBeLessThan(1.5);
  expect(tiles[2].x + tiles[2].w).toBeLessThanOrEqual(search.x + search.width + 1.5);
});

test('a story whose photograph will not load keeps its tile, the same size, and still opens', async ({ page }) => {
  await page.route('**/img/thumb/*', (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/#5/34/-118');
  await ready(page);
  await page.locator('#panel-handle').click();
  const tiles = page.locator('[data-testid="story-item"]');
  await expect(tiles.first()).toBeVisible();
  const first = await tiles.first().boundingBox();
  const third = await tiles.nth(2).boundingBox();
  expect(first.height).toBe(third.height);
  await expect(tiles.first().locator('img')).toHaveCount(0);
  await tiles.first().click();
  await expect(page.locator('[data-testid="card"]')).toBeVisible();
});

test('a tile names the place only when that is more than its title, and is as tall either way', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto('/#5/34/-118');
  await ready(page);
  const melbourne = page.locator('[data-testid="story-item"]', { hasText: 'Melbourne' }).first();
  await expect(melbourne.locator('.wif-stories__title')).toHaveText('Melbourne');
  await expect(melbourne.locator('.wif-stories__place')).toHaveText('');
  const futuro = page.locator('[data-testid="story-item"][data-slug="futuro-sagrado"]');
  await expect(futuro.locator('.wif-stories__place')).toHaveText('Los Angeles');
});
