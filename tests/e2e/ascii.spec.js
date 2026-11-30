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
  await page.goto('/#11.5/34.05/-118.26');
  await page.waitForFunction(() => window.__mapIdle === true);
});

test('the map is legible before the lens is ever used', async ({ page }) => {
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap');
  const dots = await page.evaluate(
    () => window.__map.queryRenderedFeatures({ layers: ['pitches-dots'] }).length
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

test('the lens transcribes the glow and dots of a dense area, and finds nothing over open ocean', async ({ page }) => {
  // Country zoom, where the pitches are a glow with thinned dots in it. The
  // fixture holds only Los Angeles, so the Pacific to its west is empty.
  await page.goto('/#5.5/34/-118');
  await page.waitForFunction(() => window.__mapIdle === true);
  const [x, y] = await page.evaluate(() => {
    const p = window.__map.project([-118.2, 34.0]);
    return [p.x, p.y];
  });
  const at = async (cx, cy) => {
    await page.mouse.move(cx, cy);
    await page.mouse.move(cx + 3, cy + 2);
  };
  const box = (cx, cy) => ({ x: cx - 60, y: cy - 60, w: 120, h: 120 });
  // The lens fades in over a moment: wait for it rather than guess how long.
  await at(x, y);
  await expect.poll(() => glyphPixels(page, box(x, y)), { timeout: 5000 }).toBeGreaterThan(100);
  await page.evaluate(() => window.__lens.leave());
  await expect.poll(() => glyphPixels(page, { x: 0, y: 0, w: 1200, h: 800 }), { timeout: 5000 }).toBe(0);
  // Well out over the Pacific, past the coast and the islands: nothing to transcribe.
  // The lens has just shown it can draw here, so a blank is the ocean's, not a slow start.
  await at(x - 390, y);
  await page.waitForTimeout(700);
  expect(await glyphPixels(page, box(x - 390, y))).toBe(0);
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

// The lens used to force a full map redraw on every frame it drew. These guard
// the replacement: it copies the map's own frames as they render, and reads the
// copy. Each failure it must catch is a different wrong output:
//   - a forced redraw (the counter),
//   - an empty copy, which draws nothing (the glyph threshold),
//   - a copy of an old view, which draws the wrong place (the jump test),
//   - a copy at the old window size (the resize test),
//   - a repaint requested every frame while waiting (the repaint bound).

async function countCalls(page, names) {
  await page.evaluate((ns) => {
    window.__calls = {};
    for (const n of ns) {
      window.__calls[n] = 0;
      const orig = window.__map[n].bind(window.__map);
      window.__map[n] = (...a) => {
        window.__calls[n]++;
        return orig(...a);
      };
    }
  }, names);
}

const callsOf = (page) => page.evaluate(() => window.__calls);

test('the lens draws pitch glyphs over LA without forcing a redraw', async ({ page }) => {
  await countCalls(page, ['redraw', 'triggerRepaint']);
  await page.mouse.move(600, 400);
  await page.mouse.move(604, 402);
  // Keep the cursor moving for a second on a map that is otherwise idle.
  for (let i = 0; i < 10; i++) {
    await page.mouse.move(600 + i * 3, 400 + i * 2);
    await page.waitForTimeout(100);
  }
  await expect.poll(() => glyphPixels(page, { x: 520, y: 320, w: 200, h: 200 }), { timeout: 5000 }).toBeGreaterThan(400);

  const c = await callsOf(page);
  expect(c.redraw).toBe(0);
  // One repaint to fill an empty copy is the design; one per frame (about 60 in
  // this second) would be a loop.
  expect(c.triggerRepaint).toBeLessThan(5);
});

test('the lens keeps up after the map pans', async ({ page }) => {
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(400, 400, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  await page.mouse.move(700, 450);
  await page.mouse.move(704, 452);
  await expect.poll(() => glyphPixels(page, { x: 620, y: 370, w: 160, h: 160 }), { timeout: 5000 }).toBeGreaterThan(400);
});

test('the lens reads the view the map is in now, not the one it last copied', async ({ page }) => {
  // Start over open ocean west of LA: the lens shows nothing there.
  await page.goto('/#11.5/33.0/-125');
  await page.waitForFunction(() => window.__mapIdle === true);
  await page.mouse.move(600, 400);
  await page.mouse.move(604, 402);
  await page.waitForTimeout(300);
  expect(await glyphPixels(page, { x: 520, y: 320, w: 160, h: 160 })).toBeLessThan(40);

  // Let the lens finish fading and go quiet for longer than it keeps copying,
  // then move the map to LA without the cursor being involved.
  await page.evaluate(() => window.__lens.leave());
  await page.waitForFunction(
    () => window.__lens.strength === 0 && performance.now() - window.__lens.lastMove > 1200
  );
  await page.evaluate(() => {
    window.__lastRender = performance.now();
    window.__map.on('render', () => (window.__lastRender = performance.now()));
    window.__map.jumpTo({ center: [-118.26, 34.05], zoom: 11.5 });
  });
  await page.waitForFunction(() => window.__map.loaded() && window.__map.isSourceLoaded('pitches'));
  // The map keeps rendering for a moment after a jump (tiles fading in). A
  // render after the cursor moves would refresh the lens's copy by itself and
  // hide a stale one, so move the cursor only once the map has gone quiet.
  await page.waitForFunction(() => performance.now() - window.__lastRender > 800);

  await page.mouse.move(610, 410);
  await page.mouse.move(614, 412);
  await expect.poll(() => glyphPixels(page, { x: 530, y: 330, w: 160, h: 160 }), { timeout: 5000 }).toBeGreaterThan(400);
});

test('the lens still draws after the window is resized', async ({ page }) => {
  await page.mouse.move(600, 400);
  await page.mouse.move(604, 402);
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 900, height: 640 });
  await page.waitForTimeout(500);
  await page.mouse.move(450, 320);
  await page.mouse.move(454, 322);
  await expect.poll(() => glyphPixels(page, { x: 370, y: 240, w: 160, h: 160 }), { timeout: 5000 }).toBeGreaterThan(400);
});
