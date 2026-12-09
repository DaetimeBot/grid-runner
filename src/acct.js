/* Accounts: a rider name is claimed with a password, and nobody else can use it.

   What an account is: one name (folded, so "Est x 99" and "EST X99" are one name), a salted password hash, and the private key of the
   rider's leaderboard row. Logging in on another device hands that key over, so the rider keeps the same leaderboard row, friends
   and records. The key is the only secret the score route has ever needed, so nothing about how scores are written changes.
   What it does not do: there is no email, so a forgotten password is reset with the rider's recovery code (the code the game shows
   under Settings, Account), which is the same private key. Changing a password does not sign out other devices.

   POST /acct  { a: 'chk' | 'new' | 'login' | 'pw' | 'rst', ... }  ->  JSON, { ok: 1, ... } or { e: '<reason>' }.
   Set ACCT_OFF=1 on the Worker to switch accounts off (the game then skips its sign-in screens). */
import { cleanName, idOf, nameKey, reserved } from './board.js';

const ITER = 100000; /* the most a Worker allows */
const KEY_RE = /^[a-z0-9]{24,32}$/;
const HDR = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
const COMMON = new Set(['password', 'password1', 'password12', 'password123', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', 'qwertyuiop', '11111111', '00000000', 'iloveyou', 'letmein1', 'abcd1234', 'gridrunner', 'trongame']);
const DUMMY = new Uint8Array(16);

const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HDR });
const bad = (e, status = 400, more) => out({ e, ...(more || {}) }, status);
const hex = (u8) => [...u8].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));

async function derive(pw, salt, it) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, key, 256));
}
async function hashPw(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pb1$${ITER}$${hex(salt)}$${hex(await derive(pw, salt, ITER))}`;
}
function same(a, b) { /* the same time whether the first or the last letter differs */
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function checkPw(pw, stored) {
  const m = /^pb1\$(\d{1,6})\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(stored || '');
  if (!m) { await derive(pw, DUMMY, ITER); return false; } /* no such account still costs the same time, so a name cannot be probed by timing */
  return same(hex(await derive(pw, unhex(m[2]), Math.min(+m[1], ITER))), m[3]);
}

/* a password is typed text, 8 to 64 long, that is not the name and not one of the usual ones */
function pwProblem(pw, name) {
  if (typeof pw !== 'string') return 'short';
  const p = pw.normalize('NFKC');
  if (p.length < 8) return 'short';
  if (p.length > 64 || /[\u0000-\u001f\u007f]/.test(p)) return 'long';
  const low = p.toLowerCase();
  if (low === String(name || '').toLowerCase() || nameKey(p) === nameKey(name) || COMMON.has(low)) return 'weak';
  return '';
}
const pwOf = (pw) => (typeof pw === 'string' ? pw.normalize('NFKC') : '');

const envN = (v, d) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : d; };
const envOn = (v) => v === '1' || v === 'true' || v === 1 || v === true;

export async function acctRoute(request, url, env, originOk) {
  if (!env.BOARD) return new Response('Not found', { status: 404 });
  const origin = request.headers.get('Origin');
  if (origin && !originOk(origin, url, env)) return new Response('Forbidden', { status: 403 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: HDR });
  if (envOn(env.ACCT_OFF)) return out({ off: 1 });
  try {
    if (parseInt(request.headers.get('Content-Length') || '0', 10) > 1500) return bad('big', 413);
    const text = await request.text();
    if (text.length > 1500) return bad('big', 413);
    let d = null;
    try { d = JSON.parse(text); } catch (e) { /* falls through */ }
    if (!d || typeof d !== 'object') return bad('bad');
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const stub = env.BOARD.get(env.BOARD.idFromName('global'));
    if (!(await stub.tick('req:' + ip, envN(env.ACCT_RPM, 90), 60000))) return bad('slow', 429, { wait: 60 });

    const name = cleanName(d.u);
    const u = nameKey(name);
    const id = typeof d.k === 'string' && KEY_RE.test(d.k) ? await idOf(d.k) : '';
    const nameOk = name.length >= 2 && !!u && !reserved(u);

    if (d.a === 'chk') {
      /* 2.64: this rider was merged into an account (src/merge.js): the device is given that account, so it switches over by itself */
      const mv = id ? await stub.movedTo(id) : null;
      if (mv) return out({ s: 'merged', nm: mv.nm, ...(mv.k ? { k: mv.k } : {}) });
      if (!nameOk) return out({ s: 'bad', why: reserved(u) ? 'reserved' : 'name' });
      const st = await stub.nameState(u, id);
      return out({ s: st.s, nm: st.nm || name });
    }

    if (d.a === 'new') {
      if (!nameOk) return bad(reserved(u) ? 'reserved' : 'name');
      if (!id) return bad('key');
      const why = pwProblem(d.p, name);
      if (why) return bad(why);
      if (!(await stub.tick('new:' + ip, envN(env.ACCT_NEW_DAY, 20), 86400000))) return bad('slow', 429, { wait: 3600 });
      const ph = await hashPw(pwOf(d.p));
      const r = await stub.acctCreate(u, name, id, d.k, ph);
      if (!r.ok) return bad(r.s === 'bound' ? 'bound' : 'taken', 409, { s: r.s });
      return out({ ok: 1, nm: name });
    }

    if (d.a === 'login' || d.a === 'pw') {
      if (!nameOk) return bad('login', 401);
      const wait = await stub.tryGate(u, ip);
      if (wait) return bad('locked', 429, { wait });
      const a = await stub.acctGet(u);
      const ok = await checkPw(pwOf(d.p), a && a.ph);
      if (!a || !ok) { await stub.tryFail(u, ip); return bad('login', 401); }
      await stub.tryClear(u, ip);
      if (d.a === 'login') {
        return out({ ok: 1, nm: a.nm, k: a.k });
      }
      const why = pwProblem(d.np, a.nm);
      if (why) return bad(why);
      await stub.acctSetPw(u, await hashPw(pwOf(d.np)));
      return out({ ok: 1 });
    }

    if (d.a === 'rst') { /* the rider's private key proves it is theirs; a wrong key counts as a wrong guess */
      if (!id) return bad('key');
      const wait = await stub.tryGate('rst:' + ip, ip);
      if (wait) return bad('locked', 429, { wait });
      const a = await stub.acctById(id);
      if (!a) { await stub.tryFail('rst:' + ip, ip); return bad('login', 401); }
      const why = pwProblem(d.np, a.nm);
      if (why) return bad(why);
      await stub.acctSetPw(a.u, await hashPw(pwOf(d.np)));
      return out({ ok: 1, nm: a.nm });
    }

    return bad('bad');
  } catch (e) {
    return bad('down', 503);
  }
}
