// Every story, in a list beside the map: grouped by country, countries A to Z,
// titles A to Z inside each. It is also the way into the stories for anyone
// who cannot use a map pin: every item is a button.
//
// The pitches WIF vouches for come first as a group of their own, when there are
// any.

const ENDORSED = 'Pitches we vouch for';

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

/** The town or region a story is about, unless that is just its title again. */
function placeOf(story, country) {
  const place = (story.location || country).split(',')[0].trim();
  return place && place !== (story.title || '').trim() ? place : '';
}

const byText = (get) => (a, b) => get(a).localeCompare(get(b));

export class StoryList {
  /**
   * @param root     the #stories element
   * @param onStory  called with a story when its item is picked
   * @param onEndorsed  called with an endorsement record and its index
   */
  constructor(root, { onStory, onEndorsed }) {
    this.root = root;
    this.onStory = onStory;
    this.onEndorsed = onEndorsed;
    this.stories = [];
    this.endorsed = [];
  }

  setStories(stories) {
    this.stories = stories;
    this.render();
  }

  setEndorsed(endorsed) {
    this.endorsed = endorsed;
    this.render();
  }

  item({ slug, title, credit, thumb, place }, onPick) {
    const button = el('button', { class: 'wif-stories__item', type: 'button', 'data-testid': 'story-item' });
    if (slug) button.dataset.slug = slug;
    // A square of the cover photograph. One that will not load leaves the plain tile.
    const picture = el('span', { class: 'wif-stories__thumb' });
    if (thumb) {
      const img = el('img', { src: thumb, alt: '', loading: 'lazy', decoding: 'async' });
      img.addEventListener('error', () => img.remove());
      picture.append(img);
    }
    button.append(picture, el('span', { class: 'wif-stories__title' }, title));
    // Always there, so a tile with no place to name is as tall as one that has it.
    button.append(el('span', { class: 'wif-stories__place' }, place));
    // The credit is still there for a screen reader; the tile shows the place.
    button.append(el('span', { class: 'wif-stories__credit' }, credit));
    button.addEventListener('click', onPick);
    const li = el('li');
    li.append(button);
    return li;
  }

  group(heading, items, lead = false) {
    const section = el('section', { class: lead ? 'wif-stories__group wif-stories__group--lead' : 'wif-stories__group' });
    section.append(el('h2', { class: 'wif-stories__country' }, heading));
    const list = el('ul', { class: 'wif-stories__list', role: 'list' });
    list.append(...items);
    section.append(list);
    return section;
  }

  render() {
    const groups = [];

    if (this.endorsed.length) {
      groups.push(
        this.group(
          ENDORSED,
          this.endorsed.map((r, i) =>
            this.item({ title: r.name || 'A pitch we vouch for', credit: r.by ? `Endorsed by ${r.by}` : 'Endorsed by Where Is Football' }, () =>
              this.onEndorsed(r, i)
            )
          ),
          true
        )
      );
    }

    const byCountry = new Map();
    for (const s of this.stories) {
      const country = s.country || 'Elsewhere';
      if (!byCountry.has(country)) byCountry.set(country, []);
      byCountry.get(country).push(s);
    }
    for (const country of [...byCountry.keys()].sort((a, b) => a.localeCompare(b))) {
      const stories = byCountry.get(country).sort(byText((s) => s.title || s.location || ''));
      groups.push(
        this.group(
          country,
          stories.map((s) =>
            this.item(
              { slug: s.slug, title: s.title || s.location, credit: s.credit, thumb: s.thumb, place: placeOf(s, country) },
              () => this.onStory(s)
            )
          )
        )
      );
    }

    const wrap = el('div', { class: 'wif-stories' });
    wrap.append(...groups);
    this.root.replaceChildren(wrap);
  }
}
