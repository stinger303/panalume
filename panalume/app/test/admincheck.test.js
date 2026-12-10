// F03: when Home Assistant can't say who's an admin, nobody gets to edit.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fakeHA, startServer } from './helpers.js';

test('user lookup failing: PUT answers 503, /api/me says not admin, nothing written', async () => {
  const ha = await fakeHA({ token: 'sup', usersFail: true });
  const srv = await startServer({ SUPERVISOR_TOKEN: 'sup', HA_URL: ha.url });
  after(() => { srv.stop(); ha.close(); });
  const h = { 'X-Remote-User-Id': 'kid', 'Content-Type': 'application/json' };
  const put = await fetch(srv.base + '/api/config', { method: 'PUT', headers: h, body: '{"views":[],"cards":{},"layouts":{}}' });
  assert.equal(put.status, 503);
  assert.equal(fs.existsSync(path.join(srv.data, 'dashboard.json')), false);
  const me = await fetch(srv.base + '/api/me', { headers: h }).then((r) => r.json());
  assert.equal(me.admin, false);
});
