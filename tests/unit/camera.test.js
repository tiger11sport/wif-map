import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openingView, regionForTimeZone } from '../../src/camera.js';

// Where the globe opens is judged by eye, so these tests say what must hold
// (which zones share a region, which side of the equator, roughly where) and
// leave the tuned centers and zooms free to change.

const lon = (tz) => regionForTimeZone(tz).center[0];
const lat = (tz) => regionForTimeZone(tz).center[1];
const near = (tz, [west, east]) => lon(tz) >= west && lon(tz) <= east;

test('the west coast of North America opens on North America', () => {
  assert.ok(near('America/Los_Angeles', [-125, -105]));
  assert.ok(near('America/Vancouver', [-125, -105]));
});

test('the east coast, including the Indiana and Kentucky sub-zones, opens further east', () => {
  assert.ok(lon('America/New_York') > lon('America/Los_Angeles'));
  assert.equal(lon('America/Indiana/Indianapolis'), lon('America/New_York'));
  assert.equal(lon('America/Kentucky/Louisville'), lon('America/New_York'));
});

test('Mexico, Central America and the Caribbean open on one region of their own', () => {
  const mexico = regionForTimeZone('America/Mexico_City');
  assert.deepEqual(regionForTimeZone('America/Havana'), mexico);
  assert.notDeepEqual(mexico, regionForTimeZone('America/Los_Angeles'));
  assert.notDeepEqual(mexico, regionForTimeZone('America/New_York'));
  assert.ok(mexico.center[1] < regionForTimeZone('America/New_York').center[1]);
});

test('South America opens south of the equator', () => {
  assert.ok(lat('America/Sao_Paulo') < 0);
  assert.ok(lat('America/Argentina/Buenos_Aires') < 0);
});

test('an American zone nobody listed falls back to a wider view of North America', () => {
  const fallback = regionForTimeZone('America/Anchorage');
  assert.ok(near('America/Anchorage', [-130, -60]));
  assert.ok(fallback.zoom < regionForTimeZone('America/New_York').zoom);
});

test('Europe, including the Atlantic islands that keep European time', () => {
  assert.ok(near('Europe/London', [-15, 30]));
  assert.ok(near('Europe/Madrid', [-15, 35]));
  assert.ok(near('Atlantic/Reykjavik', [-15, 35]));
});

test('Africa, the Middle East, South Asia and East Asia each open on themselves', () => {
  const zones = ['Africa/Lagos', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Tokyo'];
  const centers = zones.map((tz) => regionForTimeZone(tz).center.join());
  assert.equal(new Set(centers).size, zones.length, 'two of them share a region');
  // And they run east in that order.
  const lons = zones.map(lon);
  assert.deepEqual([...lons].sort((a, b) => a - b), lons);
  assert.ok(near('Africa/Lagos', [0, 40]));
  assert.ok(near('Asia/Tokyo', [100, 145]));
});

test('Australia and New Zealand open south of the equator', () => {
  assert.ok(lat('Australia/Sydney') < 0);
  assert.ok(lat('Pacific/Auckland') < 0);
});

test('UTC, Etc zones, Antarctica and a zone that does not exist open on no region', () => {
  for (const tz of ['UTC', 'Etc/GMT+3', 'Antarctica/Troll', 'Mars/Olympus', '', undefined]) {
    assert.equal(regionForTimeZone(tz), null, String(tz));
  }
});

test('the globe starts a way east of the visitor, so it has somewhere to turn from', () => {
  // It turns west to east, so what the visitor lives under arrives last: start
  // east of it, but not on the far side of the world.
  const region = { center: [10, 50], zoom: 3.4 };
  const start = openingView(region, 1440).center;
  assert.ok(start[0] > region.center[0] + 10 && start[0] < region.center[0] + 90, `starts at ${start}`);
  const none = openingView(null, 1440).center;
  assert.ok(none[1] > 0 && none[1] < 45, `a globe with nowhere to land starts in the north: ${none}`);
});

test('the globe is larger on a wide screen and smaller on a phone', () => {
  const wide = openingView(null, 1440).zoom;
  const mid = openingView(null, 768).zoom;
  const phone = openingView(null, 390).zoom;
  assert.ok(wide > mid && mid > phone, `${wide} > ${mid} > ${phone}`);
  assert.ok(phone > 0, 'a visible globe');
});
