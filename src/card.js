// The card a story pin opens.
//
// The image sits in a fixed-ratio box painted in the map's own ground color. If
// the image fails, the <img> is removed and that flat panel is what shows:
// never the browser's broken-image icon, never a spinner. A record with no
// image at all gets no frame, so it is a compact card.
//
// Several stories can share one pin (they share a city), so a click can also
// open a chooser that lists each of them.

const STORY_SOURCE = 'wif-map';

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

export class StoryCard {
  constructor(root) {
    this.root = root;
    this.returnFocus = null;
    this.onKey = (e) => {
      if (e.key === 'Escape') this.close();
    };
  }

  open(story) {
    const card = el('article', { class: 'wif-card', 'data-testid': 'card', 'aria-labelledby': 'wif-card-title' });

    const frame = el('div', { class: 'wif-card__frame' });
    if (story.image) {
      const img = el('img', { src: story.image, alt: '', decoding: 'async' });
      img.addEventListener('load', () => frame.classList.add('is-loaded'));
      img.addEventListener('error', () => img.remove());
      frame.append(img);
      card.append(frame);
    }

    const body = el('div', { class: 'wif-card__body' });
    body.append(el('h2', { class: 'wif-card__title', id: 'wif-card-title', 'data-testid': 'card-title' }, story.title || story.location));

    if (story.note) body.append(el('p', { class: 'wif-card__note' }, story.note));

    const meta = el('p', { class: 'wif-card__meta' });
    if (story.location) meta.append(el('span', { class: 'wif-card__place' }, story.location));
    meta.append(el('span', { class: 'wif-card__credit', 'data-testid': 'card-credit' }, story.credit));
    body.append(meta);

    // Stories link through to whereisfootball.com; an endorsement has nowhere to go.
    if (story.url) {
      const url = new URL(story.url);
      url.searchParams.set('source', STORY_SOURCE);
      body.append(el('a', { class: 'wif-card__link', href: url.toString(), target: '_blank', rel: 'noopener', 'data-testid': 'card-link' }, 'Read the story'));
    }

    card.append(body);
    this._mount(card);
  }

  /** Several stories under one pin: list them, and open whichever is picked. */
  choose(stories, onPick) {
    const card = el('article', { class: 'wif-card', 'data-testid': 'card', 'aria-labelledby': 'wif-card-title' });
    const body = el('div', { class: 'wif-card__body' });
    body.append(el('h2', { class: 'wif-card__title', id: 'wif-card-title', 'data-testid': 'card-title' }, `${stories.length} stories here`));
    if (stories[0].location) body.append(el('p', { class: 'wif-card__meta' }, stories[0].location));

    const list = el('ul', { class: 'wif-card__list' });
    for (const story of stories) {
      const pick = el('button', { class: 'wif-card__pick', type: 'button', 'data-testid': 'chooser-item', 'data-slug': story.slug });
      pick.append(
        el('span', { class: 'wif-card__pick-title' }, story.title || story.location),
        el('span', { class: 'wif-card__pick-credit' }, story.credit)
      );
      pick.addEventListener('click', () => onPick(story));
      const item = el('li');
      item.append(pick);
      list.append(item);
    }
    body.append(list);
    card.append(body);
    this._mount(card, list.querySelector('button'));
  }

  _mount(card, focusTarget) {
    // Only remember focus from outside the card: picking from a chooser
    // replaces the card, and the button that had focus goes with it.
    if (!this.root.contains(document.activeElement)) this.returnFocus = document.activeElement;

    const close = el('button', { class: 'wif-card__close', type: 'button', 'aria-label': 'Close' });
    close.innerHTML =
      '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    close.addEventListener('click', () => this.close());
    card.append(close);

    this.root.replaceChildren(card);
    this.root.hidden = false;
    document.removeEventListener('keydown', this.onKey);
    document.addEventListener('keydown', this.onKey);
    (focusTarget || close).focus({ preventScroll: true });
  }

  close() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.root.replaceChildren();
    document.removeEventListener('keydown', this.onKey);
    const back = this.returnFocus;
    this.returnFocus = null;
    if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }
}
