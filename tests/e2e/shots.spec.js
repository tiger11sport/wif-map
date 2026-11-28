import { test, expect } from '@playwright/test';

// Screenshot generators, not tests: they rewrite the design record in shots/.
// Run with SHOTS=1.
test.skip(!process.env.SHOTS, 'set SHOTS=1 to regenerate screenshots');

// Three zooms that decide a direction: the texture of the whole basin, a city
// you could scan, and close enough to pick a pitch to go to.
const VIEWS = [
  { name: 'region', hash: '#7.6/34.05/-118.30' },
  { name: 'city', hash: '#11.5/34.05/-118.26' },
  { name: 'street', hash: '#15.5/34.4339/-118.5218' },
];

const DIRECTIONS = ['1', '2', '3'];

for (const dir of DIRECTIONS) {
  for (const view of VIEWS) {
    test(`direction ${dir} — ${view.name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1200, height: 800 });
      await page.goto(`/?style=${dir}${view.hash}`);
      await page.waitForFunction(() => window.__mapIdle === true);
      await page.waitForTimeout(600); // let label collision settle
      await page.screenshot({
        path: `shots/dir${dir}-${view.name}.png`,
        scale: 'css',
      });
      const n = await page.evaluate(
        () => window.__map.queryRenderedFeatures({ layers: ['pitches'] }).length
      );
      expect(n).toBeGreaterThan(0);
    });
  }
}
