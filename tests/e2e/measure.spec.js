import { test, expect } from '@playwright/test';
import { appendFileSync, mkdirSync } from 'node:fs';

// Not part of the normal run: MEASURE=1 npx playwright test measure
// Compares the two ways of shipping pitches on what a visitor actually pays:
// bytes fetched, time until the map settles, and memory, with the CPU slowed
// 4x as a stand-in for a mid-range phone.
test.skip(!process.env.MEASURE, 'set MEASURE=1 to run');

const VIEWS = [
  { name: 'world', hash: '#1.6/20/0' },
  { name: 'city', hash: '#11.5/34.05/-118.26' },
];

// One line per measurement, written as it lands: a failed test restarts the
// worker, which would wipe an in-memory list.
const record = (row) => {
  mkdirSync('shots', { recursive: true });
  appendFileSync('shots/measure.jsonl', JSON.stringify(row) + '\n');
};

for (const kind of ['coords', 'tiles']) {
  for (const view of VIEWS) {
    test(`${kind} — ${view.name}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

      let bytes = 0;
      let requests = 0;
      page.on('response', async (res) => {
        if (!/pitches\.(json|pmtiles)/.test(res.url())) return;
        try {
          bytes += (await res.body()).length;
          requests += 1;
        } catch {
          /* aborted range request */
        }
      });

      const t0 = Date.now();
      await page.goto(`/?style=1&data=${kind}${view.hash}`);
      await page.waitForFunction(() => window.__mapIdle === true, null, { timeout: 120_000 });
      const ms = Date.now() - t0;

      const heap = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0);
      const count = await page.evaluate(() => window.__pitchCount);
      const drawn = await page.evaluate(
        () => window.__map.queryRenderedFeatures({ layers: ['pitches'] }).length
      );
      await page.screenshot({ path: `shots/measure-${kind}-${view.name}.png`, scale: 'css' });

      record({ kind, view: view.name, count, drawn, bytes, requests, ms, heapMB: +(heap / 1e6).toFixed(1) });
      expect(count).toBeGreaterThan(0);
      expect(drawn).toBeGreaterThan(0);
    });
  }
}
