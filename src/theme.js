// Light and dark. The page's colors are CSS tokens (tokens.css), keyed on
// <html data-theme>, and set before first paint by the script in index.html. The
// map's own colors are values handed to MapLibre, so a switch reads the tokens
// again and repaints the map in place (see restyleBase and the restyle helpers
// beside each layer).
import { readTokens, restyleBase } from './style.js';
import { restylePitches } from './layers/pitches.js';
import { restyleEndorsed } from './layers/endorsed.js';

const KEY = 'wif-theme';

export const currentTheme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

/** Repaint the map from the tokens as they are now. `parts` holds what loads late. */
export function restyleMap(map, parts = {}) {
  const t = readTokens();
  restyleBase(map, t);
  restylePitches(map, t);
  restyleEndorsed(map, t);
  parts.stories?.restyle(t);
}

/** Switch to `next` and remember it. */
export function setTheme(next, { map, parts, remember = true }) {
  document.documentElement.dataset.theme = next;
  if (remember) {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private browsing: the choice lasts this visit.
    }
  }
  restyleMap(map, parts);
  return next;
}

/** True when the visitor has picked a theme, so the system's no longer decides. */
export function hasChosen() {
  try {
    return ['light', 'dark'].includes(localStorage.getItem(KEY));
  } catch {
    return false;
  }
}
