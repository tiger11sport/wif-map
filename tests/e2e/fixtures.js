// Functional e2e tests import `test` from here, not from @playwright/test.
//
// The real data is built from the OSM planet (see map/tools/build_data.sh) and
// is hundreds of megabytes, so a fresh checkout has none. Every page here is
// served the committed fixture instead: the Los Angeles slice built by
// map/tools/build_fixtures.sh, about 1 MB, answering /data/manifest.json and
// /data/fixture/** with proper byte-range responses. The suite runs anywhere
// and always on the same pitches. Stories and endorsements are not fixtures:
// they come from the site's own public/data.
import { test as base, expect, devices } from '@playwright/test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../fixtures/data/', import.meta.url));
const isFixture = (url) => {
  const p = new URL(url).pathname;
  return p === '/data/manifest.json' || p.startsWith('/data/fixture/');
};

export async function serveFixtureData(page) {
  await page.route(isFixture, async (route) => {
    const path = ROOT + new URL(route.request().url()).pathname.slice('/data/'.length);
    if (!existsSync(path) || !statSync(path).isFile()) return route.fulfill({ status: 404 });
    const body = readFileSync(path);
    const contentType = path.endsWith('.json') ? 'application/json' : 'application/octet-stream';
    const range = route.request().headers()['range'];
    const m = range && /bytes=(\d+)-(\d*)/.exec(range);
    if (!m) return route.fulfill({ status: 200, body, contentType });
    const start = Number(m[1]);
    const end = m[2] ? Math.min(Number(m[2]), body.length - 1) : body.length - 1;
    return route.fulfill({
      status: 206,
      body: body.subarray(start, end + 1),
      contentType,
      headers: { 'Content-Range': `bytes ${start}-${end}/${body.length}`, 'Accept-Ranges': 'bytes' },
    });
  });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await serveFixtureData(page);
    await use(page);
  },
});

export { expect, devices };
