import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levelFor, pickKey, pitchesLabel } from '../../src/readout.js';

test('the level follows the zoom: continent, then country, then region', () => {
  assert.equal(levelFor(0.5), 'continent');
  assert.equal(levelFor(2.99), 'continent');
  assert.equal(levelFor(3), 'country');
  assert.equal(levelFor(5.49), 'country');
  assert.equal(levelFor(5.5), 'region');
  assert.equal(levelFor(12), 'region');
});

const NAMES = {
  world: { name: 'The world', n: 100 },
  'c:Europe': { name: 'Europe', n: 60 },
  'a0:GBR': { name: 'United Kingdom', n: 20 },
  'a1:GB-ENG': { name: 'England', n: 15 },
};

const found = { continent: 'c:Europe', country: 'a0:GBR', region: 'a1:GB-ENG' };

test('each zoom reads its own level when it has pitches', () => {
  assert.equal(pickKey(NAMES, 'continent', found), 'c:Europe');
  assert.equal(pickKey(NAMES, 'country', found), 'a0:GBR');
  assert.equal(pickKey(NAMES, 'region', found), 'a1:GB-ENG');
});

test('a place with no pitches falls back to the next level up, and finally the world', () => {
  assert.equal(pickKey(NAMES, 'region', { ...found, region: 'a1:GB-SCT' }), 'a0:GBR');
  assert.equal(pickKey(NAMES, 'region', { ...found, region: null, country: 'a0:IRL' }), 'c:Europe');
  assert.equal(pickKey(NAMES, 'country', { continent: 'c:Antarctica', country: 'a0:ATA', region: null }), 'world');
  assert.equal(pickKey(NAMES, 'region', {}), 'world');
});

test('a zoomed-out view never reads a country or region, even if one is under the center', () => {
  assert.equal(pickKey(NAMES, 'continent', { ...found, continent: null }), 'world');
});

test('a count reads as a number of pitches, and one is one pitch', () => {
  assert.equal(pitchesLabel(655184), '655,184 pitches');
  assert.equal(pitchesLabel(1), '1 pitch');
  assert.equal(pitchesLabel(0), '0 pitches');
});
