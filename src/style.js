// The whole map style as one object, driven by tokens. No color literal lives
// in here.
//
// The map is "Constellation": almost nothing is drawn. Water and shore, a
// hairline of major roads, a few city names. The void is the subject, and the
// density of pitches reads as light on it.
//
// Basemap: OpenFreeMap's OpenMapTiles vector tiles. Keyless, OSM-derived, and
// we supply every layer ourselves, so the look is entirely ours.

const OMT = 'https://tiles.openfreemap.org/planet';

// Our own glyphs: Newsreader, with Noto Sans behind it (map/tools/build_glyphs.sh).
// Built as one fontstack, so text-font names it alone.
export const GLYPHS = `${location.origin}/fonts/{fontstack}/{range}.pbf`;

// OpenFreeMap's TileJSON asks for all three. Kept short enough to sit on one
// line at phone width.
export const OSM_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · © <a href="https://openmaptiles.org">OpenMapTiles</a> · <a href="https://openfreemap.org">OpenFreeMap</a>';

const ROADS_MAJOR = ['motorway', 'trunk', 'primary'];
const ROADS_MINOR = ['secondary', 'tertiary', 'minor', 'service'];

// Esri World Imagery: the only high-resolution imagery reachable without a
// key. It covers the drawn basemap when on, and sits under labels, pitches and
// WIF's marks, so everything else on the map still reads over it.
const SATELLITE_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_ATTRIBUTION = 'Imagery © Esri, Maxar, Earthstar Geographics';

function sources() {
  return {
    omt: { type: 'vector', url: OMT, attribution: OSM_ATTRIBUTION },
    satellite: {
      type: 'raster',
      tiles: [SATELLITE_TILES],
      tileSize: 256,
      maxzoom: 19,
      attribution: SATELLITE_ATTRIBUTION,
    },
  };
}

const satellite = (visible) => ({
  id: 'satellite',
  type: 'raster',
  source: 'satellite',
  layout: { visibility: visible ? 'visible' : 'none' },
  // Pulled dark and cool so the imagery belongs to the same world as the drawn
  // map, and amber pitches and bone pins keep their contrast against bright
  // roofs and sand. Judged by eye against the drawn map.
  paint: {
    'raster-brightness-max': 0.62,
    'raster-saturation': -0.45,
    'raster-contrast': 0.08,
    'raster-hue-rotate': 12,
  },
});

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

const places = (t) => ({
  id: 'places',
  type: 'symbol',
  source: 'omt',
  'source-layer': 'place',
  filter: ['==', ['get', 'class'], 'city'],
  layout: {
    'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
    'text-font': ['wif-serif'],
    'text-size': ['interpolate', ['linear'], ['zoom'], 4, 12, 12, 15],
    'text-letter-spacing': 0.02,
    'text-max-width': 8,
    'text-padding': 10,
  },
  paint: {
    'text-color': t.label,
    'text-halo-color': t.labelHalo,
    'text-halo-width': 1.4,
  },
});

/**
 * The basemap only. The pitch layers are added once the map has loaded (see
 * layers/pitches.js): a vector source whose file is missing would otherwise
 * stop the style from ever finishing, and take the whole map down with it.
 *
 * @param {object} tokens  resolved color values, see readTokens()
 */
export function buildStyle(t, { satelliteOn = false } = {}) {
  return {
    version: 8,
    // A globe at world zoom, which flattens into the usual map as you come in.
    projection: { type: 'globe' },
    glyphs: GLYPHS,
    sources: sources(),
    layers: [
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
      // Imagery covers the drawn basemap, and sits under the names.
      satellite(satelliteOn),
      places(t),
    ],
  };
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
    untagged: v('--wif-untagged'),
    label: v('--wif-label'),
    labelHalo: v('--wif-label-halo'),
  };
}

/**
 * Paint the drawn basemap in a new set of tokens, in place. The style is built
 * from tokens alone, so building it again and copying each layer's paint over
 * recolors the map without a setStyle, which would drop every layer the page
 * added after load (the pitches, the stories).
 */
export function restyleBase(map, t) {
  for (const layer of buildStyle(t).layers) {
    if (layer.type === 'raster' || !map.getLayer(layer.id)) continue;
    for (const [prop, value] of Object.entries(layer.paint || {})) map.setPaintProperty(layer.id, prop, value);
  }
}
