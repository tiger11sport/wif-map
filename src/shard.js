// Which detail file holds a pitch. The build (map/tools/details.py) files each
// pitch under fnv1a32(id) % shards, and this computes the same, so a click
// knows what to fetch without an index. shard.test.js pins both to the same
// reference vectors.

const encoder = new TextEncoder();

/** FNV-1a, 32 bit, over the UTF-8 bytes. */
export function fnv1a32(s) {
  let h = 0x811c9dc5;
  for (const byte of encoder.encode(s)) {
    h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  }
  return h;
}

/** Three lowercase hex digits, e.g. '968'. */
export function shardOf(id, shards) {
  return (fnv1a32(id) % shards).toString(16).padStart(3, '0');
}
