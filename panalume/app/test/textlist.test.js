// F06: the "Template lines" card itself doesn't pass event handlers through to {@html}.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { loadApp, closeApp } from './client.js';

after(closeApp);

test('Template lines: an entity name with an onerror handler is shown without it', async () => {
  const [card, server] = await loadApp('src/cards/TextList.svelte', 'svelte/server');
  globalThis.DOMParser = DOMParser;
  const { body } = server.render(card.default, { props: { props: { items: 'Now playing: <b>Song</b><img src=x onerror="alert(1)">' } } });
  assert.match(body, /<b>Song<\/b>/);
  assert.doesNotMatch(body, /onerror/);
});
