/* in-game text chat: Enter (or the Chat button) opens a one-line box, Enter sends to everyone in this room */
const saveMuted = () => sv('gr-muted', JSON.stringify([...muted].slice(-200)));
const muted = new Set();
if (LIVE)
  try {
    JSON.parse(ld('gr-muted') || '[]').forEach(x => typeof x === 'string' && muted.add(x));
  } catch (e) {}
let chatOpen = false,
  chatOff = ld('gr-chat') === '0',
  chatSent = 0,
  chatNote = -1e9;
const chatLast = new Map();
const chatClean = s => {
    const t = chatRaw(s);
    return LIVE && window.GR_MASK ? window.GR_MASK(t) : t;
  },
  chatRaw = s =>
    typeof s === 'string'
      ? s
          .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 100)
      : '';
const chatOK = () => run && !menuOpen; /* typing works any time during a ride, even alone or against the bots */
function chatBtn() {
  const ok = chatOK();
  $('chb').style.display = ok ? 'block' : 'none';
  $('qcb').style.display = ok ? 'block' : 'none';
  if (!ok && qcOn) qcClose();
}
/* chat and killfeed share the left column's height; rows that do not fully fit are hidden (not shown cut in half) and come back when room frees up */
function fitCol() {
  for (const id of ['chl', 'kf']) {
    const l = $(id),
      top = l.getBoundingClientRect().top - 0.5;
    for (const c of l.children) c.classList.toggle('cl', c.getBoundingClientRect().top < top);
  }
}
if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(fitCol);
  ro.observe($('chl'));
  ro.observe($('kf'));
}
function chatLine(cls) {
  $('hint').style.opacity = 0;
  /* the tips box makes way for chat */ const l = $('chl'),
    r = mkEl('div', 'chm' + (cls ? ' ' + cls : '')),
    mx = innerWidth <= 640 || innerHeight <= 520 ? 3 : 5;
  while (l.children.length >= mx) l.removeChild(l.firstChild);
  l.append(r);
  $('lcol').classList.add('hc');
  fitCol();
  setTimeout(
    () => {
      r.classList.add('out');
      setTimeout(() => {
        if (r.parentNode) r.parentNode.removeChild(r);
        if (!l.children.length) $('lcol').classList.remove('hc');
      }, 550);
    },
    cls === 'sys' ? 4000 : 14000
  );
  return r;
}
function addChat(nm, col, pf, text) {
  const r = chatLine(''),
    ic = pfIcon(pf);
  if (ic) r.append(ic);
  const n = mkEl('span', 'chn', nm);
  n.style.color = PAL.includes(colMig(col)) ? hx(colMig(col)) : '#ffffff';
  r.append(n, mkEl('span', '', text));
}
const sysChat = t => {
  chatLine('sys').append(t);
};
function recvChat(m) {
  if (!run || duel || chatOff || !m || (m.isMe && m.sameTab)) return;
  if (LIVE && m.by && muted.has(m.by)) return;
  const t = chatClean(m.data && m.data.t);
  if (!t) return;
  const id = m.peer,
    tn = performance.now();
  if (tn - (chatLast.get(id) || 0) < 700) return;
  chatLast.set(id, tn);
  const c = remotes.get(id);
  addChat(c ? c.nm || 'Rider' : m.isMe ? myName || 'Rider' : 'Rider', c ? c.col : myCol, c ? c.pf : m.isMe ? PF : '', t);
  SND.play('chat');
  if (c && c.kind === 'remote') bubShow(c, t);
}
function sendChat(raw) {
  const t = chatClean(raw);
  if (!t || !chatOK()) return false;
  if (performance.now() - chatSent < 1200) {
    sysChat('Slow down a little');
    return false;
  }
  chatSent = performance.now();
  addChat(myName || 'You', myCol, PF, t);
  const live = !!room && !duel;
  if (live)
    room.emit('chat', { t }).catch(() => sysChat(LIVE ? 'Not connected, message not sent' : 'Could not send. Chat may be view-only here'));
  if ((!live || !remotes.size) && chatSent - chatNote > 20000) {
    chatNote = chatSent;
    sysChat('Nobody else is riding yet, so only you can see this');
  } else if (chatOff) sysChat('Chat is hidden, so you will not see replies');
  return true;
}
function openChat() {
  if (!chatOK()) return;
  qcClose();
  chatOpen = true;
  $('chf').classList.add('open');
  for (const k in keys) if (k !== 'Boost') keys[k] = 0;
  try {
    $('chi').focus({ preventScroll: true });
  } catch (e) {}
}
function closeChat() {
  chatOpen = false;
  $('chf').classList.remove('open');
  try {
    $('chi').blur();
  } catch (e) {}
}
function syncCht() {
  const b = $('cht');
  b.textContent = chatOff ? 'Chat: off' : 'Chat: on';
  b.title = chatOff ? 'Show incoming chat' : 'Hide incoming chat';
  b.setAttribute('aria-pressed', !chatOff);
}
function setChat(off) {
  chatOff = off;
  sv('gr-chat', off ? '0' : '1');
  if (off) $('chl').textContent = '';
  syncCht();
}
$('cht').onclick = () => {
  setChat(!chatOff);
  if ($('stg').style.display === 'block') renderSet();
};
syncCht();
['GG', 'Nice one!', 'Oops', 'Rematch?'].forEach(t => {
  const b = mkEl('button', '', t);
  b.type = 'button';
  b.onclick = () => {
    if (sendChat(t)) closeChat();
  };
  $('chq').append(b);
});
if (IS_MOBILE) {
  $('chb').textContent = 'Chat';
  $('qcb').textContent = 'Quick';
} else kLabels();
$('chb').onclick = () => {
  chatOpen ? closeChat() : openChat();
};
$('chf').addEventListener('submit', e => {
  e.preventDefault();
  const i = $('chi');
  if (!chatClean(i.value)) {
    closeChat();
    return;
  }
  if (sendChat(i.value)) {
    i.value = '';
    closeChat();
  }
});
$('chi').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') {
    e.preventDefault();
    closeChat();
  }
});
$('chi').addEventListener('keyup', e => e.stopPropagation());
addEventListener('keydown', e => {
  if (kCap || e.repeat || chatOpen || !chatOK() || KM[nk(e.code)] !== 'CH' || e.ctrlKey || e.metaKey || e.altKey || kTyping(e) || kPanel(e))
    return; /* Enter keeps working inside open panels */
  e.preventDefault();
  openChat();
});
/* quick chat: Q opens a list of short phrases and 1 to 8 sends one; the tap version is a button on the HUD */
const QCP = ['GG', 'Good luck!', 'Nice derez!', 'Well played', 'Thanks!', 'Oops!', 'Watch out!', 'Rematch?'];
let qcOn = false,
  qcT = 0;
function qcBuild() {
  const q = $('qc');
  q.textContent = '';
  QCP.forEach((t, i) => {
    const b = mkEl('button', '');
    b.type = 'button';
    b.append(mkEl('kbd', '', String(i + 1)), t);
    b.onclick = () => qcSend(i);
    q.append(b);
  });
}
function qcOpen() {
  if (!chatOK() || chatOpen) return;
  qcOn = true;
  $('qc').classList.add('open');
  $('qcb').setAttribute('aria-expanded', 'true');
  for (const k in keys) if (k !== 'Boost') keys[k] = 0;
  clearTimeout(qcT);
  qcT = setTimeout(qcClose, 7000);
}
function qcClose() {
  qcOn = false;
  clearTimeout(qcT);
  const q = $('qc');
  if (q) q.classList.remove('open');
  const b = $('qcb');
  if (b) b.setAttribute('aria-expanded', 'false');
}
function qcSend(i) {
  if (sendChat(QCP[i])) qcClose();
  else {
    clearTimeout(qcT);
    qcT = setTimeout(qcClose, 7000);
  }
}
qcBuild();
$('qcb').onclick = () => {
  qcOn ? qcClose() : qcOpen();
};
addEventListener('keydown', e => {
  if (kCap || e.ctrlKey || e.metaKey || e.altKey || kTyping(e)) return;
  if (qcOn && !e.repeat) {
    const m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
    if (m) {
      e.preventDefault();
      qcSend(+m[1] - 1);
      return;
    }
  }
  if (e.repeat || KM[nk(e.code)] !== 'QC' || !chatOK() || kPanel(e)) return;
  e.preventDefault();
  qcOn ? qcClose() : qcOpen();
});
/* a chat message also pops up over the rider who sent it */
const BBW = 384,
  BBH = 96;
function bubShow(c, t) {
  if (!SET.nt || !c.g) return;
  let sp = c.bub;
  if (!sp) {
    const cv = document.createElement('canvas');
    cv.width = BBW;
    cv.height = BBH;
    const tx = new T.CanvasTexture(cv);
    tx.generateMipmaps = false;
    tx.minFilter = T.LinearFilter;
    sp = c.bub = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, fog: false }));
    sp.center.set(0.5, 0);
    sp.renderOrder = 21;
    sp.layers.set(LKL);
    sp.userData = { cv, tx };
    sp.visible = false;
    c.g.add(sp);
  }
  const g = sp.userData.cv.getContext('2d'),
    m = t.length > 44 ? t.slice(0, 43) + '…' : t,
    col = '#' + (+c.col).toString(16).padStart(6, '0');
  g.clearRect(0, 0, BBW, BBH);
  g.font = '700 34px "Segoe UI",Arial,sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = Math.min(BBW - 16, g.measureText(m).width + 40),
    x = (BBW - w) / 2,
    y = 6,
    h = 56,
    r = 16;
  const rr = (x, y, w, h, r) => {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    },
    tail = (hw, d) => {
      g.beginPath();
      g.moveTo(BBW / 2 - hw, y + h - 4);
      g.lineTo(BBW / 2 + hw, y + h - 4);
      g.lineTo(BBW / 2, y + h + d);
      g.closePath();
    };
  g.fillStyle = col;
  rr(x, y, w, h, r);
  g.fill();
  tail(15, 25);
  g.fill();
  g.fillStyle = 'rgba(2,6,13,.94)';
  rr(x + 3.5, y + 3.5, w - 7, h - 7, r - 3);
  g.fill();
  tail(10, 15);
  g.fill();
  g.fillStyle = '#fff';
  g.fillText(m, BBW / 2, y + h / 2 + 1, w - 24);
  sp.userData.tx.needsUpdate = true;
  c.bubT = now + 4;
}
function showInvite(code, from) {
  SND.play('chat');
  const b = $('inv');
  b.textContent = '';
  b.append(mkEl('span', '', nmOf(from) + ' invited you to a private match'));
  b.append(
    btn(
      run ? 'Reload to join' : 'Join',
      () => {
        if (run) {
          sv('gr-join', code);
          location.reload();
          return;
        }
        b.style.display = 'none';
        $('lobby').style.display = 'block';
        enterLobby(code, false);
      },
      'lbtn go'
    ),
    btn('Dismiss', () => {
      b.style.display = 'none';
    })
  );
  b.style.display = 'flex';
  need([from]);
  clearTimeout(invTm);
  invTm = setTimeout(() => {
    b.style.display = 'none';
  }, 30000);
}
