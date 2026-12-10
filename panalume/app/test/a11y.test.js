// F14: cards with a tap action are named buttons in the tab order; pop-ups are named dialogs.
// (Rendered on the server: Enter / Space and the pop-up's focus moves need a real browser.)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, closeApp } from './client.js';

after(closeApp);

test('a tappable card is a named, focusable button; others are not', async () => {
  const [frame, cfg, server] = await loadApp('src/components/CardFrame.svelte', 'src/lib/config.svelte.js', 'svelte/server');
  cfg.app.config = { theme: { cardScale: 100 }, cards: {}, views: [], layouts: {} };
  const tap = { id: 'c1', type: 'zzz', props: { name: 'Kitchen' }, style: {}, tap: { action: 'popup', cards: [] }, hold: {} };
  const html = server.render(frame.default, { props: { card: tap, w: 200, h: 100 } }).body;
  const div = html.match(/<div[^>]*data-card="c1"[^>]*>/)[0];
  assert.match(div, /role="button"/);
  assert.match(div, /tabindex="0"/);
  assert.match(div, /aria-label="Kitchen"/);
  const still = { ...tap, id: 'c2', tap: { action: 'none' } };
  const div2 = server.render(frame.default, { props: { card: still, w: 200, h: 100 } }).body.match(/<div[^>]*data-card="c2"[^>]*>/)[0];
  assert.match(div2, /role="presentation"/);
  assert.doesNotMatch(div2, /tabindex/);
  // A card whose only action is a double tap (upstream #224) is a button too.
  const dbl = { ...tap, id: 'c3', tap: { action: 'none' }, double_tap: { action: 'popup', cards: [] } };
  const div3 = server.render(frame.default, { props: { card: dbl, w: 200, h: 100 } }).body.match(/<div[^>]*data-card="c3"[^>]*>/)[0];
  assert.match(div3, /role="button"/);
  assert.match(div3, /tabindex="0"/);
});

test('a pop-up dialog has a name', async () => {
  const [popup, cfg, server] = await loadApp('src/components/Popup.svelte', 'src/lib/config.svelte.js', 'svelte/server');
  cfg.app.config = { theme: { cardScale: 100 }, cards: {}, views: [], layouts: {} };
  cfg.app.popup = { cards: [], title: 'Lights' };
  const html = server.render(popup.default, {}).body;
  assert.match(html.match(/<div[^>]*role="dialog"[^>]*>/)[0], /aria-label="Lights"/);
  cfg.app.popup = null;
});
