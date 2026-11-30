import { test, expect } from './fixtures.js';
import { WIDGET } from '../../src/feedback.js';

// The feedback tab's sheet has to stay inside what a phone can actually show.
// iOS leaves the layout viewport at full height when the keyboard opens, so a
// sheet sized to it runs behind the keys. The widget is a third party's, so a
// stand-in with the same structure (an open shadow tree, a fixed overlay at the
// page's full height, a modal inside it) is served for its script; shrinking the
// window stands in for the keyboard, and the stand-in's overlay does not follow
// it, as on iOS.

const STAND_IN = `
  const host = document.createElement('div');
  host.id = 'bugdrop-host';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>.bd-overlay{position:fixed;left:0;top:0;width:100%;height:800px;display:flex;align-items:flex-end}.bd-modal{width:100%;overflow:hidden;background:#123}.bd-body{height:900px}</style>' +
    '<div class="bd-overlay"><div class="bd-modal"><div class="bd-body">form</div></div></div>';
  document.body.append(host);
`;

test.beforeEach(async ({ page }) => {
  await page.route(WIDGET, (route) => route.fulfill({ contentType: 'text/javascript', body: STAND_IN }));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/#5/34/-118');
  await page.waitForFunction(() => window.__mapIdle === true);
  await page.evaluate(async () => (await import('/src/feedback.js')).loadFeedback('acme/feedback', 'dark'));
  await page.waitForFunction(() => document.getElementById('bugdrop-host')?.shadowRoot?.querySelector('style[data-wif-fit]'));
});

const sheet = (page) =>
  page.evaluate(() => {
    const root = document.getElementById('bugdrop-host').shadowRoot;
    const o = root.querySelector('.bd-overlay').getBoundingClientRect();
    const m = root.querySelector('.bd-modal').getBoundingClientRect();
    return { overlayTop: o.top, overlayHeight: o.height, modalBottom: m.bottom, modalHeight: m.height, seen: window.visualViewport.height };
  });

test('with the whole screen showing, the sheet fills it', async ({ page }) => {
  const s = await sheet(page);
  expect(s.overlayHeight).toBeCloseTo(800, 0);
  expect(s.modalBottom).toBeLessThanOrEqual(800);
});

test('when the keyboard takes the bottom of the screen the sheet shrinks to what is left and keeps its form reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 430 });
  await expect.poll(async () => (await sheet(page)).overlayHeight).toBeCloseTo(430, 0);
  const s = await sheet(page);
  expect(s.modalBottom).toBeLessThanOrEqual(s.seen);
  // The form is taller than that, so it is the sheet that scrolls, not the page.
  expect(s.modalHeight).toBeLessThan(900);
  // And it grows back when the keyboard goes.
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(async () => (await sheet(page)).overlayHeight).toBeCloseTo(800, 0);
});

test('a repo that is not owner/name adds nothing', async ({ page }) => {
  const added = await page.evaluate(async () => {
    const before = document.scripts.length;
    const ok = (await import('/src/feedback.js')).loadFeedback('not a repo', 'dark');
    return { ok, extra: document.scripts.length - before };
  });
  expect(added).toEqual({ ok: false, extra: 0 });
});
