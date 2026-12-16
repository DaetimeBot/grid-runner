/* corners that arrived with a rider's position: queue the ones not seen yet (oldest first) so the drawn path follows the real one */
function netCorners(c, tc, arr, off, ks) {
  tc = ((Math.round(tc) % 1000) + 1000) % 1000;
  if (c.tcs === undefined) {
    c.tcs = tc;
    return;
  }
  const dl = (tc - c.tcs + 1000) % 1000;
  if (!dl) return;
  c.tcs = tc;
  if (dl > ks || dl > 500) {
    c.wp.length = 0;
    return;
  }
  for (let i = ks - dl; i < ks; i++) {
    const x = +arr[off + 2 * i],
      z = +arr[off + 2 * i + 1];
    if (Number.isFinite(x) && Number.isFinite(z)) c.wp.push(x, z);
  }
  if (c.wp.length > 16) c.wp.length = 0;
}
function cornerPt(c, x, z) {
  trailTo(c);
  const l = c.pts[c.pts.length - 1];
  if (!l || (l.x - x) ** 2 + (l.z - z) ** 2 > 0.0025) addPt(c, x, z);
}
/* how quickly another rider's bike catches up with where the network says it is (per second). 14 left it about 0.07 s behind, 30 about 0.033 s */
const RGK = 30;
function netStep(c, dt) {
  const n = c.net;
  if (!n) return;
  if (!n.al) {
    if (c.alive) {
      c.alive = false;
      c.dT = now;
      burst(c.p, c.col, c.fxk, bfxOf(c));
      sndKill(c, null);
      c.g.visible = false;
      clearTrail(c);
    }
    c.wp.length = 0;
    return;
  }
  const age = Math.min(n.cr ? 0.12 : 0.25, now - n.t),
    tx = n.x + Math.sin(n.a) * n.v * age,
    tz = n.z + Math.cos(n.a) * n.v * age;
  if (!c.alive || Math.hypot(tx - c.p.x, tz - c.p.z) > 130) {
    c.alive = true;
    c.g.visible = true;
    clearTrail(c);
    c.p.set(tx, 0, tz);
    c.a = n.a;
    c.wp.length = 0;
    c.hx = Math.sin(n.a);
    c.hz = Math.cos(n.a);
  } else {
    const k = 1 - Math.exp(-dt * RGK);
    let guard = 0;
    /* first walk the real corners in order: never cut across them, and take back any wall drawn past a corner we only just heard about */
    while (c.wp.length && guard++ < 6) {
      const cx = c.wp[0],
        cz = c.wp[1],
        dx = cx - c.p.x,
        dz = cz - c.p.z,
        d = Math.hypot(dx, dz);
      if ((c.hx || c.hz) && dx * c.hx + dz * c.hz < -0.6) {
        while (c.pts.length) {
          const l = c.pts[c.pts.length - 1];
          if ((l.x - cx) * c.hx + (l.z - cz) * c.hz > 0.8) popPt(c);
          else break;
        }
        c.p.x = cx;
        c.p.z = cz;
        cornerPt(c, cx, cz);
        c.wp.splice(0, 2);
        continue;
      }
      const mv = Math.min(d, Math.max(d * k, n.v * dt * 1.3));
      if (d > 1e-3) {
        c.hx = dx / d;
        c.hz = dz / d;
      }
      if (mv >= d - 0.4) {
        c.p.x = cx;
        c.p.z = cz;
        cornerPt(c, cx, cz);
        c.wp.splice(0, 2);
        continue;
      }
      c.p.x += c.hx * mv;
      c.p.z += c.hz * mv;
      break;
    }
    if (!c.wp.length) {
      const dx = tx - c.p.x,
        dz = tz - c.p.z;
      c.p.x += dx * k;
      c.p.z += dz * k;
      const m = Math.hypot(dx, dz);
      if (m > 0.05) {
        c.hx = dx / m;
        c.hz = dz / m;
      }
    }
    const ta = c.wp.length ? Math.atan2(c.hx, c.hz) : n.a;
    c.a += Math.atan2(Math.sin(ta - c.a), Math.cos(ta - c.a)) * k;
  }
  c.v = n.v;
  c.g.position.copy(c.p);
  c.g.rotation.y = c.a;
  trailTo(c);
}
function dropRemote(id) {
  const c = remotes.get(id);
  if (!c) return;
  if (c.tag) {
    c.g.remove(c.tag);
    c.tag.userData.tx.dispose();
    c.tag.material.dispose();
    c.tag = null;
  }
  if (c.bub) {
    c.g.remove(c.bub);
    c.bub.userData.tx.dispose();
    c.bub.material.dispose();
    c.bub = null;
  }
  if (c.fd) {
    c.g.remove(c.fd);
    c.fd.userData.tx.dispose();
    c.fd.material.dispose();
    c.fd = null;
  }
  arcFree(c);
  glFree(c);
  mineFree(c);
  zoneFree(c);
  if (c.phb) {
    c.g.remove(c.phb);
    disp(c.phb);
    c.phb = null;
  }
  S.remove(c.g);
  S.remove(c.tm);
  disp(c.g);
  c.geo.dispose();
  c.tm.material.dispose();
  C.splice(C.indexOf(c), 1);
  remotes.delete(id);
}
/* name tags: a floating name over every other rider. Real riders also get an arrow in their color, bots get a dim "AI" tag */
const TGW = 256,
  TGH = 96;
/* 2.71: a rider's dot, the same as on the minimap (its color, a dark edge so it shows on any background): under every name tag, and
   on its own over riders far away (farDot) */
function tagDot(g, x, y, r, col) {
  g.beginPath();
  g.arc(x, y, r, 0, 6.283);
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(2,6,13,.95)';
  g.stroke();
  g.fillStyle = col;
  g.fill();
}
/* the rider's color made lighter, so a name in a dark color still reads */
function tagLt(n) {
  const f = v => Math.round(v + (255 - v) * 0.35);
  return 'rgb(' + f((n >> 16) & 255) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}
function tagPaint(sp, c, txt, human) {
  const u = sp.userData,
    g = u.cv.getContext('2d');
  g.clearRect(0, 0, TGW, TGH);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const col = '#' + c.col.toString(16).padStart(6, '0');
  if (human) {
    const lv = Math.max(1, Math.min(MAXLV, c.lv | 0 || 1)),
      ti = tierOf(lv),
      ls = String(lv);
    g.font = '700 34px "Segoe UI",Arial,sans-serif';
    const champ = champIs(txt) /* 2.42: the reigning champion wears a gold crown */,
      own = !!c.ow /* 2.73: the owner wears a gold star in its place */,
      lw = g.measureText(ls).width,
      cw = (ti && ti[0] === 100) || champ || own ? 34 : 0,
      tot = cw + lw + 11 + g.measureText(txt).width,
      sc = Math.min(1, (TGW - 14) / tot);
    let lf = ti ? ti[2] : '#9fe9f5';
    if (ti && ti[0] === 100) {
      lf = g.createLinearGradient(0, -16, cw + lw, 16);
      lf.addColorStop(0, '#ff6bd6');
      lf.addColorStop(0.5, '#ffd23f');
      lf.addColorStop(1, '#7ff0ff');
    }
    g.save();
    g.translate(TGW / 2 - (tot * sc) / 2, 29);
    g.scale(sc, 1);
    g.textAlign = 'left';
    g.lineWidth = 7;
    g.strokeStyle = 'rgba(2,6,13,.95)';
    if (own) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 6 : 15,
          a = (i * Math.PI) / 5 - Math.PI / 2;
        g.lineTo(14 + Math.cos(a) * r, -1 + Math.sin(a) * r);
      }
      g.closePath();
      g.stroke();
      g.fillStyle = '#ffd23f';
      g.fill();
    } else if (cw) {
      g.beginPath();
      g.moveTo(0, 10);
      g.lineTo(0, -12);
      g.lineTo(8, -3);
      g.lineTo(14, -16);
      g.lineTo(20, -3);
      g.lineTo(28, -12);
      g.lineTo(28, 10);
      g.closePath();
      g.stroke();
      g.fillStyle = champ ? '#ffd23f' : lf;
      g.fill();
    }
    g.strokeText(ls, cw, 0);
    g.fillStyle = lf;
    g.fillText(ls, cw, 0);
    g.strokeText(txt, cw + lw + 11, 0);
    g.fillStyle = tagLt(c.col); /* 2.71: the name in the rider's color (it was white) */
    g.fillText(txt, cw + lw + 11, 0);
    g.restore();
  } else {
    const t = txt + ' (AI)';
    g.font = '600 27px "Segoe UI",Arial,sans-serif';
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(2,6,13,.9)';
    g.strokeText(t, TGW / 2, 29, TGW - 14);
    g.fillStyle = tagLt(c.col); /* 2.71: in the bot's color (it was grey) */
    g.fillText(t, TGW / 2, 29, TGW - 14);
  }
  tagDot(g, TGW / 2, 74, 13, col); /* 2.71: a dot like the minimap's (a person's tag had an arrow, a bot's nothing) */
  if (human && c.ow) {
    /* 2.73: "OWNER" on both sides of the dot, in gold */
    g.font = '800 17px "Segoe UI",Arial,sans-serif';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(2,6,13,.95)';
    g.fillStyle = '#ffd23f';
    g.textAlign = 'right';
    g.strokeText('OWNER', TGW / 2 - 22, 75);
    g.fillText('OWNER', TGW / 2 - 22, 75);
    g.textAlign = 'left';
    g.strokeText('OWNER', TGW / 2 + 22, 75);
    g.fillText('OWNER', TGW / 2 + 22, 75);
  }
  u.tx.needsUpdate = true;
}
/* 2.71: the dot over a rider far away; lead: the streak leader, with a gold ring as on the minimap. FDPX: its size on the screen in
   px; 2.71.1: 22 on phones, where it no longer shrinks with the name tags (it was 12.6 on a phone held upright) */
const FDPX = IS_MOBILE ? 22 : 18;
function farDot(c, lead) {
  let sp = c.fd;
  if (!sp) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const tx = new T.CanvasTexture(cv);
    tx.generateMipmaps = false;
    tx.minFilter = T.LinearFilter;
    sp = c.fd = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false }));
    sp.renderOrder = 20;
    sp.layers.set(LKL);
    sp.userData = { cv, tx, key: '' };
    c.g.add(sp);
  }
  const key = c.col + (lead ? 'L' : '');
  if (sp.userData.key !== key) {
    sp.userData.key = key;
    const g = sp.userData.cv.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    if (lead) {
      g.beginPath();
      g.arc(32, 32, 26, 0, 6.283);
      g.lineWidth = 9;
      g.strokeStyle = 'rgba(2,6,13,.9)';
      g.stroke();
      g.lineWidth = 4.5;
      g.strokeStyle = '#ffd23f';
      g.stroke();
    }
    tagDot(g, 32, 32, 15, '#' + c.col.toString(16).padStart(6, '0'));
    sp.userData.tx.needsUpdate = true;
  }
  return sp;
}
/* 2.71.2: on phones name tags are drawn TGMB times bigger, never past a computer's size: upright they were at 0.7 of it (a bot's
   name about 9 px tall), now 0.875; sideways 0.71 to 0.81 depending on the phone, now 0.89 to 1. Tablets were full size already */
const TGMB = IS_MOBILE ? 1.25 : 1;
function tagsUpdate() {
  const on = run && !duel && SET.nt,
    lead = on ? streakLeader() : null,
    k = (2 * Math.tan((cam.fov * Math.PI) / 360)) / (rsH || innerHeight),
    sc = Math.min(1, TGMB * Math.max(0.7, Math.min(1, Math.min(rsW || innerWidth, (rsH || innerHeight) * 1.5) / 720)));
  for (const c of C) {
    if (c === P || c.isP) continue;
    const human = c.kind === 'remote';
    if (c.bub && (!on || !c.alive || c.off || now > c.bubT)) c.bub.visible = false;
    if (!on || !c.alive || c.off) {
      if (c.tag && c.tag.visible) c.tag.visible = false;
      if (c.fd && c.fd.visible) c.fd.visible = false;
      continue;
    }
    let sp = c.tag;
    if (!sp) {
      const cv = document.createElement('canvas');
      cv.width = TGW;
      cv.height = TGH;
      const tx = new T.CanvasTexture(cv);
      tx.generateMipmaps = false;
      tx.minFilter = T.LinearFilter;
      sp = c.tag = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false }));
      sp.center.set(0.5, 0);
      sp.position.y = 3;
      sp.renderOrder = 20;
      sp.layers.set(LKL); /* 2.68: name tags are not reflected in the floor */
      sp.userData = { cv, tx, key: '' };
      c.g.add(sp);
    }
    const txt = human ? c.nm || 'Rider' : c.name || 'AI',
      key = (human ? 'h' + (c.lv | 0) + (champIs(txt) ? 'C' : '') + (c.ow ? 'O' : '') + ':' : 'a') + c.col + txt;
    if (sp.userData.key !== key) {
      sp.userData.key = key;
      tagPaint(sp, c, txt, human);
    }
    const d = Math.max(8, Math.hypot(cam.position.x - c.p.x, cam.position.z - c.p.z));
    let op = 1,
      ph;
    if (human) {
      ph = 56 * Math.max(0.55, Math.min(1, 140 / d));
      op = d < 300 ? 1 : Math.max(0.45, 1 - (d - 300) / 260);
    } else {
      ph = 46 * Math.max(0.55, Math.min(1, 120 / d));
      op = d < 110 ? 1 : Math.max(0, 1 - (d - 110) / 90);
    }
    const h = ph * sc * d * k;
    /* 2.71: far away, where the name fades, a dot in the rider's color stays over it at one size on the screen (FDPX), so it is easy
       to spot and to match with its dot on the minimap. It sits where the tag's own dot is. 2.71.1: as it comes in, the tag and the dot
       rise together (lift) until the dot's bottom is clear of the bike, so the floor never hides its lower half (the bigger phone dot
       dipped under it, and on a computer so did dots past about 650 units) */
    const fo = Math.min(1, Math.max(0, human ? (d - 300) / 150 : (d - 110) / 90)),
      fh = FDPX * (IS_MOBILE ? 1 : sc) * d * k,
      lift = fo > 0.02 ? fo * Math.max(0, fh * 0.55 - (h * 22) / 96) : 0;
    sp.position.y = 3 + lift;
    if (fo > 0.02) {
      const fd = farDot(c, c === lead);
      fd.visible = true;
      fd.material.opacity = fo;
      fd.position.y = 3 + lift + (h * 22) / 96;
      fd.scale.set(fh, fh, 1);
    } else if (c.fd && c.fd.visible) c.fd.visible = false;
    if (op <= 0.02) {
      sp.visible = false;
      if (c.bub) c.bub.visible = false;
      continue;
    }
    sp.visible = true;
    sp.material.opacity = op;
    sp.scale.set((h * TGW) / TGH, h, 1);
    if (c.bub && now <= c.bubT) {
      const bh = h * 0.8;
      c.bub.visible = true;
      c.bub.material.opacity = op;
      c.bub.position.y = 3 + lift + h * 1.04;
      c.bub.scale.set((bh * BBW) / BBH, bh, 1);
    }
  }
}
function elect() {
  const L = [...remotes.values()].map(c => ({ id: c.peer, hp: c.hp | 0 }));
  if (run && !paused && myPeer) L.push({ id: myPeer, hp: IS_MOBILE ? 0 : 1 });
  L.sort((a, b) => b.hp - a.hp || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  isHost = !run || !myPeer || (L[0] && L[0].id === myPeer);
  hostId = L[0] ? L[0].id : null;
  return hostId;
}
function ingest(ch) {
  if (duel || (room && ch.peers !== room.peers())) return;
  const ps = (lastPs = ch.peers),
    me = ps.find(p => p.isMe && p.sameTab);
  if (me) myPeer = me.peer;
  ownWatch(ps); /* 2.73: the owner joined or left */
  const seen = new Set(),
    joins = [];
  for (const p of ps) {
    const d = p.presence && p.presence.me;
    if (p.isMe || p.kind !== 'viewer' || !Array.isArray(d) || d.length < 6) continue;
    seen.add(p.peer);
    let c = remotes.get(p.peer);
    const fresh = !c,
      pc = colMig(p.presence.col),
      want = PAL.includes(pc) ? pc : 0xf6fbff;
    if (c && c.col !== want) {
      dropRemote(p.peer);
      c = null;
    }
    if (!c) {
      c = mk(want, false, 'Rider');
      c.kind = 'remote';
      c.peer = p.peer;
      c.alive = false;
      c.g.visible = false;
      remotes.set(p.peer, c);
    }
    c.net = { x: +d[0] || 0, z: +d[1] || 0, a: +d[2] || 0, v: +d[3] || 0, al: d[4] ? 1 : 0, t: now, cr: 0 };
    {
      const mc = p.presence.mc;
      if (Array.isArray(mc) && mc.length >= 1 + KC * 2) {
        c.net.cr = 1;
        netCorners(c, +mc[0] || 0, mc, 1, KC);
      }
    }
    {
      const s0 = c.streak | 0;
      c.kills = +d[5] || 0;
      c.streak = +d[6] || 0;
      if (!fresh && c.alive && c.streak > s0) {
        rkp(c);
        streakCall(c, s0, c.streak);
      }
    }
    c.hp = +p.presence.hp ? 1 : 0;
    c.vc = +p.presence.vc ? 1 : 0;
    c.sd = +p.presence.sd ? 1 : 0;
    c.by = p.by || '';
    c.ow = p.presence.ow === 1 ? 1 : 0; /* 2.73: the owner (set by the arena only) */
    c.pf = pfOk(p.presence.pf);
    c.lv = Math.max(1, Math.min(MAXLV, +p.presence.lv | 0 || 1));
    c.pg = Math.max(0, Math.min(999, +p.presence.pg | 0));
    auraSet(c, tix(c.lv));
    c.fc = /^[A-HJ-NP-Z2-9]{6}$/.test(p.presence.fc || '') ? p.presence.fc : '';
    setSty(c, +p.presence.ts | 0);
    c.gfx = Math.max(0, Math.min(GLOW.length - 1, +p.presence.gf | 0));
    c.bfx = Math.max(0, Math.min(DBR.length - 1, +p.presence.bf | 0));
    whSet(c, +p.presence.wh | 0);
    bdSet(c, +p.presence.bd | 0);
    c.em = lookNum(p.presence.em, EMB.length); /* 2.60: their emblem and calling card */
    c.cc = lookNum(p.presence.cc, CARD.length);
    itemNet(c, p.presence);
    c.nm = clean(p.presence.nm) || names.get(p.by) || 'Rider';
    if (fresh) joins.push(p.peer);
    if (p.by && userCap && userCap.profiles && !names.has(p.by)) {
      const id = p.by;
      names.set(id, '');
      userCap
        .profiles([id])
        .then(m => {
          const q = m && m[id];
          names.set(id, (q && q.name) || 'Rider');
        })
        .catch(() => names.set(id, 'Rider'));
    }
  }
  for (const id of [...remotes.keys()]) if (!seen.has(id)) dropRemote(id);
  const host = elect();
  /* the host's AI mask is the rule for everyone: in a private match that is its creator, in the arena the rider who runs the bots */
  const ctl = lob.started && lob.r && room === lob.r ? lobHost() : host;
  if (ctl && ctl !== myPeer && !admNoBots()) {
    const cp = ps.find(p => p.peer === ctl),
      m = cp && cp.presence && cp.presence.an;
    if (Number.isInteger(m) && m >= 0 && m <= 15) {
      if (m !== aiM) {
        const o = aiM;
        applyAI(m);
        if (aiSeen) aiAnn(o, m, cp);
      }
      aiSeen = true;
    }
  }
  if (joins.length) annJoin(joins);
  if (!isHost) {
    const hp = ps.find(p => p.peer === host),
      a = hp && hp.presence && hp.presence.ai;
    const ac = hp && hp.presence && hp.presence.ac;
    if (Array.isArray(a))
      AIs.forEach((c, i) => {
        const o = i * 7;
        if (a.length >= o + 7) {
          c.net = { x: +a[o] || 0, z: +a[o + 1] || 0, a: +a[o + 2] || 0, v: +a[o + 3] || 0, al: a[o + 4] ? 1 : 0, t: now, cr: 0 };
          const q = i * (1 + 2 * KA);
          if (Array.isArray(ac) && ac.length >= q + 1 + 2 * KA) {
            c.net.cr = 1;
            netCorners(c, +ac[q] || 0, ac, q + 1, KA);
          }
          c.score = +a[o + 5] || 0;
          {
            const s0 = c.streak | 0;
            c.streak = +a[o + 6] || 0;
            if (c.alive && !c.off && c.streak > s0) streakCall(c, s0, c.streak);
          }
        }
      });
    if (hp && hp.presence) aiItemNet(hp.presence, host); /* 2.70: the bots' items */
  }
  setRd(seen);
  if (menuOpen && $('pzai') && pzAIKey() !== pzKey) pzAIFill();
  if (paused && pzMode === 'freeze' && remotes.size && !duel) goLive();
}
let rdKey = '',
  liveOthers = { n: 0, d: 0, m: 0 };
/* connection status (standalone build): a dot, plus words whenever the connection is not healthy */
const NET_TXT = {
  online: 'Online',
  connecting: 'Connecting...',
  reconnecting: 'Reconnecting...',
  offline: 'Offline, solo ride only',
  full: 'Arena is full, retrying...',
  busy: 'Too many connections from your network',
  removed: 'Removed by the owner, solo ride only' /* 2.74: kicked or banned (src/admin.js) */
};
function nbFill(e, full) {
  const st = (window.GR_NET && window.GR_NET.state) || 'connecting';
  e.className = 'nb nb-' + st;
  e.dataset.f = full ? '1' : '';
  e.textContent = '';
  e.append(mkEl('i', 'ndot'));
  if (full || st !== 'online') e.append(NET_TXT[st] || st);
  e.title = 'Connection: ' + (NET_TXT[st] || st);
}
function netBadge(full) {
  const e = mkEl('span', 'nb');
  nbFill(e, full);
  return e;
}
addEventListener('grnet', () => document.querySelectorAll('.nb').forEach(e => nbFill(e, e.dataset.f === '1')));
/* title-screen status line: riders in the arena right now, and your own career numbers */
function mstUpdate() {
  const el = $('mst'),
    nw = $('mnow'),
    parts = [];
  if (LIVE) {
    parts.push(netBadge(true));
    parts.push(pingEl(pingMs(), true));
  }
  nw.textContent = '';
  if (liveOthers.n) {
    const s = mkEl('span', '');
    s.append(mkEl('i', 'mdot'), liveOthers.n + (liveOthers.n === 1 ? ' rider' : ' riders') + ' in the arena now');
    for (const p of ['d', 'm']) {
      const n = liveOthers[p];
      if (!n) continue;
      const i = pfIcon(p);
      i.title = PFN[p] + ' riders';
      i.append(String(n));
      s.append(i);
    }
    nw.append(s);
  }
  $('mcar').textContent = gKills > 0 || gBest > 0 ? gKills + ' derezzes' + (gBest > 0 ? ' \u00b7 longest ride ' + fmtT(gBest) : '') : '';
  el.textContent = '';
  el.append(...parts);
  el.style.display = parts.length ? 'flex' : 'none';
}
function setRd(seen) {
  const el = $('rd');
  let d = PF === 'd' ? 1 : 0,
    m = PF === 'm' ? 1 : 0;
  for (const id of seen) {
    const c = remotes.get(id),
      p = c && c.pf;
    if (p === 'd') d++;
    else if (p === 'm') m++;
  }
  const pre =
      lob.started && lob.code
        ? TN && TN.st >= 1
          ? 'Tournament ' + lob.code + ', match ' + Math.max(1, TN.m) + '/' + tnBr(TN.r.length).length
          : 'Match ' + lob.code
        : '',
    k = pre + '|' + (seen.size ? seen.size + 1 + '|' + d + '|' + m : '');
  if (k === rdKey) return;
  rdKey = k;
  pzIcon();
  liveOthers = { n: seen.size, d: d - (PF === 'd' ? 1 : 0), m: m - (PF === 'm' ? 1 : 0) };
  mstUpdate();
  chatBtn();
  el.textContent = '';
  if (LIVE) el.append(netBadge(false), pingEl(pingMs(), true));
  if (pre) {
    const b = mkEl('b', '', pre);
    b.style.color = '#fff';
    b.style.letterSpacing = '.12em';
    el.append(b, seen.size ? '  ·  ' : ' · waiting for riders');
  }
  if (!seen.size) return;
  el.append(String(seen.size + 1), mkEl('span', 'rdl', ' riders'), ' online');
  for (const p of ['d', 'm']) {
    const n = p === 'd' ? d : m;
    if (!n) continue;
    const i = pfIcon(p);
    i.title = PFN[p] + ' riders';
    i.append(String(n));
    el.append(i);
  }
}
function emitDerez(to, n) {
  if (room) room.emit('derez', { to, n }).catch(() => {});
}
let nsN = 0,
  netAl = 1;
let itemUrgent = false;
const sendGap = () => (LIVE && remotes.size <= 5 ? 0.033 : 0.05);
/* how often the position goes out: 30 times a second while the arena is small (up to 6 riders, live site only), 20 otherwise. A turn or a crash goes out at once. */
function netSend(urgent) {
  if (!room || duel || (over && LIVE && room === mainRoom)) return;
  if (itemUrgent) {
    urgent = true;
    itemUrgent = false;
  }
  const al = P.alive ? 1 : 0;
  if (al !== netAl) {
    netAl = al;
    urgent = true;
  }
  if (!LIVE) urgent = false;
  /* A turn or life change lasts one frame. Always hand it to the live
     socket, which queues it for the 12 ms minimum gap if necessary. */
  if (!urgent && now - lastSend < sendGap()) return;
  lastSend = now;
  nsN++;
  const pr = {
    me: [rnd(P.p.x, 10), rnd(P.p.z, 10), rnd(P.a, 100), rnd(P.v, 10), P.alive ? 1 : 0, P.score, P.streak | 0],
    col: myCol,
    nm: myName,
    lv: PROG.lv,
    ts: PROG.sty,
    gf: PROG.gfx,
    bf: PROG.bfx,
    wh: whNet(),
    bd: bdNet(),
    em: PROG.em | 0,
    cc: PROG.cc | 0,
    ...itemOut(),
    fc: FR.on ? FR.code : '',
    pg: Math.round(pingMs() / 5) * 5,
    hp: IS_MOBILE ? 0 : 1,
    sd: shield && P.alive ? 1 : 0,
    pf: PF,
    an: aiM,
    mc: cornerOut(P, KC),
    ai: isHost
      ? AIs.flatMap(c => [rnd(c.p.x, 10), rnd(c.p.z, 10), rnd(c.a, 100), rnd(c.v, 10), c.alive ? 1 : 0, c.score | 0, c.streak | 0])
      : null,
    ac: isHost ? AIs.flatMap(c => cornerOut(c, KA)) : null
  };
  if (VC) pr.vc = VC.on() ? 1 : 0;
  room.presence(pr, urgent ? { urgent: 1 } : undefined).catch(() => {});
}
let mainRoom = null;
(async () => {
  try {
    if (!window.claude) return;
    const r = await claude.use('room');
    if (!r) return;
    room = r;
    mainRoom = r;
    r.onPeers(ingest);
    r.on('round', arenaResult);
    r.on('boxes', m => arenaBoxSync(r, m));
    r.on('derez', m => {
      const d = m.data;
      if (room === r && run && !duel && !over && d && d.to === myPeer && !m.isMe) {
        P.score++;
        $('k').textContent = P.score;
        addKill(clean(d.n) || 'a rider', derezHuman(m.peer, d.n));
        admBountyHit(m.peer); /* 2.76: the owner put a bounty on that rider */
        rvWon(m.peer, d.n);
        kcYou(m.peer, d.n); /* 2.61: their calling card */
      }
    });
    r.on('chat', m => {
      if (room === r) recvChat(m);
    });
  } catch (e) {
    room = null;
  }
})();
