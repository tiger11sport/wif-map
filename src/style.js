// The whole map style as one object, driven by tokens. No color literal lives
// in here: a direction is a token set plus the structural layers it draws.
//
// The three directions answer one question — what holds the dots once you zoom
// past the point where a coastline alone tells you where you are.
//
//   constellation  almost nothing. Water and shore only; the void is the
//                  subject and density reads as light.
//   atlas          drawn reference: fine ink linework, roads as hairlines,
//                  a printed survey of the world's football.
//   pitch          the ground itself. Land is the playing surface, the sea is
//                  chalk, roads are the line markings.
//
// Basemap: OpenFreeMap's OpenMapTiles vector tiles. Keyless, OSM-derived, and
// we supply every layer ourselves, so the look is entirely ours.

const OMT = 'https://tiles.openfreemap.org/planet';

export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

// OpenFreeMap's TileJSON asks for all three. Kept short enough to sit on one
// line at phone width.
export const OSM_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · © <a href="https://openmaptiles.org">OpenMapTiles</a> · <a href="https://openfreemap.org">OpenFreeMap</a>';

export const DIRECTIONS = { 1: 'constellation', 2: 'atlas', 3: 'pitch' };


const ROADS_MAJOR = ['motorway', 'trunk', 'primary'];
const ROADS_MINOR = ['secondary', 'tertiary', 'minor', 'service'];

function sources() {
  return {
    omt: { type: 'vector', url: OMT, attribution: OSM_ATTRIBUTION },
  };
}

/** OpenMapTiles ships no land polygon. The background IS the land, and water
 *  paints over it — that is what makes the shore. */
const bg = (t) => ({ id: 'bg', type: 'background', paint: { 'background-color': t.land } });

const water = (t) => ({
  id: 'water',
  type: 'fill',
  source: 'omt',
  'source-layer': 'water',
  paint: { 'fill-color': t.water },
});

const shore = (t, width) => ({
  id: 'shore',
  type: 'line',
  source: 'omt',
  'source-layer': 'water',
  paint: { 'line-color': t.landEdge, 'line-width': width },
});

const park = (t, opacity) => ({
  id: 'park',
  type: 'fill',
  source: 'omt',
  'source-layer': 'park',
  paint: { 'fill-color': t.urban, 'fill-opacity': opacity },
});

const residential = (t, opacity) => ({
  id: 'residential',
  type: 'fill',
  source: 'omt',
  'source-layer': 'landuse',
  filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood']]],
  paint: { 'fill-color': t.urban, 'fill-opacity': opacity },
});

const roads = (t, { id, classes, color, width, opacity = 1, minzoom = 6 }) => ({
  id,
  type: 'line',
  source: 'omt',
  'source-layer': 'transportation',
  minzoom,
  filter: ['in', ['get', 'class'], ['literal', classes]],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': color, 'line-width': width, 'line-opacity': opacity },
});

const places = (t, opts = {}) => ({
  id: 'places',
  type: 'symbol',
  source: 'omt',
  'source-layer': 'place',
  filter: ['in', ['get', 'class'], ['literal', opts.classes ?? ['city', 'town']]],
  layout: {
    'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
    'text-font': [opts.font ?? 'Noto Sans Regular'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 4, opts.size ?? 10, 12, (opts.size ?? 10) + 3],
    'text-letter-spacing': opts.tracking ?? 0.16,
    'text-transform': opts.transform ?? 'uppercase',
    'text-max-width': 8,
    'text-padding': 10,
  },
  paint: {
    'text-color': t.label,
    'text-halo-color': t.labelHalo,
    'text-halo-width': 1.4,
  },
});

/** The volume layer. `scale` lets a direction make its dot read correctly
 *  against its own ground without redefining the zoom ramp. */
const pitchDots = (t, { scale = 1, blur = 0, minOpacity = 0.6, stroke = null } = {}) => ({
  id: 'pitches',
  type: 'circle',
  source: 'pitches',
  paint: {
    'circle-radius': [
      'interpolate', ['linear'], ['zoom'],
      3, 0.7 * scale,
      8, 2.0 * scale,
      12, 4.4 * scale,
      16, 10 * scale,
    ],
    'circle-color': t.pitch,
    'circle-opacity': [
      'interpolate', ['linear'], ['zoom'],
      3, minOpacity,
      10, Math.min(minOpacity + 0.3, 1),
      14, 1,
    ],
    'circle-blur': ['interpolate', ['linear'], ['zoom'], 3, blur, 11, 0],
    ...(stroke
      ? {
          'circle-stroke-color': stroke,
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 0, 13, 1.2],
        }
      : {}),
  },
});

// 1 — Constellation. Draw as little of the world as still orients you.
function constellationLayers(t) {
  return [
    bg(t),
    water(t),
    shore(t, ['interpolate', ['linear'], ['zoom'], 3, 0.4, 10, 1.1]),
    roads(t, {
      id: 'roads-minor',
      classes: ROADS_MINOR,
      color: t.road,
      width: ['interpolate', ['linear'], ['zoom'], 11, 0.3, 17, 1.5],
      opacity: 0.55,
      minzoom: 11,
    }),
    roads(t, {
      id: 'roads-major',
      classes: ROADS_MAJOR,
      color: t.road,
      width: ['interpolate', ['linear'], ['zoom'], 7, 0.5, 14, 2.4],
      opacity: 1,
      minzoom: 6,
    }),
    places(t, { classes: ['city'], size: 10, tracking: 0.26 }),
    pitchDots(t, { blur: 0.7, minOpacity: 0.65 }),
  ];
}

// 2 — Paper Atlas. Everything is drawn, nothing is filled loudly.
function atlasLayers(t) {
  return [
    bg(t),
    residential(t, 0.55),
    park(t, 0.5),
    water(t),
    shore(t, ['interpolate', ['linear'], ['zoom'], 3, 0.5, 10, 1.3]),
    roads(t, {
      id: 'roads-minor',
      classes: ROADS_MINOR,
      color: t.grid,
      width: ['interpolate', ['linear'], ['zoom'], 10, 0.25, 16, 1.1],
      opacity: 0.8,
      minzoom: 10,
    }),
    roads(t, {
      id: 'roads-major',
      classes: ROADS_MAJOR,
      color: t.landEdge,
      width: ['interpolate', ['linear'], ['zoom'], 6, 0.3, 14, 1.4],
      opacity: 0.55,
      minzoom: 6,
    }),
    places(t, { classes: ['city', 'town'], size: 11, tracking: 0.06, transform: 'none' }),
    pitchDots(t, { scale: 0.9, minOpacity: 0.95 }),
  ];
}

// 3 — Pitch. The land is the playing surface and the roads are its markings.
function pitchLayers(t) {
  return [
    bg(t),
    park(t, 0.85),
    residential(t, 0.45),
    water(t),
    shore(t, ['interpolate', ['linear'], ['zoom'], 3, 1.2, 10, 2.4]),
    roads(t, {
      id: 'roads-minor',
      classes: ROADS_MINOR,
      color: t.grid,
      width: ['interpolate', ['linear'], ['zoom'], 10, 0.4, 16, 1.4],
      opacity: 0.5,
      minzoom: 10,
    }),
    roads(t, {
      id: 'roads-major',
      classes: ROADS_MAJOR,
      color: t.grid,
      width: ['interpolate', ['linear'], ['zoom'], 6, 0.6, 14, 2.6],
      opacity: 0.9,
      minzoom: 5,
    }),
    places(t, { classes: ['city', 'town'], size: 10, tracking: 0.2 }),
    pitchDots(t, { scale: 1, minOpacity: 0.9, stroke: t.grid }),
  ];
}

const LAYERS = {
  constellation: constellationLayers,
  atlas: atlasLayers,
  pitch: pitchLayers,
};

/**
 * The basemap only. The pitch layer is added once the map has loaded (see
 * buildPitches): a vector source whose file is missing would otherwise stop
 * the style from ever finishing, and take the whole map down with it.
 *
 * @param {object} tokens     resolved color values, see readTokens()
 * @param {string} direction  one of DIRECTIONS' values
 */
export function buildStyle(tokens, direction = 'constellation') {
  const make = LAYERS[direction] || LAYERS.constellation;
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: sources(),
    layers: make(tokens).filter((l) => l.id !== 'pitches'),
  };
}

/**
 * The pitch source and layer, for adding after load. Pitches come either as
 * vector tiles or as one compact coordinates file; see map/tools/build_tiles.sh
 * and build_coords.py.
 *
 * @param {object} data  { kind: 'tiles', url } or { kind: 'coords', pitches }
 */
export function buildPitches(tokens, data, direction = 'constellation') {
  const make = LAYERS[direction] || LAYERS.constellation;
  const layer = make(tokens).find((l) => l.id === 'pitches');
  if (data.kind === 'tiles') layer['source-layer'] = 'pitches';
  const source =
    data.kind === 'tiles'
      ? { type: 'vector', url: `pmtiles://${data.url}` }
      : { type: 'geojson', data: data.pitches };
  return { source, layer };
}

/** Read token values off :root so CSS stays the single source of truth. */
export function readTokens(el = document.documentElement) {
  const css = getComputedStyle(el);
  const v = (name) => css.getPropertyValue(name).trim();
  return {
    water: v('--wif-water'),
    land: v('--wif-land'),
    landEdge: v('--wif-land-edge'),
    urban: v('--wif-urban'),
    grid: v('--wif-grid'),
    road: v('--wif-road'),
    story: v('--wif-story'),
    pitch: v('--wif-pitch'),
    label: v('--wif-label'),
    labelHalo: v('--wif-label-halo'),
  };
}
