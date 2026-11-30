// WIF's own stories, as pins raised above the field of pitches.
//
// A story pin is bone, never amber: amber means "a pitch" everywhere on this
// map, and the ASCII lens finds pitches by that color. Below z10 a pin is a
// plain ring. From z10 it is a small circle cut from the story's cover photo
// (see pins.js), or the ring again if it has no photo.
//
// Every story is in the list beside the map, but only those with a real place
// are pins. A story about a whole country has no honest spot to stand on.
import { registerPins } from '../pins.js';

export const PIN_ZOOM = 10;

/**
 * @returns {{all: object[], bySlug: Map<string, object>, restyle: Function}} every
 *          story in file order, and by slug, and a way to recolor the pins
 */
export async function addStories(map, url, tokens) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const records = await res.json();
  const bySlug = new Map(records.map((r) => [r.slug, r]));
  const placed = records.filter((r) => r.precision === 'precise');

  map.addSource('stories', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: placed.map((r) => ({
        type: 'Feature',
        properties: { slug: r.slug, precision: r.precision, title: r.title },
        geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      })),
    },
  });

  // A soft dark disc under the ring, so a pin reads cleanly over dense amber.
  map.addLayer({
    id: 'stories-ground',
    type: 'circle',
    source: 'stories',
    maxzoom: PIN_ZOOM,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 6, 10, 11],
      'circle-color': tokens.water,
      'circle-opacity': 0.75,
      'circle-blur': 0.6,
    },
  });

  map.addLayer({
    id: 'stories',
    type: 'circle',
    source: 'stories',
    maxzoom: PIN_ZOOM,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 3.5, 10, 6],
      'circle-color': tokens.land,
      'circle-stroke-color': tokens.story,
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 2, 1.6, 10, 2.4],
    },
  });

  const pins = registerPins(map, bySlug, tokens);
  map.addLayer({
    id: 'stories-photo',
    type: 'symbol',
    source: 'stories',
    minzoom: PIN_ZOOM,
    layout: {
      'icon-image': ['concat', 'thumb-', ['get', 'slug']],
      'icon-size': ['interpolate', ['linear'], ['zoom'], PIN_ZOOM, 0.62, 16, 0.85],
      // Pins stand on top of each other when stories share a city; the click
      // chooser sorts them out. They also stand over the pitches.
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });

  // Recolor the pins' layers and icons when the theme changes.
  const restyle = (t) => {
    const set = (id, prop, value) => map.getLayer(id) && map.setPaintProperty(id, prop, value);
    set('stories-ground', 'circle-color', t.water);
    set('stories', 'circle-color', t.land);
    set('stories', 'circle-stroke-color', t.story);
    pins.restyle(t);
  };
  return { all: records, bySlug, restyle };
}
