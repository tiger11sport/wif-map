// Pitches WIF vouches for: a solid bone mark, between the amber field and the
// story rings in weight. Solid where a story is hollow, so the two never read
// as the same thing, and never amber, which means "any pitch" on this map.

export async function addEndorsed(map, url, tokens) {
  let records = [];
  try {
    records = await fetch(url).then((r) => (r.ok ? r.json() : []));
  } catch {
    records = [];
  }

  map.addSource('endorsed', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: records.map((r, i) => ({
        type: 'Feature',
        properties: { i, note: r.note, name: r.name },
        geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      })),
    },
  });

  // Placed under the story pins, above the pitch field.
  const before = map.getLayer('stories-ground') ? 'stories-ground' : undefined;
  map.addLayer(
    {
      id: 'endorsed',
      type: 'circle',
      source: 'endorsed',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 2.6, 10, 4.5, 16, 7.5],
        'circle-color': tokens.story,
        'circle-stroke-color': tokens.water,
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 2, 1, 16, 2],
      },
    },
    before
  );

  return records;
}

/** What the card shows for an endorsement. */
export function endorsementCard(r) {
  return {
    title: r.name || 'A pitch we vouch for',
    note: r.note,
    credit: r.by ? `Endorsed by ${r.by}` : 'Endorsed by Where Is Football',
    image: r.photo || null,
  };
}

/** Recolor the endorsement dots in place when the theme changes. */
export function restyleEndorsed(map, t) {
  if (!map.getLayer('endorsed')) return;
  map.setPaintProperty('endorsed', 'circle-color', t.story);
  map.setPaintProperty('endorsed', 'circle-stroke-color', t.water);
}
