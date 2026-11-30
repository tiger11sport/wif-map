// A readout in a corner of the map that names the region at the center of the
// screen and counts its pitches: "Europe 312,000" at world zoom, "England
// 20,000" a few zooms in. The name crossfades and the number counts to its new
// value, unless the visitor has asked for reduced motion.

const COUNTRY_FROM = 3;
const REGION_FROM = 5.5;
const THROTTLE_MS = 150;
const COUNT_MS = 600;

/** What the readout is naming at this zoom. */
export function levelFor(zoom) {
  return zoom >= REGION_FROM ? 'region' : zoom >= COUNTRY_FROM ? 'country' : 'continent';
}

/**
 * The key to read, given the keys found under the center of the screen. A zoom
 * reads its own level if that place has pitches; one that has none reads as the
 * next level up, and failing that the whole world.
 *
 * @param names  regions.json: {key: {name, n}}
 * @param found  {continent, country, region}, any of which may be missing
 */
export function pickKey(names, level, found) {
  const chain = { region: ['region', 'country', 'continent'], country: ['country', 'continent'], continent: ['continent'] }[level];
  for (const kind of chain) {
    const key = found[kind];
    if (key && names[key]) return key;
  }
  return 'world';
}

export const pitchesLabel = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'pitch' : 'pitches'}`;

const easeOut = (t) => 1 - (1 - t) ** 3;

function el(tag, cls, attrs = {}) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export class Readout {
  /**
   * @param root   the #readout element
   * @param map    the MapLibre map
   * @param names  regions.json
   * @param total  the world count, used if regions.json has none
   */
  constructor(root, { map, names, total }) {
    this.map = map;
    this.names = { world: { name: 'The world', n: total }, ...names };
    this.key = null;
    this.shown = 0;
    this.raf = 0;
    this.last = 0;
    this.timer = 0;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.lines = [el('span'), el('span')];
    this.nameBox = el('div', 'wif-readout__name');
    this.nameBox.append(...this.lines);
    this.countBox = el('div', 'wif-readout__count');
    const visible = el('div', 'wif-readout', { 'aria-hidden': 'true' });
    visible.append(this.nameBox, this.countBox);
    // The visible readout changes while the map moves; this says it once, when it stops.
    this.status = el('span', 'wif-sr', { role: 'status' });
    root.replaceChildren(visible, this.status);

    map.on('move', () => this.throttled());
    // At rest, look again and say it once. The boundary tiles arrive after the
    // first look, so a settled map (idle) can know more than a stopped one did.
    const atRest = () => {
      this.update();
      this.announce();
    };
    map.on('moveend', atRest);
    map.on('idle', atRest);
    atRest();
  }

  announce() {
    const { name, n } = this.names[this.key];
    const text = `${name}, ${pitchesLabel(n)}`;
    if (this.status.textContent !== text) this.status.textContent = text;
  }

  /** Run at most every 150ms while moving, with a last run when it settles. */
  throttled() {
    const wait = THROTTLE_MS - (performance.now() - this.last);
    clearTimeout(this.timer);
    if (wait <= 0) this.update();
    else this.timer = setTimeout(() => this.update(), wait);
  }

  /** Which keys are under the middle of the screen: the middle of the padded map, not of the window. */
  found() {
    const map = this.map;
    const layers = ['regions-admin1', 'regions-countries'].filter((l) => map.getLayer(l));
    if (!layers.length) return {};
    const p = map.project(map.getCenter());
    const found = {};
    for (const f of map.queryRenderedFeatures([p.x, p.y], { layers })) {
      found.region ??= f.properties.a1;
      found.country ??= f.properties.a0;
      found.continent ??= f.properties.c;
    }
    return found;
  }

  update() {
    this.last = performance.now();
    const key = pickKey(this.names, levelFor(this.map.getZoom()), this.found());
    if (key === this.key) return;
    const first = this.key === null;
    this.key = key;
    const { name, n } = this.names[key];
    this.setName(name, first);
    this.countTo(n, first);
  }

  /** Put the name on whichever line is hidden and fade the two over each other. */
  setName(text, instant) {
    const [a, b] = this.lines;
    const current = a.classList.contains('is-shown') ? a : b;
    const next = current === a ? b : a;
    next.textContent = text;
    if (instant) next.style.transition = 'none';
    next.classList.add('is-shown');
    current.classList.remove('is-shown');
    if (instant) requestAnimationFrame(() => (next.style.transition = ''));
  }

  countTo(target, instant) {
    cancelAnimationFrame(this.raf);
    const from = this.shown;
    if (instant || this.reduced || from === target) {
      this.shown = target;
      this.countBox.textContent = pitchesLabel(target);
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / COUNT_MS);
      this.shown = Math.round(from + (target - from) * easeOut(t));
      this.countBox.textContent = pitchesLabel(this.shown);
      if (t < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}
