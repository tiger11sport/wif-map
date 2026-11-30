// "Near me": fly to the visitor. The browser is asked for a location only when
// the button is pressed, never on load, and a refusal leaves the map where it is.
import maplibregl from 'maplibre-gl';

const DENIED = 'Location is off for this site. You can search for a place instead.';

let marker = null;

/** A bone dot with a ring around it: "you are here". Never amber. */
function dot() {
  const node = document.createElement('div');
  node.className = 'wif-you';
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', 'You are here');
  return node;
}

/**
 * @param map    the MapLibre map
 * @param toast  shows a short message
 * @returns a promise that settles once the visitor has been found or has refused
 */
export function locate(map, toast) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      toast(DENIED);
      return resolve();
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const at = [coords.longitude, coords.latitude];
        marker ??= new maplibregl.Marker({ element: dot() });
        marker.setLngLat(at).addTo(map);
        map.flyTo({ center: at, zoom: 13 });
        resolve();
      },
      () => {
        toast(DENIED);
        resolve();
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  });
}
