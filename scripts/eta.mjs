/* Announce an update to everyone who has the game open: a large countdown ("New update in 4:32") shows at the top of their screen.
   node scripts/eta.mjs 10                       goes live in 10 minutes
   node scripts/eta.mjs 10 "Tournament fixes"    with a short note under the countdown
   node scripts/eta.mjs 10 "Tournament fixes" 2.9.1   and the countdown stops by itself once a page runs version 2.9.1
   node scripts/eta.mjs off                      clears it
   It writes public/eta.json. Commit and push that file (a deploy takes about a minute), and the countdown starts on every open page within 30 seconds.
   Set the time a little after you expect the release to be live; when the release is live, the refresh banner takes over. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'eta.json');
const [a, note = '', v = ''] = process.argv.slice(2);
if (a === 'off' || a === undefined) {
  writeFileSync(file, '{"at":0}\n');
  console.log(a === 'off' ? 'countdown cleared' : 'usage: node scripts/eta.mjs <minutes> ["note"] [version]  |  node scripts/eta.mjs off');
  process.exit(0);
}
const min = Number(a);
if (!(min > 0 && min <= 1440)) { console.error('minutes must be between 0 and 1440'); process.exit(1); }
if (v && !/^\d{1,3}(\.\d{1,3}){0,2}$/.test(v)) { console.error('version must look like 2.9.1'); process.exit(1); }
const at = Date.now() + Math.round(min * 60000);
const j = { at, ...(note ? { note: note.slice(0, 80) } : {}), ...(v ? { v } : {}) };
writeFileSync(file, JSON.stringify(j) + '\n');
console.log('countdown set for ' + new Date(at).toISOString() + ' (' + min + ' min from now). Commit and push public/eta.json.');
