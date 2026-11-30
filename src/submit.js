// A form for a new pitch, a photo or a correction, posted to Netlify Forms.
//
// The steps: choose what to add, pick the spot on the map (skipped when the
// card that opened the form already knows where), then the details. A photo must
// come with a name to credit and a line granting WIF its use. The submission goes
// to the Netlify dashboard and, from there, to WIF's inbox; no address lives here.
//
// index.html carries a static copy of the form with every field, so Netlify
// detects it at deploy time; this posts the same names to the same place.

export const MAX_PHOTO = 8 * 1024 * 1024;
export const MAX_NOTE = 1000;

export const MESSAGES = {
  consent:
    'I took this photo or have the right to share it, and Where Is Football may use it on this map and in its other channels, credited to the name above.',
  needCredit: 'Add the name to credit and tick the line above to send a photo.',
  tooBig: 'That photo is over 8 MB.',
  failed: "That didn't send. Try again in a minute.",
  sent: "Thanks. We'll take a look.",
  needNote: 'Tell us what to correct.',
  needNoteOrPhoto: 'Add a note or a photo.',
  needPhoto: 'Choose a photo to send.',
  noteTooLong: 'Keep the note under 1,000 characters.',
};

/** What is wrong with a submission, in words for the visitor, or null if nothing is. */
export function validate({ kind, note, file, credit, consent }) {
  const text = (note || '').trim();
  if (kind === 'correction' && !text) return MESSAGES.needNote;
  if (kind === 'photo' && !file) return MESSAGES.needPhoto;
  if (kind === 'pitch' && !text && !file) return MESSAGES.needNoteOrPhoto;
  if (text.length > MAX_NOTE) return MESSAGES.noteTooLong;
  if (file) {
    if (file.size > MAX_PHOTO) return MESSAGES.tooBig;
    if (!(credit || '').trim() || !consent) return MESSAGES.needCredit;
  }
  return null;
}

/** The body Netlify Forms takes: the field names the static form in index.html declares. */
export function submissionData({ kind, pitch, lonLat, note, file, credit, consent }) {
  const body = new FormData();
  body.set('form-name', 'submission');
  body.set('kind', kind);
  body.set('lon', lonLat[0].toFixed(6));
  body.set('lat', lonLat[1].toFixed(6));
  if (pitch) body.set('pitch', pitch);
  body.set('note', (note || '').trim());
  if (file) {
    body.set('photo', file, file.name);
    body.set('credit', credit.trim());
    if (consent) body.set('consent', 'yes');
  }
  // A person never sees this field; a bot fills it, and Netlify discards the post.
  body.set('bot-field', '');
  return body;
}

const KINDS = [
  ['pitch', 'A new pitch'],
  ['photo', 'A photo'],
  ['correction', 'A correction'],
];

const NOTE_HINTS = {
  pitch: 'Where it is, what it is like: surface, lights, who plays there.',
  photo: 'Anything we should know about the picture.',
  correction: 'What is wrong or missing.',
};

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

function button(text, attrs = {}, onClick) {
  const b = el('button', { type: 'button', ...attrs }, text);
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

export class SubmitFlow {
  /**
   * @param root  the #submit element
   * @param map   the MapLibre map, for picking a spot
   * @param post  how to send; the page's own fetch unless a test says otherwise
   */
  constructor(root, { map, post = (body) => fetch('/', { method: 'POST', body }) }) {
    this.root = root;
    this.map = map;
    this.post = post;
    this.state = null;
    this.cross = null;
    this.returnFocus = null;
    this.onKey = (e) => {
      if (e.key !== 'Escape') return;
      // Only the form: a story card behind it stays open.
      e.stopPropagation();
      this.close();
    };
    this.onResize = () => this.placeCross();
  }

  /** @param kind  skips the first step; @param pitch, lonLat  skip the second and name the pitch */
  open({ kind = null, pitch = null, lonLat = null } = {}) {
    this.returnFocus = document.activeElement;
    this.state = { kind, pitch, lonLat, note: '', file: null, credit: '', consent: false, busy: false };
    this.root.hidden = false;
    document.addEventListener('keydown', this.onKey, true);
    window.addEventListener('resize', this.onResize);
    this.next();
  }

  close() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.removeCross();
    document.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('resize', this.onResize);
    const back = this.returnFocus;
    this.returnFocus = null;
    if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }

  /** The step the state is ready for. */
  next() {
    const s = this.state;
    if (!s.kind) return this.stepChoose();
    if (!s.lonLat) return this.stepSpot();
    return this.stepDetails();
  }

  panel(title, ...content) {
    const panel = el('div', { class: 'wif-submit__panel' });
    const head = el('div', { class: 'wif-submit__head' });
    head.append(el('h2', { class: 'wif-submit__title' }, title), button('', { class: 'wif-submit__close', 'aria-label': 'Close' }, () => this.close()));
    head.lastChild.innerHTML =
      '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    panel.append(head, ...content);
    this.root.replaceChildren(panel);
    this.root.dataset.step = this.step;
    return panel;
  }

  stepChoose() {
    this.step = 'choose';
    this.removeCross();
    const list = el('div', { class: 'wif-submit__choices' });
    for (const [kind, label] of KINDS) {
      list.append(
        button(label, { class: 'wif-submit__choice' }, () => {
          this.state.kind = kind;
          this.next();
        })
      );
    }
    this.panel('What would you like to add?', list);
    list.firstChild.focus();
  }

  stepSpot() {
    this.step = 'spot';
    this.placeCross();
    const actions = el('div', { class: 'wif-submit__actions' });
    actions.append(
      button('Use this spot', { class: 'wif-submit__primary' }, () => {
        const c = this.map.getCenter();
        this.state.lonLat = [c.lng, c.lat];
        this.removeCross();
        this.next();
      }),
      button('Back', { class: 'wif-submit__quiet' }, () => {
        this.state.kind = null;
        this.next();
      })
    );
    this.panel('Move the map so the cross is over the spot.', actions);
    actions.firstChild.focus();
  }

  stepDetails() {
    this.step = 'details';
    const s = this.state;
    const form = el('form', { class: 'wif-submit__form', novalidate: '' });

    const note = el('textarea', { name: 'note', rows: '4', maxlength: String(MAX_NOTE), placeholder: NOTE_HINTS[s.kind] });
    note.value = s.note;
    note.addEventListener('input', () => (s.note = note.value));
    form.append(this.field('Note', note));

    const file = el('input', { type: 'file', name: 'photo', accept: 'image/*' });
    const credit = el('input', { type: 'text', name: 'credit', autocomplete: 'name' });
    const consent = el('input', { type: 'checkbox', name: 'consent' });
    const proof = el('div', { class: 'wif-submit__proof', hidden: '' });
    const consentLabel = el('label', { class: 'wif-submit__consent' });
    consentLabel.append(consent, el('span', {}, MESSAGES.consent));
    proof.append(consentLabel, this.field('Name to credit', credit));
    const message = el('p', { class: 'wif-submit__message', role: 'alert' });

    file.addEventListener('change', () => {
      s.file = file.files[0] ?? null;
      proof.hidden = !s.file;
      message.textContent = s.file && s.file.size > MAX_PHOTO ? MESSAGES.tooBig : '';
    });
    credit.addEventListener('input', () => (s.credit = credit.value));
    consent.addEventListener('change', () => (s.consent = consent.checked));
    form.append(this.field(s.kind === 'photo' ? 'Photo' : 'Photo (optional)', file), proof, message);

    // A honeypot: out of sight and out of the tab order, for bots to fill in.
    const trap = el('p', { class: 'wif-submit__trap', 'aria-hidden': 'true' });
    trap.append(el('label', {}, 'Leave this empty'), el('input', { type: 'text', name: 'bot-field', tabindex: '-1', autocomplete: 'off' }));
    form.append(trap);

    const send = el('button', { type: 'submit', class: 'wif-submit__primary' }, 'Send');
    const actions = el('div', { class: 'wif-submit__actions' });
    actions.append(send, button('Cancel', { class: 'wif-submit__quiet' }, () => this.close()));
    form.append(actions);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (s.busy) return;
      const problem = validate(s);
      message.textContent = problem ?? '';
      if (problem) return;
      s.busy = true;
      send.disabled = true;
      try {
        const res = await this.post(submissionData(s));
        if (!res.ok) throw new Error(`Netlify answered ${res.status}`);
        this.stepSent();
      } catch {
        message.textContent = MESSAGES.failed;
        s.busy = false;
        send.disabled = false;
      }
    });

    this.panel(KINDS.find(([k]) => k === s.kind)[1], form);
    note.focus();
  }

  stepSent() {
    this.step = 'sent';
    const done = button('Done', { class: 'wif-submit__primary' }, () => this.close());
    this.panel(MESSAGES.sent, done);
    done.focus();
  }

  field(label, input) {
    const wrap = el('label', { class: 'wif-submit__field' });
    wrap.append(el('span', {}, label), input);
    return wrap;
  }

  /** The cross sits at the map's own middle: the middle of the space the panel leaves. */
  placeCross() {
    if (this.step !== 'spot') return;
    if (!this.cross) {
      this.cross = el('div', { class: 'wif-crosshair', 'aria-hidden': 'true' });
      document.body.append(this.cross);
    }
    const p = this.map.project(this.map.getCenter());
    this.cross.style.left = `${p.x}px`;
    this.cross.style.top = `${p.y}px`;
  }

  removeCross() {
    this.cross?.remove();
    this.cross = null;
  }
}
