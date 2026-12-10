// Test helpers: a fake Home Assistant (websocket + a little HTTP) and a way to run
// Panalume's server against it on a free port, with its own data folder.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const freePort = () => new Promise((ok) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

/** A fake Home Assistant. `users` answers config/auth/list; every client frame is kept in `got`. */
export async function fakeHA({ users = [], token = 'tok', usersFail = false, ignore = [] } = {}) {
  const got = [];
  const httpGot = [];
  const server = http.createServer((req, res) => { httpGot.push(req.url); res.writeHead(200, { 'Content-Type': 'image/png' }); res.end('img'); });
  const wss = new WebSocketServer({ server, path: '/api/websocket' });
  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'auth_required', ha_version: 'test' }));
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      if (m.type === 'auth') return ws.send(JSON.stringify(m.access_token === token ? { type: 'auth_ok', ha_version: 'test' } : { type: 'auth_invalid', message: 'bad' }));
      got.push(m);
      if (ignore.includes(m.type)) return; // never answered
      if (m.type === 'config/auth/list') {
        if (usersFail) return ws.send(JSON.stringify({ id: m.id, type: 'result', success: false, error: { message: 'boom' } }));
        return ws.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: users }));
      }
      ws.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: null }));
    });
  });
  const port = await new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server.address().port)));
  return { url: `http://127.0.0.1:${port}`, got, httpGot, wss, close: () => { for (const c of wss.clients) c.terminate(); wss.close(); server.close(); } };
}

/** Run the server. Returns its base URL, its data folder and a stop(). */
export async function startServer(env = {}) {
  const port = await freePort();
  const data = env.DATA_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'panalume-test-'));
  // PANALUME_TEST_SERVER runs another copy of the server (e.g. an older one, to see a test fail).
  const child = spawn(process.execPath, [process.env.PANALUME_TEST_SERVER || 'server/index.js'], {
    cwd: APP,
    env: { PATH: process.env.PATH, PORT: String(port), DATA_DIR: data, DIST_DIR: path.join(data, 'no-dist'), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stderr.on('data', (d) => (log += d));
  await new Promise((ok, fail) => {
    child.stdout.on('data', (d) => { log += d; if (String(d).includes('Panalume on')) ok(); });
    child.on('exit', (c) => fail(new Error(`server exited ${c}: ${log}`)));
  });
  return { base: `http://127.0.0.1:${port}`, ws: `ws://127.0.0.1:${port}`, port, data, log: () => log, stop: () => new Promise((ok) => { child.once('exit', ok); child.kill(); }) };
}

/** Open a websocket; resolves with { ws, status } once it opens or is refused. */
export function openWs(url, headers = {}) {
  return new Promise((ok) => {
    const ws = new WebSocket(url, { headers });
    ws.on('open', () => ok({ ws, status: 101 }));
    ws.on('unexpected-response', (_req, res) => ok({ ws, status: res.statusCode }));
    ws.on('error', () => ok({ ws, status: 0 }));
  });
}

/** The next message on a websocket, parsed. */
export const nextMsg = (ws, ms = 3000) => new Promise((ok, fail) => {
  const t = setTimeout(() => fail(new Error('no message')), ms);
  ws.once('message', (d) => { clearTimeout(t); ok(JSON.parse(d)); });
});
