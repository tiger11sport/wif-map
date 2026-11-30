import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fnv1a32, shardOf } from '../../src/shard.js';

// The same reference vectors as map/tools/test_details.py: the build writes
// each pitch into the shard the browser will ask for, so the two must agree.
test('fnv1a32 matches the published reference vectors', () => {
  assert.equal(fnv1a32(''), 0x811c9dc5);
  assert.equal(fnv1a32('a'), 0xe40c292c);
  assert.equal(fnv1a32('foobar'), 0xbf9cf968);
});

test('fnv1a32 hashes UTF-8 bytes, not UTF-16 code units', () => {
  assert.equal(fnv1a32('é'), 0x1e9de8c1);
});

test('shardOf pads to three hex digits and follows the shard count', () => {
  assert.equal(shardOf('foobar', 4096), '968');
  assert.equal(shardOf('foobar', 64), '028');
});
