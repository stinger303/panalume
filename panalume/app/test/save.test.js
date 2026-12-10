// F05: a save that fails says so, stays unsaved and tries again; undo that fails is put back.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, closeApp, fakeFetch } from './client.js';

after(closeApp);
const json = (v, status = 200) => () => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
const dash = { views: [{ id: 'home', name: 'Home' }], cards: {}, layouts: { tablet: { width: 1280, sidebar: { enabled: false }, zones: {} } } };
const flush = () => new Promise((ok) => setImmediate(ok));

test('save: failure is reported, kept unsaved and retried', async (t) => {
  const [cfg, ha] = await loadApp('src/lib/config.svelte.js', 'src/lib/ha.svelte.js');
  fakeFetch({ 'GET api/config': json(dash) });
  await cfg.load();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let fail = true;
  const calls = fakeFetch({ 'PUT api/config': () => (fail ? json({ error: 'disk full' }, 500)() : json({ ok: true })()) });
  cfg.app.config.views[0].name = 'Changed';
  cfg.app.dirty = true;
  const ok = await cfg.save().catch((e) => e);
  assert.equal(ok, false, 'save() says it did not save (and does not throw)');
  assert.equal(cfg.app.dirty, true);
  assert.equal(cfg.app.saveError, 'disk full');
  assert.ok(ha.toasts.some((x) => /Couldn't save \(disk full\)/.test(x.text)), 'a toast says so');
  fail = false;
  t.mock.timers.tick(2000);
  for (let i = 0; i < 5; i++) await flush();
  assert.equal(calls.filter((c) => c.key === 'PUT api/config').length, 2, 'tried again');
  assert.equal(cfg.app.dirty, false);
  assert.equal(cfg.app.saveError, '');
});

test('undo: a failed PUT leaves the dashboard and the undo list as they were', async () => {
  const [cfg] = await loadApp('src/lib/config.svelte.js');
  fakeFetch({ 'GET api/config': json(dash), 'PUT api/config': json({ ok: true }) });
  await cfg.load();
  cfg.app.config.views[0].name = 'Second';
  assert.equal(await cfg.save(), true);
  const n = cfg.undo.count; // (the module is shared with the test above)
  fakeFetch({ 'PUT api/config': json({ error: 'nope' }, 500) });
  await cfg.undoLast();
  assert.equal(cfg.app.config.views[0].name, 'Second');
  assert.equal(cfg.undo.count, n);
});
