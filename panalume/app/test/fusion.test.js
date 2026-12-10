// F13: the ha-fusion import gives up instead of hanging, closes its connection, and is for admins only.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fakeHA, startServer } from './helpers.js';

test('/api/fusion: a refused token answers with an error instead of hanging', async () => {
  const ha = await fakeHA({ token: 'right' });
  const srv = await startServer({ HA_URL: ha.url, HA_TOKEN: 'wrong' });
  after(() => { srv.stop(); ha.close(); });
  const r = await fetch(srv.base + '/api/fusion', { signal: AbortSignal.timeout(5000) });
  assert.equal(r.status, 500);
  assert.match((await r.json()).error, /refused the token/);
});

test('viaIngress: no answer times out and closes the connection', async () => {
  const { viaIngress } = await import('../server/fusion.js');
  const ha = await fakeHA({ token: 't', ignore: ['supervisor/api'] });
  after(() => ha.close());
  await assert.rejects(viaIngress(ha.url, 't', 300), /didn't answer in time/);
  await new Promise((ok) => setTimeout(ok, 100));
  assert.equal(ha.wss.clients.size, 0, 'connection closed');
});

test('/api/fusion: not for non-admin Home Assistant users', async () => {
  const ha = await fakeHA({ token: 'sup', users: [{ id: 'boss', is_owner: true }, { id: 'kid' }] });
  const srv = await startServer({ SUPERVISOR_TOKEN: 'sup', HA_URL: ha.url });
  after(() => { srv.stop(); ha.close(); });
  const r = await fetch(srv.base + '/api/fusion', { headers: { 'X-Remote-User-Id': 'kid' }, signal: AbortSignal.timeout(5000) });
  assert.equal(r.status, 403);
});
