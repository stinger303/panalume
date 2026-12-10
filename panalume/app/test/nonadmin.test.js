// F02: Home Assistant users who aren't admins must not get admin power through the
// websocket and /ha/ proxies (both use the Supervisor's token).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fakeHA, startServer, openWs, nextMsg } from './helpers.js';
import { userFrameRefused, userPathOk } from '../server/guard.js';

test('userFrameRefused: cards\' commands pass, admin ones do not', () => {
  const f = (m) => userFrameRefused(JSON.stringify(m));
  assert.equal(f({ id: 1, type: 'subscribe_entities' }), '');
  assert.equal(f({ id: 1, type: 'call_service', domain: 'light', service: 'turn_on' }), '');
  assert.equal(f({ id: 1, type: 'call_service', domain: 'homeassistant', service: 'toggle' }), '');
  assert.equal(f({ id: 1, type: 'subscribe_events', event_type: 'entity_registry_updated' }), '');
  // Added by cards and features after the fix was first written (Activity card, area
  // names, panalume_notify banners).
  assert.equal(f({ id: 1, type: 'subscribe_events', event_type: 'area_registry_updated' }), '');
  assert.equal(f({ id: 1, type: 'subscribe_events', event_type: 'panalume_notify' }), '');
  assert.equal(f({ id: 1, type: 'logbook/event_stream', start_time: '2026-01-01T00:00:00Z' }), '');
  assert.notEqual(f({ id: 1, type: 'subscribe_events', event_type: 'call_service' }), '');
  assert.notEqual(f({ id: 1, type: 'supervisor/api', endpoint: '/backups' }), '');
  assert.notEqual(f({ id: 1, type: 'config/auth/list' }), '');
  assert.notEqual(f({ id: 1, type: 'subscribe_events' }), '');
  assert.notEqual(f({ id: 1, type: 'call_service', domain: 'hassio', service: 'addon_stop' }), '');
  assert.notEqual(f({ id: 1, type: 'call_service', domain: 'homeassistant', service: 'restart' }), '');
  assert.notEqual(f({ id: 1, type: 'call_service', domain: 'automation', service: 'reload' }), '');
  assert.notEqual(userFrameRefused('[{"type":"supervisor/api"}]'), '');
  assert.notEqual(userFrameRefused('nonsense'), '');
});

test('userPathOk: pictures, calendars, www and signed media only', () => {
  // Paths are as the server sees them: already normalised by new URL().
  const p = (s) => new URL(s, 'http://x').pathname.slice(3);
  assert.equal(userPathOk(p('/ha/api/camera_proxy/camera.door'), false), true);
  assert.equal(userPathOk(p('/ha/api/calendars/calendar.home'), false), true);
  assert.equal(userPathOk(p('/ha/local/pic.jpg'), false), true);
  assert.equal(userPathOk(p('/ha/media/local/a.jpg'), true), true);
  assert.equal(userPathOk(p('/ha/api/config'), false), false);
  assert.equal(userPathOk(p('/ha/api/hassio/backups'), false), false);
  assert.equal(userPathOk(p('/ha/local/../api/config'), false), false);
  assert.equal(userPathOk(p('/ha/local/%2e%2e/api/config'), false), false);
});

test('non-admin ingress user: card commands forwarded, admin commands refused', async () => {
  const ha = await fakeHA({ token: 'sup', users: [{ id: 'boss', is_owner: true }, { id: 'kid', group_ids: ['system-users'] }] });
  const srv = await startServer({ SUPERVISOR_TOKEN: 'sup', HA_URL: ha.url });
  after(() => { srv.stop(); ha.close(); });

  const kid = (await openWs(srv.ws + '/api/websocket', { 'X-Remote-User-Id': 'kid' })).ws;
  assert.equal((await nextMsg(kid)).type, 'auth_ok');
  kid.send(JSON.stringify({ id: 1, type: 'supervisor/api', endpoint: '/backups', method: 'get' }));
  const r1 = await nextMsg(kid);
  assert.deepEqual([r1.id, r1.success, r1.error.code], [1, false, 'unauthorized']);
  kid.send(JSON.stringify({ id: 2, type: 'call_service', domain: 'hassio', service: 'addon_stop', service_data: { addon: 'x' } }));
  assert.equal((await nextMsg(kid)).success, false);
  kid.send(JSON.stringify({ id: 3, type: 'call_service', domain: 'light', service: 'turn_on' }));
  assert.equal((await nextMsg(kid)).success, true);
  assert.deepEqual(ha.got.filter((m) => m.type !== 'config/auth/list').map((m) => m.type + (m.domain ? ' ' + m.domain : '')), ['call_service light']);
  kid.close();

  const boss = (await openWs(srv.ws + '/api/websocket', { 'X-Remote-User-Id': 'boss' })).ws;
  assert.equal((await nextMsg(boss)).type, 'auth_ok');
  boss.send(JSON.stringify({ id: 1, type: 'supervisor/api', endpoint: '/backups', method: 'get' }));
  assert.equal((await nextMsg(boss)).success, true);
  boss.close();

  const get = (path, user) => fetch(srv.base + path, { headers: { 'X-Remote-User-Id': user } }).then((r) => r.status);
  assert.equal(await get('/ha/api/config', 'kid'), 403);
  assert.equal(await get('/ha/api/camera_proxy/camera.door', 'kid'), 200);
  assert.equal(await get('/ha/api/config', 'boss'), 200);
});
