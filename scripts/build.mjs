/* Builds public/index.html and public/sw.js from the game file (game/grid-runner.html) plus the live-site pieces.
   Run:  node scripts/build.mjs        (or: npm run build)
   It fails loudly if the game file no longer has the spots it needs to change, so a broken build never ships quietly. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let html = rd('game/grid-runner.html');

function once(label, find, replace) {
  const n = typeof find === 'string' ? html.split(find).length - 1 : (html.match(new RegExp(find.source, find.flags.replace('g', ''))) ? 1 : 0);
  if (n !== 1) throw new Error(`build: expected exactly one "${label}" in game/grid-runner.html, found ${n}`);
  html = html.replace(find, () => replace);
}

if (!html.includes('window.GR_LIVE')) throw new Error('build: this game file has no live-site hooks (window.GR_LIVE). Use the live-ready version of grid-runner.html.');

/* name + chat filter, shared with the server (src/filter.js), exposed to the game as GR_BAD / GR_MASK */
const filter = rd('src/filter.js').replace(/^export\s+/gm, '');
const filterJs = `(function(){${filter}\nwindow.GR_BAD=isBad;window.GR_MASK=mask;})();`;
const shimJs = rd('client/shim.js');
const voiceJs = rd('client/voice.js');
const pwaJs = rd('client/pwa.js');
const buildJs = "window.GR_BUILD='__BUILD__';"; /* the page shows this next to its version number; filled in below once the build id is known */
const inline = [buildJs, filterJs, shimJs, voiceJs, pwaJs].map((s) => s.replace(/<\/script/gi, '<\\/script')).join('\n');

const head = `<meta name="description" content="Neon light-wall arena. Ride the grid, trap rivals behind your wall, derez them. Free, no sign-in.">
<meta name="theme-color" content="#02060d">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Grid Runner">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta property="og:title" content="Grid Runner"><meta property="og:description" content="Neon light-wall arena. Free, no sign-in.">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/svg+xml" href="/icon.svg"><link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="preload" href="/fonts/orbitron-800.woff2" as="font" type="font/woff2" crossorigin>
<style>@font-face{font-family:Orbitron;font-style:normal;font-weight:500;font-display:swap;src:url(/fonts/orbitron-500.woff2) format("woff2")}@font-face{font-family:Orbitron;font-style:normal;font-weight:800;font-display:swap;src:url(/fonts/orbitron-800.woff2) format("woff2")}</style>`;

once('Google Fonts link', /<link href="https:\/\/fonts\.googleapis\.com\/css2\?family=Orbitron[^"]*" rel="stylesheet">/, head);
once('three.js script tag', '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>',
  `<script src="/vendor/three.min.js"></script>\n<script>${inline}</script>`);
if (/https?:\/\/(?!www\.w3\.org)[^\s"'<>)]*/.test(html.replace(/<script>[\s\S]*?<\/script>/g, (m) => m.replace(/https?:\/\/[^\s"'<>)]*/g, '')))) {
  /* any remaining outside address in the page markup is worth a look */
  const left = [...new Set(html.match(/https?:\/\/(?!www\.w3\.org)[^\s"'<>)]*/g) || [])];
  console.warn('build: note, the page still mentions outside addresses:', left.join(', '));
}

const version = crypto.createHash('sha256').update(html).update(rd('scripts/sw.template.js')).update(rd('public/manifest.webmanifest')).digest('hex').slice(0, 10);
if (html.split('__BUILD__').length !== 2) throw new Error('build: expected exactly one build id placeholder in the page');
html = html.replace('__BUILD__', version);
fs.writeFileSync(path.join(root, 'public/index.html'), html);
fs.writeFileSync(path.join(root, 'public/sw.js'), rd('scripts/sw.template.js').replace('__VERSION__', version));
console.log(`built public/index.html (${(html.length / 1024).toFixed(0)} KB) and public/sw.js, version ${version}`);
