# Grid Runner, live site

Grid Runner as its own website: anyone with the link can play, no sign-in. It runs on one free Cloudflare Worker that does two jobs: it hands out the game files, and it relays live multiplayer between riders.

- Public arenas: everyone who opens the site rides together (10 per arena, extra riders move to a new arena automatically).
- Private matches: a 5-letter code or a link like `https://your-site/?m=K7M2Q`.
- Phones: install as an app (Android prompt, or iPhone "Add to Home Screen" guide), full screen, plays solo offline.
- Connection dot on the title screen and pause menu: green Online, yellow Connecting/Reconnecting, red Offline. It reconnects by itself.
- Safety: rider cap, per-address cap, flood limits, name and chat filter, and a per-rider Mute in the pause menu.
- The global leaderboard is switched off here (it only exists inside Claude). The per-game leaderboard and career stats still work.

## What is in this folder

| Path | What it is |
| --- | --- |
| `game/grid-runner.html` | The game itself. The same file I keep updating. Replace it to update the game. |
| `client/shim.js` | Lets the game talk to the relay over a WebSocket: reconnecting, status dot, private-match rooms. |
| `client/pwa.js` | "Install app" button and offline cache registration. |
| `src/worker.js` | The relay (Cloudflare Worker + Durable Object). Limits and checks are at the top. |
| `src/filter.js` | Name and chat filter, used by both the page and the relay. Edit the word lists here. |
| `scripts/build.mjs` | Builds `public/index.html` and `public/sw.js` from the game plus the pieces above. |
| `public/` | What gets served. `index.html` and `sw.js` are generated, the rest (icons, fonts, three.js, manifest) is fixed. |
| `wrangler.jsonc` | Cloudflare settings (Worker name, the room storage). |
| `test/` | Automated tests (see "Testing"). |

`public/index.html` is committed on purpose, so Cloudflare does not need to build anything to deploy.

## First deploy (about 10 minutes, free)

You need a free GitHub account and a free Cloudflare account. No payment card is needed for the free plan.

1. **Put the code on GitHub.** Create a new repository (github.com, the **+** at the top right, **New repository**). Name it `grid-runner`, choose Private or Public, leave "Add a README" unticked, **Create repository**. Then upload this folder's contents: on the new empty repository page choose **uploading an existing file**, drag in everything from this folder (the folders `client`, `game`, `public`, `scripts`, `src`, `test` and the files `package.json`, `wrangler.jsonc`, `README.md`, `.gitignore`), and press **Commit changes**. (If you gave me access to GitHub, I do this step for you.)
2. **Open Cloudflare.** Sign in at dash.cloudflare.com. If it asks you to pick a plan, choose **Free**.
3. **Create the Worker from GitHub.** Left menu **Workers & Pages**, then **Create application**, then **GitHub** (the "Import a repository" option). The first time, press **Install** to let the "Cloudflare Workers & Pages" GitHub app see your repository (choose **Only select repositories**, pick `grid-runner`). Select the `grid-runner` repository.
4. **Settings screen.** Leave the project/Worker name as `grid-runner` (it must match the `name` in `wrangler.jsonc`, otherwise the build fails). Build command: `npm run build`. Deploy command: `npx wrangler deploy` (the default). Everything else stays as is. Press **Save and Deploy**.
5. **Wait about a minute.** When the build says it succeeded, open the address it shows, like `https://grid-runner.YOUR-NAME.workers.dev`. That is your game. Send that link to friends.

If Cloudflare asks you to choose a `workers.dev` subdomain the first time, pick any name; it becomes part of the link.

From now on, every change pushed to the repository's main branch is built and deployed automatically (Workers & Pages, your Worker, **Deployments** tab shows the history and lets you roll back).

### Check it works

1. Open the link on your computer and your phone. The title screen should show a green dot and "Online".
2. Press **Start riding** on both. You should see each other as riders on the grid.
3. Try chat (Enter on a computer, the Chat button on a phone). Open the pause menu (Esc or the button at the top right) and check **Mute chat from** lists the other rider.
4. Phone: **Install app** (Android) or **Add to Home Screen** (iPhone) appears on the title screen. After installing, it opens full screen with no browser bars.

### Your own address (optional)

If you own a domain: Worker, **Settings**, **Domains & Routes**, **Add**, **Custom domain**. The game and the relay both move to it with no code change.

## Updating the game

When I send a new version of the game:

1. Replace `game/grid-runner.html` in the repository with the new file.
2. Commit. Cloudflare rebuilds and deploys by itself (the build command regenerates `public/index.html`).

Players get the new version the next time they open the site (installed phone apps update the next time they are opened with a connection).

I can also push updates for you once you connect GitHub to Claude (claude.ai, Settings, Connectors, GitHub), and I can run the tests below before I push.

## Settings you can change without code

Cloudflare dashboard, your Worker, **Settings**, **Variables and Secrets**, **Add** (type "Text"), then **Deploy**:

| Name | Default | Meaning |
| --- | --- | --- |
| `MAIN_CAP` | 10 | Riders per public arena. |
| `PRIVATE_CAP` | 8 | Riders per private match. |
| `IP_CAP` | 6 | Connections from one network address into one arena (stops one person filling an arena; households and schools share an address, so do not set this too low). |
| `ALLOWED_ORIGINS` | (none) | Only needed if the game page is served from a different address than the relay. Comma separated, like `https://play.example.com`. |

The word lists for the name and chat filter are at the top of `src/filter.js`. Edit, commit, done. It is a sensible baseline, not a guarantee: no word filter catches everything, which is why every rider also has Mute.

## Limits and cost

The free plan is enough for friends and a small crowd. The numbers that matter (Cloudflare's current free plan):

- 100,000 requests per day for the Worker, and 100,000 per day for the room storage. Live riders count in the room storage: each incoming message counts 1/20 of a request, outgoing messages are free. A full arena of 10 riders is about 7 requests a second, so one busy arena can run roughly 3 to 4 hours a day before the free allowance is used. Several arenas share the same allowance.
- 13,000 GB-seconds of room time per day. One arena kept busy all day uses most of that.
- What happens at the limit: the relay stops accepting new connections until the next day (UTC). The game still opens and everyone can ride solo against the bots. Nothing breaks, nothing is charged on the free plan.
- If you outgrow it: **Workers Paid** is $5 a month (upgrade from the Workers & Pages page in the Cloudflare dashboard). That raises the allowances a lot.

To see usage: Cloudflare dashboard, **Workers & Pages**, your Worker, **Metrics**.

## What protects the arenas

- A cap on riders per arena and per network address; when an arena is full newcomers are moved to the next one (up to 6 arenas).
- Every message is checked and cleaned by the relay: only known fields, numbers clamped to sane ranges, names and chat run through the filter, chat limited to 100 characters, a few messages per second at most.
- Flooding gets a rider cut off and blocked from that arena for 2 minutes.
- Each rider can Mute anyone in the pause menu (saved in their browser).
- No accounts, no personal data: a random id in each browser, and the rider name they type.

What it does not do: scores and kills are trusted from each player's own game, so someone with technical skill can fake them. That is fine for a friends game; it is why there is no global leaderboard. For heavier abuse protection, Cloudflare's own rate limiting rules (dashboard, your domain, **Security**, **WAF**) can sit in front of it, but that needs a custom domain.

## Testing

Run the site on your computer:

```
npm install
npm run dev          # builds, then serves on http://localhost:8787
```

Relay tests (Node 22 or newer, in a second terminal): `BASE=ws://localhost:8787 node test/relay.mjs` (add `SLOW=1` to also test waking from sleep).

Browser tests need Playwright: `npm i -D playwright && npx playwright install chromium`, then `SITE=http://localhost:8787 node test/e2e.cjs` (three riders, reconnect, full arena, private match), `node test/pwa.cjs` (offline start, install button), `node test/mute.cjs`.

What has been tested: all of the above against the real Cloudflare runtime locally with Chromium (desktop and emulated phones). Not yet tested on physical phones; please try an iPhone and an Android phone once it is live and tell me what you see.

## Good to know

- iPhone: sound is muted while the phone's silent switch is on (a Safari rule for web audio), and the first tap on the page starts audio.
- The connection dot: green = online; yellow = connecting, reconnecting or the arena is full and it is trying the next one; red = offline (no network or the relay is down) and you can still ride solo.
- Rider names default to `Rider1234` until the player types their own.

## Third-party pieces

three.js r128 (MIT) and the Orbitron font (SIL Open Font License, see `public/fonts/LICENSE-orbitron.txt`) are served from this site, so the game makes no outside requests.
