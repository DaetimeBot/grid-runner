/* Getting riders online at the same time (2.37), through Discord.

   Nightly prime time: every day from 02:00 to 03:00 UTC (5 PM in Alaska, which the game's days follow, 6 PM Pacific, 9 PM Eastern) all XP
   in the game is doubled. Discord is told 15 minutes before and when it starts. The game has the same hours (PRIME_H, PRIME_MIN in
   game/grid-runner.html; test/rally.mjs checks they agree). Turn the posts off with the text variable DISCORD_PRIME = 0.

   Call riders: a rider in a public arena can press "Call riders on Discord" in the menu: POST /ride { nm, room } posts
   "<name> is riding in arena 2 and wants company". Only for a name that the arena reports as riding in that room right now,
   once an hour per address and per name, and at most once every 10 minutes for everybody. Off with DISCORD_RIDE = 0.

   Tests: RALLY_SHIFT_MS moves the clock the prime-time posts see (so a test can be 15 minutes before a window), RIDE_GAP_MS and
   RIDE_ALL_MS shorten the waits. */
import { post, on, esc } from './discord.js';
import { cleanName } from './board.js';
import { isBad } from './filter.js';

export const PRIME_H = 2, PRIME_MIN = 60, WARN_MIN = 15;
const DAY = 86400000, HOUR = 3600000, MIN = 60000;
const RIDE_GAP = HOUR, RIDE_ALL = 10 * MIN;
const HDR = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));
const envInt = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const unix = (t) => Math.floor(t / 1000);

/* the prime-time window that is on now, or the next one: { s, e } in ms */
export function primeWin(t) {
  let s = Math.floor(t / DAY) * DAY + PRIME_H * HOUR;
  if (t >= s + PRIME_MIN * MIN) s += DAY;
  return { s, e: s + PRIME_MIN * MIN };
}
export const primeOn = (t) => t >= primeWin(t).s;

/* which post is due at time t: 'pre' in the 15 minutes before a window, 'go' during it, else null; with the window it belongs to */
export function primeDue(t) {
  const w = primeWin(t);
  if (t >= w.s) return { k: 'go', w };
  if (t >= w.s - WARN_MIN * MIN) return { k: 'pre', w };
  return null;
}

/* the minute cron: post the prime-time notices, each once (the Status object remembers what was posted) */
export async function primeTick(env) {
  if (!on(env, 'DISCORD_PRIME') || !env.STATUS) return;
  const t = Date.now() + envInt(env.RALLY_SHIFT_MS, 0), due = primeDue(t);
  if (!due) return;
  const st = store(env);
  /* one number per window and phase, only ever raised, so each post goes out once even if two crons overlap */
  if (!(await st.mark('prime', due.w.s / MIN * 2 + (due.k === 'go' ? 1 : 0)))) return;
  if (due.k === 'pre' && t - (due.w.s - WARN_MIN * MIN) > 5 * MIN) return; /* the cron was late: a "15 minutes" post 10 minutes late is noise */
  const site = await st.get('site');
  const msg = due.k === 'pre'
    ? `⚡ **Prime time** starts <t:${unix(due.w.s)}:R>: **Double XP** for everyone for an hour, until <t:${unix(due.w.e)}:t>. Jump in when it starts${site ? `: ${site}` : '!'}`
    : `⚡ **Prime time is on!** Double XP for everyone until <t:${unix(due.w.e)}:t>. Ride now${site ? `: ${site}` : '!'}`;
  await post(env, msg, { ...(site ? { site } : {}), ch: 'updates' });
}

/* POST /ride { nm, room } */
export async function rideRoute(request, env) {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const json = (o, code = 200) => new Response(JSON.stringify(o), { status: code, headers: HDR });
  if (!on(env, 'DISCORD_RIDE') || !env.STATUS) return json({ e: 'off' });
  let d;
  try { const text = await request.text(); if (text.length > 300) return json({ e: 'bad' }, 413); d = JSON.parse(text); } catch (e) { return json({ e: 'bad' }, 400); }
  const nm = cleanName(d && d.nm), room = d && typeof d.room === 'string' ? d.room : '';
  if (!nm || isBad(nm) || !/^main-[1-9]$/.test(room)) return json({ e: 'bad' }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'x', t = Date.now();
  const st = store(env);
  const r = await st.rideOk(room, nm, ip, t, envInt(env.RIDE_GAP_MS, RIDE_GAP), envInt(env.RIDE_ALL_MS, RIDE_ALL));
  if (!r.ok) return json(r);
  const site = await st.get('site'), arena = room === 'main-1' ? 'the arena' : 'arena ' + room.slice(5);
  const w = primeWin(t), prime = t >= w.s ? ` It's prime time: Double XP until <t:${unix(w.e)}:t>.` : '';
  const sent = await post(env, `📣 **${esc(nm)}** is riding in ${arena} right now and wants company!${prime} Jump in${site ? `: ${site}` : '!'}`, { ...(site ? { site } : {}), ch: 'updates' });
  if (!sent) { await st.rideUndo(nm, ip); return json({ e: 'discord' }); }
  return json({ ok: 1 });
}
