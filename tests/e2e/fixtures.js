// Functional e2e tests import `test` from here, not from @playwright/test.
//
// The real pitch tiles are 41 MB of build output from the OSM planet and are
// not committed, so a fresh checkout has none. Every page here is served the
// committed 97 KB Southern California tiles instead, with proper byte-range
// responses, so the suite runs anywhere and always on the same data.
import { test as base, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const TILES = readFileSync(fileURLToPath(new URL('../fixtures/pitches-socal.pmtiles', import.meta.url)));

export async function serveFixtureTiles(page) {
  await page.route('**/data/pitches.pmtiles', async (route) => {
    const range = route.request().headers()['range'];
    const m = range && /bytes=(\d+)-(\d*)/.exec(range);
    if (!m) {
      return route.fulfill({ status: 200, body: TILES, contentType: 'application/octet-stream' });
    }
    const start = Number(m[1]);
    const end = m[2] ? Math.min(Number(m[2]), TILES.length - 1) : TILES.length - 1;
    return route.fulfill({
      status: 206,
      body: TILES.subarray(start, end + 1),
      contentType: 'application/octet-stream',
      headers: {
        'Content-Range': `bytes ${start}-${end}/${TILES.length}`,
        'Accept-Ranges': 'bytes',
      },
    });
  });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await serveFixtureTiles(page);
    await use(page);
  },
});

export { expect };
