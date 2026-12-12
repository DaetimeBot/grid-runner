/* The game's owner (2.73): Daelan's rider, Cook. A rider id is the public half of a rider's private key (board.js idOf), so it is safe
   to keep here. Used by the arena (the Owner tag on a rider's presence, src/worker.js) and the Daily Tournament (its host, src/tsched.js).
   The same id is in client/shim.js (GR_OWN), which decides whose browser proves it is the owner; test/owner.mjs checks the two agree.
   OWNER_IDS (a Worker variable, comma separated) replaces the list; the tests use it. */
export const OWNER_IDS = ['85d4b1887c74fe34'];
export const ownerIds = (env) =>
  (env && env.OWNER_IDS != null ? String(env.OWNER_IDS).split(',') : OWNER_IDS).map((s) => s.trim()).filter((s) => /^[a-f0-9]{16}$/.test(s));
