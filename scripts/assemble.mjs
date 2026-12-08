/* The game's source is split into small files in game/src/ (since 2.38.2); this stitches them back into the one page, game/grid-runner.html.
   game/src/parts.txt lists the files in order; they are joined exactly as they are (each ends with a newline), so the page is
   the same text as the parts, line for line. scripts/build.mjs runs this first, so `npm run build` is all you need.

     node scripts/assemble.mjs          write game/grid-runner.html
     node scripts/assemble.mjs --check  only say whether game/grid-runner.html matches the parts (exit 1 if not)

   game/grid-runner.html is generated: edit the files in game/src/ instead. If game/grid-runner.html was changed by hand since it
   was last written (it is newer than every part and differs from them), this stops instead of overwriting the change. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'game/src'), OUT = path.join(root, 'game/grid-runner.html');

export function partList() {
  return fs.readFileSync(path.join(SRC, 'parts.txt'), 'utf8').split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
}

export function assemble() {
  return partList().map((p) => {
    const f = path.join(SRC, p);
    if (!fs.existsSync(f)) throw new Error(`assemble: game/src/parts.txt lists ${p}, but there is no such file`);
    let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    if (s && !s.endsWith('\n')) s += '\n'; /* an editor that drops the last newline must not glue two parts onto one line */
    return s;
  }).join('');
}

/* write game/grid-runner.html; returns the page */
export function writeGame() {
  const page = assemble();
  if (fs.existsSync(OUT)) {
    const cur = fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'); /* a checkout with Windows line ends is not a hand edit */
    if (cur !== page) {
      const newest = Math.max(...partList().map((p) => fs.statSync(path.join(SRC, p)).mtimeMs), fs.statSync(path.join(SRC, 'parts.txt')).mtimeMs);
      if (fs.statSync(OUT).mtimeMs > newest + 1000) {
        throw new Error('assemble: game/grid-runner.html was changed by hand. It is generated from game/src/ now: move the change into the right file there, '
          + 'or delete game/grid-runner.html to throw the change away.');
      }
    }
  }
  fs.writeFileSync(OUT, page);
  return page;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === assemble();
    console.log(same ? 'game/grid-runner.html matches game/src' : 'game/grid-runner.html does NOT match game/src: run npm run build');
    process.exit(same ? 0 : 1);
  }
  const page = writeGame();
  console.log(`assembled game/grid-runner.html from ${partList().length} parts (${page.split('\n').length - 1} lines)`);
}
