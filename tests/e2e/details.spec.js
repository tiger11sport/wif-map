import { test, expect } from './fixtures.js';

// Click a pitch at street zoom and its card opens with whatever the combined
// sources hold. The fixture's McAlister Field (way 221553707) is tagged
// surface=grass in OpenStreetMap, and carries a made-up France Data ES record
// that says synthetic (map/site/tests/fixtures/extra-sources/README.md).

const ID = 'w221553707';
const AT = [-118.28275, 34.02673];
const VIEW = `#16/${AT[1]}/${AT[0]}`;

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
const card = (page) => page.locator('[data-testid="card"]');
const title = (page) => page.locator('[data-testid="card-title"]');
const row = (page, label) => page.locator(`[data-testid="pitch-row"][data-label="${label}"]`);

/** Click the middle of a pitch. The map's middle is the middle of the space the panel leaves. */
async function clickPitch(page, [lon, lat] = AT) {
  const [x, y] = await page.evaluate(([a, b]) => {
    const p = window.__map.project([a, b]);
    return [p.x, p.y];
  }, [lon, lat]);
  await page.mouse.click(x, y);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
});

test('clicking a pitch at street zoom opens its card with OpenStreetMap details and link-outs', async ({ page }) => {
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page);
  await expect(title(page)).toHaveText('McAlister Field');
  await expect(row(page, 'Name')).toContainText('OpenStreetMap');

  const links = {
    google: page.locator('[data-testid="pitch-link-google"]'),
    apple: page.locator('[data-testid="pitch-link-apple"]'),
    yelp: page.locator('[data-testid="pitch-link-yelp"]'),
    osm: page.locator('[data-testid="pitch-link-osm"]'),
  };
  await expect(links.google).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=34.02673%2C-118.28275');
  await expect(links.apple).toHaveAttribute('href', 'https://maps.apple.com/?ll=34.02673,-118.28275&q=McAlister%20Field');
  await expect(links.yelp).toHaveAttribute('href', 'https://www.yelp.com/search?find_desc=McAlister%20Field&find_loc=34.02673,-118.28275');
  await expect(links.osm).toHaveAttribute('href', 'https://www.openstreetmap.org/way/221553707');
  for (const l of Object.values(links)) {
    await expect(l).toHaveAttribute('target', '_blank');
    await expect(l).toHaveAttribute('rel', /noopener/);
  }
});

test('two sources that disagree are both shown, each credited', async ({ page }) => {
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page);
  const surface = row(page, 'Surface');
  await expect(surface).toContainText('grass');
  await expect(surface).toContainText('OpenStreetMap');
  await expect(surface).toContainText('synthetic');
  await expect(surface).toContainText('France Data ES');
  await expect(row(page, 'Size')).toContainText('100 × 64 m');
  await expect(row(page, 'Floodlights')).toContainText('Yes');
  const credits = page.locator('[data-testid="pitch-credits"]');
  await expect(credits).toContainText('Pitch data © OpenStreetMap contributors (ODbL)');
  await expect(credits).toContainText('France Data ES (Licence Ouverte 2.0)');
});

test('a pitch with no detail record still opens with its links, and says so', async ({ page }) => {
  await page.route('**/data/fixture/details/*.json', (route) => route.fulfill({ status: 404 }));
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page);
  await expect(title(page)).toHaveText('Football pitch');
  await expect(page.locator('[data-testid="pitch-empty"]')).toHaveText('No more details yet.');
  for (const name of ['google', 'apple', 'yelp', 'osm']) {
    await expect(page.locator(`[data-testid="pitch-link-${name}"]`)).toBeVisible();
  }
  await expect(page.locator('[data-testid="pitch-credits"]')).toContainText('OpenStreetMap');
});

test('a shard that cannot be reached still opens the card', async ({ page }) => {
  await page.route('**/data/fixture/details/*.json', (route) => route.abort());
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page);
  await expect(title(page)).toHaveText('Football pitch');
  await expect(page.locator('[data-testid="pitch-link-google"]')).toBeVisible();
});

test('opening a pitch writes ?pitch, and closing it takes it away', async ({ page }) => {
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page);
  await expect(title(page)).toHaveText('McAlister Field');
  expect(new URL(page.url()).searchParams.get('pitch')).toBe(ID);
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
  expect(new URL(page.url()).searchParams.has('pitch')).toBe(false);
});

test('?pitch= reopens the card, and lands at the pitch when no hash says otherwise', async ({ page }) => {
  await page.goto(`/?pitch=${ID}`);
  await expect(title(page)).toHaveText('McAlister Field');
  await page.waitForFunction(() => window.__map.getZoom() > 15.5);
  const [lng, lat] = await page.evaluate(() => window.__map.getCenter().toArray());
  expect(lng).toBeCloseTo(AT[0], 2);
  expect(lat).toBeCloseTo(AT[1], 2);
});

test('?pitch= that names a pitch with no record is dropped, and no card opens', async ({ page }) => {
  await page.goto('/?pitch=w1#12/34/-118');
  await ready(page);
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).searchParams.has('pitch')).toBe(false);
});

test('?pitch= that is not a pitch id at all is dropped too', async ({ page }) => {
  await page.goto('/?pitch=%3Cscript%3E#12/34/-118');
  await ready(page);
  await expect(card(page)).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).searchParams.has('pitch')).toBe(false);
});

test('nothing is fetched from Google, only linked to', async ({ page }) => {
  const hosts = new Set();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page);
  await expect(title(page)).toHaveText('McAlister Field');
  expect([...hosts].filter((h) => /(^|\.)(google|googleapis|gstatic|googleusercontent|yelp)\.com$/.test(h))).toEqual([]);
});

test('a story pin on top of a pitch opens the story, not the pitch', async ({ page }) => {
  await page.route('**/data/stories.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { slug: 'on-the-pitch', title: 'On the pitch', url: 'https://www.whereisfootball.com/x', location: 'Los Angeles', country: 'United States of America', lon: AT[0], lat: AT[1], precision: 'precise', credit: 'x', image: null, thumb: null },
      ]),
    })
  );
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page);
  await expect(title(page)).toHaveText('On the pitch');
  await expect(page.locator('[data-testid="pitch-row"]')).toHaveCount(0);
});

test('a click on bare ground at street zoom opens nothing', async ({ page }) => {
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page, [AT[0] + 0.004, AT[1] + 0.004]);
  await page.waitForTimeout(400);
  await expect(card(page)).toHaveCount(0);
});

test('the card offers a way to suggest a correction', async ({ page }) => {
  await page.goto(`/${VIEW}`);
  await ready(page);
  await clickPitch(page);
  const heard = page.evaluate(
    () => new Promise((resolve) => document.addEventListener('wif:suggest', (e) => resolve(e.detail), { once: true }))
  );
  await page.getByRole('button', { name: 'Suggest a correction or photo' }).click();
  expect(await heard).toMatchObject({ id: ID, lonLat: AT });
});
