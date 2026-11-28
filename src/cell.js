// Read one character cell out of a block of map pixels.

/** Amber, and nothing else on this map is. */
export function isAmber(r, g, b) {
  return r > 150 && g > 70 && g < r * 0.85 && b < g * 0.7;
}

/**
 * Brightness is the cell's average, so roads and coast read at their real
 * weight. A pitch is ANY amber pixel in the cell: averaging dilutes a 2px dot
 * in an 11px cell below every sensible threshold, which at basin zoom hid most
 * of the pitches under the lens.
 *
 * @param {Uint8ClampedArray} data  RGBA pixels
 * @param {number} stride           width of the buffer in pixels
 * @param {number} x0, y0, w, h     the cell, in buffer pixels
 * @returns {{ pitch: boolean, lum: number }}
 */
export function readCell(data, stride, x0, y0, w, h) {
  let sum = 0;
  let n = 0;
  let pitch = false;
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = (y * stride + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (!pitch && isAmber(r, g, b)) pitch = true;
      sum += r * 0.299 + g * 0.587 + b * 0.114;
      n++;
    }
  }
  return { pitch, lum: n ? sum / n / 255 : 0 };
}
