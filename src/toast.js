// A short message at the bottom of the screen, announced politely to a screen
// reader. One at a time: a new one replaces the last.

let current = null;
let timer = 0;

function show(node, ms) {
  current?.remove();
  clearTimeout(timer);
  current = node;
  document.body.append(node);
  timer = setTimeout(() => node.remove(), ms);
}

export function toast(text, ms = 2600) {
  const node = document.createElement('div');
  node.className = 'wif-toast';
  node.setAttribute('role', 'status');
  node.textContent = text;
  show(node, ms);
}

/** The link in a field, selected, for when it has to be copied by hand. */
export function toastLink(url, ms = 12000) {
  const node = document.createElement('div');
  node.className = 'wif-toast';
  node.setAttribute('role', 'status');
  const label = document.createElement('label');
  label.textContent = 'Copy this link ';
  const input = document.createElement('input');
  input.type = 'text';
  input.readOnly = true;
  input.value = url;
  label.append(input);
  node.append(label);
  show(node, ms);
  input.focus();
  input.select();
}
