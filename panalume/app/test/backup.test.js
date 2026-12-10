// F04 (server half): the dashboard a save replaces is kept in backups/.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './helpers.js';

const dash = (name) => JSON.stringify({ views: [{ id: 'home', name }], cards: {}, layouts: { tablet: { width: 1280, sidebar: { enabled: false }, zones: {} } } });

test('a save keeps the replaced dashboard, at most one copy per 10 minutes', async () => {
  const srv = await startServer({});
  after(() => srv.stop());
  const put = (body) => fetch(srv.base + '/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }).then((r) => r.status);
  assert.equal(await put(dash('real')), 200);
  assert.equal(await put(dash('starter')), 200);
  assert.equal(await put(dash('starter, moved')), 200);
  const dir = path.join(srv.data, 'backups');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  assert.equal(files.length, 1);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8')).views[0].name, 'real');
});
