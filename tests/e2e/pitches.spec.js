import { test, expect } from './fixtures.js';

// How the pitches look at each scale: light at world zoom, dots across the
// country, real outlines up close. Fixture pitches used here (Los Angeles):
//   w221553707  McAlister Field, a polygon pitch
//   n3956252093 a pitch mapped as a single node, so it has no outline
const MCALISTER = [-118.28275, 34.02673];
const NODE_PITCH = [-118.59526, 34.17881];

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true);

// Note for every page.evaluate below: MapLibre's setters return the map itself, and
// Playwright would try to serialize it back to the test and hang, so they sit in braces.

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

/** Warm pixels in a box of the map canvas: brighter in red than blue, which
 *  nothing but the pitches' amber is on this map. */
async function warmPixels(page, box) {
  return page.evaluate((b) => {
    const map = window.__map;
    map.redraw();
    const src = map.getCanvas();
    const k = src.width / src.clientWidth;
    const c = document.createElement('canvas');
    c.width = b.w;
    c.height = b.h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, b.x * k, b.y * k, b.w * k, b.h * k, 0, 0, b.w, b.h);
    const d = ctx.getImageData(0, 0, b.w, b.h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 60 && d[i] > d[i + 2] * 1.6) n++;
    return n;
  }, box);
}

const layers = (page, ids, extra = {}) =>
  page.evaluate(([l, e]) => window.__map.queryRenderedFeatures({ layers: l, ...e }), [ids, extra]);

test('glow adds light in dense areas at world zoom', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/#2/34/-118');
  await ready(page);
  const [x, y] = await page.evaluate(() => {
    const p = window.__map.project([-118.2, 34.0]);
    return [p.x, p.y];
  });
  const box = { x: x - 60, y: y - 60, w: 120, h: 120 };
  const withGlow = await warmPixels(page, box);

  await page.evaluate(() => {
    window.__map.setLayoutProperty('pitches-glow', 'visibility', 'none');
  });
  const without = await warmPixels(page, box);
  expect(without).toBeGreaterThanOrEqual(0);
  expect(withGlow).toBeGreaterThan(Math.max(without * 1.5, 40));
});

const centre = async (page, lon, lat, half = 14) => {
  const [x, y] = await page.evaluate(([a, b]) => {
    const p = window.__map.project([a, b]);
    return [p.x, p.y];
  }, [lon, lat]);
  return { x: x - half, y: y - half, w: half * 2, h: half * 2 };
};

const lightWith = async (page, layer, box) => {
  const on = await warmPixels(page, box);
  await page.evaluate((l) => {
    window.__map.setLayoutProperty(l, 'visibility', 'none');
  }, layer);
  const off = await warmPixels(page, box);
  await page.evaluate((l) => {
    window.__map.setLayoutProperty(l, 'visibility', 'visible');
  }, layer);
  return { on, off };
};

test('the glow has faded away by the time pitches are single dots', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/#9/34/-118');
  await ready(page);
  const { on, off } = await lightWith(page, 'pitches-glow', { x: 340, y: 0, w: 860, h: 800 });
  expect(off).toBeGreaterThan(0);
  expect(on).toBe(off);
});

test('a pitch with a footprint drops its dot at street zoom, and has it before', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`/#12.5/${MCALISTER[1]}/${MCALISTER[0]}`);
  await ready(page);
  const early = await lightWith(page, 'pitches-dots', await centre(page, ...MCALISTER, 12));
  expect(early.on).toBeGreaterThan(early.off);

  // Braces matter: jumpTo returns the map, which Playwright would try to serialize.
  await page.evaluate(() => {
    window.__map.jumpTo({ zoom: 15.5 });
  });
  await settled(page);
  const close = await lightWith(page, 'pitches-dots', await centre(page, ...MCALISTER, 12));
  expect(close.on).toBe(close.off);
});

test('footprints draw at street zoom, and not yet at z12', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`/#15.5/${MCALISTER[1]}/${MCALISTER[0]}`);
  await ready(page);
  const edges = await layers(page, ['pitches-edge']);
  expect(edges.length).toBeGreaterThan(0);
  expect(edges.every((f) => f.sourceLayer === 'shapes' && (f.properties.f & 8) === 8)).toBe(true);
  const close = await lightWith(page, 'pitches-edge', await centre(page, ...MCALISTER, 80));
  expect(close.on).toBeGreaterThan(close.off);

  // At z12 the outline is not drawn yet, though it can already be clicked.
  await page.evaluate(() => {
    window.__map.jumpTo({ zoom: 12 });
  });
  await settled(page);
  const far = await lightWith(page, 'pitches-edge', await centre(page, ...MCALISTER, 80));
  expect(far.on).toBe(far.off);
});

test('a node pitch keeps its dot at street zoom, since it has no outline', async ({ page }) => {
  await page.goto(`/#16/${NODE_PITCH[1]}/${NODE_PITCH[0]}`);
  await ready(page);
  const [x, y] = await page.evaluate(([lon, lat]) => {
    const p = window.__map.project([lon, lat]);
    return [p.x, p.y];
  }, NODE_PITCH);
  expect(await warmPixels(page, { x: x - 6, y: y - 6, w: 12, h: 12 })).toBeGreaterThan(10);
  const dot = (await layers(page, ['pitches-dots'])).find((f) => (f.properties.f & 8) === 0);
  expect(dot).toBeTruthy();
});

test('a pitch can be clicked from z12 up, and not before', async ({ page }) => {
  await page.goto(`/#12/${MCALISTER[1]}/${MCALISTER[0]}`);
  await ready(page);
  const at = (map) => {
    const p = map.project([-118.28275, 34.02673]);
    return map.queryRenderedFeatures([p.x, p.y], { layers: ['pitches-hit-areas', 'pitches-hit-points'] });
  };
  const near = await page.evaluate(`(${at})(window.__map)`);
  expect(near.length).toBeGreaterThan(0);
  await page.evaluate(() => {
    window.__map.jumpTo({ zoom: 10 });
  });
  await settled(page);
  expect(await page.evaluate(`(${at})(window.__map)`)).toHaveLength(0);
});
