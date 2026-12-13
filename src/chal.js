/* Daily and weekly challenges (2.23) that pay out in casino coins (UnbelievaBoat cash) in the Discord server.

   Every Alaska day there are 3 daily challenges, and every week (Monday to Sunday, Alaska time) 3 weekly ones, picked the same for
   everybody from the pools below. The game counts progress on the rider's device, like XP (the honor system), and asks POST /chal to
   claim a finished one. The server checks that the challenge is one of today's or this week's, that the count reaches the goal, that the
   rider is linked to Discord (src/link.js) and that it has not been paid yet, then adds the coins to that Discord member's cash.
   One rider per Discord member (linking moves the link), so making more riders does not pay more.

   POST /chal { a: 'list', k }            -> { day, week, ends: { d, w }, daily: [...], weekly: [...], claimed: [ids], linked }
   POST /chal { a: 'claim', k, id, v }    -> { ok: 1, coins } or { e: 'link' | 'goal' | 'done' | 'old' | 'pay' | ... }
   Needs UNB_TOKEN (the Live Degen token) and the rider linked. CHAL=0 turns claiming off.

   Public Arena round prizes (2.29): the rider who wins a public round (first to 30 derezzes, as the arena saw it) picks a prize on the win
   screen, or it is taken for them when the next round starts. For now that is ROUND_COINS casino coins (500); sportsbook units would need
   The Bookie to have an API. The claim carries the secret the arena gave that rider's connection (tok), and the arena remembers which
   connection reached 30 first, so only the real winner can claim, once per round, within ROUND_WINDOW. ROUND_PRIZE=0 turns it off.
   POST /chal { a: 'round', k, p: 'c', r: 'main-1', tok }  ->  { ok: 1, coins } or { e: 'link' | 'notyou' | 'late' | 'done' | 'pay' | 'off' }

   Offline play (2.57): nobody misses what they earned without a connection.
   - 'list' also sends which challenges ran or will run on each day from 7 days back to 7 days ahead (ad), and in last, this and next week
     (aw), with the pool they come from: a game started offline knows them, and one that was offline can tell what it finished.
   - 'claim' takes p, the day (or week) a challenge was finished: up to 7 days back for daily ones, last week for weekly ones.
   - Rounds won while the arena could not see them (no connection) are kept by the game and paid here later, on the honor system like
     online wins, but no faster than a real rider could win them: at least ORW_GAP apart, at most ORW_DAY a day, at most ORW_AGE old.
     POST /chal { a: 'orw', k, ts: [win times] }  ->  { ok: 1, coins, n } (n of them paid; the rest can never be) or { e: 'link' | 'pay' | 'off' } */
import { idOf } from './board.js';

const GUILD = '1376703290284179476';
const KEY_RE = /^[a-z0-9]{24,32}$/;
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const AK = 9 * 3600000; /* Alaska is UTC-9 (no daylight saving in winter; the day still turns at midnight-ish all year) */

/* type: what the game counts. kill = any derez (riders and bots), human = riders only, round = arena rounds won, time = seconds riding
   in the arena, box = item boxes picked up, streak = best derez streak, duel = duels won against Claude, tour = tournaments won */
export const DAILY = [
  { id: 'd-kill', t: 'kill', n: 15, r: 250, txt: 'Derez 15 riders or bots' },
  { id: 'd-human', t: 'human', n: 5, r: 300, txt: 'Derez 5 real riders' },
  { id: 'd-round', t: 'round', n: 2, r: 300, txt: 'Win 2 arena matches' },
  { id: 'd-time', t: 'time', n: 1200, r: 200, txt: 'Ride 20 minutes in the arena' },
  { id: 'd-box', t: 'box', n: 10, r: 200, txt: 'Grab 10 item boxes' },
  { id: 'd-streak', t: 'streak', n: 5, r: 250, txt: 'Get a 5-derez streak' },
  { id: 'd-duel', t: 'duel', n: 1, r: 300, txt: 'Beat Claude in a duel' },
];
export const WEEKLY = [
  { id: 'w-kill', t: 'kill', n: 150, r: 1500, txt: 'Derez 150 riders or bots' },
  { id: 'w-human', t: 'human', n: 50, r: 2000, txt: 'Derez 50 real riders' },
  { id: 'w-round', t: 'round', n: 15, r: 2000, txt: 'Win 15 arena matches' },
  { id: 'w-time', t: 'time', n: 10800, r: 1500, txt: 'Ride 3 hours in the arena' },
  { id: 'w-streak', t: 'streak', n: 10, r: 1500, txt: 'Get a 10-derez streak' },
  { id: 'w-tour', t: 'tour', n: 1, r: 2500, txt: 'Win a tournament' },
];

const ROUND_COINS = 500, ROUND_WINDOW = 3 * 60000;
const ORW_GAP = 2 * 60000, ORW_DAY = 40, ORW_AGE = 7 * 86400000, ORW_MAX = 20, DAY = 86400000;
const envN = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : d; };
const roundOn = (env) => String(env.ROUND_PRIZE ?? '1') !== '0' && !!env.UNB_TOKEN && envN(env.ROUND_COINS, ROUND_COINS) > 0;

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
function pick(pool, seed, n) {
  const a = pool.slice();
  let h = hash(seed);
  for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
/* the Alaska day (2026-12-07) and the week it is in (named by its Monday), and when each ends */
export function periods(now = Date.now()) {
  const ak = new Date(now - AK), day = ak.toISOString().slice(0, 10);
  const dow = (ak.getUTCDay() + 6) % 7; /* Monday 0 */
  const mon = new Date(Date.UTC(ak.getUTCFullYear(), ak.getUTCMonth(), ak.getUTCDate() - dow));
  const week = mon.toISOString().slice(0, 10);
  const dEnd = Date.UTC(ak.getUTCFullYear(), ak.getUTCMonth(), ak.getUTCDate() + 1) + AK;
  const wEnd = mon.getTime() + 7 * 86400000 + AK;
  return { day, week, dEnd, wEnd };
}
export function current(now) {
  const p = periods(now);
  return { ...p, daily: pick(DAILY, 'd' + p.day, 3), weekly: pick(WEEKLY, 'w' + p.week, 3) };
}

const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
async function linkOf(st, id) { try { const L = JSON.parse((await st.get('dlinks')) || '{}'); return L[id] ? L[id].d : ''; } catch (e) { return ''; } }

/* add casino cash to a Discord member through UnbelievaBoat. Returns the response's ok and status. */
export async function payCoins(env, member, n, reason) { /* also pays the Daily Tournament (src/tsched.js, 2.72) */
  const test = String(env.DISCORD_API_TEST || '');
  const unb = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(test) ? `${test}/unb` : 'https://unbelievaboat.com/api/v1';
  try {
    const r = await fetch(`${unb}/guilds/${env.DEGEN_GUILD || GUILD}/users/${member}`, {
      method: 'PATCH', headers: { Authorization: String(env.UNB_TOKEN), 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ cash: n, reason }),
    });
    if (!r.ok) console.log('chal: UnbelievaBoat said', r.status);
    return { ok: r.ok, status: r.status };
  } catch (e) { return { ok: false, status: 0 }; }
}

async function roundPrize(env, st, id, d, arenaOf) {
  if (!roundOn(env) || !arenaOf) return json({ e: 'off' }, 503);
  if (d.p !== 'c') return json({ e: 'kind' }, 400);
  const room = typeof d.r === 'string' && /^main-[1-9]$/.test(d.r) ? d.r : '';
  const tok = typeof d.tok === 'string' && /^[a-f0-9]{16,64}$/.test(d.tok) ? d.tok : '';
  if (!room || !tok) return json({ e: 'bad' }, 400);
  const member = await linkOf(st, id);
  if (!member) return json({ e: 'link' }, 403);
  let w = null;
  try { w = await arenaOf(room).roundWin(); } catch (e) { return json({ e: 'down' }, 503); }
  if (!w || !w.tok || w.tok !== tok) return json({ e: 'notyou' }, 409);
  if (Date.now() - w.t > ROUND_WINDOW) return json({ e: 'late' }, 409);
  const key = 'rp:' + room;
  const before = (await st.get(key)) || '0';
  if (!(await st.mark(key, w.t))) return json({ e: 'done' }, 409);
  const coins = envN(env.ROUND_COINS, ROUND_COINS);
  const r = await payCoins(env, member, coins, 'Grid Runner: won a Public Arena match');
  if (!r.ok) { await st.set(key, before); return json({ e: 'pay', s: r.status }, 502); }
  return json({ ok: 1, coins });
}

/* the challenge ids of every day from 7 days back to 7 days ahead, and of the weeks around them, with the pool (2.57) */
function around(now = Date.now()) {
  const ad = {}, aw = {};
  for (let k = -7; k <= 7; k++) {
    const c = current(now + k * DAY);
    ad[c.day] = c.daily.map((x) => x.id);
    aw[c.week] = c.weekly.map((x) => x.id);
  }
  return { ad, aw, pool: [...DAILY, ...WEEKLY] };
}
/* the period a claim is for: today or this week, or (2.57, offline play) an earlier day up to 7 days back or last week. null if too old. */
function periodOf(p, daily, c) {
  if (!p || p === (daily ? c.day : c.week)) return c;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p)) return null;
  const back = (Date.parse((daily ? c.day : c.week) + 'T00:00:00Z') - Date.parse(p + 'T00:00:00Z')) / DAY;
  if (!(daily ? back >= 1 && back <= 7 : back === 7)) return null;
  return current(Date.parse(p + 'T12:00:00Z') + AK);
}
/* rounds won offline (2.57), or (2.78) before the rider linked Discord, kept by the game for 7 days: paid in one go */
async function offlineWins(env, st, id, d) {
  if (!roundOn(env)) return json({ e: 'off' }, 503);
  const now = Date.now();
  const ts = (Array.isArray(d.ts) ? d.ts.slice(0, ORW_MAX) : []).map(Number).filter((t) => Number.isFinite(t) && t <= now + 60000 && t >= now - ORW_AGE).sort((a, b) => a - b);
  if (!ts.length) return json({ ok: 1, coins: 0, n: 0 });
  const member = await linkOf(st, id);
  if (!member) return json({ e: 'link' }, 403);
  const tk = 'orw-t:' + member, dk = 'orw-d:' + member;
  const t0 = parseInt(await st.get(tk), 10) || 0, d0 = (await st.get(dk)) || '{}';
  let days = {};
  try { days = JSON.parse(d0) || {}; } catch (e) {}
  let last = t0, n = 0;
  for (const t of ts) {
    const day = periods(t).day;
    if (t < last + ORW_GAP || (days[day] | 0) >= ORW_DAY) continue;
    last = t;
    days[day] = (days[day] | 0) + 1;
    n++;
  }
  if (!n) return json({ ok: 1, coins: 0, n: 0 });
  if (!(await st.mark(tk, last))) return json({ e: 'slow' }, 429); /* another claim got there first: one step, so two cannot both pay */
  const old = periods(now - 16 * DAY).day;
  for (const k of Object.keys(days)) if (k < old) delete days[k];
  await st.set(dk, JSON.stringify(days));
  const coins = n * envN(env.ROUND_COINS, ROUND_COINS);
  const r = await payCoins(env, member, coins, `Grid Runner: won ${n} Public Arena match${n > 1 ? 'es' : ''} while offline or before linking Discord`);
  if (!r.ok) {
    await st.set(tk, String(t0));
    await st.set(dk, d0);
    return json({ e: 'pay', s: r.status }, 502);
  }
  return json({ ok: 1, coins, n });
}

export async function chalRoute(request, env, originOk, url, arenaOf) {
  if (!env.STATUS) return json({ off: 1 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const text = await request.text();
    if (text.length > 400) return json({ e: 'big' }, 413);
    let d = null; try { d = JSON.parse(text); } catch (e) {}
    if (!d || typeof d.k !== 'string' || !KEY_RE.test(d.k)) return json({ e: 'bad' }, 400);
    const id = await idOf(d.k), st = store(env), c = current();
    const keyOf = (ch, per = c) => `chc:${id}:${ch.id.startsWith('d-') ? per.day : per.week}:${ch.id}`;
    if (d.a === 'list') {
      const all = [...c.daily, ...c.weekly], claimed = [];
      for (const ch of all) if (await st.get(keyOf(ch))) claimed.push(ch.id);
      return json({ day: c.day, week: c.week, ends: { d: c.dEnd, w: c.wEnd }, daily: c.daily, weekly: c.weekly, claimed, linked: !!(await linkOf(st, id)), on: String(env.CHAL ?? '1') !== '0' && !!env.UNB_TOKEN, rp: roundOn(env) ? envN(env.ROUND_COINS, ROUND_COINS) : 0, ...around() });
    }
    if (d.a === 'round') return roundPrize(env, st, id, d, arenaOf);
    if (d.a === 'orw') {
      const last = parseInt(await st.get('chc-t:' + id), 10) || 0;
      if (Date.now() - last < 3000) return json({ e: 'slow' }, 429);
      await st.set('chc-t:' + id, String(Date.now()));
      return offlineWins(env, st, id, d);
    }
    if (d.a !== 'claim') return json({ e: 'bad' }, 400);
    if (String(env.CHAL ?? '1') === '0' || !env.UNB_TOKEN) return json({ e: 'off' }, 503);
    const per = periodOf(typeof d.p === 'string' ? d.p : '', String(d.id).startsWith('d-'), c);
    const ch = per && [...per.daily, ...per.weekly].find((x) => x.id === d.id);
    if (!ch) return json({ e: 'old' }, 409); /* the day or week has turned (and is more than 7 days or a week back) */
    if (!(Number(d.v) >= ch.n)) return json({ e: 'goal' }, 400);
    const member = await linkOf(st, id);
    if (!member) return json({ e: 'link' }, 403);
    const k = keyOf(ch, per);
    if (await st.get(k)) return json({ e: 'done' }, 409);
    const last = parseInt(await st.get('chc-t:' + id), 10) || 0;
    if (Date.now() - last < 3000) return json({ e: 'slow' }, 429);
    await st.set('chc-t:' + id, String(Date.now()));
    await st.set(k, 'pending'); /* marked before paying, so a double tap cannot pay twice */
    const r = await payCoins(env, member, ch.r, `Grid Runner challenge: ${ch.txt}`);
    if (!r.ok) { await st.set(k, ''); return json({ e: 'pay', s: r.status }, 502); }
    await st.set(k, String(Date.now()));
    return json({ ok: 1, coins: ch.r });
  } catch (e) { return json({ e: 'down' }, 503); }
}
