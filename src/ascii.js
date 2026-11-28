// An ASCII lens over the live map.
//
// The map underneath is drawn normally and stays legible. As the cursor moves,
// the area around it resolves into characters: we read the map's own canvas,
// average each cell, and draw a character whose weight matches that cell's
// brightness. So the lens is a transcription of exactly what is beneath it,
// not a separate picture. It fades in on movement and back out when the cursor
// settles or leaves.
//
// Pitches are found by color: they are the only amber thing on the map, so a
// cell with any amber pixel in it gets the pitch glyph. That costs the same
// whether there are three thousand pitches on screen or three million.

import { readCell } from './cell.js';

const RAMP = '.:-=+*#@';

// Cells dimmer than this stay empty. Without a floor, anti-aliased road edges
// put a character in almost every cell and the lens reads as noise.
const FLOOR = 0.12;

const FADE_IN = 90; // ms to reach full strength while moving
const HOLD = 420; // ms at full strength after the cursor stops
const FADE_OUT = 620;

export class AsciiLens {
  constructor(map, canvas, opts = {}) {
    this.map = map;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cell = opts.cell ?? 11;
    this.font = opts.font ?? '600 12px "IBM Plex Mono", ui-monospace, monospace';
    this.glyph = opts.glyph ?? 'O';
    this.radius = opts.radius ?? 170;
    this.colors = opts.colors ?? {};

    this.buf = document.createElement('canvas');
    this.bufCtx = this.buf.getContext('2d', { willReadFrequently: true });

    this.x = -1;
    this.y = -1;
    this.lastMove = 0;
    this.active = false;
    this.strength = 0;
    this.seed = 0;

    this._raf = null;
    this._loop = this._loop.bind(this);
  }

  setColors(colors) {
    this.colors = colors;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cols = Math.ceil(w / this.cell);
    this.rows = Math.ceil(h / this.cell);
    // Big enough for the lens's bounding box at one sample per CSS pixel.
    const side = (Math.ceil((this.radius * 2) / this.cell) + 2) * this.cell;
    this.buf.width = side;
    this.buf.height = side;
  }

  move(x, y) {
    this.x = x;
    this.y = y;
    this.lastMove = performance.now();
    this.active = true;
    this.start();
  }

  leave() {
    this.active = false;
    this.start();
  }

  start() {
    if (!this._raf) this._raf = requestAnimationFrame(this._loop);
  }

  _loop(now) {
    this._raf = null;
    const since = now - this.lastMove;

    let target = 0;
    if (this.active) target = since < HOLD ? 1 : Math.max(0, 1 - (since - HOLD) / FADE_OUT);

    // Rise quickly, fall at the rate the target sets.
    this.strength += (target - this.strength) * (target > this.strength ? 1 / (FADE_IN / 16) : 0.25);
    if (this.strength < 0.01 && target === 0) {
      this.strength = 0;
      this.clear();
      return;
    }

    this.seed++;
    this.draw();
    this.start();
  }

  clear() {
    this.ctx.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
  }

  draw() {
    const src = this.map.getCanvas();
    if (!src.width || !this.cols || this.strength <= 0) return;

    const ctx = this.ctx;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);

    const R = this.radius;
    const cx = this.x;
    const cy = this.y;

    // Only the lens area is sampled, so a big map costs no more than a small one.
    const c0 = Math.max(0, Math.floor((cx - R) / this.cell));
    const c1 = Math.min(this.cols - 1, Math.ceil((cx + R) / this.cell));
    const r0 = Math.max(0, Math.floor((cy - R) / this.cell));
    const r1 = Math.min(this.rows - 1, Math.ceil((cy + R) / this.cell));
    if (c1 < c0 || r1 < r0) return;

    // The WebGL drawing buffer is empty unless a frame was just rendered, even
    // with preserveDrawingBuffer. Force one so there is something to read.
    this.map.redraw();

    // Copy just the lens's bounding box out of the map, at one sample per CSS
    // pixel, so a small pitch dot survives into the cell it sits in.
    const cell = this.cell;
    const scale = src.width / src.clientWidth;
    const bx = c0 * cell;
    const by = r0 * cell;
    const bw = Math.min((c1 - c0 + 1) * cell, w - bx);
    const bh = Math.min((r1 - r0 + 1) * cell, h - by);
    if (bw <= 0 || bh <= 0) return;
    this.bufCtx.clearRect(0, 0, this.buf.width, this.buf.height);
    this.bufCtx.drawImage(src, bx * scale, by * scale, bw * scale, bh * scale, 0, 0, bw, bh);
    const data = this.bufCtx.getImageData(0, 0, bw, bh).data;

    // A soft veil so the characters read against the map they sit on.
    const veil = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    const wash = this.colors.veil || '8 9 11';
    // Nearly opaque in the middle: inside the lens the drawn map gives way to
    // the characters, instead of the two competing.
    veil.addColorStop(0, `rgb(${wash} / ${0.97 * this.strength})`);
    veil.addColorStop(0.55, `rgb(${wash} / ${0.93 * this.strength})`);
    veil.addColorStop(0.85, `rgb(${wash} / ${0.55 * this.strength})`);
    veil.addColorStop(1, `rgb(${wash} / 0)`);
    ctx.fillStyle = veil;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    ctx.font = this.font;
    ctx.textBaseline = 'top';

    const ink = this.colors.ink || '#9aa39a';
    const accent = this.colors.accent || '#ffb000';

    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const x = col * cell;
        const y = row * cell;
        const dx = x + cell / 2 - cx;
        const dy = y + cell / 2 - cy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > R) continue;

        // Solid through most of the lens, feathered only at the rim.
        const falloff = Math.min(1, (1 - d / R) * 3.2);
        const alpha = falloff * this.strength;
        if (alpha < 0.06) continue;

        const lx = x - bx;
        const ly = y - by;
        const cw = Math.min(cell, bw - lx);
        const chh = Math.min(cell, bh - ly);
        if (cw <= 0 || chh <= 0) continue;
        const { pitch, lum } = readCell(data, bw, lx, ly, cw, chh);

        let ch;
        let color;
        if (pitch) {
          ch = this.glyph;
          color = accent;
        } else {
          if (lum < FLOOR) continue;
          const t = Math.min(1, (lum - FLOOR) / (0.72 - FLOOR));
          ch = RAMP[Math.min(RAMP.length - 1, Math.round(t * (RAMP.length - 1)))];
          color = ink;
        }

        // Cells at the rim flicker between characters as the lens passes over.
        if (falloff < 0.4 && ((col * 31 + row * 17 + this.seed) % 11 === 0)) {
          ch = RAMP[1 + ((col + row + this.seed) % (RAMP.length - 1))];
        }

        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.fillText(ch, x, y);
      }
    }
    ctx.globalAlpha = 1;
  }
}
