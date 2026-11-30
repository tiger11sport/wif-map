import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readParams } from '../../src/urlstate.js';

test('a link names a story, a pitch and a view', () => {
  assert.deepEqual(readParams('?story=kerala&pitch=w5&view=satellite'), { story: 'kerala', pitch: 'w5', view: 'satellite' });
});

test('a bare link names nothing, and opens the map view', () => {
  assert.deepEqual(readParams(''), { story: null, pitch: null, view: 'map' });
});

test('a view it does not know is the map', () => {
  assert.equal(readParams('?view=hybrid').view, 'map');
});

test('an empty parameter is no parameter', () => {
  assert.deepEqual(readParams('?story=&pitch='), { story: null, pitch: null, view: 'map' });
});
