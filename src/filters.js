// Filters for the pitches: floodlit, a surface, public only, and a faint layer of the pitches
// nobody has said a sport for. They live in the panel, and act on every layer
// that shows or answers for a pitch.
import { filterExpression } from './filterexpr.js';
import { addUntagged, BASE_FILTERS, PITCH_LAYERS } from './layers/pitches.js';

const SURFACES = [
  ['all', 'All'],
  ['grass', 'Grass'],
  ['artificial', 'Artificial'],
  ['other', 'Other'],
];

function chip(label, attrs = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'wif-chip';
  b.textContent = label;
  b.setAttribute('aria-pressed', 'false');
  for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
  return b;
}

/** The filter controls. `onChange(state)` is called with the live state after each change. */
export class Filters {
  constructor(root, onChange) {
    this.state = { lit: false, surface: 'all', untagged: false, publicOnly: false };
    this.onChange = onChange;

    const surface = document.createElement('div');
    surface.className = 'wif-filters__row';
    surface.setAttribute('role', 'group');
    surface.setAttribute('aria-label', 'Surface');
    this.surfaceButtons = new Map(
      SURFACES.map(([value, label]) => {
        const b = chip(label);
        b.addEventListener('click', () => this.set({ surface: value }));
        surface.append(b);
        return [value, b];
      })
    );

    const toggles = document.createElement('div');
    toggles.className = 'wif-filters__row';
    this.lit = chip('Floodlit');
    this.lit.addEventListener('click', () => this.set({ lit: !this.state.lit }));
    this.untagged = chip('Untagged pitches', { title: 'Also show pitches with no sport tagged, faintly' });
    this.untagged.addEventListener('click', () => this.set({ untagged: !this.state.untagged }));
    this.publicOnly = chip('Public only', { title: 'Hide pitches marked private, such as stadiums and school grounds' });
    this.publicOnly.addEventListener('click', () => this.set({ publicOnly: !this.state.publicOnly }));
    toggles.append(this.lit, this.publicOnly, this.untagged);

    const wrap = document.createElement('div');
    wrap.className = 'wif-filters';
    wrap.append(surface, toggles);
    root.replaceChildren(wrap);
    this.paint();
  }

  set(change) {
    Object.assign(this.state, change);
    this.paint();
    this.onChange(this.state);
  }

  paint() {
    for (const [value, b] of this.surfaceButtons) b.setAttribute('aria-pressed', String(this.state.surface === value));
    this.lit.setAttribute('aria-pressed', String(this.state.lit));
    this.untagged.setAttribute('aria-pressed', String(this.state.untagged));
    this.publicOnly.setAttribute('aria-pressed', String(this.state.publicOnly));
  }
}

/**
 * Put the chosen filters on every pitch layer that exists. The untagged layer
 * is fetched the first time it is switched on, and only hidden after that.
 * `state` is the live object, so a toggle flipped while the file is still
 * arriving is honored when it lands.
 */
export async function applyFilters(map, state, manifest, tokens) {
  const user = filterExpression(state);
  for (const id of PITCH_LAYERS) {
    if (!map.getLayer(id)) continue;
    map.setFilter(id, BASE_FILTERS[id] ? ['all', BASE_FILTERS[id], user] : user);
  }
  if (state.untagged) {
    await addUntagged(map, manifest, tokens);
    if (map.getLayer('untagged-dots')) map.setLayoutProperty('untagged-dots', 'visibility', state.untagged ? 'visible' : 'none');
  } else if (map.getLayer('untagged-dots')) {
    map.setLayoutProperty('untagged-dots', 'visibility', 'none');
  }
}
