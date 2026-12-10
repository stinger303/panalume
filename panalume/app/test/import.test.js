// F12: importing something that isn't a dashboard says so and leaves the dashboard alone.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, closeApp, fakeFetch } from './client.js';

after(closeApp);
const dash = { views: [{ id: 'home', name: 'Mine' }], cards: {}, layouts: { tablet: { width: 1280, sidebar: { enabled: false }, zones: {} } } };

test('importConfig: a file without views (etc.) throws and changes nothing', async () => {
  const [cfg] = await loadApp('src/lib/config.svelte.js');
  fakeFetch({ 'GET api/config': () => new Response(JSON.stringify(dash)) });
  await cfg.load();
  const before = JSON.stringify(cfg.app.config);
  for (const bad of [{}, [], { cards: {}, layouts: { tablet: { width: 1, sidebar: {}, zones: {} } } }, { views: [{ id: 'x' }], cards: {} }]) {
    assert.throws(() => cfg.importConfig(bad), /isn't a Panalume dashboard/, JSON.stringify(bad));
    assert.equal(JSON.stringify(cfg.app.config), before, 'dashboard untouched');
    assert.equal(cfg.app.dirty, false);
  }
});
