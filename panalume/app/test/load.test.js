// F04: a dashboard that fails to load must not be replaced by the starter one.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, closeApp, fakeFetch } from './client.js';

after(closeApp);
const json = (v, status = 200) => () => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });

test('load: failures show an error and keep the starter (and saving) away', async () => {
  const [cfg] = await loadApp('src/lib/config.svelte.js');
  for (const fail of [() => { throw new TypeError('Failed to fetch'); }, () => new Response('<html>401</html>', { status: 401 }), json({ error: 'x' }, 500)]) {
    const calls = fakeFetch({ 'GET api/config': fail, 'PUT api/config': json({ ok: true }) });
    cfg.app.config = null;
    await cfg.load();
    assert.equal(cfg.app.config, null, 'no starter dashboard');
    assert.ok(cfg.app.loadError, 'says it could not load');
    await cfg.save();
    assert.equal(calls.filter((c) => c.key === 'PUT api/config').length, 0, 'nothing saved over the real dashboard');
  }
});

test('load: no dashboard yet (null) gives the starter; a real one loads', async () => {
  const [cfg] = await loadApp('src/lib/config.svelte.js');
  fakeFetch({ 'GET api/config': json(null) });
  await cfg.load();
  assert.equal(cfg.app.loadError, '');
  assert.ok(cfg.app.config.cards.welcome);
  fakeFetch({ 'GET api/config': json({ views: [{ id: 'v', name: 'V' }], cards: {}, layouts: { tablet: { width: 1280, sidebar: { enabled: false }, zones: {} } } }) });
  await cfg.load();
  assert.equal(cfg.app.config.views[0].id, 'v');
});
