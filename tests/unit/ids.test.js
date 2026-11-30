import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeFid, decodeFid } from '../../src/ids.js';

test('decodeFid round-trips a node id above 2^32', () => {
  assert.equal(decodeFid(52000000000), 'n13000000000');
});

test('encodeFid matches the Python encoding', () => {
  assert.equal(encodeFid('r7'), 30);
  assert.equal(encodeFid('w5'), 21);
  assert.equal(encodeFid('n13000000000'), 52000000000);
});

test('encodeFid refuses an id it cannot place, by name', () => {
  assert.throws(() => encodeFid('a246'), /a246/);
});

test('decodeFid refuses a feature id that is not a pitch', () => {
  assert.throws(() => decodeFid(7), /7/);
});
