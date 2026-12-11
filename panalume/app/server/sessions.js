// Sign-in sessions for the standalone image: one per device, so one can be signed out
// without the others. The cookie holds a random token; only its SHA-256 is kept, in
// DATA/sessions.json, so the file can't be used to sign in. A session lasts 30 days from
// when it was last used. The file also keeps a slow hash (scrypt) of the password, so a
// changed password signs every device out.
import fs from 'node:fs';
import crypto from 'node:crypto';

export const LIFETIME = 30 * 24 * 3600e3;
// last_seen (and the cookie's lifetime) is renewed at most this often, to save writes.
const RENEW = 3600e3;
// Old sessions beyond this many (least recently used first) are dropped.
const MAX = 200;

const hash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const pwHash = (password, salt) => crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), 32).toString('hex');

/** file: where to keep them. password: the sign-in password. now: the clock (tests). */
export function createSessions({ file, password, now = Date.now }) {
  let saved = null;
  try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  let list = new Map();
  let pw = saved?.password;
  let pwSame = false;
  try {
    const a = Buffer.from(pwHash(password, pw.salt), 'hex'), b = Buffer.from(String(pw.hash), 'hex');
    pwSame = a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {}
  // Same password: keep the sessions. Changed (or first run): everyone signs in again.
  if (pwSame && saved.sessions && typeof saved.sessions === 'object') {
    for (const [h, s] of Object.entries(saved.sessions)) if (/^[0-9a-f]{64}$/.test(h) && s && typeof s === 'object') list.set(h, s);
  }
  const changed = !!pw && !pwSame;
  if (!pwSame) { const salt = crypto.randomBytes(16).toString('hex'); pw = { salt, hash: pwHash(password, salt) }; }

  const save = () => {
    const out = { version: 1, password: pw, sessions: Object.fromEntries(list) };
    fs.writeFileSync(file + '.tmp', JSON.stringify(out, null, 1), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
  };
  const expired = (s, t) => !(t - Date.parse(s.last_seen) < LIFETIME);
  const prune = (t) => {
    let n = 0;
    for (const [h, s] of list) if (expired(s, t)) { list.delete(h); n++; }
    return n;
  };
  if (prune(now()) || !pwSame) save();

  return {
    /** Whether a changed password just signed everyone out. */
    passwordChanged: changed,
    /** A new session: returns the token for the cookie. */
    create(label = '') {
      const t = now();
      const token = crypto.randomBytes(32).toString('base64url');
      prune(t);
      list.set(hash(token), { created_at: new Date(t).toISOString(), last_seen: new Date(t).toISOString(), label: String(label).slice(0, 120) });
      if (list.size > MAX) [...list].sort((a, b) => Date.parse(a[1].last_seen) - Date.parse(b[1].last_seen)).slice(0, list.size - MAX).forEach(([h]) => list.delete(h));
      save();
      return token;
    },
    /** The session for a token: { id, renewed } (renewed: last_seen just moved on, so send the
     *  cookie again for another 30 days), or null if there's none, or it has run out. */
    check(token) {
      if (!token) return null;
      const id = hash(token);
      const s = list.get(id);
      if (!s) return null;
      const t = now();
      if (expired(s, t)) { list.delete(id); save(); return null; }
      if (t - Date.parse(s.last_seen) < RENEW) return { id, renewed: false };
      s.last_seen = new Date(t).toISOString();
      save();
      return { id, renewed: true };
    },
    /** Sign out one session (by its id, from check()). */
    revoke(id) { if (list.delete(id)) save(); },
    /** Sign out every session but this one; returns how many. */
    revokeOthers(id) {
      let n = 0;
      for (const h of [...list.keys()]) if (h !== id) { list.delete(h); n++; }
      if (n) save();
      return n;
    },
    get size() { return list.size; },
  };
}
