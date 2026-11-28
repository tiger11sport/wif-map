import { test, expect } from '@playwright/test';

// Screenshot generators, not tests: they rewrite the design record in shots/.
// Run with SHOTS=1.
test.skip(!process.env.SHOTS, 'set SHOTS=1 to regenerate screenshots');

const VIEWS = [
  { name: 'region', hash: '#7.6/34.05/-118.30' },
  { name: 'city', hash: '#11.5/34.05/-118.26' },
  { name: 'street', hash: '#15.5/34.4339/-118.5218' },
];

for (const view of VIEWS) {
  test(`lens — ${view.name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.goto(`/?style=1${view.hash}`);
    await page.waitForFunction(() => window.__mapIdle === true);

    // Clean map first.
    await page.screenshot({ path: `shots/base-${view.name}.png`, scale: 'css' });

    // Then with the lens open under the cursor.
    await page.mouse.move(600, 400);
    await page.mouse.move(606, 404);
    await page.waitForTimeout(260);
    await page.screenshot({ path: `shots/lens-${view.name}.png`, scale: 'css' });

    expect(await page.evaluate(() => window.__pitchCount)).toBeGreaterThan(0);
  });
}
