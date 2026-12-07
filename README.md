# Grid Runner, live site

Grid Runner as its own website: anyone with the link can play, no sign-in. It runs on one free Cloudflare Worker that does two jobs: it hands out the game files, and it relays live multiplayer between riders.

- Public arenas: everyone who opens the site rides together (10 per arena, extra riders move to a new arena automatically).
- Private matches: a 5-letter code or a link like `https://your-site/?m=K7M2Q`.
- Phones: install as an app (Android prompt, or iPhone "Add to Home Screen" guide), full screen, plays solo offline.
- Connection dot on the title screen and pause menu: green Online, yellow Connecting/Reconnecting, red Offline. It reconnects by itself.
- Voice chat ("Open Mic"): proximity voice on computers and phones. Off until a rider turns it on in Settings, where they also pick their microphone. See "Voice chat" below.
- Safety: rider cap, per-address cap, flood limits, name and chat filter, and a per-rider Mute (Tab leaderboard or pause menu) that silences chat and voice.
- Global leaderboard (kills, and longest ride) kept by the Worker, no sign-in. Scores are on the honor system, with sanity limits. See "Global leaderboard" below.
- Join banner ("Pete joined the arena") for everyone riding, and the host can add or remove AI riders from the Menu while the game runs.
- Name tags float over every other rider. Real riders show their name with an arrow in their own color; AI riders show a dim "(AI)" tag when close. A Settings switch turns them off.
- Every derez refills 40% of the boost bar (the bar flashes gold).
- Square turns for everyone: each rider sends the positions of its last few corners (presence keys `mc` for a rider, `ac` for the host's bots), and other screens draw the trail through those corners instead of smoothing across them. Light walls are 700 points long.
- The global leaderboard keeps one record per rider name on a device (case does not matter). Changing the name box switches to that name's kills and longest ride; switching back resumes it. Each name has its own private key and its own row. The first name keeps the row the browser had before names were added.
- Settings are saved in each browser; Settings says whether the browser is actually keeping them.
- **Version 2.0:** levels 1 to 100 (XP for derezzes, surviving, round and duel wins), cosmetic rewards, tier effects up to **God Tier** at level 100, a friends list, per-name accounts with a recovery code, and a ping display. The version is shown in the bottom left corner of the title screen; tapping it opens "What's new". See "Levels, rewards and friends" below.

## What is in this folder

| Path | What it is |
| --- | --- |
| `game/grid-runner.html` | The game itself. The same file I keep updating. Replace it to update the game. |
| `client/shim.js` | Lets the game talk to the relay over a WebSocket: reconnecting, status dot, private-match rooms. |
| `client/voice.js` | Proximity voice chat: microphone, direct rider-to-rider audio connections, volume and left/right by distance. |
| `client/pwa.js` | "Install app" button and offline cache registration. |
| `src/worker.js` | The relay (Cloudflare Worker + Durable Object). Limits and checks are at the top. |
| `src/board.js` | The global leaderboard: the `/lb` route and the Durable Object that stores one row per browser. Limits are at the top. |
| `src/hub.js` | Levels and friends: the `/fr` route and the Durable Object (`Hub`) that stores one profile per rider name and the friend links. Limits are at the top. |
| `src/filter.js` | Name and chat filter, used by both the page and the relay. Edit the word lists here. |
| `scripts/build.mjs` | Builds `public/index.html` and `public/sw.js` from the game plus the pieces above. |
| `public/` | What gets served. `index.html` and `sw.js` are generated, the rest (icons, fonts, three.js, manifest) is fixed. |
| `wrangler.jsonc` | Cloudflare settings (Worker name, the room storage, the leaderboard storage). |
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
| `TURN_KEY_ID` | (none) | Optional, voice only. See "Voice on strict networks" below. |
| `TURN_KEY_API_TOKEN` | (none) | Optional, voice only. Add it as a **Secret**, not Text. |
| `ALLOWED_ORIGINS` | (none) | Only needed if the game page is served from a different address than the relay. Comma separated, like `https://play.example.com`. |

The word lists for the name and chat filter are at the top of `src/filter.js`. Edit, commit, done. It is a sensible baseline, not a guarantee: no word filter catches everything, which is why every rider also has Mute.

## Voice chat

Riders who switch on **Settings, Voice chat** hear each other like in a room: louder the closer they are, quieter and a little muffled further away, and from the left or right depending on where the rider is around you. Nobody is heard beyond the hearing range (Settings: Near, Normal or Far, which is 100, 180 or 320 units in an arena 900 units wide). It is off by default, and the browser asks for the microphone only when a rider turns it on.

- **Computer and phone:** the same page, the same Settings. The **Mic** button on the screen (or the **V** key on a computer, changeable under Controls) switches the microphone on and off. A small list at the top right shows who is talking.
- **Choosing a microphone:** Settings, Voice chat, **Mic device**, with a level meter to check it. Echo cancel and Noise filter can be switched off for a good headset.
- **Muting someone:** **Mute** next to their name in the Tab leaderboard (or in the pause menu) silences their chat and voice. A muted rider is never even connected.
- **No microphone, or it is blocked:** the rider can still hear others (the Mic button says "No mic" and Settings explains how to unblock it).
- **How it works:** audio goes straight between the riders' browsers (WebRTC). The relay only passes the small connection messages and never sees any audio. The microphone is only on while riding, and a rider only connects to riders who are close enough to hear, so a full arena does not mean ten connections.
- **Privacy to know about:** a direct connection means the riders it connects can see each other's network (IP) address. Strangers in a public arena are a reason to think about this; private matches among friends are not. Voice works for the page opened over https (the `workers.dev` address is). A relay server (next section) can hide addresses.
- **Cost:** none on the free plan to speak of. The connection messages are about a dozen small messages per pair of riders when they first connect.

### Voice on strict networks (optional)

Most home, mobile and Wi-Fi networks connect directly with no extra help. A few (some offices, schools, some mobile carriers) block direct connections, and those riders hear nothing. A relay server (called TURN) fixes that. Cloudflare offers one: the first 1,000 GB each month are free, then $0.05 per GB (Cloudflare Realtime TURN pricing; a voice connection through the relay is roughly 20 MB per hour, so that is a lot of headroom). It also lets riders choose **Hide my address**, which sends their voice through the relay so others never see their address.

1. Cloudflare dashboard, **Realtime**, **TURN Server**, create a key. Copy the **key ID** and the **secret** (the secret is shown only once).
2. Your Worker, **Settings**, **Variables and Secrets**: add `TURN_KEY_ID` (type Text) with the key ID, and `TURN_KEY_API_TOKEN` (type **Secret**) with the secret. **Deploy**.

Nothing else changes. Without these two, the game uses direct connections only and works as above. The site hands the temporary relay credentials to riders at the address `/turn`.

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
- Voice connection messages go only to the one rider they are for, only between riders who both have voice on, with their own size and rate limits.
- No accounts, no personal data: a random id in each browser, and the rider name they type.

What it does not do: scores and kills are trusted from each player's own game, so someone with technical skill can fake them (the global leaderboard has sanity limits, below, but it is still the honor system). For heavier abuse protection, Cloudflare's own rate limiting rules (dashboard, your domain, **Security**, **WAF**) can sit in front of it, but that needs a custom domain.

## Global leaderboard

Open it from the title screen (**Global leaderboard**) or the top-left button while riding. It lists the top riders by career derezzes and by longest single ride.

- **How it is stored:** one row per browser *and rider name* in a small database inside a second Durable Object (`Board`, in `src/board.js`). Your first deploy after this update runs the extra migration by itself. Nothing to set up.
- **No sign-in:** each browser keeps a private random key (`gr-lbk` in its storage). The public row id is a hash of it, so nobody can write someone else's row, and the key is never shown to anyone. Each rider name on a device has its own key (kept with its kills and longest ride in `gr-pro`); the name the browser used before names were added keeps the original `gr-lbk` key and row. Clearing the browser's site data starts new rows; the old ones stay on the board.
- **Honor system, with limits:** kills and longest ride only go up, and only as fast as a person could plausibly add them; a new row can bring at most 3,000 career kills and a 30-minute ride; a browser can write at most once every 8 seconds and a network address 30 times a minute; names go through the same filter as chat. Somebody determined can still drip-feed numbers. To clear a row or reset the board, open the Durable Object storage in the Cloudflare dashboard, or ask for a reset script.
- **Cost:** a page load reads the board once, opening the board panel reads it again, and a rider's score is sent at most every 20 seconds while they are scoring. The list is cached for 15 seconds. This is small next to the live arenas.
- **Tuning:** the numbers are constants at the top of `src/board.js`. `LB_MIN_MS` and `LB_CACHE_MS` can be set as Worker variables (the tests use short ones).

## Levels, rewards and friends (version 2.0)

- **Levels and XP:** level 1 to 100. XP from level L to L+1 is `120 + 30 x L` (about 160,000 XP in total). Derez a rider +50, a bot +20, plus up to +30 for a streak; staying alive about +20 a minute for the first 5 minutes of a ride; win a round +150; win a duel against Claude +80 (+10 per duel round). Riders who had career derezzes before 2.0 start with 25 XP per derez (at most 30,000), once per name.
- **Rewards are cosmetic only** (nobody gets faster or stronger): 16 more rider colors (levels 2 to 80; three starter colors are free), trail styles Gradient 15, Pulse 35, Rainbow 60 and God 100, name-tag colors and titles.
- **Tier effects:** the higher the level, the cooler the rider looks, for everyone in the match. Copper (10): glow ring. Silver (25): pulse ring and a shockwave when derezzed. Gold (40): orbiting sparks. Platinum (60): more sparks and a bigger burst. Diamond (80): spinning halo and a crystal burst. **God (100): golden halo, a light beam anyone can see, a crown on the name tag and a divine burst.** Settings has a "Rider effects" switch for slower devices.
- **Each rider name is its own account.** Level, XP, unlocks, friend code, friends and the leaderboard row are saved per name, in the browser (`gr-pro`) and on the server (the XP and friends in the Hub, the kills in the Board, both under a hash of that name's private key). Switching the name box switches accounts. To keep a name safe when the browser's data is cleared or on another device, open **Progress** and copy that name's **recovery code**; **Restore a name** brings it back. Whoever has the code can use that name, so keep it private.
- **Friends:** every name has a 6 character friend code (and an Add friend button next to riders in the Tab leaderboard and pause menu). Requests have to be accepted. Only accepted friends see whether you are online and which arena or private match you are in (switchable to hidden), and **Join** takes you there. A declined request stays quiet for the sender.
- **Ping:** the round trip to the relay is measured every 2.5 seconds and shown on screen, on the title screen and next to every rider in the Tab leaderboard and the pause menu (green up to 60 ms, yellow to 110, orange to 180, red above). Each rider's ping travels in presence (`pg`, in steps of 5 ms). The screen display can be switched off in Settings.
- **Honor system:** XP is reported by each browser, like the leaderboard. The Hub accepts at most 40 XP per second of real time (plus a 600 XP burst), never lets XP go down, and caps the first upload at 30,000. It exists for fun and friends, not for prizes.
- **Limits** (top of `src/hub.js`): 100 friends, 30 requests waiting out, 50 in, 150 calls a minute per address, 20,000 profiles (the least recently seen drop off). `HUB_GAP_MS` and `HUB_ONLINE_MS` can be set as Worker variables (the tests use short ones). The first deploy after this update runs the migration for the `Hub` class by itself.
- **Version label:** the build id shown next to the version (for example `v2.0.0 - 1a93f5a`) is the same id that names the offline cache, so everyone can see which build they are on.

## Missions, rematch, quick chat and streak effects (version 2.1)

- **Hourly missions:** every hour (the UTC clock hour) three missions are picked from a pool, the same for every rider: one easy (+60 XP), one medium (+120) and one hard (+220), plus +100 for finishing all three. The pool is derez count, streak, survive in one ride, boost seconds, double derezzes and duel rounds against Claude (`MIS` near the top of the game script). Progress is saved per rider name next to its XP (`m` in the `gr-pro` profile) and resets when the hour changes. Mission XP goes through the same honor-system XP as everything else, so the Hub limits above still apply (a full hour of missions is at most 500 XP).
- **Colors are earned:** the color row is gone from the title screen and pause menu. Three starter colors are free and the rest unlock from level 2 up; the picker is in **Progress**, with locked colors showing their level.
- **Duel rematch:** the end-of-duel panel has a **Rematch** button (and the R key) that starts the next match at once, and shows the series score. Without a click a new match starts after 9 seconds.
- **Quick chat:** Q (rebindable in Settings; touch screens get a Quick chat button instead) opens eight short phrases; 1 to 8 sends one. They travel as ordinary chat, so the relay's chat limits and word filter apply, and no server change was needed. Chat messages also float over the sender as a speech bubble for 4 seconds.
- **Killstreak effects** (your own screen only, switched off by Rider effects in Settings): a screen-edge glow that gets stronger at streaks 3, 5, 8 and 12 and pulses on each derez, embers from a streak of 5, a shockwave on each derez and a bubble around you while the streak-12 shield is ready.

## Streak effects for other riders and the phone screen fix (version 2.2)

- **Streaks are visible to everyone:** a rider's streak already travelled in presence (`me[6]`, clamped to 0-10000); version 2.2 draws it. Within 260 units of you a rider on a streak of 3 or more gets a pulsing ring in the streak color, embers from a streak of 5, and a pulse when their streak grows. A new presence flag `sd` (1 while the streak-12 shield is ready) shows the shield bubble. The relay whitelists `sd` like the other presence fields (`cleanPresence` in `src/worker.js`, covered in `test/relay.mjs`). Rider effects in Settings switches it all off for you.
- **Canvas size:** the 3D view used to be sized from `innerWidth/innerHeight` in script (an inline style), which on iPhone could leave it about two thirds of the screen high after the browser toolbar moved. The page's CSS now sets the size (`position: fixed; inset: 0`) and the script only matches the drawing buffer to the canvas's real size. It re-checks on resize, orientation change and visual viewport changes, and once a second as a fallback.
- **Update box:** the first time a returning rider starts a new version (the last seen version is kept in `gr-ver`), a small box offers **Read patch notes** or **Not now**; the full notes stay one tap away on the version label. Brand-new riders are not interrupted. Tapping outside the patch notes, the update box, Progress or Friends closes them.

- **Menu cleanup (2.2.1):** the Private match button is gone from the main menu while the game is young. The lobby code is untouched: a shared link (`?m=CODE`) and a friend's invite still open it.

## Friends, messages and the leaderboard (version 2.3)

- **Add from the Global leaderboard:** every row has an **Add friend** button (it shows Requested or Friends afterwards). A leaderboard row and a friends profile share the same public id (a hash of the browser's private key), so the button just calls the Hub with `a: 'addid'`. A rider who has never opened a version with friends is not on the Hub yet and answers "not found". Requests still have to be accepted.
- **Friends list:** the Friends panel always lists every friend, with online or offline next to the name, and your last saved list (names and levels, `gr-frc-<name>` in the browser) shows if the Hub cannot be reached. The Friends button counts waiting requests plus unread messages. The game checks in with the Hub every 15 seconds while you are in the menus and every 30 while riding.
- **Direct messages:** between accepted friends only, online or offline. `a: 'msg'` sends (200 characters, control characters turned into spaces, the same word filter as chat, 800 ms between messages, 20 a minute, and no more than 50 unread messages from one rider to one friend), `a: 'th'` opens a conversation (the newest 60 messages, or only those after `since`) and marks the friend's messages read. Every Hub answer carries the unread count and, per friend, how many are unread plus a short preview of the newest. 100 messages are kept for each pair of friends and older ones drop off. Removing a friend deletes the conversation. Messages are plain text, shown as text only, and are stored unencrypted in the Hub's database, so the person running the site can read them: say so to your players.
- **Notifications:** at login, or whenever you are in the menus with no other box open, unread messages open a big box with the senders, how many each wrote and the newest line; **Read** opens the conversation. While you ride, a line appears in the corner instead. The box shows again for a newer message at most every 45 seconds. Esc, **Later** or a tap outside closes it.
- **Test limits:** `HUB_GAP_MS`, `HUB_ONLINE_MS` and the message limits `DM_GAP_MS`, `DM_UNREAD_MAX`, `DM_PER_MIN`, `DM_KEEP` can be set as Worker variables (the tests use short ones, see `test/dm.mjs`).

## Fairer crossings (version 2.4)

Every player simulates only their own bike, and another rider's wall reaches you about 0.17 s late on a 100 ms connection (the network time plus the 0.07 s the other rider's bike takes to glide to its newest position on your screen). So when two riders crossed within that time, each side saw the other's wall too late and both rode through. The game now corrects this on the side of the rider who arrived second:

- `PH` keeps the last 0.8 s of your own positions, one entry for each small step of the ride loop (`phPush`).
- Each time a wall point of another real rider is added on your screen (`addPt`, only for riders of kind `remote`), `retro()` looks back over the last `lagOf()` seconds of `PH`. If your path passed within the normal wall radius (1.14 units, the same test as `hit()`) of that point, you hit the wall and `kill(P, rider)` runs, so the kill credit, the killfeed and the derez message work as for any other death. A shield blocks it like any other hit.
- `lagOf()` is the one-way network time from both pings (`pingMs()` and the other rider's `pg`, which they send every update) plus 0.03 s, at most 0.4 s. That is about 0.04 s shorter than the real on-screen delay on purpose: the rider who passed first never dies, and the one who was later by more than about 0.04 s (3 units) does. With no ping (solo, offline, not measured yet) it returns 0 and nothing happens.
- It does nothing for bots (the host simulates them), in duels, while paused or dead, or during spawn protection. `LAGC` in the page turns the rule off (used by the tests for the "before" case).

`test/lagcomp.cjs` checks the rule directly (what hits, what does not, shield, spawn protection, ping scaling). `test/lagcomp-net.cjs` runs two real pages through a relay that delays every update by `DELAY` ms (default 100), crosses their paths with measured gaps from 60 to 150 ms and checks that the later rider dies with the fix and that nobody dies without it. It also checks that riders in neighbouring lanes (same way and head-on) are never hit, and that a clear pass is decided by the normal wall as before.

## Streak calls (version 2.5)

When a rider reaches a kill streak of 3, 5, 7, 8, 9, 10 and every kill after that, everyone in the arena sees a message at the top of the screen: "Alice is on a 5 kill streak" (and "You are on a 5 kill streak" for yourself). No new network messages are used: every game already receives each rider's streak in its normal updates, so each one notices the rise itself (`streakCall()` in `game/grid-runner.html`).

- **Where it is called from:** your own kills (`addKill`), other riders (the update handler, only when the rider is alive and the streak went up, so someone who joins already on a streak, or a round reset, is not announced), the bots (`kill()` on the host, and the bot updates on every other player's game).
- **Rules:** a jump over a milestone (two kills in one update) still announces it. Bots are announced from 5 up so a busy arena does not fill with bot messages. Nothing shows in duels or while the menu is open. At most two messages are on screen, each for about 4 seconds, and the colour follows the streak tier (cyan 3, white-gold 5, orange 8, violet 12).
- **Layout:** top centre on desktop, below the buttons and the center text on phones in portrait, below the button row on phones in landscape; on short desktop windows only the newest message shows so it never covers the centre text.
- **Test:** `node test/streaks.cjs` (own streak, bots, jumps, the two-message cap, duels and menus, fade-out, layout on six screen sizes, and two real pages where one rider's streak shows on the other's screen).

## Lightning and spectating (version 2.6)

**Lightning arcs.** From a kill streak of 5 up, your trail crackles: jagged white-cored bolts with a coloured glow jump along the last stretch of your wall (two bolts at 5, three at 8, five at 12; the colour follows the streak tier and turns violet at 12). The bolts are camera-facing ribbons, so they stay readable from any angle and thicker than a hairline. Everyone sees them on your wall, because every game already knows each rider's streak from the normal updates (`arcTick()` in `game/grid-runner.html`, called from `fxTick`). Nothing new is sent over the network. Nothing is drawn for riders that are far away, in duels, for bots, or when effects are turned down, and a rider's bolts are freed when they leave (`arcFree`).

**Spectate a friend.** After you derez you can press **E** (or tap the **Watch** button) to follow another rider from behind. Friends come first, then the rest by streak. Left/right (or a tap on the screen) switches rider; if the rider you watch derezzes the camera moves to the next one. Boost, Space or the **Respawn** button puts you back in the game. Details:

- Watching is deliberate, so mashing the turn keys after a crash never starts it.
- Your respawn is held while you watch. If nobody is left to watch for 1.5 seconds you respawn automatically.
- Bots are only offered when no human rider is left. Not available in duels.
- The key is listed in Settings as "Watch a rider" and can be changed there.
- The watch bar sits above the boost buttons and the minimap on every layout we test (desktop, phone portrait and landscape, small iPhone landscape).
- **Test:** `node test/arcs-spectate.cjs` (bolt counts per tier, colours, the cases where nothing is drawn, the watch chip and bar, friend ordering, switching, auto-switch, key and buttons, respawn rules, layout on six screen sizes, and two real pages where one rider watches the other and sees his lightning).

## Glows and bursts (version 2.7)

Two new kinds of level rewards, picked in the Progress panel and seen by everyone in the match:

- **Bike glow** (8 choices): Standard, **Underglow** (level 6, a pool of light in your colour), **Flame** (14), **Electric** (24, crackling bolts and sparks), **Frost** (34), **Stardust** (46), **Plasma** (60, three orbs that smear into rainbow ribbons) and **Aurora** (76, colour-shifting light that swirls up from the ground). They sit on top of the automatic tier effects (rings, halos) and keep the rider's colour and trail style.
- **Derez burst** (5 choices): Standard, **Confetti** (11), **Shatter** (28, big shards), **Glitch** (44, flickering cyan and magenta pixels) and **Supernova** (68, a white flash, two rings and a column of light). The Preview happens when you pick one.

How it works (all in `game/grid-runner.html`, search for "glows and derez bursts"):

- One pool of 1100 soft glowing dots is drawn with a single draw call (`fxp()` adds a dot, `fxStep()` moves them), so many glowing riders stay cheap. Dots start with most of the rider's speed so they hang around the bike and then fall back into a tail. On phones the emitters run at 60% and other riders' glows at 70%.
- Each game draws the glows itself from two small numbers in the rider's normal updates: `gf` (glow) and `bf` (burst). The relay keeps them as whole numbers from 0 to 15 (`src/worker.js`). Nothing else is sent.
- Glows only show for living riders, close to your camera (230 units), never on the menu and never for bots. Rider effects in Settings turns glows and bursts off (you then get the plain burst).
- The choice is saved with the rider name (`gf`, `bf` next to the trail style). A saved choice above your level is dropped when it loads, so levels cannot be skipped by editing the save.
- **Tests:** `node test/glows.cjs` (tables and unlock levels, every glow and burst, switching and cleanup, Rider effects off, dead, menu and far riders, the saved choice, the Progress panel on desktop and two phone sizes, and two real pages where one rider's glow and burst show on the other's screen) and the new presence checks in `test/relay.mjs`.

## Testing

Run the site on your computer:

```
npm install
npm run dev          # builds, then serves on http://localhost:8787
```

Relay tests (Node 22 or newer, in a second terminal): `BASE=ws://localhost:8787 node test/relay.mjs` (add `SLOW=1` to also test waking from sleep).

Friends and XP tests need short limits too: start the site with `npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var HUB_ONLINE_MS:4000`, then `BASE=http://localhost:8799 node test/hub.mjs` (its last group uses up the per-address allowance, so leave a minute before running it again).

Message tests (`test/dm.mjs`, which uses its own made-up network addresses) need: `npx wrangler dev --port 8799 --var HUB_GAP_MS:300 --var HUB_ONLINE_MS:4000 --var DM_GAP_MS:300 --var DM_UNREAD_MAX:5 --var DM_PER_MIN:12 --var DM_KEEP:8`, then `BASE=http://localhost:8799 node test/dm.mjs`.

Leaderboard tests need short limits: start the site with `npx wrangler dev --port 8799 --var LB_MIN_MS:300 --var LB_CACHE_MS:0`, then `BASE=http://localhost:8799 node test/board.mjs`.

Lightning and spectating tests (`node test/arcs-spectate.cjs`) and glow and burst tests (`node test/glows.cjs`) need only Playwright too. Lag compensation tests (`node test/lagcomp.cjs` and `DELAY=100 node test/lagcomp-net.cjs`, both on `game/grid-runner.html` and need only Playwright) are described above.

Browser tests need Playwright (the voice test also needs Chromium's fake microphone, see the header of `test/voice.cjs`): `npm i -D playwright && npx playwright install chromium`, then `SITE=http://localhost:8787 node test/e2e.cjs` (three riders, reconnect, full arena, private match), `node test/pwa.cjs` (offline start, install button), `node test/mute.cjs`, `SITE=http://localhost:8787 node test/voice.cjs` and `node test/voice-group.cjs` (riders talking over fake microphones: volume by distance, left/right, mute, microphone switch, blocked microphone, dropped line).

What has been tested: all of the above against the real Cloudflare runtime locally with Chromium (desktop and emulated phones), voice with Chromium's fake microphones. Not yet tested on physical phones or on real microphones, and the relay-server (TURN) part was only tested against a stand-in for Cloudflare's service. Please try an iPhone and an Android phone, with headphones, once it is live and tell me what you see.

## Good to know

- iPhone: sound is muted while the phone's silent switch is on (a Safari rule for web audio), and the first tap on the page starts audio. Voice on iPhone needs the microphone permission; use headphones, because a phone speaker next to its own microphone echoes.
- The connection dot: green = online; yellow = connecting, reconnecting or the arena is full and it is trying the next one; red = offline (no network or the relay is down) and you can still ride solo.
- Rider names default to `Rider1234` until the player types their own.

## Third-party pieces

three.js r128 (MIT) and the Orbitron font (SIL Open Font License, see `public/fonts/LICENSE-orbitron.txt`) are served from this site, so the game makes no outside requests.
