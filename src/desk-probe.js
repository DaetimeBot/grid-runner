import { botPost, on } from './discord.js';

const GUILD = '1376703290284179476'; // Same default as discord.js.
const START = Date.parse('2026-12-18T00:00:00Z');
const END = Date.parse('2026-12-19T00:00:00Z');
const CLAIM = 'after-hours-feed-check-2026-12-18';
const RESULT = 'ah:probe';

// One scheduled check. Neither an HTTP route nor a release announcement.
export async function probeFeed(env, now = Date.now()) {
  if (!Number.isSafeInteger(now) || now < START || now >= END) return;
  if (!env?.STATUS || !env.DISCORD_BOT_TOKEN?.trim() || env.DISCORD_TEST_URL || env.DISCORD_API_TEST) return;
  if (env.FEED_GUILD != null && env.FEED_GUILD !== GUILD) return;
  if (!on(env, 'DISCORD_RELEASES')) return;

  const started = Date.now();
  try {
    const status = env.STATUS.get(env.STATUS.idFromName('global'));
    // mark compares integers. Keep the permanent claim separate from the text result.
    if (!(await status.mark(CLAIM, 1))) return;
    await status.set(RESULT, 'claimed');
    if (Date.now() - started >= END - now) return;
    const receipt = await botPost(env, 'updates', {
      content: 'Grid Runner delivery test · Checking the After Hours update feed.',
      flags: 1 << 12
    }).catch(() => null);
    await status.set(RESULT, receipt?.ok && receipt.id ? 'accepted' : 'unconfirmed');
  } catch {
    // A storage timeout can mean the operation succeeded. Never clear the claim or resend here.
  }
}
