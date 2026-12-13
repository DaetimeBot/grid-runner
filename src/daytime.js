/* When the Daily Tournament starts (2.72): 6 PM in Alaska, daylight saving included. Plain JavaScript with no Cloudflare imports, so
   test/daily.mjs can check it directly. Used by src/tsched.js. */
export const DAILY_H = 18, DAILY_TZ = 'America/Anchorage';
const DAY = 86400000;

/* how far the clock in tz is ahead of UTC at time t, in ms (negative in Alaska) */
export function tzOff(t, tz = DAILY_TZ) {
  const p = {};
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  for (const x of f.formatToParts(new Date(t))) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(t / 1000) * 1000;
}

/* 2.75: the date in Alaska (the owner's day), as 2026-12-12: today's peak of riders online (src/status.js, src/admin.js) */
export const dayKey = (t, tz = DAILY_TZ) => new Date(t + tzOff(t, tz)).toISOString().slice(0, 10);

/* the next daily start after t: DAILY_H o'clock in Alaska, today or tomorrow there */
export function nextDaily(t, h = DAILY_H, tz = DAILY_TZ) {
  for (let k = 0; k < 3; k++) {
    const o = tzOff(t + k * DAY, tz), L = new Date(t + k * DAY + o);
    let at = Date.UTC(L.getUTCFullYear(), L.getUTCMonth(), L.getUTCDate(), h) - o;
    at += o - tzOff(at, tz); /* use the offset of the start itself, in case daylight saving changes that day */
    if (at > t) return at;
  }
  return t + DAY;
}
