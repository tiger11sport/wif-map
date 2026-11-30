import { test, expect } from './fixtures.js';

// The readout names the region at the center of the map and counts its pitches:
// "Europe 312,000" becomes "England 20,000" as you zoom in. The real counts come
// from regions.json; in the fixture every level holds the same Los Angeles
// pitches, so these tests route in numbers that differ.

const NAMES = {
  world: { name: 'The world', n: 9000 },
  'c:North America': { name: 'North America', n: 5000 },
  'a0:USA': { name: 'United States of America', n: 3000 },
  'a1:US-CA': { name: 'California', n: 1765 },
};

const serve = (names) => (page) =>
  page.route('**/data/fixture/regions.json', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(names) })
  );

const name = (page) => page.locator('.wif-readout__name .is-shown');
const count = (page) => page.locator('.wif-readout__count');

const go = async (page, hash) => {
  await page.goto(`/${hash}`);
  await page.waitForFunction(() => window.__mapIdle === true);
};

const jump = (page, center, zoom) =>
  page.evaluate(
    ([c, z]) => {
      window.__map.jumpTo({ center: c, zoom: z });
    },
    [center, zoom]
  );

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await serve(NAMES)(page);
});

test('zooming in renames the readout from continent to country to region', async ({ page }) => {
  await go(page, '#2/39/-98');
  await expect(name(page)).toHaveText('North America');
  await expect(count(page)).toHaveText('5,000 pitches');

  await jump(page, [-98, 39], 4);
  await expect(name(page)).toHaveText('United States of America');
  await expect(count(page)).toHaveText('3,000 pitches');

  await jump(page, [-119.5, 36.5], 6);
  await expect(name(page)).toHaveText('California');
  await expect(count(page)).toHaveText('1,765 pitches');
});

test('over open water it shows the world total', async ({ page }) => {
  await go(page, '#2/30/-40');
  await expect(name(page)).toHaveText('The world');
  await expect(count(page)).toHaveText('9,000 pitches');
});

test('a place with no pitches reads as the next level up', async ({ page }) => {
  const { 'a1:US-CA': _california, ...without } = NAMES;
  await page.unroute('**/data/fixture/regions.json');
  await serve(without)(page);
  await go(page, '#6/36.5/-119.5');
  await expect(name(page)).toHaveText('United States of America');
  await expect(count(page)).toHaveText('3,000 pitches');
});

test('the number counts to its new value rather than jumping', async ({ page }) => {
  await go(page, '#2/30/-40');
  await expect(count(page)).toHaveText('9,000 pitches');
  await jump(page, [-98, 39], 4);
  // Sample the number as it settles from 9,000 down to 3,000.
  const seen = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const out = [];
        const read = () => Number(document.querySelector('.wif-readout__count').textContent.replace(/[^\d]/g, ''));
        const t = setInterval(() => out.push(read()), 40);
        setTimeout(() => {
          clearInterval(t);
          resolve(out);
        }, 1400);
      })
  );
  expect(seen.some((n) => n < 9000 && n > 3000)).toBe(true);
  expect(seen.at(-1)).toBe(3000);
  // And it only ever moves toward where it is going.
  const down = seen.filter((n) => n !== 9000);
  expect([...down].sort((a, b) => b - a)).toEqual(down);
});

test('with reduced motion the number is set at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await go(page, '#2/30/-40');
  await expect(count(page)).toHaveText('9,000 pitches');
  await jump(page, [-98, 39], 4);
  await expect(count(page)).toHaveText('3,000 pitches', { timeout: 400 });
});

test('the name is a crossfade between two stacked lines, not a swap', async ({ page }) => {
  await go(page, '#2/39/-98');
  await expect(name(page)).toHaveText('North America');
  await jump(page, [-98, 39], 4);
  await expect(name(page)).toHaveText('United States of America');
  const lines = await page.locator('.wif-readout__name span').allTextContents();
  expect(lines).toHaveLength(2);
  expect(lines).toContain('North America');
});

test('a screen reader hears the region once the map stops, not while it moves', async ({ page }) => {
  await go(page, '#2/39/-98');
  const status = page.locator('#readout [role="status"]');
  await expect(status).toHaveText('North America, 5,000 pitches');
  await jump(page, [-98, 39], 4);
  await expect(status).toHaveText('United States of America, 3,000 pitches');
  // The visible readout is hidden from screen readers so it is not read twice.
  expect(await page.locator('.wif-readout').getAttribute('aria-hidden')).toBe('true');
});

test('a screen reader is told nothing while the map is still moving', async ({ page }) => {
  await go(page, '#2/39/-98');
  const status = page.locator('#readout [role="status"]');
  await expect(status).toHaveText('North America, 5,000 pitches');
  await page.evaluate(() => {
    window.__map.flyTo({ center: [-98, 39], zoom: 4.6, duration: 2500 });
  });
  // The visible name moves on once the middle of the map is in the United States...
  await expect(name(page)).toHaveText('United States of America');
  // ...but while it is still in flight the announcement has not changed.
  expect(await page.evaluate(() => window.__map.isMoving())).toBe(true);
  await expect(status).toHaveText('North America, 5,000 pitches');
  await expect(status).toHaveText('United States of America, 3,000 pitches', { timeout: 8000 });
});

test('the readout reads the middle of the space the panel leaves, not of the window', async ({ page }) => {
  // The map is padded 340px on the left, so its middle sits 170px right of the
  // window's: about 7.5 degrees of longitude at z4. Centered on -115, 36, the
  // map's middle is in Nevada and the window's is out in the Pacific.
  await go(page, '#4/36/-115');
  await expect(name(page)).toHaveText('United States of America');
});
