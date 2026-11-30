// Story pins as pictures. From z10 a story is a small circle cut from its cover
// photo in a bone ring; below that it is the plain ring. Both are drawn here on
// a canvas and handed to MapLibre as map images, 96px square at pixel ratio 2.
//
// Nothing about a pin is amber: amber means "a pitch" everywhere on this map.

export const PIN_SIZE = 96;
const RING = 6;

function canvas() {
  const c = document.createElement('canvas');
  c.width = c.height = PIN_SIZE;
  return c;
}

/** The plain pin: a bone ring around a disc of the map's own ground. */
export function ringPin(ring, fill) {
  const c = canvas();
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const r = PIN_SIZE / 2;
  ctx.beginPath();
  ctx.arc(r, r, r - RING / 2, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = RING;
  ctx.strokeStyle = ring;
  ctx.stroke();
  return ctx.getImageData(0, 0, PIN_SIZE, PIN_SIZE);
}

/** A circle cut from the middle of `img`, in a bone ring. */
export function photoPin(img, ring) {
  const c = canvas();
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const r = PIN_SIZE / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(r, r, r - RING, 0, Math.PI * 2);
  ctx.clip();
  // Cover the circle: scale the shorter side to the full width and crop the rest.
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, RING, RING, PIN_SIZE - 2 * RING, PIN_SIZE - 2 * RING);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(r, r, r - RING / 2, 0, Math.PI * 2);
  ctx.lineWidth = RING;
  ctx.strokeStyle = ring;
  ctx.stroke();
  return ctx.getImageData(0, 0, PIN_SIZE, PIN_SIZE);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`${src} did not load`));
    img.src = src;
  });
}

/**
 * Answer MapLibre when a pin icon it needs is not there yet. Every story gets
 * the plain ring at once; one with a thumbnail swaps to its photo pin when the
 * picture arrives. A story with none, or whose thumbnail will not load, stays a
 * ring, so it is still a pin and still opens.
 *
 * `bySlug` maps slug to story ({thumb}); the icon is named `thumb-<slug>`.
 */
export function registerPins(map, bySlug, tokens) {
  const pending = new Set();
  const photos = new Map(); // icon id -> the loaded picture, once it has arrived
  let t = tokens;

  map.on('styleimagemissing', (e) => {
    if (!e.id.startsWith('thumb-') || pending.has(e.id)) return;
    pending.add(e.id);
    // Every pin starts as the plain ring, at once, so there is never a gap and
    // MapLibre never warns of a missing image. A photo replaces it when it lands.
    map.addImage(e.id, ringPin(t.story, t.land), { pixelRatio: 2 });
    const story = bySlug.get(e.id.slice('thumb-'.length));
    if (!story?.thumb) return;
    loadImage(story.thumb)
      .then((img) => {
        photos.set(e.id, img);
        map.updateImage(e.id, photoPin(img, t.story));
      })
      .catch(() => {});
  });

  return {
    /** Redraw every pin already on the map in a new set of tokens. */
    restyle(next) {
      t = next;
      for (const id of pending) {
        if (!map.hasImage(id)) continue;
        const img = photos.get(id);
        map.updateImage(id, img ? photoPin(img, t.story) : ringPin(t.story, t.land));
      }
    },
  };
}
