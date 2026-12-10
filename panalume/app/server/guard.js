// Small, side-effect-free checks used by the server (kept apart from index.js so
// they can be tested on their own: npm test).

// In the add-on, Home Assistant's ingress reaches Panalume from the Supervisor at this
// address. Anything else (the optional direct port) is someone on the network.
export const INGRESS_IP = '172.30.32.2';
export const fromIngress = (sup, remote) => !!sup && String(remote || '').replace(/^::ffff:/, '') === INGRESS_IP;

/** A browser page may only open a websocket to the address it was served from, so another
 *  site open in some browser on the network can't drive Home Assistant through Panalume.
 *  Requests without an Origin aren't from a web page and are left to the sign-in. */
export function originOk(origin, host) {
  if (!origin) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}
