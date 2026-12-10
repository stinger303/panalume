// Load the app's own modules (Svelte runes and all) in Node for tests, through Vite's
// SSR loader, with just enough of a browser around them: a fake fetch, a WebSocket that
// never connects, localStorage and friends.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The app's own timers (the shared clock, connection retries) mustn't keep a test file running.
const realSetInterval = globalThis.setInterval, realSetTimeout = globalThis.setTimeout;
globalThis.setInterval = (...a) => { const t = realSetInterval(...a); t?.unref?.(); return t; };
globalThis.setTimeout = (...a) => { const t = realSetTimeout(...a); t?.unref?.(); return t; };

function browserish() {
  const store = new Map();
  const noop = () => {};
  Object.assign(globalThis, {
    // ?device=tablet: config.svelte.js's own `screen` state shadows window.screen, which
    // detectDevice() would otherwise reach while the module is still loading.
    location: { hash: '', pathname: '/', protocol: 'http:', host: 'test', search: '?device=tablet', reload: noop },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    innerWidth: 1280,
    screen: { width: 1280 },
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    addEventListener: noop,
    removeEventListener: noop,
    history: { replaceState: noop },
    document: { addEventListener: noop, visibilityState: 'visible', cookie: '' },
    // Never connects by itself; tests can find it in `sockets`, open it and read what was sent.
    WebSocket: class { static CONNECTING = 0; static OPEN = 1; readyState = 0; sent = []; constructor(url) { this.url = url; (globalThis.sockets ??= []).push(this); } send(d) { this.sent.push(JSON.parse(d)); } close() {} },
  });
  globalThis.window = globalThis;
}

/** fetch for the app: `routes` maps 'METHOD path' to a function (init) => Response. Calls are kept in `calls`. */
export function fakeFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const key = `${init.method || 'GET'} ${url}`;
    calls.push({ key, init });
    const f = routes[key];
    if (!f) throw new TypeError('Failed to fetch');
    return f(init);
  };
  return calls;
}

// Test files run side by side; each Vite server gets its own pre-bundle cache so they don't trip over each other.
const cacheDir = (kind) => path.join(os.tmpdir(), `panalume-vite-${kind}-${process.pid}`);
let server;
/** Import app modules (paths from the app folder, e.g. 'src/lib/config.svelte.js'). */
export async function loadApp(...files) {
  browserish();
  fakeFetch({});
  server ??= await createServer({ root: APP, cacheDir: cacheDir('ssr'), configFile: false, logLevel: 'error', plugins: [svelte()], server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  return Promise.all(files.map((f) => server.ssrLoadModule(f.startsWith('src/') ? '/' + f : f)));
}
let clientServer;
/** Like loadApp, but compiled as for the browser, so $effect / createSubscriber really run. */
export async function loadClient(...files) {
  browserish();
  fakeFetch({});
  clientServer ??= await createServer({
    root: APP, cacheDir: cacheDir('client'), configFile: false, logLevel: 'error', appType: 'custom',
    plugins: [svelte({ dynamicCompileOptions: () => ({ generate: 'client' }) })],
    ssr: { noExternal: true, resolve: { conditions: ['browser'], externalConditions: ['browser'] } },
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  return Promise.all(files.map((f) => clientServer.ssrLoadModule(f.startsWith('src/') || f.startsWith('test/') ? '/' + f : f)));
}
export async function closeApp() {
  await Promise.all([server?.close(), clientServer?.close()]);
  for (const k of ['ssr', 'client']) fs.rmSync(cacheDir(k), { recursive: true, force: true });
}
