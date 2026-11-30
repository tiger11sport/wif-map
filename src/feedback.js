// An optional feedback tab, for a preview that others are testing. Off unless the
// build is given VITE_FEEDBACK_REPO ("owner/repo"), so a production build loads
// nothing from anyone else.
//
// It is BugDrop (bugdrop.dev): a script from its own host that turns what a
// visitor writes, with a screenshot and browser details, into an issue in that
// repository. The repository should be a separate, private one made for it: the
// GitHub App behind the widget is granted read and write on the whole repo it is
// installed on. The map is a WebGL canvas, which a screenshot may show blank, so
// every report also carries the page address, and that address is the view.

export const WIDGET = 'https://bugdrop.neonwatty.workers.dev/widget.v1.63.0.js';

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** The attributes the widget's script tag takes, or null for a repo that is not "owner/repo". */
export function widgetAttributes(repo, theme) {
  if (!REPO.test(repo || '')) return null;
  return {
    src: WIDGET,
    'data-repo': repo,
    'data-button-style': 'tab',
    'data-theme': theme === 'light' ? 'light' : 'dark',
  };
}

// On a phone the keyboard covers the bottom of the screen without shrinking the
// page, so a full-height sheet runs up under the browser's bar with its form
// hidden behind the keys, and the page behind it cannot scroll. The widget's
// shadow tree is open, so its overlay is sized to the part of the screen that
// can be seen (window.visualViewport), and the form scrolls inside it.
export const FIT_CSS = `
  .bd-overlay {
    top: var(--wif-vv-top, 0px) !important;
    bottom: auto !important;
    height: var(--wif-vv-height, 100dvh) !important;
  }
  .bd-modal {
    max-height: calc(var(--wif-vv-height, 100dvh) - 12px) !important;
  }
`;

/** Keep --wif-vv-top and --wif-vv-height on <html> equal to what the visitor can see. */
function trackVisibleArea() {
  const vv = window.visualViewport;
  const root = document.documentElement.style;
  const set = () => {
    root.setProperty('--wif-vv-top', `${vv ? vv.offsetTop : 0}px`);
    root.setProperty('--wif-vv-height', `${vv ? vv.height : window.innerHeight}px`);
  };
  vv?.addEventListener('resize', set);
  vv?.addEventListener('scroll', set);
  set();
}

/** Put FIT_CSS inside the widget once it has made its shadow tree. */
function fitWhenReady() {
  let tries = 0;
  const timer = setInterval(() => {
    const root = document.getElementById('bugdrop-host')?.shadowRoot;
    if (root && !root.querySelector('style[data-wif-fit]')) {
      root.append(Object.assign(document.createElement('style'), { textContent: FIT_CSS }));
      root.lastElementChild.setAttribute('data-wif-fit', '');
      clearInterval(timer);
    } else if (++tries > 60) {
      clearInterval(timer);
    }
  }, 250);
}

/** Add the widget. It reads its settings from the script that runs it, so no async or defer. */
export function loadFeedback(repo, theme) {
  const attributes = widgetAttributes(repo, theme);
  if (!attributes) return false;
  const script = document.createElement('script');
  for (const [k, v] of Object.entries(attributes)) script.setAttribute(k, v);
  script.async = false;
  document.body.append(script);
  trackVisibleArea();
  fitWhenReady();
  return true;
}
