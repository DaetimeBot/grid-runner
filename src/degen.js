/* "Live Degen": every 2 hours the Discord member whose UnbelievaBoat balance moved the most
   (won or lost, cash + bank) since the last check gets the "Live Degen" role, and the casino channel hears about it.

   Optional. It runs only when all of these are set in Cloudflare (Settings, Variables and Secrets):
     UNB_TOKEN          Secret: an UnbelievaBoat API token for the Grid Runner Discord app (unbelievaboat.com/applications),
                        with the app authorized on the server
     DISCORD_BOT_TOKEN  Secret: already there for the counter channel
   The bot needs Manage Roles, and its own role must sit above the "Live Degen" role in Server Settings, Roles.
   DEGEN_GUILD picks the server (default Daetimeboy's Club), DEGEN_MIN the smallest swing that counts (default 100),
   and DEGEN=0 turns it off. The schedule is the every-2-hours cron in wrangler.jsonc.

   The Bookie (sportsbook) has no API, so only casino play (UnbelievaBoat) counts. */

const GUILD = '1376703290284179476';
const ROLE_RE = /Live Degen/i;
const CASINO_RE = /casino/i;

export async function degenTick(env) {
  if (String(env.DEGEN ?? '1') === '0' || !env.UNB_TOKEN || !env.DISCORD_BOT_TOKEN || !env.STATUS) return;
  const store = env.STATUS.get(env.STATUS.idFromName('global'));
  const guild = String(env.DEGEN_GUILD || GUILD);
  const min = Math.max(1, parseInt(env.DEGEN_MIN, 10) || 100);
  const test = String(env.DISCORD_API_TEST || '');
  const local = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(test);
  const api = local ? test : 'https://discord.com/api/v10';
  const unb = local ? `${test}/unb` : 'https://unbelievaboat.com/api/v1';
  const D = { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' };
  try {
    const r = await fetch(`${unb}/guilds/${guild}/users?sort=total&limit=1000`, { headers: { Authorization: String(env.UNB_TOKEN), Accept: 'application/json' } });
    if (!r.ok) { await store.set('degenErr', `unb ${r.status}`); console.log('degen: UnbelievaBoat said', r.status); return; }
    const body = await r.json();
    const list = Array.isArray(body) ? body : Array.isArray(body?.users) ? body.users : [];
    const now = {};
    for (const u of list) if (u && /^\d{5,25}$/.test(String(u.user_id))) now[u.user_id] = Number(u.total) || 0;
    if (!Object.keys(now).length) return;

    let prev = {};
    try { prev = JSON.parse((await store.get('degenSnap')) || '{}'); } catch (e) {}
    await store.set('degenSnap', JSON.stringify(now));
    let best = null, swing = 0;
    for (const [id, t] of Object.entries(now)) {
      if (!(id in prev)) continue;
      const d = t - prev[id];
      if (Math.abs(d) > Math.abs(swing)) { best = id; swing = d; }
    }
    if (!best || Math.abs(swing) < min) return;      /* nobody played enough: the current holder keeps it */
    const holder = await store.get('degenHolder');
    if (holder === best) return;

    let role = await store.get('degenRole');
    if (!role) {
      const rs = await (await fetch(`${api}/guilds/${guild}/roles`, { headers: D })).json();
      const x = Array.isArray(rs) ? rs.find((q) => ROLE_RE.test(q.name || '')) : null;
      if (!x) { await store.set('degenErr', 'no Live Degen role'); return; }
      role = x.id; await store.set('degenRole', role);
    }
    const why = { ...D, 'X-Audit-Log-Reason': 'Live Degen: biggest casino swing in 2 hours' };
    const add = await fetch(`${api}/guilds/${guild}/members/${best}/roles/${role}`, { method: 'PUT', headers: why });
    if (!add.ok) { await store.set('degenErr', `add ${add.status}`); console.log('degen: add role said', add.status); return; }
    if (holder) await fetch(`${api}/guilds/${guild}/members/${holder}/roles/${role}`, { method: 'DELETE', headers: why });
    await store.set('degenHolder', best);
    await store.set('degenErr', '');

    let ch = await store.get('degenCh');
    if (!ch) {
      const cs = await (await fetch(`${api}/guilds/${guild}/channels`, { headers: D })).json();
      const c = Array.isArray(cs) ? cs.find((q) => q.type === 0 && CASINO_RE.test(q.name || '')) : null;
      if (c) { ch = c.id; await store.set('degenCh', ch); }
    }
    if (ch) {
      const amt = `${swing > 0 ? '+' : '−'}${Math.abs(swing).toLocaleString('en-US')}`;
      const verb = swing > 0 ? 'heater' : 'free fall';
      await fetch(`${api}/channels/${ch}/messages`, {
        method: 'POST', headers: D,
        body: JSON.stringify({ content: `🎲 <@${best}> is the new **Live Degen**: biggest swing in the last 2 hours (${amt} coins, what a ${verb}). Out-gamble them to take it.`, allowed_mentions: { parse: [] } }),
      });
    }
  } catch (e) { console.log('degen failed', String(e)); }
}

/* The casino channel's "earn coins on Grid Runner" message (2.29): posted once, pinned if the bot may, and edited in place when what it
   says changes (INFO_V). Runs from the every-minute cron; after it is done it costs one lookup per Worker instance. CASINO_INFO=0 turns it off. */
const INFO_V = '8'; /* 4 (2.53): spending coins on wheels in the Garage; 5 (2.54): and on bodies, paint, trails, glows and bursts; 6 (2.55): level rewards early; 7 (2.58): Link Discord is in Settings; 8 (2.62): matches, not rounds */
let infoDone = false;
export async function casinoInfo(env) {
  if (infoDone || String(env.CASINO_INFO ?? '1') === '0' || !env.DISCORD_BOT_TOKEN || !env.STATUS) return;
  const store = env.STATUS.get(env.STATUS.idFromName('global'));
  try {
    if ((await store.get('casinoInfoV')) === INFO_V) { infoDone = true; return; }
    const guild = String(env.DEGEN_GUILD || GUILD);
    const test = String(env.DISCORD_API_TEST || '');
    const api = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(test) ? test : 'https://discord.com/api/v10';
    const D = { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' };
    let ch = await store.get('degenCh');
    if (!ch) {
      const cs = await (await fetch(`${api}/guilds/${guild}/channels`, { headers: D })).json();
      const c = Array.isArray(cs) ? cs.find((q) => q.type === 0 && CASINO_RE.test(q.name || '')) : null;
      if (!c) return;
      ch = c.id; await store.set('degenCh', ch);
    }
    const site = (await store.get('site')) || '';
    const content = [
      '💰 **Earn casino coins on Grid Runner**' + (site.startsWith('https://') ? ` · ${site}` : ''),
      '• **500 coins** for every Public Arena match you win (first to 30 derezzes), with **no daily limit**. Collect it on the win screen.',
      '• **200 to 300 coins** for each daily challenge and **1,500 to 2,500** for each weekly one (in the game: Progress, Challenges).',
      '• **Spend them in the Garage**: wheels, bodies, paint, trails, glows and derez bursts for your bike, **1,000 to 50,000 coins** (taken from cash first, then bank). Level rewards can be bought early too.',
      'To get paid, link your rider once: in the game open **Settings**, press **Link Discord**, then type **/gridlink** here with the code. The same link lets you shop in the Garage.',
    ].join('\n');
    const body = JSON.stringify({ content, allowed_mentions: { parse: [] }, flags: 4 });
    const old = await store.get('casinoInfoMsg');
    let id = '';
    if (old) {
      const r = await fetch(`${api}/channels/${ch}/messages/${old}`, { method: 'PATCH', headers: D, body });
      if (r.ok) id = old;
    }
    if (!id) {
      const r = await fetch(`${api}/channels/${ch}/messages`, { method: 'POST', headers: D, body });
      if (!r.ok) { console.log('casino info: post refused', r.status); return; }
      const j = await r.json().catch(() => null);
      id = j && typeof j.id === 'string' ? j.id : '';
      if (id) await fetch(`${api}/channels/${ch}/pins/${id}`, { method: 'PUT', headers: { ...D, 'X-Audit-Log-Reason': 'Grid Runner: how to earn coins' } }).catch(() => {}); /* needs Pin Messages; fine without */
    }
    if (id) await store.set('casinoInfoMsg', id);
    await store.set('casinoInfoV', INFO_V);
    infoDone = true;
  } catch (e) { console.log('casino info failed', String(e && e.message || e).slice(0, 200)); }
}
