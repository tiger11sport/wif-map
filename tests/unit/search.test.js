import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { matchStories, placesFrom } from '../../src/search.js';

const story = (slug, title, location) => ({ slug, title, location });
const STORIES = [
  story('sp', 'Football in São Paulo', 'São Paulo, Brazil'),
  story('kerala', 'Kerala', 'Kerala, India'),
  story('la', 'Los Angeles', 'Los Angeles, CA, USA'),
  story('mx', 'Mexico City nights', 'Ciudad de México, Mexico'),
  story('lisbon', 'Lisboa', 'Lisbon, Portugal'),
  story('losc', 'LOSC', 'Lille, France'),
];

test('a search ignores case and accents, in either direction', () => {
  assert.deepEqual(matchStories(STORIES, 'sao paulo').map((s) => s.slug), ['sp']);
  assert.deepEqual(matchStories(STORIES, 'SÃO PAULO').map((s) => s.slug), ['sp']);
  assert.deepEqual(matchStories(STORIES, 'mexico').map((s) => s.slug), ['mx']);
  assert.deepEqual(matchStories(STORIES, 'ciudad de mexico').map((s) => s.slug), ['mx']);
});

test('it matches the title or the place', () => {
  assert.deepEqual(matchStories(STORIES, 'india').map((s) => s.slug), ['kerala']);
  assert.deepEqual(matchStories(STORIES, 'nights').map((s) => s.slug), ['mx']);
});

test('titles that match come before places that match', () => {
  // "lis" is the title of Lisboa and the place of nothing else: put a place match first by order.
  const rows = [story('a', 'Away days', 'Lisbon, Portugal'), story('b', 'Lisboa', 'Lisbon, Portugal')];
  assert.deepEqual(matchStories(rows, 'lis').map((s) => s.slug), ['b', 'a']);
});

test('an empty or blank query matches nothing', () => {
  assert.deepEqual(matchStories(STORIES, ''), []);
  assert.deepEqual(matchStories(STORIES, '   '), []);
});

test('only as many as asked for come back', () => {
  const many = Array.from({ length: 12 }, (_, i) => story(`s${i}`, `Story ${i}`, 'Anywhere'));
  assert.equal(matchStories(many, 'story').length, 5);
  assert.equal(matchStories(many, 'story', 3).length, 3);
});

test('a story with no title or place is skipped, not a crash', () => {
  assert.deepEqual(matchStories([{ slug: 'x' }, story('y', 'Yes', 'Here')], 'y').map((s) => s.slug), ['y']);
});

const PHOTON = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/photon-manchester.json', import.meta.url)), 'utf8'));

test('Photon places carry a name, a detail line, a center and an extent where it has one', () => {
  const [city, nh, stadium, road] = placesFrom(PHOTON);
  assert.deepEqual(city, {
    name: 'Manchester',
    detail: 'England, United Kingdom',
    center: [-2.2451148, 53.4794892],
    extent: [-2.3199, 53.3999, -2.147, 53.5439],
  });
  assert.equal(nh.detail, 'New Hampshire, United States');
  assert.equal(stadium.extent, undefined);
  assert.equal(stadium.detail, 'Manchester, England, United Kingdom');
  // A street has no name of its own, so its street name stands in, and the town is its detail.
  assert.equal(road.name, 'Manchester Road');
  assert.equal(road.detail, 'Bury, United Kingdom');
});

test('Photon extent is [minLon, maxLat, maxLon, minLat], and comes out as [west, south, east, north]', () => {
  const [city] = placesFrom(PHOTON);
  const [west, south, east, north] = city.extent;
  assert.ok(west < east && south < north);
});

test('a reply with nothing in it is no places', () => {
  assert.deepEqual(placesFrom({ type: 'FeatureCollection', features: [] }), []);
  assert.deepEqual(placesFrom({}), []);
  assert.deepEqual(placesFrom(null), []);
});
