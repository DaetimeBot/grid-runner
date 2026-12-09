/* Level Rush (2.49): a 3-day event. Every 15 levels a rider gains during it earns one reward, which they redeem in the game for 2.0 tokens
   (the tournament prize balance) or 80 credits.

   The hub (src/hub.js) remembers each rider's level when they first ride during the event (eb), their level as it goes up (el), and how many
   rewards they redeemed (en); a reward can only be redeemed once, on any device. Every redemption is also written to a log, shown at
   GET /ev (?f=json for JSON). Rewards earned can still be redeemed for REDEEM_MS after the event ends.

   Discord (DISCORD_EVENT, on by default when the feed is on): a big post when the event goes live, one when 24 hours are left, and one when it ends.
   Tests can move the event with Worker variables: EV_START (ms since 1970), EV_LEN_MS, EV_REDEEM_MS. */
import { post, on, botPost, botPin } from './discord.js';

export const EV = {
  key: 1,                                   /* which event; a new event gets a new key, so its progress starts over */
  name: 'Level Rush',
  start: Date.UTC(2026, 11, 9, 6, 9, 0), /* Tuesday, December 8, 2026 at 9:09 PM Alaska: when 2.49.0 went live */
  len: 72 * 3600000,                        /* 3 days */
  redeem: 7 * 24 * 3600000,                 /* rewards can be redeemed for a week after it ends */
  step: 15,                                 /* levels per reward */
  tk: 20,                                   /* 2.0 tokens, in tenths */
  cr: 80                                    /* or 80 credits */
};
const n = (v) => { const x = parseInt(v, 10); return Number.isFinite(x) && x > 0 ? x : 0; };
export function evTimes(env) {
  const s = n(env && env.EV_START) || EV.start, e = s + (n(env && env.EV_LEN_MS) || EV.len);
  return { s, e, r: e + (n(env && env.EV_REDEEM_MS) || EV.redeem) };
}

/* the minute cron: each Discord post goes out once (the Board remembers it) */
export async function eventTick(env) {
  if (!on(env, 'DISCORD_EVENT') || !env.BOARD) return;
  const t = Date.now(), T = evTimes(env);
  try { await evPin(env, env.BOARD.get(env.BOARD.idFromName('global')), t, T); } catch (e) { /* the post is a bonus */ }
  let k = '';
  if (t >= T.s && t < T.e - 24 * 3600000) k = 'live';
  else if (t >= T.e - 24 * 3600000 && t < T.e) k = 'last';
  else if (t >= T.e && t < T.e + 3600000) k = 'end';
  if (!k) return;
  if (k === 'live' && env.DISCORD_BOT_TOKEN) return; /* with the bot, evPin above posts it in #gr-updates and pins it */
  try {
    const stub = env.BOARD.get(env.BOARD.idFromName('global'));
    const site = await stub.once('ev' + EV.key + ':' + k);
    if (site === null) return;
    const [c, x] = evPost(k, T, site);
    await post(env, c, { ...x, ch: 'updates' });
  } catch (e) { /* the post is a bonus */ }
}
/* 2.50.2: "LEVEL RUSH IS LIVE" once more, in #gr-updates, pinned there (the first post went out before that channel existed). Through the
   bot only: if it cannot post in #gr-updates, nothing goes to the webhook channel instead. Up to 5 tries a minute apart for the post, and
   5 for the pin; GET /ev?f=json shows how it went ("pin"). */
export const PIN_JOB = 'evpin' + EV.key;
async function evPin(env, stub, t, T) {
  if (t < T.s || t >= T.e || !env.DISCORD_BOT_TOKEN) return;
  const j = (await stub.jobGet(PIN_JOB)) || { n: 0, pn: 0 };
  if (!j.ok && j.n < 5) {
    j.n++;
    j.t = t;
    await stub.jobPut(PIN_JOB, j); /* the try is counted before posting */
    const [c, x] = evPost('live', T, await stub.site());
    const r = await botPost(env, 'updates', { content: c, embeds: x.embeds, flags: 0 });
    j.ok = r.ok ? 1 : 0;
    j.id = r.ok ? r.id : '';
    j.err = r.ok ? '' : String(r.status);
    await stub.jobPut(PIN_JOB, j);
  }
  if (j.ok && j.id && !j.pin && (j.pn || 0) < 5) {
    j.pn = (j.pn || 0) + 1;
    const p = await botPin(env, 'updates', j.id);
    j.pin = p.ok ? 1 : 0;
    j.perr = p.ok ? '' : String(p.status);
    await stub.jobPut(PIN_JOB, j);
  }
}
const ts = (ms, f) => `<t:${Math.floor(ms / 1000)}:${f}>`; /* Discord shows these in each reader's own time zone */
export function evPost(k, T, site) {
  const link = site ? `\n\n**▶ Ride now: ${site}**` : '';
  const how = `Every **${EV.step} levels** you gain during the event earns a reward. Redeem each one in the game for **2.0 tokens** (the new tournament prize balance) **or ${EV.cr} credits**. Gain 30 levels, get 2 rewards, and so on.`;
  if (k === 'live')
    return [`# 🚨 LEVEL RUSH IS LIVE 🚨\n**A 3-day event, live right now.**`, {
      site,
      flags: 0, /* the feed's usual flag hides link previews, and would hide this embed too */
      embeds: [{
        title: '⚡ LEVEL RUSH: 3 DAYS ONLY',
        color: 0xffd23f,
        description: how + '\n\nDouble XP week stacks with it, and during nightly prime time it is 3x XP. There has never been a better time to climb.' + link,
        fields: [
          { name: '🏁 Ends', value: `${ts(T.e, 'F')} (${ts(T.e, 'R')})`, inline: true },
          { name: '🎁 Reward', value: `every ${EV.step} levels: 2.0 tokens or ${EV.cr} credits`, inline: true },
          { name: '🎟️ Redeem by', value: ts(T.r, 'D'), inline: true }
        ],
        footer: { text: 'Tokens and credits are play money with no cash value.' }
      }]
    }];
  if (k === 'last')
    return [`## ⏳ LEVEL RUSH: 24 HOURS LEFT\nIt ends ${ts(T.e, 'R')}. Every ${EV.step} levels you gain before then is another 2.0 tokens or ${EV.cr} credits.${link}`, { site }];
  return [`## 🏁 LEVEL RUSH IS OVER\nThanks for riding! Rewards you earned can still be redeemed in the game until ${ts(T.r, 'F')}.${link}`, { site }];
}
