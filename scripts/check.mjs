/* The check to run before every push:  npm run check   (about a minute; add -- --full for the longer game tests too, about 2 more minutes)

   1. builds the game (scripts/build.mjs) and makes sure the Worker bundles (wrangler deploy --dry-run, nothing is uploaded)
   2. starts a dev server on port 8780 with a fresh, throwaway state
   3. opens the game in two browser tabs: no errors while loading, both ride in the same arena, the menu, Progress, Friends,
      Settings and the leaderboard open and close, and going back to the main menu works; any page error fails the check
   4. runs the relay test and the quick game tests (lag compensation, multi-kill medals, controllers, menu keys; with --full also the Claude duel, items, item boxes, bots' items, name tags, slow-phone reflection, fullscreen, minimap and new riders)

   Needs Playwright once:  npm i --no-save playwright && npx playwright install chromium
   Exit code 0 means everything passed. */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { assemble } from './assemble.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FULL = process.argv.includes('--full');
const PORT = 8780, SITE = `http://localhost:${PORT}`;
const NODE = process.execPath, WR = path.join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const step = (name, pass, detail) => { results.push({ name, pass, detail }); console.log(`${pass ? '  ok  ' : '  FAIL'} ${name}${!pass && detail ? '\n        ' + String(detail).split('\n').slice(0, 12).join('\n        ') : ''}`); };
const run = (args, env = {}, timeout = 300000) => {
  const r = spawnSync(NODE, args, { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', timeout });
  return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || '') };
};
const tail = (s, n = 8) => s.split(/\r?\n/).filter((l) => /FAIL|Error|error/.test(l)).slice(0, n).join('\n') || s.trim().split(/\r?\n/).slice(-n).join('\n');

let pw;
try { pw = createRequire(path.join(ROOT, 'package.json'))('playwright'); } catch (e) {
  console.log('Playwright is not installed. Run once:\n  npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}

console.log('== build');
let r = run(['scripts/build.mjs']);
step('the game builds', r.ok, r.out);
if (!r.ok) finish();
r = run(['node_modules/prettier/bin/prettier.cjs', '--check', 'game/src/**/*.{js,css}']);
step('the game source is formatted (if not: npm run format)', r.ok, tail(r.out));
const ver = (assemble().match(/const VER\s*=\s*'([\d.]+)'/) || [])[1];
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gr-check-'));
r = run([WR, 'deploy', '--dry-run', '--outdir', path.join(outDir, 'bundle')], {}, 180000);
step('the Worker bundles (dry run, nothing uploaded)', r.ok, tail(r.out));

console.log('== dev server');
const server = spawn(NODE, [WR, 'dev', '--port', String(PORT), '--persist-to', path.join(outDir, 'state'), '--var', 'ACCT_OFF:1', '--var', 'LB_MIN_MS:300', '--var', 'LB_CACHE_MS:0'], { cwd: ROOT, env: process.env });
let slog = ''; server.stdout.on('data', (d) => { slog += d; }); server.stderr.on('data', (d) => { slog += d; });
let build = null;
for (let i = 0; i < 90 && !build; i++) { await sleep(1000); try { const x = await fetch(SITE + '/build.json'); if (x.ok) build = await x.json(); } catch (e) {} }
step('the dev server starts and serves this version', !!build && build.v === ver, build ? JSON.stringify(build) : slog.slice(-1500));
if (!build) finish();

console.log('== the game in a browser');
const browser = await pw.chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const errors = [];
const open = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  await ctx.addInitScript((n) => { try { localStorage.setItem('gr-name', n); localStorage.setItem('gr-wn', '9.9.9'); } catch (e) {} }, name);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|getUserMedia|NotAllowedError|Permission/i.test(m.text())) errors.push(`${name} console: ${m.text()}`); });
  await p.goto(SITE + '/', { waitUntil: 'load' });
  return p;
};
const until = async (p, fn, ms = 10000) => { try { await p.waitForFunction(fn, null, { timeout: ms }); return true; } catch (e) { return false; } };
try {
  const A = await open('CheckA'), B = await open('CheckB');
  step('the main menu loads in both tabs', await until(A, () => !!document.getElementById('go') && typeof VER === 'string') && await until(B, () => !!document.getElementById('go')));
  step('the page reports the right version', (await A.evaluate(() => VER)) === ver);
  for (const p of [A, B]) await p.evaluate(() => { for (const id of ['wnp', 'rwd']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } document.getElementById('go').click(); });
  step('both start riding', await until(A, () => run === true && P.alive, 15000) && await until(B, () => run === true, 15000));
  step('they see each other in the arena', await until(A, () => remotes.size >= 1, 15000), await A.evaluate(() => remotes.size));
  await sleep(2500);
  step('the ride keeps going (frames are drawn)', await A.evaluate(async () => { const f0 = R.info.render.frame; await new Promise((r) => setTimeout(r, 1000)); return R.info.render.frame > f0; }));
  const glow = await A.evaluate(() => ({ on: GFX.bl, fail: BL.fail, aa: BL.aa, glow: BL.c && [BL.c.renderTarget1.width, BL.c.renderTarget1.height], screen: [R.domElement.width, R.domElement.height] }));
  step('the glow draws with smooth edges, as sharp as the screen (2.67)', !!glow.on && !glow.fail && glow.aa >= 2 && !!glow.glow && glow.glow[0] === glow.screen[0] && glow.glow[1] === glow.screen[1], JSON.stringify(glow));
  const look = await A.evaluate(() => ({ ready: typeof LKREADY !== "undefined" && LKREADY, fail: LK.fail, refl: !!LK.rt && LK.rk.value > 0, floor: floor.material === LK_FLOOR }));
  step('the new look is in place: sky, glossy floor and its reflection (2.68)', look.ready && !look.fail && look.refl && look.floor, JSON.stringify(look));
  /* menus and panels */
  await A.keyboard.press('Escape');
  step('Esc opens the menu', await until(A, () => menuOpen === true, 4000));
  const panels = await A.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), shown = (id) => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none'; }, out = {};
    prgShow(true); await wait(300); out.progress = shown('prg'); prgShow(false);
    if (FR.on) { frShow(true); await wait(300); out.friends = shown('frd'); frShow(false); }
    showSet(true); await wait(300); out.settings = shown('stg'); showSet(false);
    showG(true); await wait(600); out.leaderboard = shown('glb'); showG(false);
    return out;
  });
  step('Progress, Friends, Settings and the leaderboard open', Object.values(panels).every(Boolean), JSON.stringify(panels));
  await A.evaluate(() => toMenu());
  step('back to the main menu', await until(A, () => run === false && getComputedStyle(document.getElementById('ov')).display !== 'none', 6000));
  await sleep(1500);
  step('no errors in the page', errors.length === 0, errors.join('\n'));
} catch (e) { step('the browser check ran to the end', false, (errors.length ? 'Errors in the page:\n' + errors.join('\n') + '\n' : '') + (e.stack || e.message)); }
await browser.close();

console.log('== tests');
r = run(['test/relay.mjs'], { BASE: `ws://localhost:${PORT}` });
step('relay test (test/relay.mjs)', r.ok, tail(r.out));
const quick = ['test/lagcomp.cjs', 'test/medals.cjs', 'test/gamepad.cjs', 'test/keys-menu.cjs', ...(FULL ? ['test/claude-duel.cjs', 'test/items.cjs', 'test/item-boxes.cjs', 'test/bot-items.cjs', 'test/tags.cjs', 'test/minimap.cjs', 'test/new-riders.cjs', 'test/menu.cjs', 'test/slow-phone.cjs', 'test/fullscreen.cjs'] : [])];
for (const t of quick) { r = run([t]); step(`game test (${t})`, r.ok, tail(r.out)); }
finish();

function finish() {
  try { server && server.kill(); } catch (e) {}
  const bad = results.filter((x) => !x.pass);
  console.log(bad.length ? `\nCHECK FAILED: ${bad.length} of ${results.length} steps. Do not push.` : `\nCHECK PASSED (${results.length} steps)${FULL ? '' : '; add -- --full for the longer game tests'}. OK to push.`);
  setTimeout(() => process.exit(bad.length ? 1 : 0), 300);
}
