// One box for places and for WIF's own stories.
//
// Places come from Photon, Komoot's open geocoder built on OpenStreetMap and
// made for search-as-you-type (Nominatim's usage policy forbids that from a
// public site). It is asked for three letters or more, 250ms after the last key,
// with each new question dropping the one before, and given four seconds.
// Stories are matched here, locally, so they show at once and never wait on the
// network, and they come first.

const PHOTON = 'https://photon.komoot.io/api/';
const MIN_CHARS = 3;
const DEBOUNCE_MS = 250;
const TIMEOUT_MS = 4000;
const UNAVAILABLE = 'Place search is unavailable right now.';

/** Lowercase, without accents, so "sao paulo" finds "São Paulo". */
const plain = (s) => (s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Stories whose title or place contains what was typed, titles first. */
export function matchStories(stories, q, limit = 5) {
  const needle = plain(q);
  if (!needle) return [];
  const byTitle = [];
  const byPlace = [];
  for (const s of stories) {
    if (plain(s.title).includes(needle)) byTitle.push(s);
    else if (plain(s.location).includes(needle)) byPlace.push(s);
  }
  return [...byTitle, ...byPlace].slice(0, limit);
}

/**
 * Photon's GeoJSON as [{name, detail, center: [lon, lat], extent?: [w, s, e, n]}].
 * Photon gives an extent as [minLon, maxLat, maxLon, minLat] and only for places
 * that are an area (a city, not a shop).
 */
export function placesFrom(json) {
  const places = [];
  for (const f of json?.features ?? []) {
    const p = f.properties ?? {};
    const name = p.name || p.street;
    const at = f.geometry?.coordinates;
    if (!name || !at) continue;
    const place = {
      name,
      detail: [p.city && p.city !== name ? p.city : null, p.state, p.country].filter(Boolean).join(', '),
      center: [at[0], at[1]],
    };
    if (p.extent) {
      const [west, north, east, south] = p.extent;
      place.extent = [west, south, east, north];
    }
    places.push(place);
  }
  return places;
}

/** Ask Photon. `lat` and `lon` lean the answers toward where the map is looking. */
export async function photon(q, { lat, lon, signal } = {}) {
  const url = new URL(PHOTON);
  url.searchParams.set('q', q);
  url.searchParams.set('limit', '5');
  url.searchParams.set('lang', 'en');
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    url.searchParams.set('lat', lat.toFixed(3));
    url.searchParams.set('lon', lon.toFixed(3));
  }
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Photon answered ${res.status}`);
  return placesFrom(await res.json());
}

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

export class SearchBox {
  /**
   * @param root      the #search element
   * @param map       the MapLibre map, to fly it and to bias Photon toward
   * @param onStory   called with a story picked from the list
   * @param onOpen    called when the box is used, so a phone can open its drawer
   */
  constructor(root, { map, onStory, onOpen = () => {}, stories = [] }) {
    this.map = map;
    this.onStory = onStory;
    this.onOpen = onOpen;
    this.stories = stories;
    this.places = [];
    this.status = 'idle'; // idle | searching | done | failed
    this.items = [];
    this.active = -1;
    this.open = false;
    this.seq = 0;
    this.timer = 0;
    this.controller = null;

    this.input = el('input', {
      type: 'search',
      role: 'combobox',
      'aria-label': 'Search places and stories',
      'aria-autocomplete': 'list',
      'aria-expanded': 'false',
      'aria-controls': 'wif-search-list',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      placeholder: 'Search a place or a story',
      class: 'wif-search__input',
    });
    this.list = el('ul', { id: 'wif-search-list', role: 'listbox', class: 'wif-search__list', hidden: '' });
    this.note = el('p', { class: 'wif-search__note', role: 'status' });
    const wrap = el('div', { class: 'wif-search' });
    wrap.append(this.input, this.list, this.note);
    root.replaceChildren(wrap);

    this.input.addEventListener('input', () => this.onInput());
    this.input.addEventListener('focus', () => this.onOpen());
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    wrap.addEventListener('focusout', (e) => {
      if (!wrap.contains(e.relatedTarget)) this.close();
    });
  }

  setStories(stories) {
    this.stories = stories;
    if (this.input.value.trim()) this.render();
  }

  onInput() {
    const q = this.input.value.trim();
    clearTimeout(this.timer);
    this.seq++;
    this.controller?.abort();
    this.places = [];
    this.open = true;
    if (q.length < MIN_CHARS) {
      this.status = 'idle';
    } else {
      this.status = 'searching';
      this.timer = setTimeout(() => this.askPhoton(q), DEBOUNCE_MS);
    }
    this.render();
  }

  async askPhoton(q) {
    const id = ++this.seq;
    this.controller?.abort();
    const controller = (this.controller = new AbortController());
    // One controller that a newer question or the clock can abort. AbortSignal.any
    // and .timeout would do it in one line, but older browsers lack both.
    const clock = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const c = this.map.getCenter();
      const places = await photon(q, { lat: c.lat, lon: c.lng, signal: controller.signal });
      if (id !== this.seq) return;
      this.places = places;
      this.status = 'done';
    } catch {
      // A newer question has taken over: say nothing about this one.
      if (id !== this.seq) return;
      this.places = [];
      this.status = 'failed';
    } finally {
      clearTimeout(clock);
    }
    this.render();
  }

  render() {
    const q = this.input.value.trim();
    const stories = matchStories(this.stories, q);
    this.items = [
      ...stories.map((story) => ({ kind: 'story', label: story.title || story.location, detail: story.location, story })),
      ...this.places.map((place) => ({ kind: 'place', label: place.name, detail: place.detail, place })),
    ];
    this.active = Math.min(this.active, this.items.length - 1);
    const shown = this.open && this.items.length > 0;

    this.list.replaceChildren(
      ...this.items.map((item, i) => {
        const li = el('li', { id: `wif-search-${i}`, role: 'option', tabindex: '-1', class: 'wif-search__option', 'data-kind': item.kind, 'aria-selected': String(i === this.active) });
        li.append(el('span', { class: 'wif-search__label' }, item.label));
        if (item.detail) li.append(el('span', { class: 'wif-search__detail' }, item.detail));
        li.addEventListener('mousedown', (e) => e.preventDefault());
        li.addEventListener('click', () => this.pick(item));
        return li;
      })
    );
    this.list.hidden = !shown;
    this.input.setAttribute('aria-expanded', String(shown));
    if (shown && this.active >= 0) this.input.setAttribute('aria-activedescendant', `wif-search-${this.active}`);
    else this.input.removeAttribute('aria-activedescendant');

    if (this.status === 'failed') this.note.textContent = UNAVAILABLE;
    else if (q && !this.items.length && this.status !== 'searching') this.note.textContent = 'No matches.';
    else this.note.textContent = '';
  }

  close() {
    this.open = false;
    this.active = -1;
    this.render();
  }

  onKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!this.items.length) return;
      e.preventDefault();
      this.open = true;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      this.active = (this.active + step + this.items.length) % this.items.length;
      this.render();
    } else if (e.key === 'Enter') {
      const item = this.items[this.active >= 0 ? this.active : 0];
      if (item && this.open) {
        e.preventDefault();
        this.pick(item);
      }
    } else if (e.key === 'Escape' && this.open) {
      e.preventDefault();
      e.stopPropagation();
      this.close();
    }
  }

  pick(item) {
    this.input.value = item.label;
    this.close();
    if (item.kind === 'story') return this.onStory(item.story);
    const { center, extent } = item.place;
    if (extent) this.map.fitBounds([[extent[0], extent[1]], [extent[2], extent[3]]], { padding: 40, maxZoom: 15 });
    else this.map.flyTo({ center, zoom: 13 });
  }
}
