// The pitches. Amber means "a pitch" everywhere on this map, and the ASCII lens
// finds pitches by that color, so nothing else is ever amber.
//
// Seen from far away they are light: a glow where there are many. Closer they
// are dots, and from z13 each pitch that has an outline in OpenStreetMap draws
// as that outline, with its dot stepping aside. Pitches mapped as a single
// point keep their dot at every zoom.
import { registerPmtiles } from '../data.js';

/** Where the pitch layers go: under WIF's own marks, whichever has loaded. */
function firstWifLayer(map) {
  return ['endorsed', 'stories-ground'].find((id) => map.getLayer(id));
}

/** The glow's color ramp: light as pitches pile up. */
const glowRamp = (t) => [
  'interpolate', ['linear'], ['heatmap-density'],
  0, rgba(t.pitch, 0),
  0.06, rgba(t.pitch, 0.14),
  0.25, rgba(t.pitch, 0.36),
  0.6, rgba(t.pitch, 0.62),
  1, rgba(t.pitch, 0.85),
];

/** Recolor the pitch layers in place when the theme changes. */
export function restylePitches(map, t) {
  const set = (id, prop, value) => map.getLayer(id) && map.setPaintProperty(id, prop, value);
  set('pitches-glow', 'heatmap-color', glowRamp(t));
  set('pitches-dots', 'circle-color', t.pitch);
  set('pitches-fill', 'fill-color', t.pitch);
  set('pitches-edge', 'line-color', t.pitch);
  set('untagged-dots', 'circle-color', t.untagged);
}

/** '#ffb000' and an alpha as 'rgba(255, 176, 0, a)', for the heatmap ramp. */
export function rgba(hex, alpha) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const HAS_OUTLINE = ['==', ['%', ['floor', ['/', ['get', 'f'], 8]], 2], 1];
const POINT = ['==', ['geometry-type'], 'Point'];

const glow = (t) => ({
  id: 'pitches-glow',
  type: 'heatmap',
  source: 'pitches',
  'source-layer': 'dots',
  maxzoom: 8,
  paint: {
    'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 5, 7, 16],
    // Thinner tiles at world zoom mean fewer points per pixel, but a screen that
    // small packs them closer: the intensity rises with zoom to keep the density
    // readable as light rather than a flat block of amber.
    'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 0.07, 2, 0.09, 4, 0.12, 5.5, 0.2, 7, 0.6],
    'heatmap-color': glowRamp(t),
    // Light at world zoom, gone by the time single pitches can be told apart.
    'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 5.5, 1, 7.5, 0],
  },
});

const dots = (t) => ({
  id: 'pitches-dots',
  type: 'circle',
  source: 'pitches',
  'source-layer': 'dots',
  paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 8, 2.0, 12, 4.4, 16, 10],
    'circle-color': t.pitch,
    // Faint across the world, firm by z8. A pitch with an outline hands over to
    // it between z13.5 and z14.5; one without keeps its dot.
    'circle-opacity': [
      'interpolate', ['linear'], ['zoom'],
      0, 0.15,
      4, 0.3,
      8, 0.85,
      12, 1,
      13.5, 1,
      14.5, ['case', HAS_OUTLINE, 0, 1],
    ],
    'circle-blur': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 11, 0],
  },
});

const fill = (t) => ({
  id: 'pitches-fill',
  type: 'fill',
  source: 'pitches',
  'source-layer': 'shapes',
  minzoom: 12,
  filter: ['!', POINT],
  paint: {
    'fill-color': t.pitch,
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 0.16],
  },
});

const edge = (t) => ({
  id: 'pitches-edge',
  type: 'line',
  source: 'pitches',
  'source-layer': 'shapes',
  minzoom: 12,
  filter: ['!', POINT],
  layout: { 'line-join': 'round' },
  paint: {
    'line-color': t.pitch,
    'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 16, 1.6],
    'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 0.85],
  },
});

// What a click lands on: invisible, from z12, drawn from the outlines so a click
// anywhere inside a pitch counts, and from a 9px circle for pitches with none.
const hitAreas = {
  id: 'pitches-hit-areas',
  type: 'fill',
  source: 'pitches',
  'source-layer': 'shapes',
  minzoom: 12,
  filter: ['!', POINT],
  paint: { 'fill-opacity': 0 },
};

const hitPoints = {
  id: 'pitches-hit-points',
  type: 'circle',
  source: 'pitches',
  'source-layer': 'shapes',
  minzoom: 12,
  filter: POINT,
  paint: { 'circle-radius': 9, 'circle-opacity': 0 },
};

/** Every layer that shows or answers for a pitch, and so takes the filters. */
export const PITCH_LAYERS = ['pitches-glow', 'pitches-dots', 'pitches-fill', 'pitches-edge', 'pitches-hit-areas', 'pitches-hit-points'];

/** The filters each layer already has before anyone chooses anything. */
export const BASE_FILTERS = {
  'pitches-fill': ['!', POINT],
  'pitches-edge': ['!', POINT],
  'pitches-hit-areas': ['!', POINT],
  'pitches-hit-points': POINT,
};

/**
 * Add the pitch source and layers. Rejects if the tile file does not answer,
 * which the caller treats as "no pitches" rather than "no map".
 */
export async function addPitchLayers(map, manifest, tokens) {
  const url = await registerPmtiles(manifest.files.pitches);
  map.addSource('pitches', { type: 'vector', url });
  const before = firstWifLayer(map);
  for (const layer of [glow(tokens), fill(tokens), edge(tokens), dots(tokens), hitAreas, hitPoints]) {
    map.addLayer(layer, before);
  }
}

/**
 * Pitches mapped with no sport at all: a dim neutral under the amber, drawn only
 * if asked for. Fetched the first time it is switched on, never before.
 */
export async function addUntagged(map, manifest, tokens) {
  if (map.getSource('untagged')) return;
  const url = await registerPmtiles(manifest.files.untagged);
  map.addSource('untagged', { type: 'vector', url });
  map.addLayer(
    {
      id: 'untagged-dots',
      type: 'circle',
      source: 'untagged',
      'source-layer': 'untagged',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 8, 1.6, 12, 3.4, 16, 8],
        'circle-color': tokens.untagged,
        'circle-opacity': 0.45,
      },
    },
    map.getLayer('pitches-glow') ? 'pitches-glow' : firstWifLayer(map)
  );
}
