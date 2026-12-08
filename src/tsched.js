/* Scheduled tournaments (2.26).

   A rider schedules a tournament for later: in 10, 15 or 30 minutes, in an hour, or at a date and time up to 14 days ahead. Other
   riders sign up for it from the main menu, and can sign up for as many as they like. Each one has its own match code (the code of
   the private lobby it will run in). When the start time comes, the host opens the lobby (the game does it for them if they are on
   the menu), and everyone signed up is told and pulled in. If the host has not opened it 3 minutes after the start, any rider who
   signed up can take it over and host it.

   Kept in the Status Durable Object under 'tsch' (one small JSON list). Riders are identified by their rider key, as for the
   leaderboard and challenges (src/board.js idOf), so only the host can cancel and nobody can sign up as someone else.

   POST /tsched { a: 'list', k? }                         -> { now, list: [...] }
   POST /tsched { a: 'make', k, n, t, at, mx }            -> { ok, id }   (n: rider name, t: title, at: start in ms, mx: 2..8 riders)
   POST /tsched { a: 'join' | 'leave' | 'cancel' | 'open', k, n, id }
   When the Discord webhook is set, a new tournament is announced there with its start time, and again about 10 minutes before. */
import { idOf, cleanName, cleanPrize } from './board.js';
import { post, on, esc } from './discord.js';

const KEY_RE = /^[a-z0-9]{24,32}$/;
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MIN_AHEAD = 4 * 60000, MAX_AHEAD = 14 * 86400000;
const MAX_ALL = 24, MAX_HOST = 4;
const TAKE_MS = 3 * 60000;          /* after this long past the start, a signed-up rider can host it instead */
const OPEN_EARLY = 15 * 60000;      /* the host can open the lobby this early */
const LATE_MS = 60 * 60000;         /* a tournament nobody opened is dropped an hour after its start */
const KEEP_MS = 3 * 3600000;        /* an opened one stays listed (as running) for 3 hours */

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });
const store = (env) => env.STATUS.get(env.STATUS.idFromName('global'));

async function load(st) { try { const a = JSON.parse((await st.get('tsch')) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function prune(L, t) { return L.filter((x) => (x.op ? x.op + KEEP_MS > t : x.at + LATE_MS > t)); }
function code(L) { for (;;) { let s = ''; for (let i = 0; i < 5; i++) s += ALPH[Math.floor(Math.random() * ALPH.length)]; if (!L.some((x) => x.id === s)) return s; } }
const unix = (ms) => Math.floor(ms / 1000);

function view(x, me, t) {
  return {
    id: x.id, t: x.t, at: x.at, hn: x.hn, mx: x.mx, n: x.su.length, op: x.op || 0,
    host: x.h === me, in: !!me && x.su.some((s) => s[0] === me),
    take: !x.op && t > x.at + TAKE_MS && !!me && x.su.some((s) => s[0] === me) && x.h !== me,
    who: x.su.slice(0, 8).map((s) => s[1]),
  };
}

export async function tschedRoute(request, env, originOk, url, ctx) {
  if (!env.STATUS) return json({ off: 1 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const text = await request.text();
    if (text.length > 600) return json({ e: 'big' }, 413);
    let d = null; try { d = JSON.parse(text); } catch (e) {}
    if (!d || typeof d.a !== 'string') return json({ e: 'bad' }, 400);
    const st = store(env), t = Date.now();
    const me = typeof d.k === 'string' && KEY_RE.test(d.k) ? await idOf(d.k) : '';
    let L = prune(await load(st), t);
    const site = url.origin;
    const save = () => st.set('tsch', JSON.stringify(L));

    if (d.a === 'list') {
      /* the 10-minute reminder in Discord rides on the menus asking for the list, so it needs no timer */
      const due = L.filter((x) => !x.op && !x.rm && x.at - t < 11 * 60000 && x.at > t);
      if (due.length) {
        for (const x of due) x.rm = 1;
        await save();
        if (on(env, 'DISCORD_TOURNAMENTS')) for (const x of due) {
          const p = post(env, `⏰ **${esc(x.t)}** starts <t:${unix(x.at)}:R> with **${x.su.length}** signed up (${x.mx} max). Sign up from the main menu${site ? `: ${site}` : ''}`, { site });
          if (ctx) ctx.waitUntil(p); else await p;
        }
      }
      return json({ now: t, list: L.sort((a, b) => a.at - b.at).map((x) => view(x, me, t)) });
    }

    if (!me) return json({ e: 'key' }, 400);
    const nm = cleanName(d.n) || 'Rider';
    const last = parseInt(await st.get('tsch-t:' + me), 10) || 0;
    if (t - last < 1500) return json({ e: 'slow' }, 429);
    await st.set('tsch-t:' + me, String(t));

    if (d.a === 'make') {
      const at = Math.round(Number(d.at));
      if (!(at >= t + MIN_AHEAD && at <= t + MAX_AHEAD)) return json({ e: 'when' }, 400);
      if (L.length >= MAX_ALL) return json({ e: 'full' }, 409);
      if (L.filter((x) => x.h === me && !x.op).length >= MAX_HOST) return json({ e: 'many' }, 409);
      const title = cleanPrize(d.t) || `${nm}'s tournament`;
      const mx = Math.max(2, Math.min(8, Number(d.mx) | 0 || 8));
      const x = { id: code(L), t: title, at, h: me, hn: nm, mx, su: [[me, nm]], op: 0, c: t, rm: at - t < 11 * 60000 ? 1 : 0 };
      L.push(x); await save();
      if (on(env, 'DISCORD_TOURNAMENTS')) {
        const p = post(env, `📅 **${esc(nm)}** scheduled a tournament: **${esc(title)}**, <t:${unix(at)}:F> (<t:${unix(at)}:R>), up to ${mx} riders. Sign up from the main menu${site ? `: ${site}` : ''}`, { site });
        if (ctx) ctx.waitUntil(p); else await p;
      }
      return json({ ok: 1, id: x.id });
    }

    const id = String(d.id || '').toUpperCase();
    if (!CODE_RE.test(id)) return json({ e: 'bad' }, 400);
    const x = L.find((y) => y.id === id);
    if (!x) return json({ e: 'gone' }, 404);
    const i = x.su.findIndex((s) => s[0] === me);

    if (d.a === 'join') {
      if (i >= 0) { x.su[i][1] = nm; await save(); return json({ ok: 1 }); }
      if (x.su.length >= x.mx) return json({ e: 'full' }, 409);
      if (x.op && t > x.op + 30 * 60000) return json({ e: 'late' }, 409);
      x.su.push([me, nm]); await save();
      return json({ ok: 1 });
    }
    if (d.a === 'leave') {
      if (x.h === me) return json({ e: 'host' }, 409); /* the host cancels instead */
      if (i >= 0) { x.su.splice(i, 1); await save(); }
      return json({ ok: 1 });
    }
    if (d.a === 'cancel') {
      if (x.h !== me) return json({ e: 'nothost' }, 403);
      L = L.filter((y) => y !== x); await save();
      return json({ ok: 1 });
    }
    if (d.a === 'open') {
      if (t < x.at - OPEN_EARLY) return json({ e: 'early' }, 409);
      if (x.h !== me) {
        /* the host did not show up: a rider who signed up takes it over */
        if (x.op || i < 0 || t < x.at + TAKE_MS) return json({ e: 'nothost' }, 403);
        x.h = me; x.hn = nm;
      }
      if (!x.op) x.op = t;
      await save();
      return json({ ok: 1, id: x.id });
    }
    return json({ e: 'bad' }, 400);
  } catch (e) { return json({ e: 'down' }, 503); }
}
