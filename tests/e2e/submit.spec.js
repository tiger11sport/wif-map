import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from './fixtures.js';

// A form for a new pitch, a photo or a correction. It posts to Netlify Forms,
// which a dev server cannot be: these tests capture what would be posted. That
// Netlify itself accepts it is checked once, on a real preview deploy (plan task 21).

const PHOTO = readFileSync(fileURLToPath(new URL('../fixtures/photo.jpg', import.meta.url)));
const CONSENT = 'I took this photo or have the right to share it, and Where Is Football may use it on this map and in its other channels, credited to the name above.';
const NEED_CREDIT = 'Add the name to credit and tick the line above to send a photo.';
const TOO_BIG = 'That photo is over 8 MB.';
const FAILED = "That didn't send. Try again in a minute.";
const SENT = "Thanks. We'll take a look.";

const ready = (page) => page.waitForFunction(() => window.__mapIdle === true && window.__storiesReady === true);

/** The fields of a multipart body, as {name: string | {filename, size}}. */
function parseMultipart(request) {
  const type = request.headers()['content-type'] || '';
  const boundary = /boundary=(.+)$/.exec(type)?.[1];
  const body = request.postDataBuffer().toString('latin1');
  const fields = {};
  for (const part of body.split(`--${boundary}`)) {
    const m = /^\r\nContent-Disposition: form-data; name="([^"]*)"(?:; filename="([^"]*)")?\r\n(?:Content-Type: [^\r\n]*\r\n)?\r\n([\s\S]*)\r\n$/.exec(part);
    if (!m) continue;
    fields[m[1]] = m[2] !== undefined ? { filename: m[2], size: Buffer.byteLength(m[3], 'latin1') } : m[3];
  }
  return fields;
}

/** Capture what the page posts to Netlify, and answer it. */
async function captureSubmissions(page, status = 200) {
  const posted = [];
  await page.route(
    (u) => u.pathname === '/',
    (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      posted.push(parseMultipart(route.request()));
      return route.fulfill({ status, body: 'ok' });
    }
  );
  return posted;
}

const dialog = (page) => page.getByRole('dialog', { name: /add to the map/i });
const send = (page) => dialog(page).getByRole('button', { name: 'Send', exact: true });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#12/34.05/-118.26');
  await ready(page);
});

test('the page carries a static form, so Netlify knows every field it will be sent', async ({ page }) => {
  const form = page.locator('form[name="submission"]');
  await expect(form).toHaveAttribute('data-netlify', 'true');
  await expect(form).toHaveAttribute('netlify-honeypot', 'bot-field');
  for (const name of ['form-name', 'kind', 'lon', 'lat', 'pitch', 'note', 'photo', 'credit', 'consent', 'bot-field']) {
    await expect(form.locator(`[name="${name}"]`)).toHaveCount(1);
  }
  await expect(form.locator('[name="photo"]')).toHaveAttribute('type', 'file');
});

test('a new pitch posts the spot picked on the map and the note', async ({ page }) => {
  const posted = await captureSubmissions(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A new pitch' }).click();

  // Move the map, then pick the spot under the cross.
  await page.mouse.move(800, 400);
  await page.mouse.down();
  await page.mouse.move(700, 450, { steps: 8 });
  await page.mouse.up();
  const center = await page.evaluate(() => window.__map.getCenter().toArray());
  await page.getByRole('button', { name: 'Use this spot' }).click();

  await dialog(page).getByLabel('Note').fill('Two grass pitches behind the school, floodlit.');
  await send(page).click();
  await expect(dialog(page)).toContainText(SENT);

  expect(posted).toHaveLength(1);
  const f = posted[0];
  expect(f['form-name']).toBe('submission');
  expect(f.kind).toBe('pitch');
  expect(Math.abs(Number(f.lon) - center[0])).toBeLessThan(0.0001);
  expect(Math.abs(Number(f.lat) - center[1])).toBeLessThan(0.0001);
  expect(f.note).toBe('Two grass pitches behind the school, floodlit.');
  expect(f.pitch).toBeUndefined();
});

test('the honeypot is in what is sent, and empty', async ({ page }) => {
  const posted = await captureSubmissions(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A new pitch' }).click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await dialog(page).getByLabel('Note').fill('A pitch.');
  await send(page).click();
  await expect(dialog(page)).toContainText(SENT);
  expect(posted[0]).toHaveProperty('bot-field', '');
});

test('a photo needs a credit name and the consent line before it sends', async ({ page }) => {
  const posted = await captureSubmissions(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A photo' }).click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await dialog(page).getByLabel(/^Photo/).setInputFiles({ name: 'pitch.jpg', mimeType: 'image/jpeg', buffer: PHOTO });

  await send(page).click();
  await expect(dialog(page)).toContainText(NEED_CREDIT);
  expect(posted).toHaveLength(0);

  // The name alone is not enough, nor is the line alone.
  await dialog(page).getByLabel('Name to credit').fill('Sam Example');
  await send(page).click();
  await expect(dialog(page)).toContainText(NEED_CREDIT);
  expect(posted).toHaveLength(0);

  await dialog(page).getByLabel(CONSENT).check();
  await send(page).click();
  await expect(dialog(page)).toContainText(SENT);

  expect(posted).toHaveLength(1);
  expect(posted[0].kind).toBe('photo');
  expect(posted[0].photo).toMatchObject({ filename: 'pitch.jpg', size: PHOTO.length });
  expect(posted[0].credit).toBe('Sam Example');
  expect(posted[0].consent).toBe('yes');
});

test('the consent line says what it grants, in the words WIF approved', async ({ page }) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A photo' }).click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await dialog(page).getByLabel(/^Photo/).setInputFiles({ name: 'pitch.jpg', mimeType: 'image/jpeg', buffer: PHOTO });
  await expect(dialog(page).getByText(CONSENT)).toBeVisible();
});

test('without a photo there is no credit name or consent to ask for', async ({ page }) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A new pitch' }).click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await expect(dialog(page).getByLabel('Name to credit')).toBeHidden();
  await expect(dialog(page).getByLabel(CONSENT)).toBeHidden();
});

test('a photo over 8 MB is refused before anything is sent', async ({ page }) => {
  const posted = await captureSubmissions(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A photo' }).click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await dialog(page).getByLabel(/^Photo/).setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(8 * 1024 * 1024 + 1) });
  await expect(dialog(page)).toContainText(TOO_BIG);
  await dialog(page).getByLabel('Name to credit').fill('Sam Example');
  await dialog(page).getByLabel(CONSENT).check();
  await send(page).click();
  await expect(dialog(page)).toContainText(TOO_BIG);
  expect(posted).toHaveLength(0);
});

test('from a pitch card the form arrives with that pitch filled in, and asks for no spot', async ({ page }) => {
  const posted = await captureSubmissions(page);
  await page.goto('/?pitch=w221553707');
  await expect(page.locator('[data-testid="card-title"]')).toHaveText('McAlister Field');
  await page.getByRole('button', { name: 'Suggest a correction or photo' }).click();

  // Straight to the details: the pitch is known, and so is where it is.
  await expect(dialog(page).getByRole('button', { name: 'A new pitch' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Use this spot' })).toHaveCount(0);
  await dialog(page).getByLabel('Note').fill('The surface is synthetic now.');
  await send(page).click();
  await expect(dialog(page)).toContainText(SENT);

  expect(posted[0]).toMatchObject({ kind: 'correction', pitch: 'w221553707', note: 'The surface is synthetic now.' });
  expect(Math.abs(Number(posted[0].lon) - -118.28275)).toBeLessThan(0.0001);
  expect(Math.abs(Number(posted[0].lat) - 34.02673)).toBeLessThan(0.0001);
});

test('a correction needs a note', async ({ page }) => {
  const posted = await captureSubmissions(page);
  await page.goto('/?pitch=w221553707');
  await page.getByRole('button', { name: 'Suggest a correction or photo' }).click();
  await send(page).click();
  await expect(dialog(page)).toContainText('Tell us what to correct.');
  expect(posted).toHaveLength(0);
});

test('a note is held to 1,000 characters', async ({ page }) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A new pitch' }).click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await dialog(page).getByLabel('Note').fill('x'.repeat(1500));
  expect(await dialog(page).getByLabel('Note').inputValue()).toHaveLength(1000);
});

test('a send that fails says so, keeps what was typed, and can be tried again', async ({ page }) => {
  let status = 500;
  const posted = [];
  await page.route(
    (u) => u.pathname === '/',
    (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      posted.push(parseMultipart(route.request()));
      return route.fulfill({ status, body: 'no' });
    }
  );
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A new pitch' }).click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await dialog(page).getByLabel('Note').fill('Behind the library.');
  await send(page).click();
  await expect(dialog(page)).toContainText(FAILED);
  await expect(dialog(page).getByLabel('Note')).toHaveValue('Behind the library.');

  status = 200;
  await send(page).click();
  await expect(dialog(page)).toContainText(SENT);
  expect(posted).toHaveLength(2);
});

test('Escape and the close button leave without sending, and the map is back', async ({ page }) => {
  const posted = await captureSubmissions(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A new pitch' }).click();
  await expect(page.locator('.wif-crosshair')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator('.wif-crosshair')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  expect(posted).toHaveLength(0);
});

test('while picking a spot the cross sits at the middle of the map, not of the window', async ({ page }) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A new pitch' }).click();
  const cross = await page.locator('.wif-crosshair').boundingBox();
  const center = await page.evaluate(() => {
    const p = window.__map.project(window.__map.getCenter());
    return { x: p.x, y: p.y };
  });
  expect(Math.abs(cross.x + cross.width / 2 - center.x)).toBeLessThan(2);
  expect(Math.abs(cross.y + cross.height / 2 - center.y)).toBeLessThan(2);
  expect(center.x).toBeGreaterThan(640 + 100);
});

test('Send cannot be pressed twice while it is on its way', async ({ page }) => {
  let hits = 0;
  await page.route(
    (u) => u.pathname === '/',
    async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      hits++;
      await new Promise((r) => setTimeout(r, 600));
      return route.fulfill({ status: 200, body: 'ok' });
    }
  );
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'A new pitch' }).click();
  await page.getByRole('button', { name: 'Use this spot' }).click();
  await dialog(page).getByLabel('Note').fill('A pitch.');
  await send(page).click();
  await send(page).click({ force: true, timeout: 500 }).catch(() => {});
  await expect(dialog(page)).toContainText(SENT);
  expect(hits).toBe(1);
});
