// What the card shows for a pitch, from the detail shards the build writes.
//
// A pitch's record holds OpenStreetMap's own tags under "osm" and each outside
// source under its own name. They are never merged: where OpenStreetMap says
// "grass" and France Data ES says "synthetic", the card says both, each with its
// source. This file turns a record into rows, a title, credits and links, and
// fetches the shard a pitch lives in. It touches no page and no map.
import { shardOf } from './shard.js';

const SOURCE_NAMES = {
  osm: 'OpenStreetMap',
  overture: 'Overture Maps',
  france: 'France Data ES',
  wikidata: 'Wikidata',
};

const FALLBACK_TITLE = 'Football pitch';

/** "artificial_turf" as "artificial turf". */
const words = (s) => String(s).replace(/_/g, ' ').trim();

/**
 * One value per distinct text, naming every source that said it, in the order
 * the sources were given. `pairs` is [[source key, text, href?], ...].
 */
function group(pairs) {
  const byText = new Map();
  for (const [source, text, href] of pairs) {
    if (text == null || text === '') continue;
    if (!byText.has(text)) byText.set(text, { text, sources: [], href });
    const entry = byText.get(text);
    if (!entry.sources.includes(SOURCE_NAMES[source])) entry.sources.push(SOURCE_NAMES[source]);
  }
  return [...byText.values()].map(({ text, sources, href }) => ({ text, source: sources.join(', '), ...(href ? { href } : {}) }));
}

const yesNo = (v) => (v === true || v === 'yes' ? 'Yes' : v === false || v === 'no' ? 'No' : words(v));

const ACCESS = { yes: 'Open to the public', permissive: 'Open to the public', customers: 'Customers only', private: 'Private', no: 'Private' };

const metres = (n) => String(Number(n));

const link = (url) => (/^https?:\/\//i.test(url) ? { text: url.replace(/^https?:\/\//i, '').replace(/\/$/, ''), href: url } : { text: url });

/** The rows of the card: [{label, values: [{text, source, href?}]}], empty rows left out. */
export function detailRows(detail) {
  const { osm = {}, overture = {}, france = {}, wikidata = {} } = detail ?? {};
  const websites = [['osm', osm.website], ['overture', overture.website]]
    .filter(([, url]) => url)
    .map(([source, url]) => [source, link(url).text, link(url).href]);

  const rows = [
    ['Name', [['osm', osm.name], ['overture', overture.name], ['france', france.name], ['wikidata', wikidata.label]]],
    ['Surface', [['osm', osm.surface && words(osm.surface)], ['france', france.surface]]],
    ['Floodlights', [['osm', osm.lit != null && yesNo(osm.lit)], ['france', france.lit != null && yesNo(france.lit)]]],
    ['Size', [['france', france.length && france.width && `${metres(france.length)} × ${metres(france.width)} m`]]],
    [
      'Access',
      [
        ['osm', osm.access && (ACCESS[osm.access] ?? words(osm.access))],
        ['france', france.free != null && (france.free ? 'Free to use' : 'Not free to use')],
      ],
    ],
    ['Hours', [['osm', osm.opening_hours]]],
    ['Operator', [['osm', osm.operator]]],
    ['Club', [['wikidata', wikidata.clubs?.length && wikidata.clubs.join(', ')]]],
    ['Capacity', [['wikidata', wikidata.capacity && wikidata.capacity.toLocaleString('en-US')]]],
    ['Website', websites],
    ['Phone', [['overture', overture.phone]]],
  ];
  return rows
    .map(([label, pairs]) => ({ label, values: group(pairs.filter(([, text]) => text)) }))
    .filter((r) => r.values.length > 0);
}

/** The first name there is. */
export function titleOf(detail) {
  return detail?.osm?.name || detail?.overture?.name || detail?.wikidata?.label || FALLBACK_TITLE;
}

/** The credits a card must show: OpenStreetMap always, then each source on it, then the photo. */
export function creditsFor(detail) {
  const credits = [{ text: 'Pitch data © OpenStreetMap contributors (ODbL)' }];
  if (detail?.overture) credits.push({ text: 'Places from Overture Maps (CDLA-Permissive 2.0)' });
  if (detail?.france) credits.push({ text: 'France Data ES (Licence Ouverte 2.0)' });
  if (detail?.wikidata) credits.push({ text: 'Wikidata (CC0)' });
  const photo = detail?.wikidata?.photo;
  if (photo) credits.push({ kind: 'photo', text: `Photo by ${photo.artist}, ${photo.license}, via Wikimedia Commons`, href: photo.page });
  return credits;
}

/**
 * Links out for what this page does not hold: reviews, photos and hours. Google
 * and Yelp content is never shown here, only linked to, since their terms allow
 * nothing more on a map that is not theirs.
 */
export function linkOuts({ lon, lat, name }) {
  const at = `${lat},${lon}`;
  return {
    google: `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lon}`,
    apple: `https://maps.apple.com/?ll=${at}&q=${encodeURIComponent(name || FALLBACK_TITLE)}`,
    yelp: `https://www.yelp.com/search?find_desc=${encodeURIComponent(name || 'soccer field')}&find_loc=${at}`,
  };
}

const OSM_KIND = { n: 'node', w: 'way', r: 'relation' };

/** The page for this pitch on openstreetmap.org. */
export function osmUrl(id) {
  return `https://www.openstreetmap.org/${OSM_KIND[id[0]]}/${id.slice(1)}`;
}

const shards = new Map();

/**
 * The record for a pitch, or null if there is none. A shard is fetched once and
 * kept; a shard that is not there counts as holding nothing. A failure to reach
 * it rejects and is not remembered, so the next click tries again.
 */
export async function loadDetail(manifest, id) {
  const url = `${manifest.files.details}${shardOf(id, manifest.shards)}.json`;
  let shard = shards.get(url);
  if (!shard) {
    shard = fetch(url).then((res) => {
      if (res.ok) return res.json();
      if (res.status === 404) return {};
      throw new Error(`${url}: ${res.status}`);
    });
    shards.set(url, shard);
    shard.catch(() => shards.delete(url));
  }
  return (await shard)[id] ?? null;
}
