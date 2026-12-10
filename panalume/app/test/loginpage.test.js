// F11: the sign-in page only says the password is wrong when it is.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { startServer } from './helpers.js';

test('sign-in page: a message for each kind of failure, and a label', async () => {
  const srv = await startServer({ PANALUME_PASSWORD: 'secret' });
  after(() => srv.stop());
  const page = await fetch(srv.base + '/').then((r) => r.text());
  assert.match(page, /<input id="pw"[^>]*aria-label="Password"/);
  const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];
  const said = async (answer) => {
    const ctx = { e: { textContent: '' }, pw: { value: 'x', select() {} }, f: {}, location: { reload() {} }, JSON, fetch: async () => answer() };
    vm.runInNewContext(script, ctx);
    await ctx.f.onsubmit({ preventDefault() {} });
    return ctx.e.textContent;
  };
  assert.match(await said(() => { throw new TypeError('Failed to fetch'); }), /Can't reach Panalume/);
  assert.match(await said(() => ({ ok: false, status: 502 })), /had a problem/);
  assert.match(await said(() => ({ ok: false, status: 429 })), /Too many tries/);
  assert.match(await said(() => ({ ok: false, status: 401 })), /password isn't right/);
});
