/* ===== levels, XP and rewards (cosmetic only): the tables and state the rest of the game reads ===== */
const VER = '2.54.0',
  MAXLV = 100,
  MAXXP = 2e6;
function NEEDXP(l) {
  return 120 + 30 * l;
} /* XP from level l to level l+1 */
function lvInfo(xp) {
  let l = 1,
    x = Math.max(0, Math.floor(xp));
  while (l < MAXLV && x >= NEEDXP(l)) {
    x -= NEEDXP(l);
    l++;
  }
  return { lv: l, into: l >= MAXLV ? 0 : x, need: l >= MAXLV ? 0 : NEEDXP(l) };
}
function lvOf(xp) {
  return lvInfo(xp).lv;
}
const BASEPAL = [0x19e6ff, 0x39ff7a, 0xff3b4e],
  BASEN = [
    'Tron Cyan',
    'Volt Green',
    'Laser Red'
  ]; /* the three starter colors (Tron Cyan, Volt Green, Laser Red); every other color is earned */
/* rider colors unlocked by level: [level, color, name]. 2.25: a new neon palette, every color easy to tell apart on the grid */
const XCOL = [
  [2, 0x1478ff, 'Electric Blue'],
  [3, 0x5effd2, 'Seafoam'],
  [4, 0xff8fe0, 'Bubblegum'],
  [5, 0xc8ff1e, 'Toxic Lime'],
  [6, 0xff6a1a, 'Tangerine'],
  [8, 0xf6fbff, 'Ghost White'],
  [9, 0xff2bd6, 'Synthwave'],
  [12, 0x9b4dff, 'Plasma Violet'],
  [16, 0xff9500, 'Solar Flare'],
  [20, 0x6a3bff, 'Ultraviolet'],
  [26, 0x00a8a0, 'Deep Lagoon'],
  [32, 0xe0103a, 'Blood Moon'],
  [40, 0xeaff70, 'Acid Rain'],
  [50, 0xb8c7e0, 'Moonstone'],
  [65, 0xff3d8f, 'Hot Rose'],
  [80, 0xffe25c, 'Molten Gold'],
  [7, 0xa8ecff, 'Glacier'],
  [22, 0xffb08a, 'Peach Fizz'],
  [30, 0x8dff00, 'Radioactive'],
  [36, 0xc9a6ff, 'Lavender Haze'],
  [44, 0xff6f7d, 'Neon Coral'],
  [55, 0x00d68f, 'Emerald'],
  [72, 0xb000e8, 'Royal Amethyst'],
  [90, 0xffc2dc, 'Sakura'],
  [999, 0x5865f2, 'Blurple', 'discord'],
  [999, 0xffb300, 'Champion', 'champ'],
  [999, 0xd97757, 'Claude Orange', 'duelist'],
  [999, 0xb85c3a, 'Clay', 'cl5'],
  [999, 0xd2b48c, 'Kraft', 'cl5'],
  [999, 0xfff0c2, 'Parchment', 'cl100'],
  [999, 0xffd700, 'Season Gold', 'sw1'],
  [999, 0xcd7f32, 'Podium Bronze', 'sw3'],
  /* 2.54: paints from the Garage shop, bought with casino coins (marked with the shop id). Pearl to Storm change color as you ride (PFX, 37-shop.js). */
  [999, 0x3d9bff, 'Cobalt Sky', '$c_cobalt'],
  [999, 0xfff23a, 'Lemon Drop', '$c_lemon'],
  [999, 0xe066ff, 'Orchid', '$c_orchid'],
  [999, 0xf3e6ff, 'Pearl', '$c_pearl'],
  [999, 0xff5a2a, 'Ember', '$c_ember'],
  [999, 0x1aa3c8, 'Deep Sea', '$c_deepsea'],
  [999, 0xff40a0, 'Prism', '$c_prism'],
  [999, 0x00ffe1, 'Glitch', '$c_glitch'],
  [999, 0x4d7cff, 'Storm', '$c_storm']
]; /* 2.20: more colors, and exclusives ([999, color, name, how it is earned]) */
/* trail styles: [name, level]. Solid is the standard wall. */
const STY = [
  ['Solid', 1],
  ['Gradient', 15],
  ['Pulse', 35],
  ['Rainbow', 60],
  ['God', 100],
  ['Scanline', 45],
  ['Circuit', 85],
  ['Holo', 999, 'founder'],
  ['Synapse', 999, 'cl10'],
  ['Duotone', 999, '$t_duotone'] /* 2.54: trails from the Garage shop */,
  ['Magma', 999, '$t_magma'],
  ['Nebula', 999, '$t_nebula']
]; /* 2.20: Scanline, Circuit, and the Founder-only Holo */
/* glows around the bike and derez bursts, unlocked by level (2.7): [name, level, what it looks like] */
const GLOW = [
  ['Standard', 1, 'No extra glow'],
  ['Underglow', 6, 'A pool of light in your color under the rider'],
  ['Flame', 14, 'Fire licks off the back of the rider'],
  ['Electric', 24, 'Crackling bolts jump around the rider'],
  ['Frost', 34, 'Ice crystals drift off the rider'],
  ['Stardust', 46, 'Twinkling gold and pink stars trail behind'],
  ['Plasma', 60, 'Glowing orbs spin around the rider and smear into ribbons'],
  ['Aurora', 76, 'Color-shifting light swirls up from the ground'],
  ['Vortex', 88, 'A funnel of light spins up around the rider'],
  ['Crown', 999, 'A crown of golden light spins above your head', 'champ'],
  ['Neural', 999, "Claude's own glow: orange synapses fire between nodes that circle you", 'slayer'],
  ['Token Stream', 999, 'A stream of orange and white tokens pours up off the rider', 'cl50'],
  ['Sonar', 999, 'Rings of light ripple out along the ground around you', '$g_sonar'] /* 2.54: glows from the Garage shop */,
  ['Prism Wake', 999, 'A ribbon of rainbow sparks streams out behind you', '$g_wake'],
  ['Galaxy', 999, 'A spiral galaxy of stars turns slowly beneath you', '$g_galaxy']
];
/* item boxes (2.8): [name, color, what it does] */
const SHIELD_S = 8; /* the Shield item only lasts this long, so nobody can hide behind it */
const PULR = 75,
  PULK = 30,
  LZL = 130,
  LZW = 2.6,
  SZR = 26,
  SZT = 8,
  DCT = 5;
const ITM = [
  null,
  ['Turbo', 0xffb347, 'A full boost bar and 2.5 seconds of top speed'],
  ['Shield', 0x7ff0ff, 'Blocks the next light-wall hit, but only for ' + SHIELD_S + ' seconds'],
  ['Phase', 0xb18cff, 'Ride through light walls for 3 seconds (not towers or the edge)'],
  ['Mine', 0xff4d6d, 'Lobs a mine ahead of you that derezzes the first rider to touch it'],
  ['Pulse', 0x5cf2ff, 'Slows every rider and bot near you for 2 seconds, and derezzes anyone within ' + PULK + ' units'],
  ['Laser', 0xff3df2, 'A beam straight ahead that derezzes the first rider it touches within ' + LZL + ' units'],
  ['Trail Wipe', 0x9dff7a, 'Erases your own light wall behind you, so you can get out of a box-in'],
  ['Slow Zone', 0x4da3ff, 'Drops a patch that slows every other rider crossing it for ' + SZT + ' seconds'],
  ['Decoy', 0xffe86b, 'Sends a fake copy of your bike riding off, leaving a harmless glowing trail']
];
const DBR = [
  ['Standard', 1, 'The usual burst, bigger with your tier'],
  ['Confetti', 11, 'A pop of party colors'],
  ['Shatter', 28, 'A spray of big shards'],
  ['Glitch', 44, 'Flickering pixels in cyan and magenta'],
  ['Supernova', 68, 'A white flash, rings and a column of light'],
  ['Prism', 56, 'Rays of every color fan out, then fall'],
  ['Black Hole', 92, 'Everything is sucked into a dark core, then a blinding flash'],
  ['Inferno', 999, 'A pillar of fire and a ring of flames', 'streak15'],
  ['Segfault', 999, 'The rider freezes into glitching blocks, then crashes apart', 'cl25'],
  ['Singularity', 999, 'Everything collapses into one orange point, then it detonates', 'cl100'],
  ['Fireworks', 999, 'Rockets shoot up and burst into stars of every color', '$d_fireworks'] /* 2.54: bursts from the Garage shop */,
  ['Upload', 999, 'You are beamed up into the sky in a column of pixels', '$d_upload'],
  ['Warp', 999, 'Streaks of light shoot out in every direction, then a ring of light', '$d_warp']
];
/* the Garage shop (2.53, 2.54): prices in casino coins, by shop id. The wheels (35-wheels.js), the bodies (36-bodies.js) and the table
   entries marked with a shop id are not unlocked by level: they are bought in the Garage (37-shop.js). src/shop.js has the same prices. */
const SHOPP = {
  hex: 2500,
  spoke: 2500,
  disc: 2500,
  twin: 7500,
  blade: 7500,
  gyro: 7500,
  atom: 20000,
  star: 20000,
  plasma: 20000,
  b_wedge: 5000,
  b_arrow: 5000,
  b_chopper: 15000,
  b_tank: 15000,
  b_phantom: 50000,
  b_crystal: 50000,
  c_cobalt: 1000,
  c_lemon: 1000,
  c_orchid: 1000,
  c_pearl: 2500,
  c_ember: 2500,
  c_deepsea: 2500,
  c_prism: 5000,
  c_glitch: 5000,
  c_storm: 5000,
  t_duotone: 2500,
  t_magma: 7500,
  t_nebula: 20000,
  g_sonar: 2500,
  g_wake: 7500,
  g_galaxy: 20000,
  d_fireworks: 2500,
  d_upload: 7500,
  d_warp: 20000
};
/* the Garage shop (2.53): what this rider owns (o: shop ids) and which wheels (e) and body (b) are on, kept per rider on this device
   (gr-whl) and refreshed from the server whenever the Garage asks for the wallet (37-shop.js). Anything not for sale counts as owned.
   Made here, early: a rider's profile is applied (progBind, from 09) before the later files have run, and it checks the saved paint. */
var SH = { k: null, m: { e: 'ring', b: 'classic', o: [] }, srv: null, busy: false, at: 0, msg: '', buy: '', ask: '' };
function shCur() {
  const k = exKey();
  if (SH.k !== k) {
    SH.k = k;
    let q = {};
    try {
      q = (JSON.parse(ld('gr-whl') || '{}') || {})[k] || {};
    } catch (e) {}
    SH.m = {
      e: typeof q.e === 'string' ? q.e : 'ring',
      b: typeof q.b === 'string' ? q.b : 'classic',
      o: Array.isArray(q.o) ? q.o.filter(x => typeof x === 'string' && SHOPP[x]) : []
    };
    SH.srv = null;
    if (SH_READY) shLook(); /* another rider: put their wheels and body on the bike */
  }
  return SH.m;
}
function shSave() {
  let o = {};
  try {
    o = JSON.parse(ld('gr-whl') || '{}') || {};
  } catch (e) {}
  o[SH.k] = SH.m;
  sv('gr-whl', JSON.stringify(o));
}
function shOwn(id) {
  return !SHOPP[id] || shCur().o.includes(id);
}
/* exclusive rewards (2.20): earned by doing something, not by level. [key, name, how to earn it] */
const EXR = [
  ['founder', 'Founder', 'Play during the beta, before the end of December 21, 2026'],
  ['champ', 'Champion', 'Win a tournament'],
  ['discord', 'Linked', 'Link your rider to Discord (Progress, Discord level role)'],
  ['streak15', 'Unstoppable', 'Get a 15-derez streak'],
  ['duelist', 'Duelist', 'Beat Claude in a duel'],
  ['slayer', 'Claude Slayer', 'Beat Claude on Hard (it learns your moves)'],
  ['cl5', 'Sparring Partner', 'Beat Claude 5 times on Normal or Hard'],
  ['cl10', 'Debugger', 'Beat Claude 10 times on Normal or Hard'],
  ['cl25', 'Red Teamer', 'Beat Claude 25 times on Normal or Hard'],
  ['cl50', 'Grandmaster', 'Beat Claude 50 times on Normal or Hard'],
  ['cl100', 'Singularity', 'Beat Claude 100 times on Normal or Hard'],
  ['sw1', 'Season Champion', 'Finish 1st on a monthly season leaderboard'],
  ['sw3', 'Season Podium', 'Finish in the top 3 of a monthly season leaderboard']
];
/* 2.39.1: monthly seasons were taken off (the Kills board already counts every derez since the start). The two season rewards stay in
   EXR so the rewards after them keep their bit numbers (the hub stores them by position), but they are hidden unless a rider has one. */
const EX_RETIRED = new Set(['sw1', 'sw3']);
/* the Claude ladder (2.27): wins against Claude on Normal or Hard, counted per rider name on this device */
const CLD = [
    [5, 'cl5'],
    [10, 'cl10'],
    [25, 'cl25'],
    [50, 'cl50'],
    [100, 'cl100']
  ],
  CLN = {};
CLD.forEach(([n, k]) => {
  CLN[k] = n;
});
/* name tag tiers: [level, name, color] and titles: [level, title] */
const TIER = [
  [10, 'Copper', '#e0925a'],
  [25, 'Silver', '#cfd8dc'],
  [40, 'Gold', '#ffd23f'],
  [60, 'Platinum', '#7ff0ff'],
  [80, 'Diamond', '#c49bff'],
  [100, 'God', '#ff6bd6']
];
const RANK = [
  [1, 'Rookie'],
  [5, 'Sprite'],
  [10, 'Courier'],
  [15, 'Drifter'],
  [20, 'Racer'],
  [30, 'Arc'],
  [40, 'Phantom'],
  [50, 'Vector'],
  [60, 'Warden'],
  [70, 'Overlord'],
  [80, 'Sentinel'],
  [90, 'Architect'],
  [100, 'Grid God']
];
/* 2.25: colors from the old palette (saved picks, older clients, leaderboard rows) become the new color in the same slot */
var COLMIG = new Map([
  [0x57ff7a, 0x39ff7a],
  [0xff4d4d, 0xff3b4e],
  [0x5b7bff, 0x1478ff],
  [0x00ffc8, 0x5effd2],
  [0xff9ad5, 0xff8fe0],
  [0xd6ff3a, 0xc8ff1e],
  [0xff8a65, 0xff6a1a],
  [0xffffff, 0xf6fbff],
  [0xe040fb, 0xff2bd6],
  [0x40c4ff, 0x9b4dff],
  [0xffab40, 0xff9500],
  [0x7c4dff, 0x6a3bff],
  [0xb3e5fc, 0x00a8a0],
  [0xff1744, 0xe0103a],
  [0xaeea00, 0xeaff70],
  [0xcfd8dc, 0xb8c7e0],
  [0xff4081, 0xff3d8f],
  [0xffc107, 0xffe25c],
  [0x26c6da, 0xa8ecff],
  [0xffd180, 0xffb08a],
  [0x76ff03, 0x8dff00],
  [0x536dfe, 0xc9a6ff],
  [0xff6e40, 0xff6f7d],
  [0x1de9b6, 0x00d68f],
  [0xd500f9, 0xb000e8],
  [0xf48fb1, 0xffc2dc]
]);
function colMig(c) {
  c = +c;
  return COLMIG.has(c) ? COLMIG.get(c) : c;
}
const PAL = BASEPAL.concat(XCOL.map(x => x[1]));
const XPV = { human: 60, bot: 25, rev: 40, s: 5, sMax: 30, round: 150, duel: 80, duelRd: 10, sec: 1 / 3, lifeCap: 300 },
  SEEDMAX = 30000,
  SEEDK = 25;
let PROG = { xp: 0, lv: 1, sty: 0, gfx: 0, bfx: 0, hide: 0, seedAmt: 0 },
  PROGL = { d: 0 },
  progAcc = 0,
  lvT = 0,
  xpFT = 0;
let PTAB = 'prog';
const FR = {
  on: LIVE && !!window.GR_FR,
  snap: null,
  code: '',
  busy: false,
  err: '',
  t: 0,
  poll: 0,
  seen: null,
  sent: new Set(),
  sentId: new Set(),
  view: 'list',
  th: null,
  thPoll: 0,
  thBusy: false,
  noted: 0,
  annMax: null,
  dmnT: 0,
  last: 0,
  menu: '',
  addOpen: 0
};
const _tc = new T.Color(),
  _hs = { h: 0, s: 0, l: 0 },
  _a = [0, 0, 0],
  _z = [0, 0, 0];
let fxT = 0,
  fxLast = 0;
const AURA_COL = [0xe0925a, 0xcfd8dc, 0xffd23f, 0x7ff0ff, 0xc49bff, 0xffd23f];
const TIERFX = [
  'glow ring',
  'pulse ring and shockwave burst',
  'orbiting sparks',
  'more sparks and a bigger burst',
  'spinning halo and crystal burst',
  'golden halo, light beam and a divine burst'
];
const SHG = new T.RingGeometry(0.9, 1, 40),
  SPG = new T.SphereGeometry(1, 14, 10);
let myCol = BASEPAL[Math.floor(Math.random() * BASEPAL.length)],
  myName = '';
const remotes = new Map();
function clean(s) {
  if (typeof s !== 'string') return '';
  const t = s
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 16);
  return LIVE && window.GR_BAD && window.GR_BAD(t) ? '' : t;
}
const rnd = (v, n) => Math.round(v * n) / n;
function clearTrail(c) {
  clearPts(c);
  c.geo.setDrawRange(0, 0);
}
function trailTo(c) {
  const l = c.pts[c.pts.length - 1];
  if (!l) {
    addPt(c);
    return;
  }
  let lx = l.x,
    lz = l.z;
  for (let g = 0; g < 170; g++) {
    const dx = c.p.x - lx,
      dz = c.p.z - lz,
      d = Math.hypot(dx, dz);
    if (d <= 1) break;
    lx += dx / d;
    lz += dz / d;
    addPt(c, lx, lz);
  }
}
