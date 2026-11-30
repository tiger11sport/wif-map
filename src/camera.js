// The first moment: a globe that turns, then eases down toward where the
// visitor is. "Where" is guessed from the browser's time zone, so nobody is
// asked for their location. Anything that already says where to look (a hash, a
// shared story or pitch) skips all of this and opens still.

/** Time-zone regions: [center, zoom], most specific first. */
const REGIONS = [
  {
    center: [-115, 38], zoom: 3.8,
    zones: ['America/Los_Angeles', 'America/Vancouver', 'America/Tijuana', 'America/Phoenix', 'America/Denver', 'America/Boise', 'America/Edmonton'],
  },
  {
    center: [-82, 39], zoom: 3.8,
    zones: ['America/New_York', 'America/Chicago', 'America/Toronto', 'America/Detroit', 'America/Halifax', 'America/Indiana/', 'America/Kentucky/'],
  },
  {
    center: [-90, 18], zoom: 3.6,
    zones: ['America/Mexico_City', 'America/Monterrey', 'America/Guatemala', 'America/Costa_Rica', 'America/Panama', 'America/El_Salvador', 'America/Tegucigalpa', 'America/Managua', 'America/Havana', 'America/Jamaica', 'America/Puerto_Rico', 'America/Santo_Domingo'],
  },
  {
    center: [-60, -18], zoom: 2.9,
    zones: ['America/Sao_Paulo', 'America/Argentina/', 'America/Bogota', 'America/Lima', 'America/Santiago', 'America/Caracas', 'America/Montevideo', 'America/La_Paz', 'America/Asuncion', 'America/Guayaquil'],
  },
  { center: [-95, 30], zoom: 2.6, zones: ['America/'] },
  { center: [10, 50], zoom: 3.4, zones: ['Europe/', 'Atlantic/Reykjavik', 'Atlantic/Canary', 'Atlantic/Madeira'] },
  { center: [20, 3], zoom: 2.8, zones: ['Africa/'] },
  {
    center: [45, 28], zoom: 3.6,
    zones: ['Asia/Dubai', 'Asia/Riyadh', 'Asia/Qatar', 'Asia/Tehran', 'Asia/Baghdad', 'Asia/Kuwait', 'Asia/Bahrain', 'Asia/Muscat', 'Asia/Jerusalem', 'Asia/Beirut', 'Asia/Amman', 'Asia/Damascus'],
  },
  { center: [78, 22], zoom: 3.6, zones: ['Asia/Kolkata', 'Asia/Calcutta', 'Asia/Karachi', 'Asia/Dhaka', 'Asia/Kathmandu', 'Asia/Colombo'] },
  {
    center: [115, 25], zoom: 2.9,
    zones: ['Asia/Tokyo', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Taipei', 'Asia/Manila', 'Asia/Bangkok', 'Asia/Singapore', 'Asia/Jakarta', 'Asia/Kuala_Lumpur', 'Asia/Ho_Chi_Minh'],
  },
  { center: [90, 35], zoom: 2.6, zones: ['Asia/'] },
  { center: [145, -28], zoom: 3.2, zones: ['Australia/', 'Pacific/Auckland'] },
];

/** {center: [lon, lat], zoom} for a time zone name, or null if it names no region. */
export function regionForTimeZone(tz) {
  if (!tz) return null;
  for (const r of REGIONS) {
    if (r.zones.some((z) => (z.endsWith('/') ? tz.startsWith(z) : tz === z))) return { center: [...r.center], zoom: r.zoom };
  }
  return null;
}

/** Where the map starts when it is going to open itself, for a window `width`
 *  pixels wide. The globe sits a way east of the visitor, so it has somewhere
 *  to turn from, and is sized to fill the window it is in. */
export function openingView(region, width) {
  const zoom = width < 600 ? 0.9 : width < 900 ? 1.3 : 2;
  return { center: [region ? region.center[0] + 40 : 0, 20], zoom };
}

const SPIN_DEG_PER_S = 3;
const SPIN_MS = 5000;
const HOLD_MS = 1200;
const EASE_MS = 3000;

/**
 * Turn the globe, then ease to the region. Sets window.__opening to one of
 * 'off' | 'spinning' | 'holding' | 'easing' | 'done' | 'stopped'.
 *
 * A fine pointer sees the globe turn for five seconds and then ease; with no
 * region it just turns. A touch screen holds still for a moment and eases once.
 * Reduced motion leaves it alone. Any touch, drag, scroll or key stops it for
 * good, as does any other flight of the camera, and a stopped globe stays
 * stopped.
 */
export function startOpening(map, { region, fine, reduced }) {
  const set = (s) => {
    window.__opening = s;
  };
  if (reduced || (!fine && !region)) {
    set('off');
    return { stop() {} };
  }

  let state;
  let frame = 0;
  let timer = 0;
  const container = map.getCanvasContainer();
  const events = ['mousedown', 'touchstart', 'wheel'];

  const finish = (next) => {
    state = next;
    set(next);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    for (const e of events) container.removeEventListener(e, stop);
    window.removeEventListener('keydown', stop);
  };

  function stop() {
    if (state === 'done' || state === 'stopped') return;
    if (state === 'easing') map.stop();
    finish('stopped');
  }
  for (const e of events) container.addEventListener(e, stop, { passive: true });
  window.addEventListener('keydown', stop);

  const ease = () => {
    state = 'easing';
    set('easing');
    map.once('moveend', () => {
      if (state === 'easing') finish('done');
    });
    map.easeTo({ center: region.center, zoom: region.zoom, duration: EASE_MS, essential: true });
  };

  if (fine) {
    state = 'spinning';
    set('spinning');
    const start = performance.now();
    let last = start;
    const turn = (now) => {
      // Something else is flying the camera (a story picked from the list, a
      // place found by search). setCenter below would cancel that flight, so
      // the turning gives way to it for good.
      if (map.isEasing()) return stop();
      const c = map.getCenter();
      const lng = c.lng - (SPIN_DEG_PER_S * (now - last)) / 1000;
      last = now;
      map.setCenter([((lng + 540) % 360) - 180, c.lat]);
      if (region && now - start >= SPIN_MS) return ease();
      frame = requestAnimationFrame(turn);
    };
    frame = requestAnimationFrame(turn);
  } else {
    state = 'holding';
    set('holding');
    timer = setTimeout(ease, HOLD_MS);
  }
  return { stop };
}
