// Region boundaries, drawn at no opacity: they are there to be asked "which
// country is at the middle of the screen?", never to be seen. Each feature
// carries the key regions.json is indexed by (a0 "a0:USA", c "c:North America",
// a1 "a1:US-CA"), so the answer goes straight to a name and a count.
import { loadJson, registerPmtiles } from '../data.js';

const BEFORE = 'water';

/** Add the boundary layers, and return regions.json: {key: {name, n}}. */
export async function addRegions(map, manifest) {
  const [url, names] = await Promise.all([registerPmtiles(manifest.files.regions), loadJson(manifest.files.names)]);
  map.addSource('regions', { type: 'vector', url });
  const before = map.getLayer(BEFORE) ? BEFORE : undefined;
  map.addLayer({ id: 'regions-countries', type: 'fill', source: 'regions', 'source-layer': 'countries', paint: { 'fill-opacity': 0 } }, before);
  map.addLayer(
    { id: 'regions-admin1', type: 'fill', source: 'regions', 'source-layer': 'admin1', minzoom: 4, paint: { 'fill-opacity': 0 } },
    before
  );
  return names;
}
