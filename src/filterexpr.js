// The pitch filters, as MapLibre expressions over f, the number every pitch
// carries in the tiles (see map/tools/pitches.py, flags()):
//
//   bit 0      floodlit
//   bits 1-2   surface: 0 unknown, 1 grass, 2 artificial, 3 other
//   bit 3      has an outline
//   bit 4      held back for access (access=private or no)
//
// Kept apart from the map code so it can be checked on its own.

const SURFACES = { grass: 1, artificial: 2, other: 3 };

const f = ['get', 'f'];
const isLit = ['==', ['%', f, 2], 1];
const surfaceOf = ['%', ['floor', ['/', f, 2]], 4];
const isPrivate = ['==', ['%', ['floor', ['/', f, 16]], 2], 1];

/**
 * `state` is {lit, surface: 'all' | 'grass' | 'artificial' | 'other', untagged,
 * publicOnly}.
 * Returns an expression every pitch layer can take as its filter. A surface
 * chip leaves out pitches whose surface is unknown; All keeps them.
 */
export function filterExpression(state) {
  const all = ['all'];
  if (state.lit) all.push(isLit);
  if (state.surface !== 'all') all.push(['==', surfaceOf, SURFACES[state.surface]]);
  if (state.publicOnly) all.push(['!', isPrivate]);
  return all;
}
