# Grid Runner — notes for Claude

Tron-style light-wall multiplayer browser game (Three.js) served by one Cloudflare Worker that also relays live multiplayer.
Live at https://grid-runner.daelan-morris.workers.dev. Owner: Daelan, not necessarily a professional developer — explain choices in plain terms and ask before big architecture decisions. Keep commits small and testable.

`README.md` is the detailed manual (deploy, settings, every feature by version, how to run each test). Read the relevant section before changing a feature.

## ⚠️ Pushing goes live

**Cloudflare builds and deploys every push to `main` straight to players.** Work happens on `main`. Daelan has OK'd pushing updates without asking first (2026-12-07), but only after building and testing locally, and say so when you push. Rollback: Cloudflare dashboard → Workers & Pages → grid-runner → Deployments.

To warn open pages before a deploy: `node scripts/eta.mjs 10 "Note" 2.x.y` and commit `public/eta.json` (`node scripts/eta.mjs off` clears it).

## Architecture

- `game/src/` — **the game's source**, split by feature (since 2.38.2): `page-*.html`, `css/*.css`, `js/01-setup.js` … `js/30-main-loop.js` (formatted by Prettier: run `npm run format` after editing; `npm run check` fails on unformatted code), joined end to end in the order of `game/src/parts.txt` by `scripts/assemble.mjs` into `game/grid-runner.html` — **generated, never edit it by hand** (the build refuses), but it is committed and the tests read it. All js parts form one `<script>`, so names are shared across files. `VER` is in `js/05-reward-tables.js`, `CHANGES` in `js/19-version-changes.js`. `game/src/NAMES.md` explains the short global names (P, FR, TN, EXS...); add new ones there.
  - The game: Main loop is `loop()` (requestAnimationFrame): input → sub-stepped movement (`step()`) → collisions (`hit`/`kill`) → XP/HUD → `netSend()` → camera → draw. Version and changelog: `const VER=` and the `CHANGES` list (the build reads the first entry for the Discord "new version" post). Levels/XP (1–100), rewards, AI riders, duel vs "Claude", tournaments, items all live here.
  - It was originally a Claude artifact and talks to the network through `window.claude` room calls; `window.GR_LIVE` / `LIVE` is true only in the web build.
- `client/shim.js` — provides those `window.claude` calls over a WebSocket to `/ws` (reconnect, status dot, private-match codes, arena sharding main-1..6). `client/voice.js` — proximity voice (WebRTC). `client/pwa.js` — install/offline.
- `scripts/build.mjs` — stitches `game/src/` into `game/grid-runner.html` first, then inlines filter + shim + voice + pwa into the game and writes `public/index.html`, `public/sw.js`, `public/build.json`, `src/release.js`. **Generated files: never edit them by hand**; they are committed on purpose so Cloudflare needs no build of its own.
- `src/worker.js` — Worker entry: serves `public/` and routes `/ws` (the `Arena` Durable Object = one room, batches presence ~33/s, enforces caps and flood limits), `/lb` (`board.js`, leaderboard), `/fr` (`hub.js`, profiles/XP/friends/messages), `/acct` (`acct.js`, username+password, PBKDF2), `/tsched` (`tsched.js`, scheduled tournaments), `/chal`, `/shop` (`shop.js`, Garage items bought with casino coins: wheels, bodies, paint, trails, glows, bursts), `/err` (`errs.js`, crash reports from players), `/perf` (`perf.js`, frame rate and ping summaries from riders), `/bugs` (`bugs.js`, the after-round Smooth/Laggy/Buggy answers and bug reports), `/items` (`items.js`, anonymous item counts: boxes, uses, derezzes), `/ai` (`brain.js`, pooled human turn stats for the Claude duel AI), Discord routes (`discord.js`, `link.js`, `status.js`, `degen.js`). `filter.js` is the name/chat filter shared by page and server.
- Storage: four SQLite-backed Durable Objects — `Arena`, `Board`, `Hub`, `Status` (see `wrangler.jsonc`; new DO classes need a new migration tag there). Cron triggers in `wrangler.jsonc` must match the constants in `worker.js`.
- Trust model: each client simulates its own bike and decides its own kills (with lag compensation); XP and scores are self-reported "honor system" with server-side sanity limits. The server is a relay, not an authority.
- Rules the code relies on: the level curve (`need(l) = 120 + 30*l`, `MAXLV`) is duplicated in the game and `src/hub.js` — change both (`test/hub.mjs` checks they agree). Exclusive-reward bits in `hub.js` follow the game's `EXR` order.

## Run locally

```
npm install
npm run dev            # build + wrangler dev on http://localhost:8787
```

After editing the game or `client/`, rerun `npm run build` (or restart `npm run dev`). Two browser tabs on localhost ride together in the same arena. Add `--var ACCT_OFF:1` to `wrangler dev` to skip account screens.

## Tests

No single test command; each test needs a particular dev server (port, `--var` limits) described in README "Testing" or the test file's header. Quick ones:
- `BASE=ws://localhost:8787 node test/relay.mjs` (relay, Node 22+)
- Browser tests need Playwright: `npm i -D playwright && npx playwright install chromium`, then e.g. `SITE=http://localhost:8787 node test/e2e.cjs`.
- Some (`lagcomp.cjs`, `claude-duel.cjs`, `items.cjs`, `tournament*.cjs`, `minimap.cjs`) run straight on the game file and need no server.

## Releasing a change

1. Edit `game/src/` (and/or `src/`, `client/`), then `npm run build`.
2. Bump `VER` and add a `CHANGES` entry at the top for player-visible changes; mention it in README.
3. `npm run format`, then `npm run check` (build, formatting, Worker bundle, the game in two browser tabs, quick tests; must say CHECK PASSED), plus the relevant feature tests. `npm run check -- --full` adds the longer game tests.
4. Commit (including the regenerated `public/` and `src/release.js`).
5. Push to `main`, then check `/build.json` on the live site shows the new version, and a few minutes later `/err` for new crash reports from players (and `/perf` for how smoothly the game runs, `/bugs` for what riders report).

## Not yet decided

Monetization is a possible later goal — don't build it unasked.
