// F08: a save made from an out-of-date copy is caught instead of silently replacing
// another screen's changes.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './helpers.js';
import { loadApp, closeApp, fakeFetch } from './client.js';

after(closeApp);
const dash = (name) => ({ views: [{ id: 'home', name }], cards: {}, layouts: { tablet: { width: 1280, sidebar: { enabled: false }, zones: {} } } });

test('server: PUT with a stale If-Match answers 409 and keeps the newer dashboard', async () => {
  const srv = await startServer({});
  after(() => srv.stop());
  const put = (v, rev) => fetch(srv.base + '/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json', ...(rev ? { 'If-Match': rev } : {}) }, body: JSON.stringify(dash(v)) });
  const first = await fetch(srv.base + '/api/config');
  assert.equal(first.headers.get('etag'), '"none"');
  const laptop = (await put('laptop', '"none"')).headers.get('etag');
  assert.ok(laptop && laptop !== '"none"');
  const tablet = await put('tablet', '"none"'); // the tablet loaded before the laptop saved
  assert.equal(tablet.status, 409);
  assert.equal((await tablet.json()).revision, laptop);
  assert.equal(JSON.parse(fs.readFileSync(path.join(srv.data, 'dashboard.json'), 'utf8')).views[0].name, 'laptop');
  assert.equal((await put('laptop again', laptop)).status, 200);
});

// A fake server for the client: it keeps a revision and refuses stale saves, like the real one.
function server(start) {
  const s = { rev: '"1"', cfg: start, puts: [] };
  const routes = {
    'GET api/config': () => new Response(JSON.stringify(s.cfg), { headers: { ETag: s.rev } }),
    'PUT api/config': (init) => {
      s.puts.push(init.headers['If-Match']);
      if (init.headers['If-Match'] && init.headers['If-Match'] !== s.rev) return new Response(JSON.stringify({ error: 'changed', revision: s.rev }), { status: 409, headers: { ETag: s.rev } });
      s.cfg = JSON.parse(init.body);
      s.rev = `"${Number(s.rev.slice(1, -1)) + 1}"`;
      return new Response('{"ok":true}', { headers: { ETag: s.rev } });
    },
  };
  return { s, routes };
}

test('client: a conflict asks; Cancel loads the other screen\'s version', async () => {
  const [cfg] = await loadApp('src/lib/config.svelte.js');
  const { s, routes } = server(dash('start'));
  fakeFetch(routes);
  await cfg.load();
  s.cfg = dash('other screen'); s.rev = '"9"'; // another screen saved
  let asked = 0;
  globalThis.confirm = () => (asked++, false);
  cfg.app.config.views[0].name = 'mine';
  cfg.app.dirty = true;
  assert.equal(await cfg.save(), true);
  assert.equal(asked, 1);
  assert.equal(s.cfg.views[0].name, 'other screen', 'the other screen\'s save is kept');
  assert.equal(cfg.app.config.views[0].name, 'other screen', 'and shown here');
  assert.equal(cfg.app.dirty, false);
  assert.equal(cfg.undo.count, 0, 'undo can\'t wind back the other screen\'s changes');
});

test('client: a conflict asks; OK keeps this screen\'s version', async () => {
  const [cfg] = await loadApp('src/lib/config.svelte.js');
  const { s, routes } = server(dash('start'));
  fakeFetch(routes);
  await cfg.load();
  s.cfg = dash('other screen'); s.rev = '"9"';
  globalThis.confirm = () => true;
  cfg.app.config.views[0].name = 'mine';
  cfg.app.dirty = true;
  assert.equal(await cfg.save(), true);
  assert.deepEqual(s.puts, ['"1"', '"9"']);
  assert.equal(s.cfg.views[0].name, 'mine');
});
