// WIF's own stories, as pins raised above the field of pitches.
//
// A story pin is a bone ring, never amber: amber means "a pitch" everywhere on
// this map, and the ASCII lens finds pitches by that color.

export async function addStories(map, url, tokens) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const records = await res.json();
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
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 6, 10, 11, 16, 16],
      'circle-color': tokens.water,
      'circle-opacity': 0.75,
      'circle-blur': 0.6,
    },
  });

  map.addLayer({
    id: 'stories',
    type: 'circle',
    source: 'stories',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 3.5, 10, 6, 16, 9],
      'circle-color': tokens.land,
      'circle-stroke-color': tokens.story,
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 2, 1.6, 10, 2.4, 16, 3],
    },
  });

  return new Map(placed.map((r) => [r.slug, r]));
}
