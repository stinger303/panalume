# Fixes, pass 2: panalume audit 2026-12-09 (owner decisions)

Branch `fix/audit2-20261210`, one commit per finding, on top of round 1 (`fix/audit-20261209`). Nothing was pushed, merged, tagged, version-bumped, deployed or restarted, and no live config was written. Both CHANGELOG notes are under a new **Unreleased** heading, because 0.40.0 is already released.

| Finding | Status | Commit | One line |
|---|---|---|---|
| F15 | fixed | 499e7bc | Per-device sessions: random 32-byte token in the cookie, only its SHA-256 kept in `DATA/sessions.json` with `{created_at, last_seen, label}`. 30 days sliding. Logout revokes only this session, and "Sign out all other devices" (editor → Layout) revokes the rest and closes their open websockets. A changed password signs everyone out. The old HMAC cookie is refused once and cleared, and `.session-secret` is removed. The global rate limiter is untouched. |
| F01 | fixed | 0cd3875 | `ports` / `ports_description` (8099/tcp) removed from the add-on's `panalume/config.yaml`, so ingress is the only way in. CHANGELOG notes the direct port is no longer published. |

## Gate

The gate for this repo is `node --check` on every edited server file, plus `npm run build`. `npm test` was also run.

### F15 (499e7bc), run on the tree as committed

```
node --check server/index.js: ok
node --check server/sessions.js: ok
✓ 362 modules transformed.
✓ built in 1.57s
ℹ tests 37
ℹ pass 37
ℹ fail 0
```

Before the fix: the three server tests were run against HEAD's `server/index.js` (a byte-identical copy, blob `230692f`, via `PANALUME_TEST_SERVER`):

```
✖ server: each sign-in gets its own 30-day token; logout ends only that one (156.091788ms)
✖ server: sign out all other devices, and their open connections close (20154.761069ms)
✖ server: the old shared cookie is turned away once; a new password signs everyone out (142.539933ms)
ℹ pass 0
ℹ fail 3
```

The three `store:` tests import the new `server/sessions.js`, which doesn't exist before the fix, so they can't pass there.

### F01 (0cd3875)

No server file was edited, so there is no `node --check`.

Before the fix:
```
✖ add-on config: ingress only, no direct port (1.608351ms)
  AssertionError [ERR_ASSERTION]: no port is published
```

After:
```
✓ 362 modules transformed.
✓ built in 1.53s
✔ add-on config: ingress only, no direct port (1.09312ms)
ℹ tests 38
ℹ pass 38
ℹ fail 0
```

### Final tree (0cd3875)

```
$ node --check server/index.js && node --check server/sessions.js
ok
$ npm run build
vite v8.3.7 building client environment for production...
✓ 362 modules transformed.
✓ built in 1.35s
$ npm test
✔ add-on config: ingress only, no direct port (0.774463ms)
✔ store: a token round-trips; anything else, including what is on disk, does not (86.101363ms)
✔ store: 30 days after last use a session has run out; using it keeps it going (39.910512ms)
✔ store: revoke signs out one session, revokeOthers all but one; a new password all (128.822279ms)
✔ server: each sign-in gets its own 30-day token; logout ends only that one (269.926842ms)
✔ server: sign out all other devices, and their open connections close (240.6207ms)
✔ server: the old shared cookie is turned away once; a new password signs everyone out (719.463507ms)
✔ 30+ wrong passwords from elsewhere: a new address with the right one still signs in (2346.279021ms)
ℹ tests 38
ℹ pass 38
ℹ fail 0
```

## Unverified

- **F15 in a browser.** The new Layout-tab buttons ("Sign out", "Sign out all other devices") compiled in the build, but nobody clicked them in a running app. The server side of both is covered by the tests above.
- **F15 on a real upgrade.** Migration was tested with a synthetic `.session-secret` and the matching HMAC cookie, not against a real `/data` volume from a 0.40.0 container.
- **F15 design choices beyond the brief.** To spot a password change, `sessions.json` keeps a salted scrypt hash of the password. The session label is the browser's User-Agent (first 120 characters). The file is capped at the 200 most recently used sessions. `last_seen`, and the re-sent cookie, are renewed at most once an hour to limit disk writes.
- **F01 on a running Home Assistant.** Nothing checked that the Supervisor drops the port mapping on update, because the running add-on was not touched as instructed. Existing installs that set a host port will lose it after updating to a build with this config.
- **Round-1 code left as is.** Server code and comments that guard the add-on's direct port (`fromIngress` / `originOk` on websocket upgrades, from round-1 F01) were kept. They are still correct for the standalone image and harmless for the add-on.
- **Earlier unfinished work.** This worktree held uncommitted F15 work and two scratch copies of `server/index.js` (`_head.js` = HEAD, `_new.js` = working copy) from an earlier run. The work was reviewed, tested before and after the fix, and committed as F15. The scratch files were deleted.
- **Leftover process.** One test server, `node server/_head.js` (PID 632634), was left running by the stopped before-fix run. It listens on a random free port with a temporary data folder and is not the live service. The permission layer blocked `kill`, so it is still running.
