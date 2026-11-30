// Where the middle of the map is, and what time it is there: "34.0522° N ·
// 118.2437° W · 3:42 PM PST". The clock follows the real time zone under the
// center, daylight saving and all, so crossing a border changes the hour. The
// zone lookup is a small offline table loaded after the map, so the line starts
// with coordinates and gains the time a moment later.

const formatters = new Map();
const clock = (zone) => {
  if (!formatters.has(zone)) {
    formatters.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }));
  }
  return formatters.get(zone);
};

/** 118.2437 west is "118.2437° W". Longitude is wrapped, so a globe turned past 180 still reads. */
export function degrees(value, [positive, negative], places = 4) {
  return `${Math.abs(value).toFixed(places)}° ${value >= 0 ? positive : negative}`;
}

export const wrapLng = (lng) => (Math.abs(lng) <= 180 ? lng : ((((lng + 180) % 360) + 360) % 360) - 180);

/** The time at a place, or null when its zone is unknown. */
export function timeAt(zone, now = new Date()) {
  if (!zone) return null;
  try {
    return clock(zone).format(now);
  } catch {
    return null;
  }
}

export class Coords {
  constructor(root, map, { lookup } = {}) {
    this.root = root;
    this.map = map;
    this.lookup = lookup ?? null;
    this.frame = 0;
    this.last = '';
    map.on('move', () => this.schedule());
    // The minute turns whether or not the map moves.
    setInterval(() => this.render(), 15_000);
    if (!lookup) {
      import('tz-lookup')
        .then((m) => {
          this.lookup = m.default ?? m;
          this.render();
        })
        .catch(() => {});
    }
    this.render();
  }

  schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  zoneAt(lat, lng) {
    try {
      return this.lookup?.(lat, lng) ?? null;
    } catch {
      return null;
    }
  }

  render() {
    const c = this.map.getCenter();
    const lng = wrapLng(c.lng);
    const parts = [degrees(c.lat, ['N', 'S']), degrees(lng, ['E', 'W'])];
    const time = timeAt(this.zoneAt(c.lat, lng));
    if (time) parts.push(time);
    const key = parts.join('|');
    if (key === this.last) return;
    this.last = key;
    this.root.replaceChildren(
      ...parts.map((text) => Object.assign(document.createElement('span'), { textContent: text }))
    );
  }
}
