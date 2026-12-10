// Small, side-effect-free checks used by the server (kept apart from index.js so
// they can be tested on their own: npm test).

// In the add-on, Home Assistant's ingress reaches Panalume from the Supervisor at this
// address. Anything else (the optional direct port) is someone on the network.
export const INGRESS_IP = '172.30.32.2';
export const fromIngress = (sup, remote) => !!sup && String(remote || '').replace(/^::ffff:/, '') === INGRESS_IP;

// What Home Assistant users who aren't admins may do through Panalume. Every page's
// websocket is signed in with the Supervisor's (admin) token, so without this anyone who
// can open Panalume could do anything an admin can. These are the commands Panalume's
// cards send; everything else is answered "unauthorized" (and logged, once per kind).
const USER_COMMANDS = new Set([
  'ping', 'get_config', 'get_panels', 'subscribe_entities', 'render_template', 'unsubscribe_events',
  'call_service', 'subscribe_events',
  'history/history_during_period', 'recorder/statistics_during_period', 'energy/get_prefs',
  'config/entity_registry/list_for_display', 'config/entity_registry/get', 'config/device_registry/list', 'config/area_registry/list',
  'config_entries/get', 'repairs/list_issues', 'frontend/get_translations', 'lovelace/config',
  'weather/subscribe_forecast', 'todo/item/subscribe', 'persistent_notification/subscribe',
  'media_source/browse_media', 'media_source/resolve_media', 'logbook/event_stream',
  'camera/stream', 'camera/capabilities', 'camera/webrtc/offer', 'camera/webrtc/candidate', 'camera/webrtc/get_client_config',
]);
// subscribe_events with no event_type is every event on the bus; only these are needed.
const USER_EVENTS = new Set(['entity_registry_updated', 'device_registry_updated', 'area_registry_updated', 'panalume_notify']);
// Services that run the system rather than a device (Home Assistant keeps most of these to admins too).
const ADMIN_DOMAINS = new Set(['hassio', 'backup', 'recorder', 'logger', 'system_log', 'cloud', 'shell_command', 'python_script', 'pyscript', 'hacs']);
const HA_ENTITY_SERVICES = new Set(['turn_on', 'turn_off', 'toggle', 'update_entity']);

/** Whether a non-admin may send this websocket frame. Returns '' when it may, else what was refused. */
export function userFrameRefused(text) {
  let m;
  try { m = JSON.parse(text); } catch { return 'unreadable'; }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return 'unreadable';
  const type = String(m.type);
  if (!USER_COMMANDS.has(type)) return type;
  if (type === 'subscribe_events' && !USER_EVENTS.has(m.event_type)) return `subscribe_events ${m.event_type || '(all)'}`;
  if (type === 'call_service') {
    const d = String(m.domain), s = String(m.service);
    if (ADMIN_DOMAINS.has(d) || (d === 'homeassistant' && !HA_ENTITY_SERVICES.has(s)) || s === 'reload' || s.startsWith('reload_')) return `call_service ${d}.${s}`;
  }
  return '';
}

/** Home Assistant addresses a non-admin may fetch through /ha/: pictures, camera snapshots,
 *  calendars, the www folder and signed media links. */
export function userPathOk(p, signed) {
  if (signed) return !p.startsWith('/api/');
  return /^\/api\/(camera_proxy|camera_proxy_stream|media_player_proxy|image_proxy|image\/serve|calendars|brands)\//.test(p) || p.startsWith('/local/');
}

/** A browser page may only open a websocket to the address it was served from, so another
 *  site open in some browser on the network can't drive Home Assistant through Panalume.
 *  Requests without an Origin aren't from a web page and are left to the sign-in. */
export function originOk(origin, host) {
  if (!origin) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}
