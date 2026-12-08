/* Monthly seasons (2.31): the board's season score and the month turning over. Needs a fresh local state for the exact winners, and two runs:
   1. delete .wrangler/state, start  npx wrangler dev --var ACCT_OFF:1 --var LB_MIN_MS:300 --var LB_CACHE_MS:0 --var SEASON_NOW:2026-11
      then  BASE=http://localhost:8787 node test/season.mjs nov
   2. stop it and start the same line WITHOUT SEASON_NOW (so it is December 2026 or later), then  node test/season.mjs dec
   The board allows about 30 writes a minute from one address, so leave a minute between runs. */
const B = process.env.BASE || 'http://localhost:8787';
const phase = process.argv[2];
const tabKey = process.argv[3] && process.argv[3].length >= 24 ? process.argv[3] : ''; /* optional: a local test rider's key, to make a browser tab a winner */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (n) => [...Array(n)].map(() => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
let fails = 0;
const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : ' ' + JSON.stringify(x))); if (!c) fails++; };
const post = (k, kills, nm) => fetch(B + '/lb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, kills, life: 5, nm, c: 0x19e6ff, pf: 'd' }) }).then((r) => r.status);
const get = () => fetch(B + '/lb').then((r) => r.json());
const fs = await import('node:fs');
const stash = (await import('node:path')).join((await import('node:os')).tmpdir(), 'gr-season-test.json');
const climb = async (k, nm, from, to) => { let c = from; while (c < to) { c = Math.min(to, c + 5); const s = await post(k, c, nm); if (s !== 204) ok(false, 'write ' + nm + ' ' + c, s); await sleep(350); } };

if (phase === 'nov') {
  const tag = rnd(3).toUpperCase();
  const R = [['A' + tag, 10], ['B' + tag, 15], ['C' + tag, 5]].map(([nm, n]) => ({ nm, n, k: rnd(32) }));
  for (const r of R) ok((await post(r.k, 10, r.nm)) === 204, 'first write for ' + r.nm);
  await sleep(400);
  let j = await get();
  ok(j.season && j.season.s === '2026-11', 'the season is the pinned November', j.season && j.season.s);
  ok(!j.season.rows.some((x) => x.nm.endsWith(tag)), 'kills a rider arrives with do not count', j.season.rows);
  for (const r of R) await climb(r.k, r.nm, 10, 10 + r.n);
  if (tabKey) { await post(tabKey, 5, 'Rider2101'); await sleep(350); await climb(tabKey, 'Rider2101', 5, 25); }
  await sleep(400);
  j = await get();
  const mine = j.season.rows.filter((x) => x.nm.endsWith(tag) || x.nm === 'Rider2101').map((x) => x.nm + ':' + x.k).join(',');
  ok(mine === (tabKey ? 'Rider2101:22,' : '') + `B${tag}:15,A${tag}:10,C${tag}:5`, 'the season board ranks by derezzes this month', mine);
  ok(j.season.end === Date.UTC(2026, 11, 1) + 9 * 3600000, 'November ends at midnight Alaska time on December 1', j.season.end);
  fs.writeFileSync(stash, JSON.stringify({ tag, R }));
} else if (phase === 'dec') {
  const { tag, R } = JSON.parse(fs.readFileSync(stash, 'utf8'));
  const j = await get();
  ok(j.season.s === '2026-12', 'the season is now December', j.season.s);
  const nov = j.past.filter((w) => w.s === '2026-11');
  ok(nov.map((w) => w.rk + ':' + w.nm + ':' + w.k).join() === ((process.argv[3] && process.argv[3].length < 24 ? process.argv[3] : process.argv[4]) || `1:B${tag}:15,2:A${tag}:10,3:C${tag}:5`).replace('TAG', tag), 'the top 3 of November are kept, in order', nov);
  ok(!j.season.rows.some((x) => x.nm.endsWith(tag)), 'December starts empty', j.season.rows);
  const a = R[0];
  await post(a.k, 10 + a.n + 5, a.nm);
  await sleep(400);
  const j2 = await get();
  const ra = j2.season.rows.find((x) => x.nm === a.nm);
  ok(ra && ra.k === 5, 'a December derez counts from the new month only', ra);
  ok(j2.past.filter((w) => w.s === '2026-11').length === 3, 'the winners stay the same on later looks', j2.past);
}
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
