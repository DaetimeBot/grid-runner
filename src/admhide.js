/* 2.75: names the owner has reset (the Admin panel's "Reset name", src/admin.js keeps them in 'admcfg' as names: { riderId: {...} }).
   While a rider's name is reset, everyone sees them as "Rider": the leaderboard (src/board.js) and progress (src/hub.js) save "Rider" in
   place of what the game sends, and the arena does the same on the grid (src/worker.js). Picking another name gives a new rider id, so it
   is not covered. Kept apart from admin.js so board.js and hub.js need not import it (admin.js imports board.js).
   Read from the Status store at most once a minute per Worker instance; the reset itself also writes "Rider" at once. */
export const HIDDEN_NM = 'Rider';
let cache = { t: 0, ids: new Set() };
export async function hiddenIds(env) {
  const t = Date.now();
  if (t - cache.t < 60000 || !env || !env.STATUS) return cache.ids;
  cache.t = t;
  try {
    const c = JSON.parse((await env.STATUS.get(env.STATUS.idFromName('global')).get('admcfg')) || '{}') || {};
    cache.ids = new Set(Object.keys(c.names || {}));
  } catch (e) {}
  return cache.ids;
}
/* the owner just changed the list: this instance uses it at once */
export function hiddenSet(names) { cache = { t: Date.now(), ids: new Set(Object.keys(names || {})) }; }
