# Fixes: panalume audit 2026-12-09

Branch `fix/audit-20261209`, one commit per finding. Nothing was pushed, merged, tagged, version-bumped or deployed.

The repo had no test suite, so this pass adds one: `npm test` in `panalume/app`, which runs `node --test test/*.test.js`.
- **Server tests** start `server/index.js` against a fake Home Assistant websocket and HTTP server, with a temporary data folder.
- **Client tests** load the app's own modules in Node through Vite's SSR loader (`test/client.js`). They run in either server or browser compile mode.
- **The image is unchanged.** `test/` isn't copied into either Docker image, and the one new dev dependency (`linkedom`) is pruned from them.

Each test was also run against the code before its fix (HEAD's `server/index.js` via `PANALUME_TEST_SERVER`, or the previous client file put back temporarily) to show it failed there. Those failures are quoted under each gate below.

| Finding | Status | Commit | What changed |
|---|---|---|---|
| F01 | fixed | 63dd747 | Every websocket upgrade not from the Supervisor ingress address (172.30.32.2) must have Origin host = Host when it sends an Origin (add-on and standalone); see "Needs decision" |
| F02 | fixed (policy needs decision) | 4a990cc | Non-admin ingress users: websocket frames limited to the commands the cards send (call_service minus system domains, reload and non-entity `homeassistant.*` services); `/ha/` limited to pictures, camera and media proxies, calendars, `/local/` and signed media |
| F03 | fixed | e2dce40 | `isAdmin` fails closed: uses the last known admin list, else "unknown": PUT answers 503, `/api/me` says not admin, the proxies treat the user as non-admin |
| F04 | fixed | 9a4cde4 | Starter shown only when the server answers `null`; otherwise "Couldn't load your dashboard" + Retry and no saving; server copies the replaced dashboard to `data/backups/` (≤1 per 10 min, newest 20) |
| F05 | fixed | bcd382f | `save()` returns true/false, toasts the reason, retries with backoff (not on 403/409); Done waits and stays in edit mode on failure (Done again leaves); "Not saved" status and a status dot at ≤480px; failed undo is rolled back |
| F06 | fixed | 5ac786c | New `src/lib/sanitize.js` allowlist sanitizer (inert DOMParser) applied to Template lines HTML; label now "basic HTML allowed" |
| F07 | fixed | f4a3697 | Template subscriptions are reference-counted with Svelte `createSubscriber`; dropped (and their cached result deleted) a minute after nothing reads them; untracked reads keep today's behaviour |
| F08 | fixed | d149bb3 | ETag on GET/PUT `/api/config`, If-Match → 409 with current revision; client sends it, serialises saves, asks keep-mine / load-theirs on 409; taking the server's copy clears undo; undo sends If-Match |
| F09 | fixed | 5316fdc | Predbat plan text read with `htmlText()` in a `createHTMLDocument` (inert) document instead of a live-page element |
| F10 | fixed | b0ce550 | PUT body capped at 10 MB (413), read as bytes then decoded once, shape-checked by new `server/shape.js` (400 otherwise) |
| F11 | fixed | 9410b49 | Sign-in page: separate messages for no connection / 401 / 429 / other errors; `aria-label="Password"`, message line `role="alert"` |
| F12 | fixed | 764be90 | `importConfig()` validates the shape (shared `server/shape.js`) and throws without changing anything; the Import picker toasts why and resets itself |
| F13 | fixed | d64afec | `viaIngress` rejects on `auth_invalid` and after 15 s, terminating the socket; `/api/fusion` requires an admin |
| F14 | fixed | b4e037b | Tappable cards: `role="button"`, `tabindex="0"`, `aria-label`, Enter/Space taps, focus outline. Pop-ups: `aria-label`, focus to close button, Tab trapped, focus restored on close |
| F15 | needs decision (safe part fixed) | 3197c56 | Global sign-in limit no longer locks out addresses with no wrong password this minute (they get one try); per-device sessions not done, see below |

## Needs decision

- **F15: per-device sign-in sessions (standalone image).** Random per-session tokens stored hashed in `DATA/sessions.json`, with logout revoking the current one and "sign out all other devices", change the sign-in model. Switching signs out every existing tablet. The alternative keeps accepting the old shared HMAC cookie, which keeps the unrevocable credential the finding is about. Also undecided: session lifetime, and whether a password change should still sign everyone out. Only the limiter change was made.
- **F02: which non-admin access is right.** I implemented option (a) to keep the 0.28.0 behaviour of everyone opening Panalume, rather than (b) `panel_admin: true`. Owner decisions:
  - **(a) or (b).**
  - **The `call_service` policy.** System domains are blocked: `hassio`, `backup`, `recorder`, `logger`, `system_log`, `cloud`, `shell_command`, `python_script`, `pyscript`, `hacs`. So are `homeassistant.*` other than `turn_on`/`turn_off`/`toggle`/`update_entity`, and any `reload`/`reload_*` service. Everything else, e.g. `update.install`, `script.*`, notify, is allowed. A card action an admin set up with a blocked service won't work for non-admins.
  - **The read-only admin-ish commands the cards need.** These are allowed for non-admins: `config_entries/get` (Music), `repairs/list_issues` (Updates), `config/entity_registry/get` (Vacuum), `lovelace/config` and `get_panels`.
  - **Rollout.** Refused commands are logged once a minute per kind ("Refused "<type>" from a Home Assistant user who isn't an admin."), so a too-tight list shows up in the add-on log.
- **F01: options the finding left to the owner.**
  - Should the direct port refuse `/api/websocket` entirely unless the owner opts in? Not done: it would break wall tablets that use the port today.
  - **DNS rebinding.** The Origin = Host check doesn't stop it: a rebinding page sends a matching Host and Origin. Only an allowlist of host names would, which needs owner input. Clients that send no Origin header (non-browsers) are still allowed, as before; the port note covers people on the network.

## Gate output

Gate: `node --check` on every edited server file, then `npm run build` (in `panalume/app`), plus the new `npm test`. The output is trimmed to the result lines with grep. The build also prints the existing chunk-size warning and existing Svelte warnings in other cards; no new warnings in touched files.

### F01 (63dd747)
```
$ node --check server/index.js && node --check server/guard.js
node --check: server/index.js server/guard.js OK
$ npm run build
✓ 360 modules transformed.
✓ built in 1.44s
$ npm test
ℹ tests 3
ℹ pass 3
ℹ fail 0
```
Before fix (HEAD server): `✖ add-on direct port: cross-site websocket refused, same-site allowed — AssertionError: /api/websocket from another site 101 !== 403`

### F02 (4a990cc)
```
$ node --check server/index.js && node --check server/guard.js
node --check server/index.js server/guard.js: OK
$ npm run build
✓ 360 modules transformed.
✓ built in 1.45s
$ npm test
ℹ tests 6
ℹ pass 6
ℹ fail 0
```
Before fix (HEAD server): `✖ non-admin ingress user: card commands forwarded, admin commands refused — TypeError: Cannot read properties of undefined (reading 'code')` (`supervisor/api` from a non-admin was forwarded and succeeded)

### F03 (e2dce40)
```
$ node --check server/index.js
node --check server/index.js: OK
$ npm run build
✓ 360 modules transformed.
✓ built in 1.44s
$ npm test
ℹ tests 7
ℹ pass 7
ℹ fail 0
```
Before fix (HEAD server): `✖ user lookup failing: PUT answers 503 … AssertionError: 200 !== 503` (the non-admin's PUT was saved)

### F04 (9a4cde4)
```
$ node --check server/index.js
node --check server/index.js: OK
$ npm run build
✓ 360 modules transformed.
✓ built in 1.44s
$ npm test
ℹ tests 10
ℹ pass 10
ℹ fail 0
```
Before fix: `✖ load: failures show an error and keep the starter (and saving) away — AssertionError: no starter dashboard` (actual: the starter config with clock/nav/welcome cards); HEAD server: `✖ a save keeps the replaced dashboard … 0 !== 1` (no backup)

### F05 (bcd382f), client only
```
$ npm run build
✓ 360 modules transformed.
✓ built in 1.50s
$ npm test
ℹ tests 12
ℹ pass 12
ℹ fail 0
```
Before fix: `✖ save: failure is reported, kept unsaved and retried — AssertionError: save() says it did not save (and does not throw) + Error: save failed`; `✖ undo: a failed PUT leaves the dashboard and the undo list as they were`

### F06 (5ac786c), client only
```
$ npm run build
✓ 361 modules transformed.
✓ built in 1.48s
$ npm test
ℹ tests 15
ℹ pass 15
ℹ fail 0
```
Before fix: `✖ Template lines: an entity name with an onerror handler is shown without it — The input was expected to not match /onerror/. Input: '…Now playing: <b>Song</b><img src=x onerror="alert(1)">…'`

### F07 (f4a3697), client only
```
$ npm run build
✓ 361 modules transformed.
✓ built in 1.61s
$ npm test
ℹ tests 16
ℹ pass 16
ℹ fail 0
```
Before fix: `✖ typing a template leaves one live subscription, not one per keystroke — AssertionError: the three half-typed ones are dropped, the shown one kept; + actual [] - expected [1, 2, 3]`

### F08 (d149bb3)
```
$ node --check server/index.js
node --check server/index.js: OK
$ npm run build
✓ 361 modules transformed.
✓ built in 1.43s
$ npm test
ℹ tests 19
ℹ pass 19
ℹ fail 0
```
Before fix: `✖ server: PUT with a stale If-Match answers 409 … null !== '"none"'` (no ETag); `✖ client: a conflict asks; Cancel loads the other screen's version … 0 !== 1` (never asked, overwrote); `✖ client: a conflict asks; OK keeps this screen's version`

### F09 (5316fdc), client only
```
$ npm run build
✓ 361 modules transformed.
✓ built in 1.49s
$ npm test
ℹ tests 21
ℹ pass 21
ℹ fail 0
```
Before fix: `✖ Predbat: plan HTML never goes into a live-page element — AssertionError: no HTML given to a live element + [ 'Charge <img src=x onerror="alert(1)">to 80%' ]`

### F10 (b0ce550)
```
$ node --check server/index.js && node --check server/shape.js
node --check server/index.js server/shape.js: OK
$ npm run build
✓ 361 modules transformed.
✓ built in 1.52s
$ npm test
ℹ tests 23
ℹ pass 23
ℹ fail 0
```
Before fix (HEAD server): `✖ server: wrong shapes are refused (400), huge bodies too (413), the saved one stays — AssertionError: {} 200 !== 400` (HEAD stored `{}`)

### F11 (9410b49)
```
$ node --check server/index.js
node --check server/index.js: OK
$ npm run build
✓ 361 modules transformed.
✓ built in 1.46s
$ npm test
ℹ tests 24
ℹ pass 24
ℹ fail 0
```
Before fix (HEAD server): `✖ sign-in page: a message for each kind of failure, and a label — The input did not match /<input id="pw"[^>]*aria-label="Password"/`

### F12 (764be90), client only (uses server/shape.js, checked under F10)
```
$ npm run build
✓ 362 modules transformed.
✓ built in 1.37s
$ npm test
ℹ tests 25
ℹ pass 25
ℹ fail 0
```
Before fix: `✖ importConfig: a file without views (etc.) throws and changes nothing — actual: TypeError: Cannot read properties of undefined (reading 'tablet')`

### F13 (d64afec)
```
$ node --check server/index.js && node --check server/fusion.js
node --check server/index.js server/fusion.js: OK
$ npm run build
✓ 362 modules transformed.
✓ built in 1.40s
$ npm test
ℹ tests 28
ℹ pass 28
ℹ fail 0
```
Before fix: `✖ /api/fusion: a refused token answers with an error instead of hanging — [TimeoutError: The operation was aborted due to timeout]`; `✖ viaIngress … TypeError: viaIngress is not a function`; `✖ /api/fusion: not for non-admin Home Assistant users — 500 !== 403`

### F14 (b4e037b), client only
```
$ npm run build
✓ 362 modules transformed.
✓ built in 1.32s
$ npm test
ℹ tests 30
ℹ pass 30
ℹ fail 0
```
Before fix: `✖ a tappable card is a named, focusable button; others are not — The input did not match /role="button"/`; `✖ a pop-up dialog has a name — The input did not match /aria-label="Lights"/`

### F15 (3197c56)
```
$ node --check server/index.js
node --check server/index.js: OK
$ npm run build
✓ 362 modules transformed.
✓ built in 1.30s
$ npm test
ℹ tests 31
ℹ pass 31
ℹ fail 0
```
Before fix (HEAD server): `✖ 30+ wrong passwords from elsewhere: a new address with the right one still signs in — AssertionError: the owner on a new tablet gets in 429 !== 200`

### Final, after all commits
```
$ node --check server/index.js && node --check server/guard.js && node --check server/shape.js && node --check server/fusion.js
node --check server/index.js server/guard.js server/shape.js server/fusion.js: OK
$ npm run build
✓ 362 modules transformed.
✓ built in 1.30s
$ npm test
ℹ tests 31
ℹ pass 31
ℹ fail 0
```

## Not verified

There was no Home Assistant install and no browser here. Everything below is untested against the real thing.

- **On a real HA install:**
  - **F01:** that ingress websocket upgrades arrive from 172.30.32.2. If they come from another Supervisor address and carry HA's Origin, ingress pages would get 403 on `/api/websocket`.
  - **F02:** that the Supervisor's ingress proxy sends `X-Remote-User-Id` on websocket upgrades as well as plain requests. If it doesn't, everyone is treated as an admin there (no header), as before.
  - **F02:** that the allowlist covers every card. It was built from the commands found in `src/`.
  - **F08:** that `ETag` / `If-Match` pass through ingress unchanged. If they're stripped, saves behave as before (no If-Match is sent, which the server accepts).
- **In a browser:**
  - **F14:** Enter/Space on a card, the pop-up focus moves and Tab trap. The tests check the rendered attributes only; linkedom couldn't host Svelte's client runtime.
  - **F05:** Done staying in edit mode, and the ≤480px status dot.
  - **F04:** the Retry screen's look.
  - **F06:** the sanitizer was tested with linkedom's DOMParser, not a browser's.
  - **F07:** the release timing, tested with Svelte compiled for the browser but without a DOM.
- **Noticed, not in the audit, not changed:**
  - The Markdown card (`src/cards/Markdown.svelte`) escapes `&<>` but not `"`, and its link pattern allows `"` in the URL, so `[x](https://a" onmouseover="…)` can probably add attributes to the generated `<a>`. Worth a look alongside F06.
  - `config.svelte.js` declares its own `screen` state, which shadows `window.screen` used by `detectDevice()` while the module loads. It works in the production bundle; unbundled (as in the tests) it throws, so the harness passes `?device=tablet`.
- **Commit author:** git had no identity configured. Commits were made with `-c user.name=cahljr -c user.email=<the account email>`; no git config was written.
