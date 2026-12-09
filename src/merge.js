/* Riders merged into another (2.64): one person's rider on one device folded into their account from another device, so a PC and a
   phone ride as one account. Asked for by the site owner, one line each.

   from = the public row id of the rider that is folded in and goes away, to = the account it goes into (the ids are on /lb).
   What happens, once, the first time the Board and the Hub start after a deploy with a new line (each keeps a table mrg of what it did):
     - Board (src/board.js): derezzes, Public Arena wins and tournament wins are added together, the longest ride is the better one,
       tournament wins and gifts move over, and the from row leaves the leaderboard.
     - Hub (src/hub.js): XP is added together (the level follows), medals are combined, Claude wins and tournament wins are added,
       the later emblem pick and the better daily streak are kept, friends and messages move over, and the from profile goes away.
     - Each keeps a copy of what the from rider had (mrg.bak), so a merge can be undone by hand.
   Afterwards the from rider can no longer write anything (the board answers 410, the hub 410), and when its device next checks its
   account (/acct chk) it is told the account it went into and that account's private key, so the device switches over by itself
   (the owner chose this over asking for the password; whoever holds the from rider's key gets into the account).
   Add a line and redeploy to merge more. MERGE_EXTRA="<from>:<to>,..." (a Worker variable) adds more without a code change; tests use it. */
export const MERGES = [
  { from: 'c7247ede54ad6076', to: '85d4b1887c74fe34' } /* Cook (phone) into Cook (PC) */,
  { from: 'a1b3c8bb774a374b', to: '07ad96a9a1db2757' } /* EST x 99 (phone) into Est x 99 (PC) */,
  { from: '0122bbab61bbc8ee', to: 'b70f614a2494aaa8' } /* PING (phone) into Pingster (PC) */,
];

const ID_RE = /^[a-f0-9]{16}$/;

/* the merges to apply: the list above and MERGE_EXTRA, checked (no merging into itself, nothing merged twice, no chains) */
export function mergeList(env) {
  const extra = String((env && env.MERGE_EXTRA) || '')
    .split(',')
    .map((x) => x.trim().split(':'))
    .map((a) => ({ from: a[0] || '', to: a[1] || '' }));
  const out = [], from = new Set();
  for (const m of MERGES.concat(extra)) {
    if (!ID_RE.test(m.from) || !ID_RE.test(m.to) || m.from === m.to || from.has(m.from)) continue;
    from.add(m.from);
    out.push({ from: m.from, to: m.to });
  }
  return out.filter((m) => !from.has(m.to)); /* a rider that is itself merged away cannot take another in */
}
