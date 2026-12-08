/* Discord feed: posts to a Discord channel through a webhook.

   Optional. Without a webhook nothing is sent and the game works exactly the same.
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

/* send one message. Returns true if Discord took it. Never throws. */
export async function post(env, content, extra = {}) {
  const url = hook(env);
  if (!url || !content) return false;
  const t = Date.now();
  sent = sent.filter((x) => t - x < 60000);
  if (sent.length >= MAX_PER_MIN) return false;
  sent.push(t);
  const { site, ...rest } = extra;
  const body = {
    content: String(content).slice(0, 1900),
    username: 'Grid Runner',
    allowed_mentions: { parse: [] },
    flags: 4, /* no link preview under each post; the channel already has one */
    ...rest,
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

/* the one message that keeps changing (the live "riders online" board). Edits message `id` if given and still there,
   otherwise posts a new one. Returns the message id, or '' if Discord refused. */
export async function upsert(env, id, content, site) {
  const url = hook(env);
  if (!url || !content) return '';
  const body = { content: String(content).slice(0, 1900), allowed_mentions: { parse: [] }, flags: 4 };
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

/* list of names as "A", "A and B", "A, B and C" (+N more) */
export function names(list, max = 4) {
  const a = list.filter(Boolean).map((n) => `**${esc(n)}**`);
  if (!a.length) return 'Riders';
  const shown = a.slice(0, max), more = a.length - shown.length;
  if (more > 0) return shown.join(', ') + ` and ${more} more`;
  return shown.length === 1 ? shown[0] : shown.slice(0, -1).join(', ') + ' and ' + shown[shown.length - 1];
}
