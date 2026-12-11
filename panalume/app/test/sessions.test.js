// F15: one sign-in session per device (standalone image), kept hashed on disk.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { startServer, openWs } from './helpers.js';
import { createSessions } from '../server/sessions.js';

const DAY = 24 * 3600e3;
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'panalume-sessions-')), 'sessions.json');

test('store: a token round-trips; anything else, including what is on disk, does not', () => {
  const file = tmp();
  const s = createSessions({ file, password: 'pw' });
  const token = s.create('Tablet');
  const got = s.check(token);
  assert.ok(got?.id, 'the token is a session');
  assert.equal(s.check(token + 'x'), null);
  assert.equal(s.check(''), null);
  // The file never holds a usable token: not the token itself, and no string in it signs in.
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(!text.includes(token), 'the raw token is not on disk');
  const strings = [...text.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  assert.ok(strings.includes(got.id), 'the session is kept by its hash');
  for (const str of strings) assert.equal(s.check(str), null, `"${str}" from the file signs nobody in`);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(Object.keys(JSON.parse(text).sessions[got.id]).sort(), ['created_at', 'label', 'last_seen']);
  // And it survives a restart with the same password.
  assert.equal(createSessions({ file, password: 'pw' }).check(token)?.id, got.id);
});

test('store: 30 days after last use a session has run out; using it keeps it going', () => {
  const file = tmp();
  let now = Date.parse('2026-01-01T00:00:00Z');
  const s = createSessions({ file, password: 'pw', now: () => now });
  const kept = s.create('used'), idle = s.create('idle');
  now += 29 * DAY;
  assert.equal(s.check(kept).renewed, true, 'used after 29 days: renewed');
  now += 2 * DAY; // 31 days since the start, 2 since `kept` was used
  assert.ok(s.check(kept), 'sliding: still signed in');
  assert.equal(s.check(idle), null, 'unused for 31 days: run out');
  assert.equal(s.size, 1, 'and dropped');
  now += 30 * DAY + 1;
  assert.equal(s.check(kept), null);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).sessions, {}, 'gone from the file too');
});

test('store: revoke signs out one session, revokeOthers all but one; a new password all', () => {
  const file = tmp();
  const s = createSessions({ file, password: 'pw' });
  const [a, b, c] = ['a', 'b', 'c'].map((l) => s.create(l));
  s.revoke(s.check(a).id);
  assert.equal(s.check(a), null);
  assert.ok(s.check(b) && s.check(c));
  assert.equal(s.revokeOthers(s.check(b).id), 1);
  assert.ok(s.check(b));
  assert.equal(s.check(c), null);
  const again = createSessions({ file, password: 'new' });
  assert.equal(again.passwordChanged, true);
  assert.equal(again.check(b), null, 'a changed password signs everyone out');
  assert.equal(createSessions({ file, password: 'new' }).passwordChanged, false);
});

// The server, over HTTP.
const login = async (srv, password = 'right', ua = 'test') => {
  const r = await fetch(srv.base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua }, body: JSON.stringify({ password }) });
  const set = r.headers.get('set-cookie') || '';
  return { status: r.status, set, cookie: set.split(';')[0] };
};
const get = (srv, cookie) => fetch(srv.base + '/api/config', { headers: cookie ? { Cookie: cookie } : {}, signal: AbortSignal.timeout(5000) });
const post = (srv, p, cookie) => fetch(srv.base + p, { method: 'POST', headers: { Cookie: cookie }, signal: AbortSignal.timeout(5000) });

test('server: each sign-in gets its own 30-day token; logout ends only that one', async () => {
  const srv = await startServer({ PANALUME_PASSWORD: 'right' });
  after(() => srv.stop());
  const a = await login(srv, 'right', 'Kitchen tablet'), b = await login(srv, 'right', 'Phone');
  assert.equal(a.status, 200);
  assert.match(a.set, /Max-Age=2592000/);
  assert.notEqual(a.cookie, b.cookie, 'one token per device');
  assert.equal((await get(srv, a.cookie)).status, 200);
  assert.equal((await get(srv)).status, 401);
  assert.equal((await get(srv, 'panalume=' + 'x'.repeat(43))).status, 401);
  const out = await post(srv, '/api/logout', a.cookie);
  assert.equal(out.status, 200);
  assert.match(out.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await get(srv, a.cookie)).status, 401, 'the signed-out token no longer works');
  assert.equal((await get(srv, b.cookie)).status, 200, 'the other device is still signed in');
  const disk = fs.readFileSync(path.join(srv.data, 'sessions.json'), 'utf8');
  assert.ok(!disk.includes(b.cookie.slice(9)), 'no raw token on disk');
  assert.match(disk, /Phone/);
  assert.doesNotMatch(disk, /Kitchen tablet/);
});

test('server: sign out all other devices, and their open connections close', async () => {
  const srv = await startServer({ PANALUME_PASSWORD: 'right' });
  after(() => srv.stop());
  const [a, b, c] = await Promise.all([login(srv), login(srv), login(srv)]);
  const { ws, status } = await openWs(srv.ws + '/api/live', { Cookie: a.cookie });
  assert.equal(status, 101);
  const closed = new Promise((ok) => { ws.on('close', (code) => ok(code)); setTimeout(() => ok('still open'), 3000); });
  const r = await post(srv, '/api/logout-others', b.cookie);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).signedOut, 2);
  assert.equal(await closed, 4001, "the other device's live connection is closed");
  assert.equal((await get(srv, a.cookie)).status, 401);
  assert.equal((await get(srv, c.cookie)).status, 401);
  assert.equal((await get(srv, b.cookie)).status, 200, 'this device stays signed in');
  assert.equal((await openWs(srv.ws + '/api/live', { Cookie: a.cookie })).status, 401);
});

test('server: the old shared cookie is turned away once; a new password signs everyone out', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'panalume-test-'));
  const secret = crypto.randomBytes(32);
  fs.writeFileSync(path.join(data, '.session-secret'), secret);
  const old = 'panalume=' + crypto.createHmac('sha256', secret).update('right').digest('hex');
  let srv = await startServer({ PANALUME_PASSWORD: 'right', DATA_DIR: data });
  const r = await get(srv, old);
  assert.equal(r.status, 401, 'the pre-session cookie is not accepted');
  assert.match(r.headers.get('set-cookie') || '', /^panalume=;.*Max-Age=0/, 'and the browser is told to drop it');
  assert.ok(!fs.existsSync(path.join(data, '.session-secret')), 'its secret is gone');
  const a = await login(srv);
  assert.equal((await get(srv, a.cookie)).status, 200, 'signing in again works');
  await srv.stop();
  srv = await startServer({ PANALUME_PASSWORD: 'right', DATA_DIR: data });
  assert.equal((await get(srv, a.cookie)).status, 200, 'sessions last across a restart');
  await srv.stop();
  srv = await startServer({ PANALUME_PASSWORD: 'changed', DATA_DIR: data });
  after(() => srv.stop());
  assert.equal((await get(srv, a.cookie)).status, 401, 'a new password signs everyone out');
  assert.match(srv.log(), /password has changed/);
});
