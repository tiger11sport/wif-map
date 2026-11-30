import { test, expect, devices } from './fixtures.js';

// The first thing a visitor sees: a globe that turns, then eases down toward
// where they are. Every test here loads with no hash on purpose. Anywhere else
// a hash means "open exactly here", and nothing moves.

const center = (page) => page.evaluate(() => window.__map.getCenter().toArray());
const opening = (page) => page.evaluate(() => window.__opening);

test.describe('on a desktop', () => {
  test.use({ timezoneId: 'Europe/Madrid' });

  test("with no hash the globe turns, then eases to the visitor's region", async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => opening(page)).toBe('spinning');
    const first = await center(page);
    await page.waitForTimeout(1500);
    const later = await center(page);
    // It turns west to east, which is the centre's longitude falling.
    expect(first[0] - later[0]).toBeGreaterThan(1);

    await expect.poll(() => opening(page), { timeout: 15_000 }).toBe('done');
    const [lng] = await center(page);
    expect(lng).toBeGreaterThan(-15);
    expect(lng).toBeLessThan(35);
    expect(await page.evaluate(() => window.__map.getZoom())).toBeGreaterThanOrEqual(3);
  });

  test('a drag stops the spin for good', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => opening(page)).toBe('spinning');
    await page.waitForTimeout(1000);
    await page.mouse.move(800, 400);
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(() => opening(page)).toBe('stopped');
    const held = await center(page);
    await page.waitForTimeout(3000);
    const after = await center(page);
    expect(Math.abs(after[0] - held[0])).toBeLessThan(0.01);
    expect(await opening(page)).toBe('stopped');
  });

  test('a flight started while the globe turns is flown, and the turning gives way', async ({ page }) => {
    // The turning moves the camera with setCenter, which cancels any flight in
    // progress: a story picked from the list used to open its card and then be
    // dragged back to the visitor's region. Every pick, search result and
    // "Near me" is a flyTo, so the flight is started directly: waiting for the
    // story data first can outlast the five seconds of turning on a slow load.
    await page.goto('/');
    await expect.poll(() => opening(page)).toBe('spinning');
    await page.evaluate(() => {
      window.__map.flyTo({ center: [8.541, 47.374], zoom: 12 });
    });
    await expect.poll(() => opening(page)).toBe('stopped');
    // The flight lands at the story: wait for it to stop moving, not for the
    // centre alone, which gets there before the zoom does.
    await page.waitForFunction(() => !window.__map.isMoving() && window.__map.getZoom() > 11.5, null, { timeout: 20_000 });
    expect((await center(page))[0]).toBeCloseTo(8.541, 1);
    expect(await page.evaluate(() => window.__map.getZoom())).toBeCloseTo(12, 0);
    // And it stays: nothing else is moving the map afterwards.
    await page.waitForTimeout(1500);
    expect((await center(page))[0]).toBeCloseTo(8.541, 1);
  });

  test('a scroll stops the ease toward the region too', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => opening(page), { timeout: 10_000 }).toBe('easing');
    await page.mouse.move(800, 400);
    await page.mouse.wheel(0, 120);
    await expect.poll(() => opening(page)).toBe('stopped');
  });

  test('a hash opens still at that view', async ({ page }) => {
    await page.goto('/#6/51.5/-0.12');
    await page.waitForFunction(() => window.__mapIdle === true);
    expect(await opening(page)).toBe('off');
    expect(await page.evaluate(() => window.__map.getZoom())).toBeCloseTo(6, 1);
  });

  test('a story link opens still, with no spin and no ease', async ({ page }) => {
    await page.goto('/?story=futuro-sagrado');
    await page.waitForFunction(() => window.__storiesReady === true);
    expect(await opening(page)).toBe('off');
  });
});

test.describe('with reduced motion', () => {
  test.use({ timezoneId: 'Europe/Madrid' });

  test('the globe opens still and stays still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    expect(await opening(page)).toBe('off');
    const first = await center(page);
    await page.waitForTimeout(3000);
    expect(await center(page)).toEqual(first);
  });
});

test.describe('on a phone', () => {
  // A browser type cannot be switched inside a describe, so drop it from the device.
  const { defaultBrowserType, ...pixel } = devices['Pixel 5'];
  test.use({ ...pixel, timezoneId: 'America/Los_Angeles' });

  test('the globe holds still, then eases to the visitor once', async ({ page }) => {
    // The hold lasts 1.2s, which a loaded machine can outrun between loading the
    // page and looking, so the states are recorded as they happen.
    await page.addInitScript(() => {
      window.__seen = [];
      let state;
      Object.defineProperty(window, '__opening', {
        configurable: true,
        get: () => state,
        set: (v) => {
          state = v;
          window.__seen.push([v, window.__map?.getCenter().toArray()]);
        },
      });
    });
    await page.goto('/');
    await expect.poll(() => opening(page), { timeout: 15_000 }).toBe('done');
    const seen = await page.evaluate(() => window.__seen);
    expect(seen.map(([v]) => v)).toEqual(['holding', 'easing', 'done']);
    // Held still: it was where it started when the ease began.
    expect(seen[1][1]).toEqual(seen[0][1]);
    const [lng] = await center(page);
    expect(lng).toBeGreaterThan(-125);
    expect(lng).toBeLessThan(-105);
  });
});

test.describe('a visitor in a zone with no region', () => {
  test.use({ timezoneId: 'UTC' });

  test('the globe turns until they touch it', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => opening(page)).toBe('spinning');
    await page.waitForTimeout(9000);
    expect(await opening(page)).toBe('spinning');
  });
});
