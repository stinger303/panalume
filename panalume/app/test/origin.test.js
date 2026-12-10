// F01: another site's page must not get a Home Assistant websocket through the add-on's direct port.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fakeHA, startServer, openWs, nextMsg } from './helpers.js';
import { fromIngress, originOk } from '../server/guard.js';

test('originOk: same address only, no Origin is not a web page', () => {
  assert.equal(originOk(undefined, 'ha.local:8099'), true);
  assert.equal(originOk('http://ha.local:8099', 'ha.local:8099'), true);
  assert.equal(originOk('https://evil.example', 'ha.local:8099'), false);
  assert.equal(originOk('null', 'ha.local:8099'), false);
});

test('fromIngress: only the Supervisor address, only in the add-on', () => {
  assert.equal(fromIngress('sup', '172.30.32.2'), true);
  assert.equal(fromIngress('sup', '::ffff:172.30.32.2'), true);
  assert.equal(fromIngress('sup', '192.168.1.20'), false);
  assert.equal(fromIngress(undefined, '172.30.32.2'), false);
});

test('add-on direct port: cross-site websocket refused, same-site allowed', async () => {
  const ha = await fakeHA({ token: 'sup' });
  const srv = await startServer({ SUPERVISOR_TOKEN: 'sup', HA_URL: ha.url });
  after(() => { srv.stop(); ha.close(); });
  for (const p of ['/api/websocket', '/api/live', '/api/camera?entity=camera.door']) {
    const evil = await openWs(srv.ws + p, { Origin: 'https://evil.example' });
    assert.equal(evil.status, 403, `${p} from another site`);
  }
  const own = await openWs(srv.ws + '/api/websocket', { Origin: srv.base });
  assert.equal(own.status, 101);
  assert.equal((await nextMsg(own.ws)).type, 'auth_ok');
  own.ws.close();
});
