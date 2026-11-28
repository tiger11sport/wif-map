import { test, expect } from '@playwright/test';

// Screenshot generators, not tests: they rewrite the design record in shots/.
// Run with SHOTS=1.
test.skip(!process.env.SHOTS, 'set SHOTS=1 to regenerate screenshots');

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);

test('endorsement card — desktop', async ({ page }) => {
  // Fixture copy: the real lines are WIF's to write.
  await page.route('**/data/endorsements.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ name: 'Fixture Pitch', note: 'A line of WIF copy about why this pitch.', lon: -118.27, lat: 34.07, source: 'stored' }]),
    })
  );
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto('/#13/34.07/-118.27');
  await page.waitForFunction(() => window.__endorsedReady === true);
  await page.evaluate(() => window.__openEndorsement(0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'shots/card-endorsement.png', scale: 'css' });
  await expect(page.locator('[data-testid="card"]')).toBeVisible();
});

for (const vp of [{ name: 'desktop', width: 1200, height: 800 }, { name: 'phone', width: 390, height: 844 }]) {
  test(`card — ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/#10.4/34.06/-118.27');
    await ready(page);
    await page.screenshot({ path: `shots/pins-${vp.name}.png`, scale: 'css' });

    await page.evaluate(() => window.__openStory('futuro-sagrado'));
    await expect(page.locator('[data-testid="card"]')).toBeVisible();
    await page.waitForTimeout(900); // image fade
    await page.screenshot({ path: `shots/card-${vp.name}.png`, scale: 'css' });
  });
}
