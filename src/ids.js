// A pitch's number in the vector tiles: OSM id * 4 + kind (0 node, 1 way,
// 2 relation). The same encoding lives in map/tools/pitches.py (fid), and
// ids.test.js pins the two to the same values.

const KINDS = ['n', 'w', 'r'];

export function encodeFid(id) {
  const kind = KINDS.indexOf(id[0]);
  if (kind < 0 || !/^\d+$/.test(id.slice(1))) throw new Error(`cannot make a feature id from ${id}`);
  return Number(id.slice(1)) * 4 + kind;
}

export function decodeFid(fid) {
  const kind = fid % 4;
  if (!Number.isInteger(fid) || kind > 2) throw new Error(`${fid} is not a pitch feature id`);
  return KINDS[kind] + (fid - kind) / 4;
}
