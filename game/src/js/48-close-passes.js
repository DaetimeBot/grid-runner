/* Close passes award only energy and ordinary XP. Cooldowns use the ride clock
   and survive crashes, round resets and menu trips. No score or kill events. */
const passes = { next: 0, recent: [], sites: new Map(), last: null, gap: null, escape: null, scan: 0 };
function passReward(label, site, amount) {
  if (now < passes.next || now < (passes.sites.get(site) || 0)) return;
  passes.recent = passes.recent.filter(t => now - t < 60);
  if (passes.recent.length >= 4) return;
  passes.recent.push(now);
  passes.sites.set(site, now + 60);
  passes.next = now + 9;
  P.e = Math.min(1, P.e + amount * 0.025);
  xpAdd(amount, SET.tips ? label : '');
}
/* Check for two different live opponents' trails approaching from distinct
   directions. Query the same spatial cells as hit(), ignoring cut segments. */
function passTrails(x, z) {
  if (now < passes.scan) return;
  passes.scan = now + 0.05;
  let first = null,
    nearby = false,
    trapped = false;
  for (const c of C) {
    if (c === P || !c.alive || c.off || !c.cells.size) continue;
    let closest = 14 * 14,
      dx = 0,
      dz = 0;
    for (let ix = Math.floor((x - 14) / GS); ix <= Math.floor((x + 14) / GS); ix++) {
      for (let iz = Math.floor((z - 14) / GS); iz <= Math.floor((z + 14) / GS); iz++) {
        const cell = c.cells.get(gk(ix, iz));
        if (!cell) continue;
        for (const q of cell) {
          if (now < q.cutUntil) continue;
          const u = q.x - x,
            v = q.z - z,
            d = u * u + v * v;
          if (d < closest) {
            closest = d;
            dx = u;
            dz = v;
          }
        }
      }
    }
    if (closest < 196) nearby = true;
    if (closest <= 100 && closest > 1.3) {
      if (!first) first = { dx, dz };
      else if (first.dx * dx + first.dz * dz <= 0) {
        trapped = true;
        break;
      }
    }
  }
  const e = passes.escape;
  if (e && now - e.t > 1.4) passes.escape = null;
  if (trapped && !passes.escape) passes.escape = { x, z, t: now };
  else if (e && !nearby && passes.escape && (x - e.x) ** 2 + (z - e.z) ** 2 > 18 ** 2) {
    passes.escape = null;
    passReward('Escape Artist', 'trails', 4);
  }
}
function closePassTick() {
  const s = passes;
  if (!P.alive || duel || tnOn() || document.hidden || now < invT || now < P.wipeT || now < s.next || P.v < 45) {
    s.last = s.gap = s.escape = null;
    return;
  }
  const { x, z } = P.p,
    dx = Math.round(Math.sin(P.a)),
    dz = Math.round(Math.cos(P.a)),
    prev = s.last;
  s.last = { x, z, dx, dz };
  if (!prev || Math.hypot(x - prev.x, z - prev.z) > 22) {
    s.gap = s.escape = null;
    return;
  }
  passTrails(x, z);
  if (now < s.next) return;
  const along = x * dx + z * dz,
    cross = x * dz - z * dx,
    old = prev.x * dx + prev.z * dz;
  /* A pass must cross the far face on one continuous heading. Approaching
     a tower, turning away early or spawning inside a corridor earns nothing. */
  if (s.gap) {
    const g = s.gap;
    if (dx !== g.dx || dz !== g.dz || Math.abs(cross - g.cross) > 0.15 || now - g.t > 1) s.gap = null;
    else if (along >= g.exit) {
      s.gap = null;
      passReward(g.needle ? 'Thread the Needle' : 'Close Call', g.site, g.needle ? 3 : 2);
      return;
    } else return;
  }
  const towers = arenaTowers();
  for (const a of towers) {
    const center = a.x * dx + a.z * dz,
      r = a.s / 2 + 0.7,
      d = along - center;
    if (d < -r || d >= r) continue;
    const lateral = a.x * dz - a.z * dx,
      off = Math.abs(cross - lateral) - r;
    if (off <= 0 || off > 24) continue;
    const turned = dx !== prev.dx || dz !== prev.dz;
    if (old > center - r && !(turned && off <= 4 && d < r * 0.35)) continue;
    const twin =
      a.s === 22 &&
      towers.find(
        b =>
          b !== a &&
          b.s === 22 &&
          b.x * dx + b.z * dz === center &&
          Math.abs(lateral - (b.x * dz - b.z * dx)) === 70 &&
          (cross - lateral) * (cross - (b.x * dz - b.z * dx)) < 0
      );
    if (!twin && off > 4) continue;
    if (twin && old > center - r) continue;
    const id = t => t.x + ',' + t.z;
    s.gap = {
      dx,
      dz,
      cross,
      exit: center + r,
      t: now,
      needle: !!twin,
      site: arenaLayoutId + ':' + (twin ? [id(a), id(twin)].sort().join('/') : id(a))
    };
    break;
  }
}
