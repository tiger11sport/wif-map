// The card a story pin, a list item, an endorsement or a pitch opens.
//
// With a picture, the card leads with it: a 4:3 photo (3:2 on a phone) in a
// <figure>, the credit set as its caption, then the title in the serif, a note,
// the place and the link. The photo sits in a box painted in the map's own
// ground color. If the image fails, the <img> is removed and that flat panel is
// what shows: never the browser's broken-image icon, never a spinner. A record
// with no image gets no figure, and its credit joins the place line.
//
// Several stories can share one pin (they share a city), so a click can also
// open a chooser that lists each of them.

const STORY_SOURCE = 'wif-map';
// How long a card takes to slide away; card.css's wif-card-out lasts the same.
const LEAVE_MS = 200;

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

/** An outbound link: new tab, no opener. */
function anchor(href, text, attrs = {}) {
  return el('a', { href, target: '_blank', rel: 'noopener', ...attrs }, text);
}

export class StoryCard {
  /**
   * @param root        the #card element
   * @param onStory     called with the story that is open, or null when none is
   *                    (a chooser, an endorsement and a closed card are all null)
   * @param onToggle    called with true when a card opens and false when it closes
   * @param onPitch     called with the pitch id that is open, or null when none is
   * @param onSuggest   called with {id, lonLat} when a visitor asks to suggest a correction
   */
  constructor(root, { onStory = () => {}, onToggle = () => {}, onPitch = () => {}, onSuggest = () => {} } = {}) {
    this.root = root;
    this.onStory = onStory;
    this.onToggle = onToggle;
    this.onPitch = onPitch;
    this.onSuggest = onSuggest;
    this.returnFocus = null;
    // Whether the page treats a card as open. A card sliding away is not.
    this.shown = false;
    this.leaving = 0;
    this.onKey = (e) => {
      if (e.key === 'Escape') this.close();
    };
  }

  open(story) {
    const card = el('article', { class: 'wif-card', 'data-testid': 'card', 'aria-labelledby': 'wif-card-title' });
    const credit = (attrs) => el('span', { ...attrs, 'data-testid': 'card-credit' }, story.credit);

    if (story.image) {
      const figure = el('figure', { class: 'wif-card__frame' });
      const photo = el('div', { class: 'wif-card__photo' });
      const img = el('img', { src: story.image, alt: '', decoding: 'async' });
      img.addEventListener('load', () => photo.classList.add('is-loaded'));
      img.addEventListener('error', () => img.remove());
      photo.append(img);
      const caption = el('figcaption', { class: 'wif-card__caption' });
      caption.append(credit({ class: 'wif-card__credit' }));
      figure.append(photo, caption);
      card.append(figure);
    }

    const body = el('div', { class: 'wif-card__body' });
    body.append(el('h2', { class: 'wif-card__title', id: 'wif-card-title', 'data-testid': 'card-title' }, story.title || story.location));

    if (story.note) body.append(el('p', { class: 'wif-card__note' }, story.note));

    const meta = el('p', { class: 'wif-card__meta' });
    if (story.location) meta.append(el('span', { class: 'wif-card__place' }, story.location));
    if (!story.image) meta.append(credit({ class: 'wif-card__credit' }));
    if (meta.children.length) body.append(meta);

    // Stories link through to whereisfootball.com; an endorsement has nowhere to go.
    if (story.url) {
      const url = new URL(story.url);
      url.searchParams.set('source', STORY_SOURCE);
      body.append(el('a', { class: 'wif-card__link', href: url.toString(), target: '_blank', rel: 'noopener', 'data-testid': 'card-link' }, 'Read the story'));
    }

    card.append(body);
    this._mount(card);
    this.onStory(story.slug ? story : null);
    this.onPitch(null);
  }

  /**
   * A pitch: its photo if a source has one, the rows its sources agree and
   * disagree on, links out for reviews and hours, and every credit it owes.
   * Built from details.js; this only lays it out.
   *
   * @param id      the pitch's OSM id (w123)
   * @param lonLat  [lon, lat], handed on when the visitor suggests a correction
   */
  openPitch({ id, title, rows, photo, links, osmUrl, credits, lonLat }) {
    const card = el('article', { class: 'wif-card wif-card--pitch', 'data-testid': 'card', 'aria-labelledby': 'wif-card-title' });
    const photoCredit = credits.find((c) => c.kind === 'photo');

    if (photo?.thumb) {
      const figure = el('figure', { class: 'wif-card__frame' });
      const box = el('div', { class: 'wif-card__photo' });
      const img = el('img', { src: photo.thumb, alt: '', decoding: 'async' });
      img.addEventListener('load', () => box.classList.add('is-loaded'));
      img.addEventListener('error', () => img.remove());
      box.append(img);
      figure.append(box);
      if (photoCredit) {
        const caption = el('figcaption', { class: 'wif-card__caption' });
        caption.append(anchor(photoCredit.href, photoCredit.text));
        figure.append(caption);
      }
      card.append(figure);
    }

    const body = el('div', { class: 'wif-card__body' });
    body.append(el('h2', { class: 'wif-card__title', id: 'wif-card-title', 'data-testid': 'card-title' }, title));

    if (rows.length) {
      const dl = el('dl', { class: 'wif-pitch__rows' });
      for (const r of rows) {
        const group = el('div', { class: 'wif-pitch__row', 'data-testid': 'pitch-row', 'data-label': r.label });
        group.append(el('dt', {}, r.label));
        const dd = el('dd');
        for (const v of r.values) {
          const value = el('span', { class: 'wif-pitch__value' });
          value.append(v.href ? anchor(v.href, v.text) : document.createTextNode(v.text));
          value.append(el('small', { class: 'wif-pitch__source' }, v.source));
          dd.append(value);
        }
        group.append(dd);
        dl.append(group);
      }
      body.append(dl);
    } else {
      body.append(el('p', { class: 'wif-pitch__empty', 'data-testid': 'pitch-empty' }, 'No more details yet.'));
    }

    // Reviews, photos and opening hours live elsewhere, so these are links and
    // nothing of theirs is shown here.
    const out = el('div', { class: 'wif-pitch__links' });
    out.append(el('span', { class: 'wif-pitch__links-label' }, 'Look it up'));
    for (const [key, label, href] of [
      ['google', 'Google Maps', links.google],
      ['apple', 'Apple Maps', links.apple],
      ['yelp', 'Yelp', links.yelp],
      ['osm', 'OpenStreetMap', osmUrl],
    ]) {
      out.append(anchor(href, label, { 'data-testid': `pitch-link-${key}` }));
    }
    body.append(out);

    const suggest = el('button', { class: 'wif-pitch__suggest', type: 'button' }, 'Suggest a correction or photo');
    suggest.addEventListener('click', () => this.onSuggest({ id, lonLat }));
    body.append(suggest);

    const list = el('ul', { class: 'wif-pitch__credits', 'data-testid': 'pitch-credits' });
    for (const c of credits.filter((x) => x.kind !== 'photo')) {
      const li = el('li');
      li.append(c.href ? anchor(c.href, c.text) : document.createTextNode(c.text));
      list.append(li);
    }
    body.append(list);

    card.append(body);
    this._mount(card);
    this.onStory(null);
    this.onPitch(id);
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
    this.onStory(null);
    this.onPitch(null);
  }

  _mount(card, focusTarget) {
    // Only remember focus from outside the card: picking from a chooser
    // replaces the card, and the button that had focus goes with it.
    if (!this.root.contains(document.activeElement)) this.returnFocus = document.activeElement;

    const close = el('button', { class: 'wif-card__close', type: 'button', 'aria-label': 'Close' });
    close.innerHTML =
      '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    close.addEventListener('click', () => this.close());

    // A card picked while another is sliding away takes its place at once.
    this.cancelLeaving();
    const wasOpen = this.shown;
    this.shown = true;
    // The button sits beside the card, not in it: the card scrolls when it is
    // taller than the screen, and a close button that scrolls away is no button.
    this.root.replaceChildren(card, close);
    this.root.hidden = false;
    document.removeEventListener('keydown', this.onKey);
    document.addEventListener('keydown', this.onKey);
    (focusTarget || close).focus({ preventScroll: true });
    if (!wasOpen) this.onToggle(true);
  }

  cancelLeaving() {
    if (!this.leaving) return;
    clearTimeout(this.leaving);
    this.leaving = 0;
    this.root.classList.remove('is-leaving');
  }

  close() {
    if (!this.shown) return;
    this.shown = false;
    // It slides away, then goes. The state the page keeps (the address, the
    // map's padding) changes at once; only the picture waits.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.root.hidden = true;
      this.root.replaceChildren();
    } else {
      this.root.classList.add('is-leaving');
      this.leaving = setTimeout(() => {
        this.leaving = 0;
        this.root.classList.remove('is-leaving');
        this.root.hidden = true;
        this.root.replaceChildren();
      }, LEAVE_MS);
    }
    this.onStory(null);
    this.onPitch(null);
    this.onToggle(false);
    document.removeEventListener('keydown', this.onKey);
    const back = this.returnFocus;
    this.returnFocus = null;
    if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }
}
