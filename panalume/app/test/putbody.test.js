// F10: PUT /api/config caps the body and only stores something the app can open.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { startServer } from './helpers.js';
import { dashboardProblem } from '../server/shape.js';

const dash = { views: [{ id: 'home', name: 'Home 🌅' }], cards: { a: { id: 'a', type: 'clock' } }, layouts: { tablet: { width: 1280, sidebar: { enabled: false }, zones: {} } } };

test('dashboardProblem', () => {
  assert.equal(dashboardProblem(dash), '');
  for (const bad of [null, [], {}, 'x', { views: [], cards: {} }, { views: {}, cards: {}, layouts: {} }, { views: [], cards: [], layouts: {} }, { views: [], cards: {}, layouts: { tablet: {} } }]) {
    assert.notEqual(dashboardProblem(bad), '', JSON.stringify(bad));
  }
});

test('server: wrong shapes are refused (400), huge bodies too (413), the saved one stays', async () => {
  const srv = await startServer({});
  after(() => srv.stop());
  const file = path.join(srv.data, 'dashboard.json');
  const put = (body) => fetch(srv.base + '/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }).then((r) => r.status);
  assert.equal(await put(JSON.stringify(dash)), 200);
  for (const bad of ['{}', '[]', 'not json', '{"views":[],"cards":{}}']) assert.equal(await put(bad), 400, bad);
  // 11 MB, streamed without a Content-Length.
  const status = await new Promise((ok) => {
    const req = http.request(srv.base + '/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' } }, (res) => { res.resume(); ok(res.statusCode); });
    req.on('error', () => ok(0));
    const mb = Buffer.alloc(1024 * 1024, 32);
    for (let i = 0; i < 11; i++) req.write(mb);
    req.end();
  });
  assert.equal(status, 413);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), dash, 'the saved dashboard (emoji and all) is untouched');
});
