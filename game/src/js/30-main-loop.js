function loop(t) {
  requestAnimationFrame(loop);
  if (GFX.cap) {
    const iv = 1000 / GFX.cap,
      el = t - lastDraw;
    if (el < iv - 1) return;
    lastDraw = el > iv * 2 ? t : lastDraw + iv;
  }
  const fms = t - last;
  if (stPerf) stFrame(fms);
  if (GFX.q === 4 && run) autoTick(t);
  if (run && !paused) rfTick(t);
  else if (rfT) rfRest(); /* 2.71.8: a slow phone's floor reflection (27-pause-menu.js) */
  if (GFX.fps) {
    fpsN++;
    if (fms > fpsW && fms < 1e3) fpsW = fms;
    if (t - fpsT >= 500) {
      if (fpsT)
        fpsEl.textContent =
          Math.round((fpsN * 1e3) / (t - fpsT)) +
          ' FPS, worst frame ' +
          Math.round(fpsW) +
          ' ms' +
          (LIVE && room && room.rtt > 0
            ? ', ping ' +
              Math.round(room.rtt) +
              ' ms (varies ' +
              Math.round(room.jit || 0) +
              '), ' +
              Math.round((nsN * 1e3) / (t - fpsT)) +
              ' updates/s sent'
            : '');
      fpsN = 0;
      fpsW = 0;
      nsN = 0;
      fpsT = t;
    }
  }
  const dt = Math.max(0, Math.min(0.1, fms / 1e3));
  /* never negative: the first frame of a ride can be stamped slightly before the moment it started */ last = t;
  if (!paused) now += dt;
  padPoll(); /* 2.65: a controller (js/41-gamepad.js) */
  if (run && !paused && !over) {
    perfFrame(fms, t); /* 2.39: frame times and ping for /perf (28-perf.js) */
    let tn = 0,
      tf = 0;
    if (!P.alive) turnQ.length = 0;
    else if (turnQ.length && now - (P.lt || 0) > TURN_GAP) {
      const q = turnQ.shift(),
        t0 = now - dt;
      tn = q.d;
      /* where in this frame the turn happened: when the key was pressed, but not before the lockout after the previous turn ended */
      const tt = Math.max(now - (t - q.ts) / 1000, (P.lt || 0) + TURN_GAP);
      tf = dt > 0 ? Math.max(0, Math.min(1, (tt - t0) / dt)) : 0;
      P.lt = t0 + tf * dt;
    }
    if (now < (P.chargeT || 0)) P.e = 1;
    const tb = now < turboT,
      sn = now < (P.stun || 0) || now < (P.brakeT || 0),
      bk = boostKey(),
      bo = ((bk && P.e > 0.02) || tb) && !sn;
    if (P.alive) {
      if (tn) {
        SND.play('turn', { p: tn > 0 ? -0.5 : 0.5 });
        brainRec(tn);
      }
      if (bo && !boPrev && now - boSnd > 0.9) {
        boSnd = now;
        SND.play('boost');
        lkPulse(P.p.x, P.p.z, P.col, 0.45); /* 2.68: a ring of light runs out across the floor */
      } else if (bk && !bkPrev && !bo) SND.play('empty');
    }
    boPrev = bo;
    bkPrev = bk;
    SND.tick(P.alive, P.v, bo, P.slip || 0, dt);
    P.e =
      now < (P.chargeT || 0)
        ? 1
        : Math.max(0, Math.min(1, P.e + (bo && !tb ? (P.streak >= 3 ? -0.2 : -0.3) : P.streak >= 5 ? 0.2 : 0.1) * dt));
    if (duel && duelRound && now >= duelT) duelResolve();
    for (const c of C.slice()) {
      if (c.off) continue;
      if (c.kind === 'remote' || (c.kind === 'ai' && !isHost)) {
        netStep(c, dt);
        continue;
      }
      if (!c.alive) {
        c.t -= dt;
        if (c.t <= 0) spawn(c, false);
        continue;
      }
      let tnn = 0,
        bz = false;
      if (c.isP) {
        tnn = tn;
        bz = bo;
      } else {
        if (now < (c.chargeT || 0)) c.e = 1;
        const d = Math.hypot(P.p.x - c.p.x, P.p.z - c.p.z),
          s = c.streak | 0,
          want =
            (duel && D.vor ? !!c.bw && d > 10 : d < 60 * D.boostR && d > 15 && !rkOf(P)) /* 2.66.4: not at a new rider */ &&
            c.e > 0.02 &&
            !(now < (c.stun || 0) || now < (c.brakeT || 0));
        c.e = now < (c.chargeT || 0) ? 1 : Math.max(0, Math.min(1, c.e + (want ? (s >= 3 ? -0.2 : -0.3) : s >= 5 ? 0.2 : 0.1) * dt));
        tnn = duel ? duelTurn(c) : aiTurn(c);
        bz = want || (now < (c.tb || 0) && !(now < (c.stun || 0) || now < (c.brakeT || 0))); /* 2.70: a bot's Turbo item */
      }
      /* small sub-steps keep every move under ~1.7 units, so a slow frame can't skip over a light wall */
      c.slipT = slipScan(c);
      /* your own turn is placed at the moment of the key press: ride up to it, turn, and ride the rest of the frame */
      const jumpBefore = c.jumpSeq;
      const sgs =
        c.isP && tnn && tf > 0.04
          ? [
              [dt * tf, 0],
              [dt * (1 - tf), tnn]
            ]
          : [[dt, tnn]];
      let off = 0;
      for (const sg of sgs) {
        if (!c.alive || c.jumpSeq !== jumpBefore) break;
        const sd = sg[0],
          ns = Math.min(8, Math.max(1, Math.ceil(((c.v + 8) * sd) / 1.7)));
        for (let q = 0; q < ns && c.alive && c.jumpSeq === jumpBefore; q++) {
          step(c, sd / ns, q ? 0 : sg[1], bz);
          if (c === P) phPush(now - dt + off + ((q + 1) * sd) / ns, c.p.x, c.p.z);
          const h = hit(c.p.x, c.p.z, c, 12);
          if (h && !(h !== 'w' && (now < (c.wipeT || 0) || (c === P ? now < invT : now < (c.inv || 0))))) {
            if (h !== 'w' && (c === P ? shield : c.sh)) {
              if (c === P) {
                itSave(); /* 2.70: counted for /items when it was the Shield item */
                shield = false;
                invT = now + 0.8;
                say('Shield blocked a hit');
                SND.play('shield');
                shock(P.p, 0x9fe9ff, 26);
              } else {
                c.sh = false;
                c.inv = now + 0.8;
              }
            } else kill(c, h);
          }
        }
        off += sd;
      }
      c.inner.visible = !(now < (c === P ? invT : c.inv || 0)) || (c === P && now < phaseT) || ((now * 14) | 0) % 2 === 0;
    }
    chunks();
    closePassTick();
    itemStep(dt);
    if (P.alive && !duel) {
      chAdd('time', dt);
      lifeT += dt;
      if (lifeT > gBest) {
        gBest = lifeT;
        gDirty = true;
      }
      xpTick(dt);
    }
    const sp2 = Math.round(P.alive ? P.v * 2.23694 : 0);
    if (sp2 !== hudSp) {
      hudSp = sp2;
      $('s').textContent = sp2;
    }
    const sl2 = P.alive ? Math.round((P.slip || 0) * (bo ? SLBB : SLB) * 100) : 0;
    if (sl2 !== hudSl) {
      hudSl = sl2;
      const e = $('slip');
      e.textContent = sl2 >= 3 ? (innerWidth < 420 ? 'SLIP +' : 'SLIPSTREAM +') + sl2 + '%' : '';
      e.style.opacity = sl2 >= 3 ? 1 : 0;
    }
    const be2 = Math.round(P.e * 200) / 2;
    if (be2 !== hudBe) {
      hudBe = be2;
      $('be').style.width = be2 + '%';
    }
    if (SET.mm && now - mmLast >= mmIv) {
      mmLast = now;
      drawMM();
    }
    netSend(!!tn);
    tnTick();
    tnStep();
    checkWin();
    hudStreak();
  } else if (paused || over) SND.tick(false, 0, false, 0, dt);
  const fw = { x: Math.sin(P.va), z: Math.cos(P.va) };
  const pa = cam.aspect < 1 ? Math.min(0.6, 1 - cam.aspect) : 0;
  if (GAR.on && run) garShow(false); /* a ride started (a tournament move): leave the Garage */
  if (GAR.on) garCam(dt);
  else if (P.alive) {
    const cm = CAMM[SET.cam];
    tp.set(P.p.x - fw.x * (10 + pa * 9) * cm[0], (4.4 + pa * 3.5) * cm[1], P.p.z - fw.z * (10 + pa * 9) * cm[0]);
    cam.position.lerp(tp, 1 - Math.exp(-dt * 8));
    cam.lookAt(P.p.x + fw.x * (12 + pa * 8), 1.5, P.p.z + fw.z * (12 + pa * 8));
  } else {
    const sg = specOn ? specTarget() : null;
    if (sg) {
      const sx = Math.sin(sg.a),
        sz = Math.cos(sg.a);
      tp.set(sg.p.x - sx * 10, 4.4, sg.p.z - sz * 10);
      cam.position.lerp(tp, 1 - Math.exp(-dt * 8));
      cam.lookAt(sg.p.x + sx * 12, 1.5, sg.p.z + sz * 12);
    } else {
      const a = now * 0.6;
      cam.position.set(P.p.x + Math.cos(a) * 18, 9, P.p.z + Math.sin(a) * 18);
      cam.lookAt(P.p.x, 1, P.p.z);
    }
  }
  const hf = Math.min(130, SET.fov + (run && P.alive && P.v > 95 ? 12 : 0) + (P.alive ? (P.slip || 0) * 7 : 0)),
    tf = GAR.on
      ? GAR_FOV /* the Garage's close-up lens (2.52) */
      : (2 * Math.atan(Math.tan((hf * Math.PI) / 360) / Math.max(1, cam.aspect)) * 180) / Math.PI;
  cam.fov += (tf - cam.fov) * Math.min(1, dt * 6);
  cam.updateProjectionMatrix();
  for (let i = PR.length - 1; i >= 0; i--) {
    const m = PR[i],
      u = m.userData;
    u.l -= dt * (u.kd || 1);
    if (u.wc !== undefined && u.l < 0.86) {
      m.material.color.setHex(u.wc); /* 2.68: derez shards cool from white to the rider's color */
      u.wc = undefined;
    }
    if (u.rv) {
      m.rotation.x += u.rv.x * dt;
      m.rotation.y += u.rv.y * dt;
      m.rotation.z += u.rv.z * dt;
    }
    if (u.sh) m.scale.setScalar(1 + (1 - u.l) * u.sh);
    else {
      u.v.y -= 30 * dt;
      m.position.addScaledVector(u.v, dt);
      if (m.position.y < 0.2) {
        m.position.y = 0.2;
        u.v.y *= -0.4;
      }
    }
    m.material.opacity = Math.max(0, u.l) * (u.o || 1);
    if (u.l <= 0) {
      S.remove(m);
      m.material.dispose();
      PR.splice(i, 1);
    }
  }
  if (VC) {
    cam.getWorldDirection(vcDir);
    VC.tick({ room, me: myPeer, run: run && !duel, x: P.p.x, z: P.p.z, va: Math.atan2(vcDir.x, vcDir.z), remotes, muted });
  }
  if (((t / 1000) | 0) !== rsChk) {
    rsChk = (t / 1000) | 0;
    rs();
  } /* once a second, follow the real canvas size even if the browser never sent a resize */
  specUi(dt);
  itmUi();
  fxTick(t);
  tagsUpdate();
  frame();
}
if (LIVE) {
  mstUpdate();
  setRd(new Set());
}
chunks();
requestAnimationFrame(loop);
