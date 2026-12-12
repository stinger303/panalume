# Port report: 19 audit commits onto upstream v0.44.1

Branch `fork-0.44.1` in `/opt/data/wt-panalume-rebase`, based on tag `v0.44.1` (0b452ed).
Source: `git rev-list --reverse v0.44.1..main` in `/opt/data/panalume-src` (main = 5d89680, unchanged).

Each commit was replayed with `git cherry-pick -x`, in the original order, one commit each.
Subjects and bodies are unchanged; `-x` adds a `(cherry picked from commit …)` line. Nothing was
pushed, tagged or built into a container, and no service was touched.

Note on the base: the commits' real parent on `main` is 7094298 ("Music card…", #119), a commit
before the v0.40.0 release, not the v0.40.0 tag itself. `v0.44.1` is 62 commits ahead of it,
matching the brief.

## Commit map

| # | Original | New | Finding | Result |
|---|----------|-----|---------|--------|
| 1 | 63dd747 | 8c45e07 | F01 (websocket Origin) | CLEAN |
| 2 | 4a990cc | 8b0f0a4 | F02 (non-admin allowlist) | CLEAN pick, **then amended**: upstream added 3 client commands after our base that the allowlist didn't know (see below) |
| 3 | e2dce40 | 254a2e8 | F03 (admin check fails closed) | CLEAN |
| 4 | 9a4cde4 | 1258ec1 | F04 (no starter on load failure) | CONFLICTED, `App.svelte`: upstream added `<HiddenCorner>` and `<Banner />` where we added the load-failure block. Kept both: upstream's elements, then ours. `config.svelte.js` merged by itself. |
| 5 | bcd382f | 34d8e65 | F05 (failed saves) | CLEAN (checked: `toggleEdit` is still the only way out of edit mode, so Done-waits-for-save still covers everything) |
| 6 | 5ac786c | 3d9a8c8 | F06 (sanitize Template lines) | CONFLICTED, `package.json` + `package-lock.json`: upstream bumped vite, svelte, plugin and ws. Kept upstream's versions and added our `linkedom` dev dependency. The lockfile was rebuilt from upstream's with `npm install`; the diff is additions only (+305 lines, the same as the original commit's lockfile change). |
| 7 | f4a3697 | 9c68017 | F07 (release template subs) | CLEAN |
| 8 | d149bb3 | 18508a9 | F08 (ETag / If-Match) | CLEAN (checked: `save()` and `undoLast()` are still the only `PUT api/config` callers) |
| 9 | 5316fdc | 9a949df | F09 (Predbat inert doc) | CLEAN |
| 10 | b0ce550 | b7d9bca | F10 (PUT cap + shape) | CLEAN (checked: upstream's dashboard is still `{views[], cards{}, layouts{tablet,phone,desktop}.zones}`, so `shape.js` accepts it) |
| 11 | 9410b49 | 30ad2e1 | F11 (sign-in errors) | CLEAN |
| 12 | 764be90 | 392dd96 | F12 (import validation) | CLEAN |
| 13 | d64afec | da4a4ab | F13 (ha-fusion import) | CLEAN |
| 14 | b4e037b | 99d6adc | F14 (a11y) | CONFLICTED, `CardFrame.svelte`: upstream added double tap (#224: `hasDouble`, a tap timer, a `.dbl` class, and timer cleanup). Kept all of upstream's code and added F14's `label`, `key()`, `role`/`tabindex`/`aria-label`/`onkeydown`. Adjusted, see below. `Popup.svelte` merged by itself. |
| 15 | 3197c56 | 04eb5e6 | F15 (sign-in limiter) | CLEAN |
| 16 | b9e616d | 63408af | docs: FIXES.md | CLEAN |
| 17 | 499e7bc | 0841b39 | F15 (per-device sessions) | CONFLICTED. `App.svelte`: upstream rewrote the `api/me` line and `noEdit` for the hidden corner (#158). Kept upstream's version and added F15's `app.login = m.login === true`. `CHANGELOG.md`: kept both sides, our "Unreleased" note above upstream's 0.41.0–0.44.1 entries. `README.md`, `Editor.svelte` and `config.svelte.js` merged by themselves. |
| 18 | 0cd3875 | 619714b | F01 (ingress only) | CLEAN (`ports:` removed from upstream's `config.yaml`) |
| 19 | 5d89680 | ccca012 | docs: FIXES2.md | CLEAN |

Nothing was SKIPPED. No commit was already in upstream, and upstream fixed none of these
issues another way: `server/index.js` and `server/fusion.js` are byte-identical between our
base and v0.44.1.

Commits added on top:

| New | What |
|-----|------|
| 55ebcfd | `npm test also runs upstream's tests/ directory`: upstream has `panalume/app/tests/` (area-status, music-plan; 20 tests) and no test script. The script now runs `test/*.test.js tests/*.test.js`. |
| 1093bfe | `packaging: 0.44.2, built by Home Assistant from this repository` (see below) |
| (this one) | `port report: 19 commits onto v0.44.1` |

## Fixes whose meaning changed because upstream moved

- **F02 (non-admin allowlist).** The fix allows only "the commands Panalume's cards use", and
  upstream 0.42–0.43 added three after our base. Left out, they would have been refused for
  non-admin users, breaking upstream features:
  - `logbook/event_stream` (Activity card)
  - `subscribe_events` for `area_registry_updated` (area names, `names.svelte.js`)
  - `subscribe_events` for `panalume_notify` (banners, `notify.svelte.js`)

  I added them to `USER_COMMANDS` / `USER_EVENTS` in `server/guard.js`, with assertions in
  `test/nonadmin.test.js` (plus one checking that a different event type is still refused), and
  amended them into the F02 commit. `supervisor/ingress/session` and `frontend/get|set_*_data`
  are also new upstream, but they go through Home Assistant's own frontend connection
  (`hass.callWS`), not Panalume's proxy, so they're unaffected. Every `/ha/` path upstream's new
  cards fetch (`camera_proxy`, `calendars`) was already allowed.
- **F14 (keyboard access).** Upstream's double tap makes a card tappable (`role=button`, in the
  tab order) even when its only action is a double tap. F14's Enter/Space always ran `tap`, so
  that card would have been a focusable button that does nothing. Now Enter/Space runs the tap
  action if there is one, otherwise the double tap (`hasTap ? 'tap' : 'double_tap'`).
  `test/a11y.test.js` gained a case for a double-tap-only card. The keypress itself isn't tested:
  the existing test renders on the server, and keyboard events need a real browser.

No test needed changing because upstream behaviour had changed. The only test edits are the
additions above.

## Packaging (commit 1093bfe)

- `panalume/config.yaml`: `version: "0.44.2"`; the `image: "ghcr.io/leacho73/{arch}-panalume"`
  line is removed, so Home Assistant builds `panalume/Dockerfile` locally.
- The Dockerfile builds from this repo's source. Its build stage runs `COPY app/package*.json`,
  `npm ci`, `COPY app/ ./` and `npm run build && npm prune --omit=dev`. The final stage copies
  `dist`, `server`, `node_modules` and `package.json` from that stage. Nothing prebuilt is pulled.
  `.dockerignore` keeps the host's `node_modules`, `dist` and `data` out of it.
- Both stages use `node:22-alpine`, a multi-arch image, and nothing uses `BUILD_FROM`. So no
  `build.yaml` is needed, and none was added.
- One Dockerfile change: I removed `--platform=$BUILDPLATFORM` from the build stage.
  `BUILDPLATFORM` is defined only under BuildKit, and I couldn't confirm which builder the
  owner's Supervisor uses. On a local build the build platform is the target platform, so
  nothing is lost there. The cost: if this fork's `release.yml` ever builds the add-on image
  for several architectures, the arm build stage would run under emulation, which is slower.
- CHANGELOG: a `## 0.44.2` section, which replaced the "Unreleased" heading the F15/F01 commits
  had added. It lists F01–F15 and keeps those two user notes.
- New `test/addon-build.test.js` checks that `config.yaml` has no `image:` line and that the
  Dockerfile builds and ships `app/` from source.

## Gates (real output, final tree at 1093bfe)

`npm install --no-audit --no-fund` in `panalume/app` (after an `npm ci`, which also succeeded,
showing the lockfile matches `package.json`): `up to date in 280ms`; no tracked file changed.

`npm test` (= `node --test test/*.test.js tests/*.test.js`), final run:

```
ℹ tests 60
ℹ suites 0
ℹ pass 60
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

That is 38 tests from the audit fixes' `test/` (every file from `main`: sessions, signin-limit,
origin, admincheck, sanitize, tpl-subs, a11y, putbody, backup, conflict, fusion, import, load,
loginpage, nonadmin, predbat, save, textlist, addon-ports), 2 from the new `addon-build`, and 20
from upstream's `tests/`. The suite also passed after each group of picks: 6 after F02, 10 after
F04, 19 after F08, 38 after all 19.

`node --check`, all 5 files under `panalume/app/server/` (`fusion.js`, `guard.js`, `index.js`,
`sessions.js`, `shape.js`): all OK, no output.

`npm run build` (vite) also succeeds. It shows no Svelte warnings in the files the port touched
(App, CardFrame, Popup, Editor, TextList, Predbat); the warnings it does show are in upstream
cards (Chips, Climate, CircuitEnergy and others) and were there before.

`git log --oneline v0.44.1..HEAD` before this report's commit:

```
1093bfe packaging: 0.44.2, built by Home Assistant from this repository
55ebcfd npm test also runs upstream's tests/ directory
ccca012 panalume: FIXES2.md for the 2026-12-10 owner-decision fix pass
619714b panalume F01: the add-on is reached only through Home Assistant ingress
0841b39 panalume F15: one sign-in session per device, kept hashed, 30 days sliding
63408af panalume: FIXES.md for the 2026-12-09 audit fix pass
04eb5e6 panalume F15: one device guessing passwords can't block every new sign-in
99d6adc panalume F14: keyboard and screen-reader access for cards and pop-ups
da4a4ab panalume F13: ha-fusion import times out, rejects a refused token, admins only
392dd96 panalume F12: importing a file that isn't a dashboard says so and changes nothing
30ad2e1 panalume F11: sign-in page tells connection and server errors from a wrong password
b7d9bca panalume F10: cap PUT /api/config at 10 MB and only store a real dashboard
9a949df panalume F09: read the Predbat plan's text in an inert document
18508a9 panalume F08: catch saves made from an out-of-date dashboard (ETag / If-Match)
9c68017 panalume F07: release template subscriptions nothing shows any more
3d9a8c8 panalume F06: sanitize HTML from Template lines output before {@html}
34d8e65 panalume F05: failed saves are reported, retried, and keep edit mode open
1258ec1 panalume F04: don't show (or save) the starter dashboard when loading fails
254a2e8 panalume F03: admin check fails closed when HA can't list its users
8b0f0a4 panalume F02: limit non-admin HA users to the commands Panalume's cards use
8c45e07 panalume F01: refuse cross-site websocket upgrades on the add-on's direct port
```

## Not done / open points

- **The container was not built** (out of scope by instruction). The Dockerfile's build stage
  runs exactly `npm ci` + `npm run build`, and both succeeded locally on this tree. A real
  `docker build` / Home Assistant install hasn't been tried.
- **No browser testing.** Keyboard and focus behaviour (F14), the load-failure screen (F04) and
  the save-status dot (F05) were checked by server-side render tests and the build only.
- The F02 amendment and the F14 double-tap handling are my own adaptations to upstream's newer
  code. They are not in the original commits, so the owner should look them over.
- `config.yaml` `url:` and `repository.yaml` still point at upstream (`leacho73/panalume`). That
  doesn't affect a local build, but the add-on's info link goes to upstream. Left as is.
- `.github/workflows/release.yml` is upstream's and still publishes `ghcr.io/<owner>/…` images
  when `main` changes. If this fork is ever pushed to a GitHub repo with Actions on, it would run
  there. Not changed.
