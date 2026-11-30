import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_NOTE, MAX_PHOTO, MESSAGES, submissionData, validate } from '../../src/submit.js';

const photo = (size) => ({ size, name: 'p.jpg', type: 'image/jpeg' });
const base = { kind: 'pitch', note: '', file: null, credit: '', consent: false };

test('a correction without a note says what is missing', () => {
  assert.equal(validate({ ...base, kind: 'correction' }), MESSAGES.needNote);
  assert.equal(validate({ ...base, kind: 'correction', note: '   ' }), MESSAGES.needNote);
  assert.equal(validate({ ...base, kind: 'correction', note: 'Wrong surface.' }), null);
});

test('a new pitch needs a note or a photo, and either will do', () => {
  assert.equal(validate(base), MESSAGES.needNoteOrPhoto);
  assert.equal(validate({ ...base, note: 'Behind the school.' }), null);
  assert.equal(validate({ ...base, file: photo(10), credit: 'Sam', consent: true }), null);
});

test('a photo submission needs a photo', () => {
  assert.equal(validate({ ...base, kind: 'photo', note: 'A note is not a photo.' }), MESSAGES.needPhoto);
});

test('a photo needs both the credit name and the consent, and either alone is not enough', () => {
  const withPhoto = { ...base, kind: 'photo', file: photo(10) };
  assert.equal(validate(withPhoto), MESSAGES.needCredit);
  assert.equal(validate({ ...withPhoto, credit: 'Sam' }), MESSAGES.needCredit);
  assert.equal(validate({ ...withPhoto, consent: true }), MESSAGES.needCredit);
  assert.equal(validate({ ...withPhoto, credit: '   ', consent: true }), MESSAGES.needCredit);
  assert.equal(validate({ ...withPhoto, credit: 'Sam', consent: true }), null);
});

test('a photo over 8 MB is too big, and exactly 8 MB is fine', () => {
  const ok = { ...base, kind: 'photo', credit: 'Sam', consent: true };
  assert.equal(MAX_PHOTO, 8 * 1024 * 1024);
  assert.equal(validate({ ...ok, file: photo(MAX_PHOTO) }), null);
  assert.equal(validate({ ...ok, file: photo(MAX_PHOTO + 1) }), MESSAGES.tooBig);
});

test('a note over the limit is refused, and one at the limit is not', () => {
  assert.equal(MAX_NOTE, 1000);
  assert.equal(validate({ ...base, note: 'x'.repeat(MAX_NOTE) }), null);
  assert.equal(validate({ ...base, note: 'x'.repeat(MAX_NOTE + 1) }), MESSAGES.noteTooLong);
});

test('the messages are the approved words', () => {
  assert.equal(MESSAGES.needCredit, 'Add the name to credit and tick the line above to send a photo.');
  assert.equal(MESSAGES.tooBig, 'That photo is over 8 MB.');
  assert.equal(MESSAGES.failed, "That didn't send. Try again in a minute.");
  assert.equal(MESSAGES.sent, "Thanks. We'll take a look.");
  assert.equal(
    MESSAGES.consent,
    'I took this photo or have the right to share it, and Where Is Football may use it on this map and in its other channels, credited to the name above.'
  );
});

test('the form body carries every field Netlify was told about, and the honeypot empty', () => {
  const body = submissionData({ kind: 'pitch', lonLat: [-118.123456789, 34.1], note: ' A note. ', file: null, credit: '', consent: false });
  assert.equal(body.get('form-name'), 'submission');
  assert.equal(body.get('kind'), 'pitch');
  assert.equal(body.get('lon'), '-118.123457');
  assert.equal(body.get('lat'), '34.100000');
  assert.equal(body.get('note'), 'A note.');
  assert.equal(body.get('bot-field'), '');
  assert.equal(body.has('pitch'), false);
  assert.equal(body.has('photo'), false);
  assert.equal(body.has('consent'), false);
});

test('a correction names its pitch, and a photo sends its credit and consent with it', () => {
  const file = new File([new Uint8Array(5)], 'pitch.jpg', { type: 'image/jpeg' });
  const body = submissionData({ kind: 'correction', pitch: 'w5', lonLat: [1, 2], note: 'n', file, credit: ' Sam ', consent: true });
  assert.equal(body.get('pitch'), 'w5');
  assert.equal(body.get('photo').name, 'pitch.jpg');
  assert.equal(body.get('credit'), 'Sam');
  assert.equal(body.get('consent'), 'yes');
});
