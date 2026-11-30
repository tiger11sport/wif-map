import { test } from 'node:test';
import assert from 'node:assert/strict';
import { widgetAttributes, WIDGET } from '../../src/feedback.js';

test('a repo as owner/name gives the widget its repo, tab and theme', () => {
  assert.deepEqual(widgetAttributes('acme/map-feedback', 'light'), {
    src: WIDGET,
    'data-repo': 'acme/map-feedback',
    'data-button-style': 'tab',
    'data-theme': 'light',
  });
  assert.equal(widgetAttributes('acme/map-feedback', 'dark')['data-theme'], 'dark');
});

test('anything that is not owner/name loads nothing, rather than a widget pointed somewhere odd', () => {
  for (const bad of ['', undefined, null, 'acme', 'acme/', '/repo', 'a/b/c', 'acme/repo"><script>', 'acme/repo x', 'https://github.com/a/b']) {
    assert.equal(widgetAttributes(bad, 'dark'), null, String(bad));
  }
});

test('an unknown theme falls back to dark', () => {
  assert.equal(widgetAttributes('a/b', 'sepia')['data-theme'], 'dark');
});
