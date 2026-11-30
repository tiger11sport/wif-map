import { test, expect } from './fixtures.js';

// What is open over the map goes away when you tap off it, and comes and goes
// the way it was pushed: the drawer slides, the card slides up and back down.
// On a phone the credit folds into an (i), and the card's close button is never
// under the map controls.

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);
const card = (page) => page.locator('[data-testid="card"]');
const handle = (page) => page.locator('#panel-handle');
const panelHeight = async (page) => (await page.locator('#panel').boundingBox()).height;

/** A point on the map clear of the controls, the brand and the panel. */
const EMPTY_MAP = [200, 215];

test.describe('on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#5/34/-118');
    await ready(page);
  });

  test("a card's close button is the top thing at its own spot, not under the map controls", async ({ page }) => {
    await page.evaluate(() => window.__pickStory('futuro-sagrado'));
    await expect(card(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__map.isMoving())).toBe(false);
    const hit = await page.evaluate(() => {
      const r = document.querySelector('.wif-card__close').getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { onTop: !!top?.closest('.wif-card__close'), y: r.top, w: r.width };
    });
    expect(hit.onTop).toBe(true);
    // And big enough to hit with a thumb.
    expect(hit.w).toBeGreaterThanOrEqual(32);
  });

  test('a card taller than the room scrolls inside its sheet, and its close button stays put', async ({ page }) => {
    await page.evaluate(() => window.__pickStory('futuro-sagrado'));
    await expect(card(page)).toBeVisible();
    // Make the card far taller than the screen.
    await page.evaluate(() => {
      const body = document.querySelector('.wif-card__body');
      for (let i = 0; i < 40; i++) body.append(Object.assign(document.createElement('p'), { textContent: 'More about the story. '.repeat(8) }));
    });
    const sheet = await page.locator('.wif-card').boundingBox();
    const controls = await page.locator('.wif-controls').boundingBox();
    expect(sheet.y).toBeGreaterThanOrEqual(controls.y + controls.height - 1);
    const before = await page.locator('.wif-card__close').boundingBox();
    await page.locator('.wif-card').evaluate((el) => el.scrollTo(0, 400));
    const after = await page.locator('.wif-card__close').boundingBox();
    expect(after.y).toBe(before.y);
  });

  test('a tap on empty map closes the card', async ({ page }) => {
    await page.evaluate(() => window.__pickStory('futuro-sagrado'));
    await expect(card(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__map.isMoving())).toBe(false);
    await page.mouse.click(...EMPTY_MAP);
    await expect(card(page)).toBeHidden();
    expect(await page.evaluate(() => new URL(location.href).searchParams.get('story'))).toBeNull();
  });

  test('the card slides away rather than vanishing, and slides back up for the next', async ({ page }) => {
    await page.evaluate(() => window.__pickStory('futuro-sagrado'));
    await expect(card(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__map.isMoving())).toBe(false);
    await page.locator('.wif-card__close').click();
    // Still there, leaving; the page's state has already moved on.
    await expect(page.locator('#card.is-leaving')).toHaveCount(1);
    expect(await page.evaluate(() => new URL(location.href).searchParams.get('story'))).toBeNull();
    await expect(card(page)).toBeHidden();
    await expect(page.locator('#card.is-leaving')).toHaveCount(0);

    // Picking another one mid-leave replaces it at once and stays.
    await page.evaluate(() => window.__openStory('futuro-sagrado'));
    await page.locator('.wif-card__close').click();
    await page.evaluate(() => window.__openStory('los-angeles'));
    await page.waitForTimeout(500);
    await expect(card(page)).toBeVisible();
    await expect(page.locator('[data-testid="card-title"]')).toHaveText(/Los Angeles/);
  });

  test('the drawer closes on a tap of the map, on Escape, and on a swipe down; it opens on a swipe up', async ({ page }) => {
    await handle(page).click();
    await expect.poll(() => panelHeight(page)).toBeGreaterThan(500);
    await page.mouse.click(...EMPTY_MAP);
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => panelHeight(page)).toBe(84);

    await handle(page).click();
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'false');

    const box = await handle(page).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 80, { steps: 6 });
    await page.mouse.up();
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => panelHeight(page)).toBeGreaterThan(500);

    await page.mouse.move(x, y - 400);
    await page.mouse.down();
    await page.mouse.move(x, y - 400 + 90, { steps: 6 });
    await page.mouse.up();
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'false');
  });

  for (const [w, h] of [[390, 600], [360, 560]]) {
    test(`the open drawer stops below the map controls on a short ${w}x${h} screen`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await handle(page).click();
      await expect(handle(page)).toHaveAttribute('aria-expanded', 'true');
      await expect.poll(() => panelHeight(page)).toBeGreaterThan(300);
      await page.waitForTimeout(400);
      const [panel, controls, brand] = await Promise.all(
        ['#panel', '.wif-controls', '.wif-brand'].map((sel) => page.locator(sel).boundingBox())
      );
      expect(panel.y).toBeGreaterThanOrEqual(controls.y + controls.height - 1);
      // The brand is on the map too, above the drawer, not under it.
      expect(panel.y).toBeGreaterThanOrEqual(brand.y + brand.height - 1);
      // The readout sits under the nav and gives way to the drawer instead of showing through it.
      await expect(page.locator('#readout')).toHaveCSS('opacity', '0');
    });
  }

  test('the search box in the peek sits wholly on screen, with room under it', async ({ page }) => {
    const [input, viewport] = [await page.locator('#search input').boundingBox(), page.viewportSize()];
    expect(input.y + input.height).toBeLessThanOrEqual(viewport.height - 8);
    expect(input.height).toBeGreaterThanOrEqual(40);
  });

  test('opening the Add form slides an open card away instead of stacking on it', async ({ page }) => {
    await page.evaluate(() => window.__pickStory('futuro-sagrado'));
    await expect(card(page)).toBeVisible();
    await page.locator('#add').click();
    await expect(card(page)).toBeHidden();
    await expect(page.locator('#submit')).toBeVisible();
  });

  test('the credit folds into an (i) that opens it', async ({ page }) => {
    const attrib = page.locator('.maplibregl-ctrl-attrib');
    await expect(attrib).toHaveClass(/maplibregl-compact/);
    await expect(attrib.getByText('OpenStreetMap contributors')).toBeHidden();
    const small = await attrib.boundingBox();
    expect(small.width).toBeLessThan(60);

    await page.locator('.maplibregl-ctrl-attrib-button').click();
    await expect(attrib.getByText('OpenStreetMap contributors')).toBeVisible();
    // It opens upward-left over the map, clear of the drawer's peek.
    const open = await attrib.boundingBox();
    const peek = await page.locator('#panel').boundingBox();
    expect(open.y + open.height).toBeLessThanOrEqual(peek.y + 1);
  });
});

test('on a desktop the credit is the full line, with nothing to open', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#5/34/-118');
  await ready(page);
  await expect(page.locator('.maplibregl-ctrl-attrib')).not.toHaveClass(/maplibregl-compact/);
  await expect(page.locator('.maplibregl-ctrl-attrib').getByText('OpenStreetMap contributors')).toBeVisible();
});

test('on a desktop a tap on empty map closes the side card', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#5/34/-118');
  await ready(page);
  await page.evaluate(() => window.__pickStory('futuro-sagrado'));
  await expect(card(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__map.isMoving())).toBe(false);
  await page.mouse.click(700, 300);
  await expect(card(page)).toBeHidden();
});
