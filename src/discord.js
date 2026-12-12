/* Discord feed: posts to Discord, through the Grid Runner bot into the gr- channels when it is set up (see below), else through a webhook.

   Optional. Without a webhook nothing is sent and the game works exactly the same (the webhook is the feed's on switch).
   To turn it on: in Discord, channel settings, Integrations, Webhooks, New Webhook, Copy Webhook URL.
   Then in Cloudflare: your Worker, Settings, Variables and Secrets, add DISCORD_WEBHOOK as a Secret with that link.

   What gets posted (each can be turned off with a text variable set to 0):
     - "riders online" when a public arena goes from one rider to two or more   DISCORD_LIVE
     - derez streaks of 5, 10, 15 ... and who ended a streak of 5 or more        DISCORD_STREAKS
     - "new version is live" once per version, after it is deployed             DISCORD_RELEASES
     - a weekly top 5 (most derezzes gained that week), Sunday evening Alaska    DISCORD_WEEKLY
     - one live message that always shows who is riding right now (src/status.js) DISCORD_STATUS
     - a tournament opened (with its prize and join code) and its champion ("won out of N riders")  DISCORD_TOURNAMENTS
       (a scheduled one also posts its sign-up link, a reminder 10 minutes before, a start post, and its join link when the lobby opens)
     - a rider passing 5, 10, 25, 50 or 100 wins against Claude                   DISCORD_CLAUDE
     - nightly prime time: 15 minutes before, and when it starts (src/rally.js)    DISCORD_PRIME
     - a rider in a public arena calling others to ride (src/rally.js)             DISCORD_RIDE

   Names come from players, so mentions are switched off and Markdown is escaped: nobody can ping @everyone through a rider name. */

const MAX_PER_MIN = 20;   /* per Worker instance; Discord allows 30 a minute per webhook */
let sent = [];

export const on = (env, key) => !!hook(env) && String(env[key] ?? '1') !== '0';

/* escape Markdown and break up anything that looks like a mention or a link */
export function esc(s) {
  return String(s ?? '')
    .replace(/[\\*_~`|>#[\]()-]/g, '\\$&')
    .replace(/@/g, '@​')
    .replace(/:\/\//g, ':​//')
    .slice(0, 40);
}

/* DISCORD_TEST_URL is for the automated tests only (test/discord.mjs): a local stand-in for Discord */
function hook(env) {
  const test = String(env.DISCORD_TEST_URL || '');
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+\/[\w/-]*$/.test(test)) return test;
  const u = String(env.DISCORD_WEBHOOK || '').trim();
  return /^https:\/\/(discord|discordapp|canary\.discord|ptb\.discord)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(u) ? u : '';
}

/* Grid Runner category (2.50): some kinds of post go to their own channel in Daetimeboy's Club, sent by the Grid Runner bot.
   extra.ch picks it: 'updates' (#gr-updates: new versions, events, and since 2.66.1 everything live: riders online, streaks, prime time,
   Call riders and the riders-online board), 'tournaments' (#gr-tournaments), 'leaderboard' (#gr-leaderboard: weekly top 5, Claude ladder).
   A post that names no channel goes to 'updates'. The bot finds the channel by name, so renaming it to anything that still contains
   gr-updates etc. is fine.
   The webhook is only for a server without the bot (no DISCORD_BOT_TOKEN) or without that channel. Once the bot has the channel, a post
   Discord refuses is dropped, and so is everything while the channel list cannot be read (tried again after a minute): before 2.66.1 those
   went through the webhook, whose channel (#grid-runner-chat) is now only for people talking. */
const FEED_GUILD = '1376703290284179476';
/* the Discord API; DISCORD_API_TEST (tests only, a localhost address) points the bot at a local stand-in */
const api = (env) => { const t = String(env.DISCORD_API_TEST || ''); return /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(t) ? t : 'https://discord.com/api/v10'; };
const FEED_RE = { updates: /gr-updates/i, tournaments: /gr-tournaments/i, leaderboard: /gr-leaderboard/i };
const botOn = (env) => !!env.DISCORD_BOT_TOKEN && !(env.DISCORD_TEST_URL && !env.DISCORD_API_TEST);
let feedCh = { t: 0, m: null, err: false };
/* { id } of the bot's channel for ch, '' when there is none (no bot, or no such channel: the webhook may be used), and err when the
   channel list could not be read (then nothing may be posted through the webhook either) */
async function feedChannel(env, ch) {
  if (!FEED_RE[ch] || !botOn(env)) return { id: '', err: false };
  const t = Date.now();
  if (!feedCh.m || t - feedCh.t > (feedCh.err ? 60000 : 10 * 60000)) {
    try {
      const r = await fetch(`${api(env)}/guilds/${String(env.FEED_GUILD || FEED_GUILD)}/channels`, { headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN } });
      if (!r.ok) { console.log('discord: channel list refused', r.status); feedCh = { t, m: {}, err: true }; }
      else {
        const all = await r.json().catch(() => null), m = {};
        for (const k of Object.keys(FEED_RE)) { const c = Array.isArray(all) && all.find((x) => x && x.type === 0 && FEED_RE[k].test(x.name || '')); if (c) m[k] = c.id; }
        feedCh = { t, m, err: false };
      }
    } catch (e) { console.log('discord: channel list failed', String(e && e.message || e).slice(0, 200)); feedCh = { t, m: {}, err: true }; }
  }
  return { id: feedCh.m[ch] || '', err: feedCh.err };
}

/* send one message. Returns true if Discord took it. Never throws. */
export async function post(env, content, extra = {}) {
  const url = hook(env);
  if (!url || !content) return false;
  const t = Date.now();
  sent = sent.filter((x) => t - x < 60000);
  if (sent.length >= MAX_PER_MIN) return false;
  sent.push(t);
  /* everyone: 2.72, only for posts the server writes itself (the Daily Tournament): lets an @everyone in the text ping. Rider names in
     such a post are still escaped, and every other post keeps mentions off. The bot needs "Mention @everyone" in that channel. */
  const { site, ch, everyone, ...rest } = extra;
  const am = { parse: everyone ? ['everyone'] : [] };
  const f = await feedChannel(env, ch || 'updates');
  if (f.id) {
    try {
      const r = await fetch(`${api(env)}/channels/${f.id}/messages`, {
        method: 'POST', headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'Content-Type': 'application/json' },
        /* embeds and flags go along too (2.50.2): before, a post with an embed lost it when the bot sent it */
        body: JSON.stringify({ content: String(content).slice(0, 1900), embeds: rest.embeds, allowed_mentions: am, flags: rest.flags ?? 4 }),
      });
      if (r.ok) return true;
      console.log('discord: bot post refused', ch || 'updates', r.status, (await r.text().catch(() => '')).slice(0, 200));
    } catch (e) { console.log('discord: bot post failed', String(e && e.message || e).slice(0, 200)); }
    return false; /* 2.66.1: not through the webhook instead */
  }
  if (f.err) return false;
  const body = {
    content: String(content).slice(0, 1900),
    username: 'Grid Runner',
    flags: 4, /* no link preview under each post; the channel already has one */
    ...rest,
    allowed_mentions: am, /* after rest, so nothing passed in can turn mentions on */
  };
  if (site) body.avatar_url = site + '/icons/icon-512.png';
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) console.log('discord: post refused', r.status, (await r.text().catch(() => '')).slice(0, 200));
    return r.ok;
  } catch (e) {
    console.log('discord: post failed', String(e && e.message || e).slice(0, 200));
    return false;
  }
}

/* post through the bot in one Grid Runner channel only, never the webhook (2.50.2). msg: { content, embeds, flags }.
   Returns { ok, id } or { ok: false, status }. Never throws. */
export async function botPost(env, ch, msg) {
  const { id: cid } = await feedChannel(env, ch);
  if (!cid) return { ok: false, status: 'no channel' };
  try {
    const r = await fetch(`${api(env)}/channels/${cid}/messages`, {
      method: 'POST', headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: String(msg.content || '').slice(0, 1900), embeds: msg.embeds, allowed_mentions: { parse: [] }, flags: msg.flags ?? 4 }),
    });
    if (!r.ok) { console.log('discord: bot post refused', ch, r.status, (await r.text().catch(() => '')).slice(0, 200)); return { ok: false, status: r.status }; }
    const j = await r.json().catch(() => ({}));
    return { ok: true, id: String((j && j.id) || '') };
  } catch (e) { return { ok: false, status: 'failed' }; }
}
/* pin a message the bot posted in a Grid Runner channel (2.50.2). The bot needs Pin Messages there. Tries Discord's current pin address,
   then the older one. Returns { ok } or { ok: false, status }. Never throws. */
export async function botPin(env, ch, id, why = 'pin the event announcement') {
  const { id: cid } = await feedChannel(env, ch);
  if (!cid || !/^\d+$/.test(String(id))) return { ok: false, status: 'no channel' };
  const headers = { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'X-Audit-Log-Reason': 'Grid Runner: ' + why };
  let st = 0;
  for (const p of [`/channels/${cid}/messages/pins/${id}`, `/channels/${cid}/pins/${id}`]) {
    try {
      const r = await fetch(api(env) + p, { method: 'PUT', headers });
      if (r.ok) return { ok: true };
      st = r.status;
      console.log('discord: pin refused', ch, r.status, (await r.text().catch(() => '')).slice(0, 200));
      if (r.status !== 404 && r.status !== 405) break;
    } catch (e) { return { ok: false, status: 'failed' }; }
  }
  return { ok: false, status: st };
}

/* the one message that keeps changing (the live "riders online" board). Edits message `id` if given and still there,
   otherwise posts a new one. Returns the message id, or '' if Discord refused.
   2.66.1: with the bot, the board lives in #gr-updates and the bot posts, edits and pins it there. The board the webhook kept in
   #grid-runner-chat before is not in that channel, so editing it answers 404 and a new one is posted. */
export async function upsert(env, id, content, site) {
  const url = hook(env);
  if (!url || !content) return '';
  const body = { content: String(content).slice(0, 1900), allowed_mentions: { parse: [] }, flags: 4 };
  const f = await feedChannel(env, 'updates');
  if (f.err) return id || ''; /* the channel list could not be read: keep the board as it is and try again later */
  if (f.id) return botUpsert(env, f.id, id, body);
  try {
    if (id && /^\d+$/.test(id)) {
      const r = await fetch(`${url}/messages/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) return id;
      if (r.status !== 404) { console.log('discord: edit refused', r.status, (await r.text().catch(() => '')).slice(0, 200)); return id; }
      /* 404: somebody deleted it, so post a fresh one below */
    }
    const make = { ...body, username: 'Grid Runner' };
    if (site) make.avatar_url = site + '/icons/icon-512.png';
    const r = await fetch(url + '?wait=true', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(make) });
    if (!r.ok) { console.log('discord: post refused', r.status, (await r.text().catch(() => '')).slice(0, 200)); return ''; }
    const j = await r.json().catch(() => null);
    return j && typeof j.id === 'string' ? j.id : '';
  } catch (e) {
    console.log('discord: status failed', String(e && e.message || e).slice(0, 200));
    return id || '';
  }
}

/* the board through the bot (2.66.1), in channel cid: edit message id, or post a new one and pin it (best effort: the bot needs
   Pin Messages there; without it the board is still posted and kept up to date, just not pinned) */
async function botUpsert(env, cid, id, body) {
  const headers = { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'Content-Type': 'application/json' };
  try {
    if (id && /^\d+$/.test(id)) {
      const r = await fetch(`${api(env)}/channels/${cid}/messages/${id}`, { method: 'PATCH', headers, body: JSON.stringify(body) });
      if (r.ok) return id;
      if (r.status !== 404) { console.log('discord: bot edit refused', r.status, (await r.text().catch(() => '')).slice(0, 200)); return id; }
      /* 404: somebody deleted it, or it is the old board in the webhook's channel: post a fresh one below */
    }
    const r = await fetch(`${api(env)}/channels/${cid}/messages`, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!r.ok) { console.log('discord: bot post refused', 'board', r.status, (await r.text().catch(() => '')).slice(0, 200)); return ''; }
    const j = await r.json().catch(() => null);
    const nid = j && typeof j.id === 'string' ? j.id : '';
    if (nid) await botPin(env, 'updates', nid, 'pin the riders-online board');
    return nid;
  } catch (e) {
    console.log('discord: board failed', String(e && e.message || e).slice(0, 200));
    return id || '';
  }
}

/* list of names as "A", "A and B", "A, B and C" (+N more) */
export function names(list, max = 4) {
  const a = list.filter(Boolean).map((n) => `**${esc(n)}**`);
  if (!a.length) return 'Riders';
  const shown = a.slice(0, max), more = a.length - shown.length;
  if (more > 0) return shown.join(', ') + ` and ${more} more`;
  return shown.length === 1 ? shown[0] : shown.slice(0, -1).join(', ') + ' and ' + shown[shown.length - 1];
}
