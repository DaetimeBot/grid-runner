/* ===== levels, XP and rewards (cosmetic only): the tables and state the rest of the game reads ===== */
const VER = '2.86.0',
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
/* the free colors every rider has from the start (2.78: eight, in the order the Garage shows them). Neon Cyan, Volt Green and Laser Red were
   the three starter colors (renamed in 2.74.1); Electric Blue, Synthwave, Tangerine, Toxic Lime and Ghost White were level rewards (levels 2
   to 9) until 2.78, all below the level 11 a rider reaches by linking Discord, so none had to be bought. Neon Cyan stays first: it is the color a rider falls back to. Every other color is earned, bought or exclusive. */
const BASEPAL = [0x19e6ff, 0x1478ff, 0xff2bd6, 0xff3b4e, 0xff6a1a, 0xc8ff1e, 0x39ff7a, 0xf6fbff],
  BASEN = ['Neon Cyan', 'Electric Blue', 'Synthwave', 'Laser Red', 'Tangerine', 'Toxic Lime', 'Volt Green', 'Ghost White'];
/* rider colors unlocked by level: [level, color, name]. 2.25: a new neon palette, every color easy to tell apart on the grid */
const XCOL = [
  [3, 0x5effd2, 'Seafoam', '~lc_seafoam'],
  [4, 0xff8fe0, 'Bubblegum', '~lc_bubblegum'],
  [12, 0x9b4dff, 'Plasma Violet', '~lc_plasmaviolet'],
  [16, 0xff9500, 'Solar Flare', '~lc_solarflare'],
  [20, 0x6a3bff, 'Ultraviolet', '~lc_ultraviolet'],
  [26, 0x00a8a0, 'Deep Lagoon', '~lc_deeplagoon'],
  [32, 0xe0103a, 'Blood Moon', '~lc_bloodmoon'],
  [40, 0xeaff70, 'Acid Rain', '~lc_acidrain'],
  [50, 0xb8c7e0, 'Moonstone', '~lc_moonstone'],
  [65, 0xff3d8f, 'Hot Rose', '~lc_hotrose'],
  [80, 0xffe25c, 'Molten Gold', '~lc_moltengold'],
  [7, 0xa8ecff, 'Glacier', '~lc_glacier'],
  [22, 0xffb08a, 'Peach Fizz', '~lc_peachfizz'],
  [30, 0x8dff00, 'Radioactive', '~lc_radioactive'],
  [36, 0xc9a6ff, 'Lavender Haze', '~lc_lavenderhaze'],
  [44, 0xff6f7d, 'Neon Coral', '~lc_neoncoral'],
  [55, 0x00d68f, 'Emerald', '~lc_emerald'],
  [72, 0xb000e8, 'Royal Amethyst', '~lc_royalamethyst'],
  [90, 0xffc2dc, 'Sakura', '~lc_sakura'],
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
  [999, 0x4d7cff, 'Storm', '$c_storm'],
  /* 2.55: more paints from the shop; Chrome to Cosmic change color as you ride */
  [999, 0xa0ffb4, 'Mint', '$c_mint'],
  [999, 0x8c9eff, 'Periwinkle', '$c_peri'],
  [999, 0xc8d6e5, 'Chrome', '$c_chrome'],
  [999, 0xffbe3b, 'Gold Rush', '$c_gold'],
  [999, 0xff2e63, 'Siren', '$c_siren'],
  [999, 0x7a3cff, 'Cosmic', '$c_cosmic']
]; /* 2.20: more colors, and exclusives ([999, color, name, how it is earned]) */
/* trail styles: [name, level]. Solid is the standard wall. */
const STY = [
  ['Solid', 1],
  ['Gradient', 15, '~lt_gradient'],
  ['Pulse', 35, '~lt_pulse'],
  ['Rainbow', 60, '~lt_rainbow'],
  ['God', 100, '~lt_god'],
  ['Scanline', 45, '~lt_scanline'],
  ['Circuit', 85, '~lt_circuit'],
  ['Holo', 999, 'founder'],
  ['Synapse', 999, 'cl10'],
  ['Duotone', 999, '$t_duotone'] /* 2.54: trails from the Garage shop */,
  ['Magma', 999, '$t_magma'],
  ['Nebula', 999, '$t_nebula'],
  ['Sunset', 999, '$t_sunset'] /* 2.55: more trails from the shop */,
  ['Candy', 999, '$t_candy'],
  ['Arctic', 999, '$t_arctic'],
  ['Ocean', 999, '$t_ocean'],
  ['Venom', 999, '$t_venom'],
  ['Borealis', 999, '$t_borealis']
]; /* 2.20: Scanline, Circuit, and the Founder-only Holo */
/* trail styles that do not move: their colors are set once, as the wall is laid (the others are redrawn as you ride) */
const STY_STILL = new Set([0, 1, 9, 12, 13]);
/* glows around the bike and derez bursts, unlocked by level (2.7): [name, level, what it looks like] */
const GLOW = [
  ['Standard', 1, 'No extra glow'],
  ['Underglow', 6, 'A pool of light in your color under the rider', '~lg_underglow'],
  ['Flame', 14, 'Fire licks off the back of the rider', '~lg_flame'],
  ['Electric', 24, 'Crackling bolts jump around the rider', '~lg_electric'],
  ['Frost', 34, 'Ice crystals drift off the rider', '~lg_frost'],
  ['Stardust', 46, 'Twinkling gold and pink stars trail behind', '~lg_stardust'],
  ['Plasma', 60, 'Glowing orbs spin around the rider and smear into ribbons', '~lg_plasma'],
  ['Aurora', 76, 'Color-shifting light swirls up from the ground', '~lg_aurora'],
  ['Vortex', 88, 'A funnel of light spins up around the rider', '~lg_vortex'],
  ['Crown', 999, 'A crown of golden light spins above your head', 'champ'],
  ['Neural', 999, "Claude's own glow: orange synapses fire between nodes that circle you", 'slayer'],
  ['Token Stream', 999, 'A stream of orange and white tokens pours up off the rider', 'cl50'],
  ['Sonar', 999, 'Rings of light ripple out along the ground around you', '$g_sonar'] /* 2.54: glows from the Garage shop */,
  ['Prism Wake', 999, 'A ribbon of rainbow sparks streams out behind you', '$g_wake'],
  ['Galaxy', 999, 'A spiral galaxy of stars turns slowly beneath you', '$g_galaxy'],
  ['Fireflies', 999, 'Little lights drift and blink around you', '$g_fireflies'] /* 2.55: more glows from the shop */,
  ['Bubbles', 999, 'Bubbles rise and wobble up around you', '$g_bubbles'],
  ['Snowfall', 999, 'Snow drifts down around you wherever you ride', '$g_snow'],
  ['Code Rain', 999, 'Green code pours down around you', '$g_code'],
  ['Thundercloud', 999, 'A storm cloud follows you, with rain and lightning', '$g_thunder'],
  ['Orbit', 999, 'Three orbs of light circle you, leaving trails', '$g_orbit']
];
/* Mystery box item IDs are shared with the network, telemetry and saved pickup history. */
const SHIELD_S = 8,
  PULR = 65,
  PULK = 25,
  PULS = 1.5,
  PULD = 0.25,
  LZL = 130,
  LZW = 2.6,
  SZR = 22,
  PZT = 3,
  AIR_BRAKE_S = 1,
  BLINK_D = 32,
  CHANCE_S = 12,
  BREAK_S = 2.2,
  BREAK_R = 9,
  BREAK_D = 42,
  CHARGE_S = 4;
/* Short descriptions are shared by the Item guide and optional pickup cards. */
const ITM = [
  null,
  ['Turbo', 0xffb347, 'Full bar and 2.5 s of boost. Use again to cancel'],
  ['Shield', 0x7ff0ff, 'One trail or item hit for ' + SHIELD_S + ' s. Avoid towers and edges'],
  ['Phase', 0xb18cff, '3 seconds through light walls. Avoid towers and edges'],
  ['Mine', 0xff4d6d, 'Drops just ahead. Derezzes other players, never you'],
  ['Pulse', 0x5cf2ff, 'Derezzes riders right beside you, slows those near'],
  ['Laser', 0xff3df2, 'Hits the first rider ahead. Towers block the beam'],
  ['Trail Wipe', 0x9dff7a, 'Erases your trail and lets you cross trails for 1 s'],
  ['Air Brake', 0x79c7ff, 'Half speed for ' + AIR_BRAKE_S + ' s to line up a turn'],
  ['Blink', 0xc694ff, 'Jump ' + BLINK_D + ' units ahead through light walls if safe'],
  ['Second Chance', 0xffbd7a, 'One rescue from a fatal hit within ' + CHANCE_S + ' s'],
  ['Trail Breaker', 0xadff47, 'Opens a gap in a nearby trail for ' + BREAK_S + ' s'],
  ['Overcharge', 0xffdf56, 'Free boost on demand for ' + CHARGE_S + ' s']
];
const DBR = [
  ['Standard', 1, 'The usual burst, bigger with your tier'],
  ['Confetti', 11, 'A pop of party colors', '~ld_confetti'],
  ['Shatter', 28, 'A spray of big shards', '~ld_shatter'],
  ['Glitch', 44, 'Flickering pixels in cyan and magenta', '~ld_glitch'],
  ['Supernova', 68, 'A white flash, rings and a column of light', '~ld_supernova'],
  ['Prism', 56, 'Rays of every color fan out, then fall', '~ld_prism'],
  ['Black Hole', 92, 'Everything is sucked into a dark core, then a blinding flash', '~ld_blackhole'],
  ['Inferno', 999, 'A pillar of fire and a ring of flames', 'streak15'],
  ['Segfault', 999, 'The rider freezes into glitching blocks, then crashes apart', 'cl25'],
  ['Singularity', 999, 'Everything collapses into one orange point, then it detonates', 'cl100'],
  ['Fireworks', 999, 'Rockets shoot up and burst into stars of every color', '$d_fireworks'] /* 2.54: bursts from the Garage shop */,
  ['Upload', 999, 'You are beamed up into the sky in a column of pixels', '$d_upload'],
  ['Warp', 999, 'Streaks of light shoot out in every direction, then a ring of light', '$d_warp'],
  ['Blossom', 999, 'You burst into a cloud of drifting pink petals', '$d_blossom'] /* 2.55: more bursts from the shop */,
  ['Voxels', 999, 'You break into glowing cubes that tumble and bounce', '$d_voxels'],
  ['Tornado', 999, 'A whirlwind of light spins up into the sky', '$d_tornado'],
  ['Disco', 999, 'A disco ball flashes and spins beams of every color', '$d_disco'],
  ['Lightning', 999, 'Bolts of lightning strike from the sky', '$d_lightning'],
  ['Meteor', 999, 'A meteor streaks down from the sky and hits you', '$d_meteor']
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
  d_warp: 20000,
  /* 2.55 */
  c_mint: 1000,
  c_peri: 1000,
  c_chrome: 2500,
  c_gold: 2500,
  c_siren: 5000,
  c_cosmic: 5000,
  t_sunset: 2500,
  t_candy: 2500,
  t_arctic: 7500,
  t_ocean: 7500,
  t_venom: 20000,
  t_borealis: 20000,
  g_fireflies: 2500,
  g_bubbles: 2500,
  g_snow: 7500,
  g_code: 7500,
  g_thunder: 20000,
  g_orbit: 20000,
  d_blossom: 2500,
  d_voxels: 2500,
  d_tornado: 7500,
  d_disco: 7500,
  d_lightning: 20000,
  d_meteor: 20000,
  /* 2.55: level rewards, also sold for coins (still free at their level); priced by level: paint 1,000 / 2,500 / 5,000, the rest
     2,500 / 7,500 / 20,000 (levels up to 33, up to 66, above) */
  lc_seafoam: 1000,
  lc_bubblegum: 1000,
  lc_plasmaviolet: 1000,
  lc_solarflare: 1000,
  lc_ultraviolet: 1000,
  lc_deeplagoon: 1000,
  lc_bloodmoon: 1000,
  lc_acidrain: 2500,
  lc_moonstone: 2500,
  lc_hotrose: 2500,
  lc_moltengold: 5000,
  lc_glacier: 1000,
  lc_peachfizz: 1000,
  lc_radioactive: 1000,
  lc_lavenderhaze: 2500,
  lc_neoncoral: 2500,
  lc_emerald: 2500,
  lc_royalamethyst: 5000,
  lc_sakura: 5000,
  lt_gradient: 2500,
  lt_pulse: 7500,
  lt_rainbow: 7500,
  lt_god: 20000,
  lt_scanline: 7500,
  lt_circuit: 20000,
  lg_underglow: 2500,
  lg_flame: 2500,
  lg_electric: 2500,
  lg_frost: 7500,
  lg_stardust: 7500,
  lg_plasma: 7500,
  lg_aurora: 20000,
  lg_vortex: 20000,
  ld_confetti: 2500,
  ld_shatter: 2500,
  ld_glitch: 7500,
  ld_supernova: 20000,
  ld_prism: 7500,
  ld_blackhole: 20000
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
    SH.at = 0; /* 2.78: a new rider's wallet can be asked for at once */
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
/* a level reward this rider bought before reaching its level (2.55) */
function shEarly(ex) {
  return !!ex && ex[0] === '~' && shCur().o.includes(ex.slice(1));
}
function shOwn(id) {
  return !SHOPP[id] || shCur().o.includes(id);
}
/* exclusive rewards (2.20): earned by doing something, not by level. [key, name, how to earn it] */
const EXR = [
  ['founder', 'Founder', 'Play during the beta, before the end of December 21, 2026'],
  ['champ', 'Champion', 'Win a tournament'],
  ['discord', 'Linked', 'Link your rider to Discord in Friends'],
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
let PROG = { xp: 0, lv: 1, sty: 0, gfx: 0, bfx: 0, em: 0, cc: 0, hide: 0, seedAmt: 0 },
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
/* a new rider's color: one of the free colors, picked at random so riders in an arena are easy to tell apart (2.78: also for every new rider
   record, so a guest made on a device never starts in the last rider's color) */
const freeCol = () => BASEPAL[Math.floor(Math.random() * BASEPAL.length)];
let myCol = freeCol(),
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
