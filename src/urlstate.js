// Every view is a link. The camera lives in MapLibre's own hash (#zoom/lat/lon);
// the rest of what a visitor was looking at lives in the query string:
//
//   ?story=slug   a story's card is open
//   ?pitch=id     a pitch's card is open
//   ?view=satellite

/** What a link asks to reopen: {story, pitch, view}. */
export function readParams(search) {
  const q = new URLSearchParams(search);
  return {
    story: q.get('story') || null,
    pitch: q.get('pitch') || null,
    view: q.get('view') === 'satellite' ? 'satellite' : 'map',
  };
}

/** Set or (with null) remove one query parameter, leaving the hash and history alone. */
export function setParam(key, value) {
  const url = new URL(location.href);
  if (value == null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  history.replaceState(history.state, '', url);
}

/**
 * Share the current link: the phone's own share sheet where there is one,
 * otherwise the clipboard. Resolves 'shared', 'copied', or 'shown' when neither
 * worked and the link has to be copied by hand. Dismissing the share sheet is
 * the visitor's choice, not a failure, and counts as 'shared'.
 */
export async function share(url) {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  if (coarse && navigator.share) {
    try {
      await navigator.share({ url });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'shared';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'shown';
  }
}
