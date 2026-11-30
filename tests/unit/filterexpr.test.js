import { test } from 'node:test';
import assert from 'node:assert/strict';
import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { filterExpression } from '../../src/filterexpr.js';

// Every pitch carries one number, f: bit 0 lit, bits 1-2 surface (0 unknown,
// 1 grass, 2 artificial, 3 other), bit 3 has an outline, bit 4 held back for
// access. The expressions are arithmetic on it, so they are checked against all
// thirty-two values it can take, with the bits taken apart by hand here.
const passes = (state, f) =>
  featureFilter(filterExpression(state)).filter({ zoom: 10 }, { type: 1, properties: { f } });

const lit = (f) => (f & 1) === 1;
const surface = (f) => (f >> 1) & 3;
const isPrivate = (f) => ((f >> 4) & 1) === 1;
const ALL = [...Array(32).keys()];
const off = { lit: false, surface: 'all', untagged: false, publicOnly: false };

test('with nothing chosen every value of f passes', () => {
  for (const f of ALL) assert.equal(passes(off, f), true, `f=${f}`);
});

test('Floodlit keeps exactly the odd values', () => {
  for (const f of ALL) assert.equal(passes({ ...off, lit: true }, f), lit(f), `f=${f}`);
});

test('each surface keeps exactly its own two bits, whatever the outline and lights', () => {
  const want = { grass: 1, artificial: 2, other: 3 };
  for (const [name, bits] of Object.entries(want)) {
    for (const f of ALL) assert.equal(passes({ ...off, surface: name }, f), surface(f) === bits, `${name} f=${f}`);
  }
});

test('a surface chip leaves out pitches whose surface is unknown', () => {
  assert.equal(passes({ ...off, surface: 'grass' }, 0b0001), false);
  assert.equal(passes({ ...off, surface: 'all' }, 0b0001), true);
});

test('floodlit and a surface together keep only pitches that are both', () => {
  for (const f of ALL) {
    assert.equal(passes({ lit: true, surface: 'artificial', untagged: false }, f), lit(f) && surface(f) === 2, `f=${f}`);
  }
});

test('Public only drops exactly the pitches held back for access, and nothing else', () => {
  for (const f of ALL) assert.equal(passes({ ...off, publicOnly: true }, f), !isPrivate(f), `f=${f}`);
});

test('Public only with a surface and lights keeps only pitches that are all three', () => {
  for (const f of ALL) {
    assert.equal(
      passes({ lit: true, surface: 'grass', untagged: false, publicOnly: true }, f),
      lit(f) && surface(f) === 1 && !isPrivate(f),
      `f=${f}`
    );
  }
});

test('a state with no publicOnly at all, as an older link might hold, shows private pitches', () => {
  for (const f of ALL) assert.equal(passes({ lit: false, surface: 'all', untagged: false }, f), true, `f=${f}`);
});
