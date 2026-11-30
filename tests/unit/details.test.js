import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creditsFor, detailRows, linkOuts, loadDetail, osmUrl, titleOf } from '../../src/details.js';
import { shardOf } from '../../src/shard.js';

const PHOTO = {
  thumb: 'https://upload.wikimedia.org/t.jpg',
  page: 'https://commons.wikimedia.org/wiki/File:A.jpg',
  artist: 'Jane Doe',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
};

const FULL = {
  c: [-118.28275, 34.02673],
  osm: { name: 'McAlister Field', surface: 'grass', access: 'yes', opening_hours: 'Mo-Su 06:00-22:00', operator: 'City of LA', website: 'https://example.org/field' },
  overture: { name: 'McAlister Field', website: 'https://mc.example/', phone: '+1 555 0100', category: 'soccer_field' },
  france: { name: 'Stade McAlister', surface: 'synthetic', lit: true, free: false, length: 100, width: 64 },
  wikidata: { qid: 'Q1', label: 'McAlister Stadium', capacity: 12345, clubs: ['LA FC', 'Foo FC'], photo: PHOTO },
};

const row = (rows, label) => rows.find((r) => r.label === label);
const sources = (r) => r.values.map((v) => `${v.text} [${v.source}]`);

test('rows come in the order the card shows them, and only the ones with something to say', () => {
  assert.deepEqual(detailRows(FULL).map((r) => r.label), [
    'Name', 'Surface', 'Floodlights', 'Size', 'Access', 'Hours', 'Operator', 'Club', 'Capacity', 'Website', 'Phone',
  ]);
  assert.deepEqual(detailRows({ c: [0, 0], osm: { name: 'Only a name' } }).map((r) => r.label), ['Name']);
  assert.deepEqual(detailRows({ c: [0, 0], osm: {} }), []);
});

test('where two sources disagree both are shown, each with its source, and neither overwrites', () => {
  assert.deepEqual(sources(row(detailRows(FULL), 'Surface')), ['grass [OpenStreetMap]', 'synthetic [France Data ES]']);
});

test('where two sources agree they are one value naming both', () => {
  assert.deepEqual(sources(row(detailRows(FULL), 'Name')), [
    'McAlister Field [OpenStreetMap, Overture Maps]',
    'Stade McAlister [France Data ES]',
    'McAlister Stadium [Wikidata]',
  ]);
});

test('floodlights, size, access and capacity are read for people', () => {
  const rows = detailRows(FULL);
  assert.deepEqual(sources(row(rows, 'Floodlights')), ['Yes [France Data ES]']);
  assert.deepEqual(sources(row(rows, 'Size')), ['100 × 64 m [France Data ES]']);
  assert.deepEqual(sources(row(rows, 'Access')), ['Open to the public [OpenStreetMap]', 'Not free to use [France Data ES]']);
  assert.deepEqual(sources(row(rows, 'Capacity')), ['12,345 [Wikidata]']);
  assert.deepEqual(sources(row(rows, 'Club')), ['LA FC, Foo FC [Wikidata]']);
});

test('an OSM value with underscores is shown as words', () => {
  const r = row(detailRows({ c: [0, 0], osm: { surface: 'artificial_turf', lit: 'no' } }), 'Surface');
  assert.equal(r.values[0].text, 'artificial turf');
  assert.equal(row(detailRows({ c: [0, 0], osm: { lit: 'no' } }), 'Floodlights').values[0].text, 'No');
});

test('websites are links, shown as host and path', () => {
  const rows = detailRows(FULL);
  assert.deepEqual(row(rows, 'Website').values.map((v) => [v.text, v.href]), [
    ['example.org/field', 'https://example.org/field'],
    ['mc.example', 'https://mc.example/'],
  ]);
});

test('a website that is not http(s) is shown as text, never made a link', () => {
  const r = row(detailRows({ c: [0, 0], osm: { website: 'javascript:alert(1)' } }), 'Website');
  assert.equal(r.values[0].href, undefined);
});

test('a size with only one dimension is not a size', () => {
  assert.equal(row(detailRows({ c: [0, 0], france: { length: 100 } }), 'Size'), undefined);
});

test('the title is the first name there is, else "Football pitch"', () => {
  assert.equal(titleOf(FULL), 'McAlister Field');
  assert.equal(titleOf({ osm: {}, overture: { name: 'Club Ground' } }), 'Club Ground');
  assert.equal(titleOf({ osm: {}, wikidata: { label: 'Big Stadium' } }), 'Big Stadium');
  assert.equal(titleOf({ osm: {} }), 'Football pitch');
  assert.equal(titleOf(null), 'Football pitch');
});

test('OpenStreetMap is always credited, and each other source only when it is on the card', () => {
  assert.deepEqual(creditsFor({ osm: {} }).map((c) => c.text), ['Pitch data © OpenStreetMap contributors (ODbL)']);
  assert.deepEqual(creditsFor(FULL).map((c) => c.text), [
    'Pitch data © OpenStreetMap contributors (ODbL)',
    'Places from Overture Maps (CDLA-Permissive 2.0)',
    'France Data ES (Licence Ouverte 2.0)',
    'Wikidata (CC0)',
    'Photo by Jane Doe, CC BY-SA 4.0, via Wikimedia Commons',
  ]);
  assert.equal(creditsFor(FULL).at(-1).href, PHOTO.page);
});

test('the three map links carry the pitch, and its name when it has one', () => {
  const l = linkOuts({ lon: -118.28275, lat: 34.02673, name: 'McAlister Field' });
  assert.equal(l.google, 'https://www.google.com/maps/search/?api=1&query=34.02673%2C-118.28275');
  assert.equal(l.apple, 'https://maps.apple.com/?ll=34.02673,-118.28275&q=McAlister%20Field');
  assert.equal(l.yelp, 'https://www.yelp.com/search?find_desc=McAlister%20Field&find_loc=34.02673,-118.28275');
});

test('without a name the links fall back to plain words, and a name is escaped', () => {
  const l = linkOuts({ lon: 1, lat: 2 });
  assert.ok(l.apple.endsWith('q=Football%20pitch'));
  assert.ok(l.yelp.includes('find_desc=soccer%20field'));
  assert.ok(linkOuts({ lon: 1, lat: 2, name: 'Stade de l’Été & Co' }).apple.includes('q=Stade%20de%20l%E2%80%99%C3%89t%C3%A9%20%26%20Co'));
});

test('an OSM link points at the node, way or relation', () => {
  assert.equal(osmUrl('w221553707'), 'https://www.openstreetmap.org/way/221553707');
  assert.equal(osmUrl('n5'), 'https://www.openstreetmap.org/node/5');
  assert.equal(osmUrl('r7'), 'https://www.openstreetmap.org/relation/7');
});

// loadDetail ---------------------------------------------------------------

// Each test names its own directory: shards are cached by address for the page's life.
const manifestAt = (dir) => ({ shards: 64, files: { details: `/data/${dir}/details/` } });

async function withFetch(impl, fn) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return impl(String(url));
  };
  try {
    await fn(calls);
  } finally {
    globalThis.fetch = real;
  }
}

const json = (body) => ({ ok: true, status: 200, json: async () => body });

test('a pitch is looked up in the shard its id hashes to, and a shard is fetched once', async () => {
  const shard = shardOf('w5', 64);
  // Find a second id in the same shard.
  let other = 'w6';
  for (let i = 6; shardOf(other, 64) !== shard; i++) other = `w${i}`;
  const m = manifestAt('shared');
  await withFetch(() => json({ w5: { c: [1, 2], osm: {} }, [other]: { c: [3, 4], osm: {} } }), async (calls) => {
    assert.deepEqual((await loadDetail(m, 'w5')).c, [1, 2]);
    assert.deepEqual((await loadDetail(m, other)).c, [3, 4]);
    assert.deepEqual(calls, [`/data/shared/details/${shard}.json`]);
  });
});

test('a pitch the shard does not hold, and a shard that is not there, are both just no record', async () => {
  await withFetch(() => json({}), async () => assert.equal(await loadDetail(manifestAt('empty'), 'w9'), null));
  await withFetch(() => ({ ok: false, status: 404 }), async () => assert.equal(await loadDetail(manifestAt('gone'), 'w9'), null));
});

test('a network failure rejects, and is tried again next time rather than remembered', async () => {
  let up = false;
  await withFetch(() => {
    if (!up) throw new Error('offline');
    return json({ w9: { c: [0, 0], osm: {} } });
  }, async () => {
    const m = manifestAt('flaky');
    await assert.rejects(loadDetail(m, 'w9'), /offline/);
    up = true;
    assert.deepEqual((await loadDetail(m, 'w9')).c, [0, 0]);
  });
});
