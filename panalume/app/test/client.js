// Load the app's own modules (Svelte runes and all) in Node for tests, through Vite's
// SSR loader, with just enough of a browser around them: a fake fetch, a WebSocket that
// never connects, localStorage and friends.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
    WebSocket: class { static CONNECTING = 0; static OPEN = 1; readyState = 0; send() {} close() {} },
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

let server;
/** Import app modules (paths from the app folder, e.g. 'src/lib/config.svelte.js'). */
export async function loadApp(...files) {
  browserish();
  fakeFetch({});
  server ??= await createServer({ root: APP, configFile: false, logLevel: 'error', plugins: [svelte()], server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  return Promise.all(files.map((f) => server.ssrLoadModule(f.startsWith('src/') ? '/' + f : f)));
}
export const closeApp = () => server?.close();
