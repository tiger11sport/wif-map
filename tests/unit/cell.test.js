import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCell } from '../../src/cell.js';

// A w×h block of RGBA pixels, every pixel `fill`, with optional overrides.
function block(w, h, fill, overrides = {}) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const px = overrides[i] ?? fill;
    data.set([...px, 255], i * 4);
  }
  return data;
}

const DARK = [23, 26, 31]; // the map's land
const ROAD = [93, 106, 124];
const AMBER = [255, 176, 0];
const LABEL = [155, 165, 178]; // pale grey place-name text

test('one amber pixel in an otherwise dark cell is a pitch', () => {
  // The bug: averaging an 11x11 cell dilutes a small pitch dot below any
  // amber threshold, so at basin zoom the lens lost most of its pitches.
  const data = block(11, 11, DARK, { 60: AMBER });
  assert.equal(readCell(data, 11, 0, 0, 11, 11).pitch, true);
});

test('a dark cell is not a pitch and stays below the ink floor', () => {
  const cell = readCell(block(11, 11, DARK), 11, 0, 0, 11, 11);
  assert.equal(cell.pitch, false);
  assert.ok(cell.lum < 0.12, `lum ${cell.lum}`);
});

test('a road cell is not a pitch and has mid luminance', () => {
  const cell = readCell(block(11, 11, ROAD), 11, 0, 0, 11, 11);
  assert.equal(cell.pitch, false);
  assert.ok(cell.lum > 0.3 && cell.lum < 0.5, `lum ${cell.lum}`);
});

test('pale grey label text is never mistaken for a pitch', () => {
  const cell = readCell(block(11, 11, LABEL), 11, 0, 0, 11, 11);
  assert.equal(cell.pitch, false);
});

test('reads only its own cell from a wider buffer', () => {
  // A 22-wide buffer: amber sits in the right-hand cell only.
  const data = block(22, 11, DARK, { 15: AMBER });
  assert.equal(readCell(data, 22, 0, 0, 11, 11).pitch, false);
  assert.equal(readCell(data, 22, 11, 0, 11, 11).pitch, true);
});
