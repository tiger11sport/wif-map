import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@fontsource/newsreader/400.css';
import '@fontsource/newsreader/500.css';
import '@fontsource/newsreader/400-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import './tokens.css';
import './shell.css';
import './card.css';
import './submit.css';
import wordmark from './brand/wordmark.svg?raw';
import { buildStyle, readTokens } from './style.js';
import { loadManifest } from './data.js';
import { openingView, regionForTimeZone, startOpening } from './camera.js';
import { readParams, setParam, share } from './urlstate.js';
import { toast, toastLink } from './toast.js';
import { Filters, applyFilters } from './filters.js';
import { addPitchLayers } from './layers/pitches.js';
import { addRegions } from './layers/regions.js';
import { Readout } from './readout.js';
import { AsciiLens } from './ascii.js';
import { addStories } from './layers/stories.js';
import { addEndorsed, endorsementCard } from './layers/endorsed.js';
import { StoryCard } from './card.js';
import { StoryList } from './storylist.js';
import { SearchBox } from './search.js';
import { locate } from './nearme.js';
import { SubmitFlow } from './submit.js';
import { creditsFor, detailRows, linkOuts, loadDetail, osmUrl, titleOf } from './details.js';
import { decodeFid, encodeFid } from './ids.js';
import { currentTheme, hasChosen, setTheme } from './theme.js';
import { Coords } from './coords.js';
import { loadFeedback } from './feedback.js';

const STORIES_URL = '/data/stories.json';
const ENDORSED_URL = '/data/endorsements.json';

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
  // Asked for now, awaited later: the map must not wait on it, and a manifest
  // that fails to load costs only the pitch layers.
  const manifest = loadManifest();
  manifest.catch(() => {});
  const params = readParams(location.search);
  let view = params.view;

  // A hash, a story or a pitch already says where to look: the map opens there,
  // still. Otherwise it opens as a globe and moves itself (see camera.js).
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Read before the map writes its own camera into the address.
  const hadHash = location.hash.length > 1;
  const named = hadHash || params.story || params.pitch;
  const region = regionForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const start = openingView(named ? null : region, window.innerWidth);

  const map = new maplibregl.Map({
    container: 'map',
    style: buildStyle(readTokens(), { satelliteOn: view === 'satellite' }),
    center: start.center,
    zoom: start.zoom,
    // Every view is a link: MapLibre keeps #zoom/lat/lon in the address bar,
    // and reads it back when the page opens.
    hash: true,
    minZoom: 0.5,
    maxZoom: 18,
    // On a phone the credit folds into an (i) that opens it, so it does not
    // sit across the bottom of a small screen; the full line stays on a desktop.
    attributionControl: { compact: window.matchMedia('(max-width: 899px)').matches },
    dragRotate: false,
    pitchWithRotate: false,
  });

  map.touchZoomRotate.disableRotation();
  // MapLibre opens a compact credit until the map first moves, and decides it is
  // compact only once the style loads; ours starts folded.
  map.once('load', () =>
    document.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')?.classList.remove('maplibregl-compact-show')
  );
  window.__map = map;
  if (named) window.__opening = 'off';
  else startOpening(map, { region, fine, reduced });

  // The wordmark is the brand's own SVG, which paints in currentColor, so it takes the
  // ink color of whatever holds it.
  document.querySelector('.wif-brand__mark').innerHTML = wordmark.replace(/<\?xml[^>]*\?>\s*/, '');

  // On a desktop the panel covers the left of the map, and from 1100px the story
  // card covers the right when it is open, so the map's own center is the middle
  // of what is left. Flying to a place then puts it in view.
  const desktop = window.matchMedia('(min-width: 900px)');
  const wide = window.matchMedia('(min-width: 1100px)');
  const panelWidth = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--wif-panel-w'), 10);
  const CARD_WIDTH = 420;
  let cardOpen = false;
  // What loads late and has to be recolored when the theme changes.
  let storyPins = null;
  const paddingFor = (withCard) => ({
    left: desktop.matches ? panelWidth : 0,
    right: wide.matches && withCard ? CARD_WIDTH : 0,
    top: 0,
    bottom: 0,
  });
  map.setPadding(paddingFor(false));
  for (const q of [desktop, wide]) q.addEventListener('change', () => map.setPadding(paddingFor(cardOpen)));

  // The phone drawer.
  const panel = document.getElementById('panel');
  const handle = document.getElementById('panel-handle');
  const setDrawer = (open) => {
    panel.dataset.open = String(open);
    handle.setAttribute('aria-expanded', String(open));
  };
  handle.addEventListener('click', () => setDrawer(panel.dataset.open !== 'true'));
  // The drawer goes the way it is pushed: a swipe up on its handle or header
  // opens it, a swipe down closes it, and so does a tap on the map or Escape.
  panel.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#panel-body') && panel.dataset.open === 'true' && panel.querySelector('#panel-body').scrollTop > 0) return;
    if (!e.target.closest('#panel-handle, .wif-brand, #panel-body')) return;
    const from = e.clientY;
    // The finger leaves the drawer as it swipes, so the end is listened for on
    // the window.
    const end = (up) => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      const dy = up.type === 'pointerup' ? up.clientY - from : 0;
      if (Math.abs(dy) >= 40) setDrawer(dy < 0);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel.dataset.open === 'true' && !desktop.matches) setDrawer(false);
  });
  // A tap on the map is a tap off whatever is open over it. A pitch, a story or
  // an endorsement under the tap opens its own card, so those keep it open.
  map.on('click', (e) => {
    setDrawer(false);
    const layers = ['stories', 'stories-photo', 'endorsed', 'pitches-hit-areas', 'pitches-hit-points'].filter((l) => map.getLayer(l));
    if (!layers.length || !map.queryRenderedFeatures(e.point, { layers }).length) card.close();
  });

  // Pitches go in under WIF's own marks, whichever of those has loaded first.
  async function loadPitchLayer() {
    const m = await manifest;
    window.__manifest = m;
    window.__pitchCount = m.count;
    // A shared pitch needs only the shards, not the tiles.
    const restored = params.pitch ? restorePitch(m).catch((err) => console.warn('pitch link did not open:', err)) : null;
    // The readout needs only the boundaries and their counts, so a pitch file
    // that will not load does not take it down.
    addRegions(map, m)
      .then((names) => new Readout(document.getElementById('readout'), { map, names, total: m.count }))
      .catch((err) => console.warn('the readout did not load:', err));
    await addPitchLayers(map, m, readTokens());
    wirePitchClicks(m);
    await restored;
  }

  // The filters sit in the panel whether or not the pitches loaded; they act on
  // whichever pitch layers exist.
  new Filters(document.getElementById('filters'), async (state) => {
    try {
      await applyFilters(map, state, await manifest, readTokens());
    } catch (err) {
      console.warn('filters did not apply:', err);
    }
  });

  // Map / Satellite. The lens below reads `view` and stays off over imagery,
  // where sand and orange roofs would read as amber pitches.
  const buttons = document.querySelectorAll('.wif-views button');
  const setView = (next) => {
    view = next;
    if (map.getLayer('satellite')) {
      map.setLayoutProperty('satellite', 'visibility', view === 'satellite' ? 'visible' : 'none');
    }
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.view === view));
    document.body.classList.toggle('is-satellite', view === 'satellite');
    setParam('view', view === 'satellite' ? 'satellite' : null);
    window.__lens?.leave();
  };
  for (const b of buttons) b.addEventListener('click', () => setView(b.dataset.view));
  setView(view);
  window.__view = () => view;

  document.getElementById('nearme').addEventListener('click', () => locate(map, toast));

  // Light and dark. The map repaints in place; the lens takes the new colors
  // and, on a light map, runs its ramp the other way round.
  const themeButton = document.getElementById('theme');
  const syncTheme = () => themeButton.setAttribute('aria-checked', String(currentTheme() === 'light'));
  const applyTheme = (next, remember = true) => {
    setTheme(next, { map, parts: { stories: storyPins }, remember });
    if (window.__lens) {
      window.__lens.setColors(lensColors());
      window.__lens.light = next === 'light';
    }
    syncTheme();
  };
  themeButton.addEventListener('click', () => applyTheme(currentTheme() === 'light' ? 'dark' : 'light'));
  // Until the visitor chooses, the system decides, and may change its mind.
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
    if (!hasChosen()) applyTheme(e.matches ? 'light' : 'dark', false);
  });
  syncTheme();
  window.__theme = currentTheme;
  new Coords(document.getElementById('coords'), map);
  // A preview that others are testing can carry a feedback tab (see feedback.js).
  if (import.meta.env.VITE_FEEDBACK_REPO) loadFeedback(import.meta.env.VITE_FEEDBACK_REPO, currentTheme());
  const submit = new SubmitFlow(document.getElementById('submit'), { map });
  // The form takes the bottom of the screen, so whatever card is open slides away first.
  document.getElementById('add').addEventListener('click', () => {
    card.close();
    submit.open();
  });
  // A pitch card's "Suggest a correction or photo" arrives with the pitch and where it is.
  document.addEventListener('wif:suggest', (e) => {
    card.close();
    submit.open({ kind: 'correction', pitch: e.detail.id, lonLat: e.detail.lonLat });
  });
  document.getElementById('share').addEventListener('click', async () => {
    const how = await share(location.href);
    if (how === 'copied') toast('Link copied');
    else if (how === 'shown') toastLink(location.href);
  });

  // A card that is open names its story in the address, and the map shifts to
  // keep its middle clear of the card.
  const card = new StoryCard(document.getElementById('card'), {
    onStory: (story) => setParam('story', story ? story.slug : null),
    onToggle: (open) => {
      cardOpen = open;
      map.easeTo({ padding: paddingFor(open), duration: 260 });
    },
    onPitch: (id) => setParam('pitch', id),
    // The submission form (see submit.js) listens for this.
    onSuggest: (detail) => document.dispatchEvent(new CustomEvent('wif:suggest', { detail })),
  });

  // A pitch card: what the sources hold, or, if they hold nothing or cannot be
  // reached, the links and the credit all the same. `lngLat` is where the visitor
  // clicked, used when there is no record to say where the pitch is.
  async function showPitch(manifestValue, id, lngLat) {
    let detail = null;
    try {
      detail = await loadDetail(manifestValue, id);
    } catch (err) {
      console.warn('pitch details did not load:', err);
    }
    const at = detail?.c ?? (lngLat ? [lngLat.lng, lngLat.lat] : null);
    if (!at) return false;
    const name = detail?.osm?.name || detail?.overture?.name;
    card.openPitch({
      id,
      title: titleOf(detail),
      rows: detailRows(detail),
      photo: detail?.wikidata?.photo,
      links: linkOuts({ lon: at[0], lat: at[1], name }),
      osmUrl: osmUrl(id),
      credits: creditsFor(detail),
      lonLat: at,
    });
    return true;
  }

  // A pitch can be clicked from z12. A story pin or an endorsement on top of it
  // gets the click instead.
  function wirePitchClicks(manifestValue) {
    const hitLayers = ['pitches-hit-areas', 'pitches-hit-points'].filter((l) => map.getLayer(l));
    for (const layer of hitLayers) pointer(layer);
    map.on('click', (e) => {
      const marks = ['stories', 'stories-photo', 'endorsed'].filter((l) => map.getLayer(l));
      if (marks.length && map.queryRenderedFeatures(e.point, { layers: marks }).length) return;
      const hits = map.queryRenderedFeatures(e.point, { layers: hitLayers });
      const hit = hits.find((f) => f.layer.id === 'pitches-hit-areas') ?? hits[0];
      if (!hit) return;
      let id;
      try {
        id = decodeFid(hit.id);
      } catch {
        return;
      }
      showPitch(manifestValue, id, e.lngLat);
    });
  }

  // A shared link reopens its pitch. One naming a pitch that has no record, or
  // that is not a pitch id at all, opens the map and drops the dead parameter.
  async function restorePitch(manifestValue) {
    const id = params.pitch;
    let known = false;
    try {
      encodeFid(id);
      known = (await loadDetail(manifestValue, id)) !== null;
    } catch {
      known = false;
    }
    if (!known) return setParam('pitch', null);
    const detail = await loadDetail(manifestValue, id);
    if (!hadHash) map.jumpTo({ center: detail.c, zoom: 16 });
    await showPitch(manifestValue, id, null);
  }

  // Picking from the list: fly there, and open the card. The card goes first,
  // since opening it eases the map's padding and the flight below takes over.
  function pickStory(story) {
    card.open(story);
    map.flyTo({ center: [story.lon, story.lat], zoom: story.precision === 'precise' ? 12 : 4, padding: paddingFor(true) });
    setDrawer(false);
  }
  let endorsedRecords = [];
  function pickEndorsement(i) {
    const r = endorsedRecords[i];
    if (!r) return;
    card.open(endorsementCard(r));
    map.flyTo({ center: [r.lon, r.lat], zoom: 15, padding: paddingFor(true) });
    setDrawer(false);
  }
  const search = new SearchBox(document.getElementById('search'), {
    map,
    onStory: pickStory,
    // On a phone the box sits in the drawer's peek, with no room for its results.
    onOpen: () => {
      if (!desktop.matches) setDrawer(true);
    },
  });
  const list = new StoryList(document.getElementById('stories'), {
    onStory: pickStory,
    onEndorsed: (_record, i) => pickEndorsement(i),
  });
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
    const { all, bySlug, restyle } = await addStories(map, STORIES_URL, readTokens());
    storyPins = { restyle };
    list.setStories(all);
    search.setStories(all);
    // A card only, wherever the story is: the hook for tests and for a link.
    const open = (slug) => {
      const story = bySlug.get(slug);
      if (story) card.open(story);
    };
    // Stories that share a city share a coordinate, so a click can land on
    // several at once. One opens directly; more than one get a chooser.
    for (const layer of ['stories', 'stories-photo']) {
      map.on('click', layer, (e) => {
        const here = [...new Set(e.features.map((f) => f.properties.slug))].map((slug) => bySlug.get(slug)).filter(Boolean);
        if (here.length === 1) card.open(here[0]);
        else if (here.length > 1) card.choose(here, (story) => card.open(story));
      });
      pointer(layer);
    }
    window.__openStory = open;
    window.__pickStory = (slug) => bySlug.has(slug) && pickStory(bySlug.get(slug));
    window.__openFirstStory = () => open(all[0]?.slug);

    // A shared link reopens its story. One that names a story we no longer
    // have opens the map and drops the dead parameter.
    if (params.story) {
      const story = bySlug.get(params.story);
      if (!story) setParam('story', null);
      else {
        if (!hadHash) map.jumpTo({ center: [story.lon, story.lat], zoom: story.precision === 'precise' ? 12 : 4 });
        card.open(story);
      }
    }
  }

  async function loadEndorsedLayer() {
    const endorsed = await addEndorsed(map, ENDORSED_URL, readTokens());
    endorsedRecords = endorsed;
    list.setEndorsed(endorsed);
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
  if (!fine || reduced) return;

  document.body.classList.add('is-ascii');
  const overlay = document.getElementById('ascii');
  // The lens draws with a canvas font, which the browser does not fetch on its
  // own the way it does for a font that text on the page uses.
  document.fonts.load('600 12px "IBM Plex Mono"');
  const lens = new AsciiLens(map, overlay, { colors: lensColors() });
  lens.light = currentTheme() === 'light';
  lens.resize();
  window.__lens = lens;
  // The lens reads each frame as the map paints it.
  map.on('render', () => lens.onRender());

  const host = document.getElementById('map');
  host.addEventListener('pointermove', (e) => {
    if (view === 'satellite') return;
    const r = host.getBoundingClientRect();
    lens.move(e.clientX - r.left, e.clientY - r.top);
  });
  host.addEventListener('pointerleave', () => lens.leave());
  window.addEventListener('resize', () => lens.resize());
}

boot();
