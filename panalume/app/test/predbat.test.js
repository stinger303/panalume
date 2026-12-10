// F09: the Predbat card reads its plan's text without putting the plan's HTML into an
// element of the page's own document (where <img onerror> would run).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadApp, closeApp } from './client.js';
import { htmlText } from '../src/lib/sanitize.js';

after(closeApp);

test('htmlText: text only', () => {
  const { document } = parseHTML('<!doctype html><html><head></head><body></body></html>');
  assert.equal(htmlText('Charge <b>to 80%</b><img src=x onerror="alert(1)">', document), 'Charge to 80%');
});

test('Predbat: plan HTML never goes into a live-page element', async () => {
  const [card, ha, server] = await loadApp('src/cards/Predbat.svelte', 'src/lib/ha.svelte.js', 'svelte/server');
  const live = [];
  const { document: inert } = parseHTML('<!doctype html><html><head></head><body></body></html>');
  // The page's document: anything given HTML here would be live.
  globalThis.document = {
    ...globalThis.document,
    createElement: (tag) => { const el = inert.createElement(tag); return new Proxy(el, { set: (o, k, v) => { if (k === 'innerHTML') live.push(v); o[k] = v; return true; } }); },
    implementation: { createHTMLDocument: () => parseHTML('<!doctype html><html><head></head><body></body></html>').document },
  };
  ha.states.set('predbat.plan_html', { entity_id: 'predbat.plan_html', state: 'ok', attributes: { text: '<ul><li>Charge <img src=x onerror="alert(1)">to 80%</li></ul>' } });
  const { body } = server.render(card.default, { props: { props: { plan: 'predbat.plan_html' } } });
  assert.deepEqual(live, [], 'no HTML given to a live element');
  assert.match(body, /Charge to 80%/);
});
