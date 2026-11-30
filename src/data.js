// Where the data is. The browser reads one small manifest, which names this
// month's files; every file is under /data/<version>/ and never changes in
// place, so a range request can never mix bytes of an old file with a new one.
import maplibregl from 'maplibre-gl';
import { Protocol, PMTiles } from 'pmtiles';

export async function loadJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

export const loadManifest = (url = '/data/manifest.json') => loadJson(url);

let protocol = null;

/**
 * Make a .pmtiles file readable as a `pmtiles://` source. One shared protocol
 * serves every archive. Resolves with the archive's header once the file has
 * answered at all, and rejects if it has not, so a missing file costs only its
 * own layer and never stops the style from loading.
 */
export function registerPmtiles(path) {
  if (!protocol) {
    protocol = new Protocol();
    maplibregl.addProtocol('pmtiles', protocol.tile);
  }
  const url = new URL(path, location.origin).href;
  const archive = new PMTiles(url);
  protocol.add(archive);
  return archive.getHeader().then(() => `pmtiles://${url}`);
}
