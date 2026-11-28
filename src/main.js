import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './tokens.css';
import './directions.css';
import './card.css';
import { Protocol, PMTiles } from 'pmtiles';
import { buildStyle, buildPitches, readTokens, DIRECTIONS } from './style.js';
import { AsciiLens } from './ascii.js';
import { addStories } from './layers/stories.js';
import { addEndorsed, endorsementCard } from './layers/endorsed.js';
import { StoryCard } from './card.js';

const STORIES_URL = '/data/stories.json';
const ENDORSED_URL = '/data/endorsements.json';

const COORDS_URL = '/data/pitches.json';
const TILES_URL = `${location.origin}/data/pitches.pmtiles`;

/**
 * The compact file is a bare [[lon, lat], ...] array. One MultiPoint feature
 * holds them all, so MapLibre builds a single object rather than one per pitch.
 */
async function loadCoords() {
  const coords = await fetch(COORDS_URL).then((r) => r.json());
  return {
    count: coords.length,
    pitches: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: coords } }],
    },
  };
}

/**
 * Tiles load on demand. Nothing waits on them: if the tile file is missing or
 * slow, the map, the basemap and the stories still come up, and only the
 * pitch dots are absent. The total count comes from tippecanoe's own stats,
 * read afterwards and only for the record.
 */
function loadTiles() {
  const protocol = new Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);
  const archive = new PMTiles(TILES_URL);
  protocol.add(archive);
  // The layer is only added once the file has answered at all.
  const ready = archive.getHeader();
  const count = archive
    .getMetadata()
    .then((meta) => meta?.tilestats?.layers?.[0]?.count ?? 0)
    .catch(() => 0);
  return { count, ready, url: TILES_URL };
}

/** ?style=N picks a ground; the default is the legible dark map. */
function applyDirection() {
  const n = new URLSearchParams(location.search).get('style') || '1';
  document.documentElement.setAttribute('data-direction', n);
  return n;
}

/** #zoom/lat/lon, so a screenshot run can ask for an exact view. */
function hashView() {
  const m = location.hash.match(/^#(-?[\d.]+)\/(-?[\d.]+)\/(-?[\d.]+)$/);
  if (!m) return { center: [-118.24, 34.05], zoom: 3 };
  return { zoom: parseFloat(m[1]), center: [parseFloat(m[3]), parseFloat(m[2])] };
}

function lensColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (n) => css.getPropertyValue(n).trim();
  return {
    ink: v('--wif-ascii-ink'),
    accent: v('--wif-ascii-accent'),
    veil: v('--wif-ascii-veil'),
  };
}

async function boot() {
  const n = applyDirection();
  const direction = DIRECTIONS[n] || 'constellation';
  // Tiles by default: measured at world zoom on a phone, 131 KB against 5.3 MB
  // for the single coordinates file, and 33-60 MB of memory against 86 MB.
  // ?data=coords stays as the no-tile-hosting fallback.
  const kind = new URLSearchParams(location.search).get('data') === 'coords' ? 'coords' : 'tiles';
  const loaded = kind === 'tiles' ? loadTiles() : await loadCoords();
  const data = { kind, ...loaded };
  const { center, zoom } = hashView();

  const map = new maplibregl.Map({
    container: 'map',
    style: buildStyle(readTokens(), direction),
    center,
    zoom,
    minZoom: 1,
    maxZoom: 18,
    attributionControl: { compact: false },
    dragRotate: false,
    pitchWithRotate: false,
    // The lens reads pixels back out of the map canvas.
    preserveDrawingBuffer: true,
  });

  map.touchZoomRotate.disableRotation();
  window.__map = map;
  window.__dataKind = kind;
  Promise.resolve(data.count).then((n) => {
    window.__pitchCount = n;
  });

  // Pitches go in under WIF's own marks, whichever of those has loaded first.
  async function loadPitchLayer() {
    if (data.ready) await data.ready;
    const { source, layer } = buildPitches(readTokens(), data, direction);
    map.addSource('pitches', source);
    const before = ['endorsed', 'stories-ground'].find((id) => map.getLayer(id));
    map.addLayer(layer, before);
  }

  const card = new StoryCard(document.getElementById('card'));
  const pointer = (layer) => {
    map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
  };
  // Each layer loads on its own: a failed file costs only what it carries.
  // A flag is set on the first idle after its layer settles, either way.
  const settle = (flag) => {
    map.once('idle', () => (window[flag] = true));
    map.triggerRepaint();
  };

  async function loadStoryLayer() {
    const stories = await addStories(map, STORIES_URL, readTokens());
    const open = (slug) => {
      const story = stories.get(slug);
      if (story) card.open(story);
    };
    // Stories that share a city share a coordinate, so a click can land on
    // several at once. One opens directly; more than one get a chooser.
    map.on('click', 'stories', (e) => {
      const here = [...new Set(e.features.map((f) => f.properties.slug))]
        .map((slug) => stories.get(slug))
        .filter(Boolean);
      if (here.length === 1) card.open(here[0]);
      else if (here.length > 1) card.choose(here, (story) => card.open(story));
    });
    pointer('stories');
    window.__openStory = open;
    window.__openFirstStory = () => open(stories.keys().next().value);
  }

  async function loadEndorsedLayer() {
    const endorsed = await addEndorsed(map, ENDORSED_URL, readTokens());
    const openEndorsement = (i) => endorsed[i] && card.open(endorsementCard(endorsed[i]));
    map.on('click', 'endorsed', (e) => openEndorsement(e.features[0].properties.i));
    pointer('endorsed');
    window.__openEndorsement = openEndorsement;
  }

  map.on('load', () => {
    loadPitchLayer()
      .catch((err) => console.warn('pitches did not load:', err))
      .finally(() => settle('__mapIdle'));
    loadStoryLayer()
      .catch((err) => console.warn('stories did not load:', err))
      .finally(() => settle('__storiesReady'));
    loadEndorsedLayer()
      .catch((err) => console.warn('endorsements did not load:', err))
      .finally(() => settle('__endorsedReady'));
  });

  // The lens only appears where the cursor is, so a touch device — which has
  // no hover — gets the map on its own, which is the whole point of making the
  // base map legible.
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fine || reduced) return;

  document.body.classList.add('is-ascii');
  const overlay = document.getElementById('ascii');
  const lens = new AsciiLens(map, overlay, { colors: lensColors() });
  lens.resize();
  window.__lens = lens;

  const host = document.getElementById('map');
  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    lens.move(e.clientX - r.left, e.clientY - r.top);
  });
  host.addEventListener('pointerleave', () => lens.leave());
  window.addEventListener('resize', () => lens.resize());
}

boot();
