// F07: templates nothing shows any more (e.g. each keystroke typed into a templated field)
// are unsubscribed from Home Assistant, not kept live for as long as the tab is open.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadClient, closeApp } from './client.js';

after(closeApp);
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((ok) => setImmediate(ok)); };

test('typing a template leaves one live subscription, not one per keystroke', async (t) => {
  const [probe, , svelte] = await loadClient('test/fixtures/tpl-probe.svelte.js', 'src/lib/ha.svelte.js', 'svelte');
  const ws = globalThis.sockets.at(-1);
  ws.readyState = 1;
  ws.onmessage({ data: JSON.stringify({ type: 'auth_ok', ha_version: 'test' }) });
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const field = probe.show("{{ states('s");
  for (const typed of ["{{ states('se", "{{ states('sen", "{{ states('sensor.x') }}"]) {
    svelte.flushSync();
    await settle();
    field.set(typed);
  }
  svelte.flushSync();
  await settle();
  const subs = ws.sent.filter((m) => m.type === 'render_template');
  assert.equal(subs.length, 4, 'one subscription per text shown');

  t.mock.timers.tick(61e3);
  await settle();
  const gone = ws.sent.filter((m) => m.type === 'unsubscribe_events').map((m) => m.subscription);
  assert.deepEqual(gone.sort(), subs.slice(0, 3).map((m) => m.id).sort(), 'the three half-typed ones are dropped, the shown one kept');

  field.stop();
  await settle();
  t.mock.timers.tick(61e3);
  await settle();
  assert.ok(ws.sent.some((m) => m.type === 'unsubscribe_events' && m.subscription === subs[3].id), 'and that one once nothing shows it');
});
