// F15 (the part done): one device sending wrong passwords can't stop everyone else signing in.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startServer } from './helpers.js';

const login = (srv, password, from) => new Promise((ok) => {
  const body = JSON.stringify({ password });
  const req = http.request(srv.base + '/api/login', { method: 'POST', localAddress: from, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, (res) => { res.resume(); ok(res.statusCode); });
  req.on('error', () => ok(0));
  req.end(body);
});

test('30+ wrong passwords from elsewhere: a new address with the right one still signs in', async () => {
  const srv = await startServer({ PANALUME_PASSWORD: 'right' });
  after(() => srv.stop());
  // Three noisy devices, 12 wrong tries each, all at once.
  const noisy = await Promise.all(['127.0.0.2', '127.0.0.3', '127.0.0.4'].flatMap((ip) => Array.from({ length: 12 }, () => login(srv, 'wrong', ip))));
  assert.ok(noisy.every((s) => s === 401 || s === 429), String(noisy));
  assert.equal(await login(srv, 'wrong', '127.0.0.2'), 429, 'the noisy device is still held back');
  assert.equal(await login(srv, 'right', '127.0.0.9'), 200, 'the owner on a new tablet gets in');
  assert.equal(await login(srv, 'wrong', '127.0.0.10'), 401, 'a new address gets one try');
  assert.equal(await login(srv, 'right', '127.0.0.10'), 429, 'and only one, while the limit is reached');
});
