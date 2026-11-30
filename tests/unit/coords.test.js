import { test } from 'node:test';
import assert from 'node:assert/strict';
import { degrees, timeAt, wrapLng } from '../../src/coords.js';

test('degrees name the hemisphere, from the sign', () => {
  assert.equal(degrees(34.0522, ['N', 'S']), '34.0522° N');
  assert.equal(degrees(-33.8688, ['N', 'S']), '33.8688° S');
  assert.equal(degrees(-118.2437, ['E', 'W']), '118.2437° W');
  assert.equal(degrees(139.6917, ['E', 'W']), '139.6917° E');
  assert.equal(degrees(0, ['N', 'S']), '0.0000° N');
});

test('a longitude past the date line wraps back into range', () => {
  assert.equal(wrapLng(190), -170);
  assert.equal(wrapLng(-190), 170);
  assert.equal(wrapLng(540), -180);
  assert.equal(wrapLng(-118.2), -118.2);
  assert.equal(wrapLng(179.9), 179.9);
});

test('the clock is the real local time in the zone, with its own abbreviation', () => {
  const noonUtc = new Date('2026-11-28T20:00:00Z');
  assert.equal(timeAt('America/Los_Angeles', noonUtc), '12:00 PM PST');
  assert.equal(timeAt('Europe/London', noonUtc), '8:00 PM GMT');
  assert.equal(timeAt('Asia/Tokyo', noonUtc), '5:00 AM GMT+9');
  // A half-hour zone is not rounded to the hour.
  assert.equal(timeAt('Asia/Kolkata', noonUtc), '1:30 AM GMT+5:30');
});

test('daylight saving moves the clock with the date, not just the zone', () => {
  const summer = new Date('2026-07-01T12:00:00Z');
  assert.equal(timeAt('America/Los_Angeles', summer), '5:00 AM PDT');
  assert.equal(timeAt('Europe/London', summer), '1:00 PM GMT+1');
  // The southern hemisphere is on the other half of the year.
  assert.equal(timeAt('Australia/Sydney', summer), '10:00 PM GMT+10');
  assert.equal(timeAt('Australia/Sydney', new Date('2026-01-15T12:00:00Z')), '11:00 PM GMT+11');
});

test('a zone nobody knows has no clock, rather than the wrong one', () => {
  assert.equal(timeAt(null), null);
  assert.equal(timeAt('Mars/Olympus_Mons'), null);
});
