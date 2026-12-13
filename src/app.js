/* 이솜이 아지트 · 클라이언트 */
(function () {
'use strict';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

const WORLD = { W: 1160, H: 1260, FLOOR: 380, minX: 44, maxX: 1116, minY: 400, maxY: 1212 };
const MAP = buildMap(WORLD.W, WORLD.H, WORLD.FLOOR);
const BOTNAME = { haku: '하쿠', chihiro: '치히로', lin: '린', noface: '가오나시', soot: '숯검댕이' };
const BOTDESC = { chihiro: '포니테일 소녀', lin: '탕집 언니', noface: '가면 손님', soot: '작고 부지런한 친구' };
const NAME_COLORS = ['#ffb3c8', '#ffd98a', '#9be3b4', '#a9c9ff', '#e0b0ff', '#ffc09b'];

const S = {
  ws: null, online: false, me: null, players: new Map(), bots: new Map(), chat: [], furn: [],
  cam: { x: 0, y: 0 }, target: null, held: new Set(), keys: new Set(),
  joined: false, lastSend: 0, logout: false, role: '',
  pending: { nick: '', pw: '' }, claimSomi: 0, meta: { somi: false },
  edit: false, sel: null, drag: null, edge: 0,
  vol: 0.55, muted: false, bgmVer: 0, phase: ''
};
window.__somi = S;

const stage = $('#stage');
const canvas = $('#game');
const g2 = canvas.getContext('2d');
let VW = 390, VH = 600, ZOOM = 1;

/* ═══════════ 화면 크기 · 카메라 ═══════════ */
function resize() {
  const r = stage.getBoundingClientRect();
  VW = Math.max(240, Math.floor(r.width));
  VH = Math.max(240, Math.floor(r.height));
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.floor(VW * dpr);
  canvas.height = Math.floor(VH * dpr);
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  /* 방 전체 높이가 화면에 들어오도록 줌아웃 */
  ZOOM = clamp(Math.max(VH / 1252, Math.min(VW / 950, 1)), 0.3, 1);
}
window.addEventListener('resize', resize);

function camera() {
  const me = S.me;
  const viewW = VW / ZOOM, viewH = VH / ZOOM;
  let tx, ty;
  if (me) { tx = me.rx - viewW / 2; ty = me.ry - viewH * 0.6; }
  else { tx = (WORLD.W - viewW) / 2; ty = (WORLD.H - viewH) / 2; }
  if (viewW >= WORLD.W) tx = (WORLD.W - viewW) / 2;
  else tx = clamp(tx, 0, WORLD.W - viewW);
  if (viewH >= WORLD.H) ty = (WORLD.H - viewH) / 2;
  else ty = clamp(ty, 0, WORLD.H - viewH);
  S.cam.x += (tx - S.cam.x) * 0.14;
  S.cam.y += (ty - S.cam.y) * 0.14;
}
const sx = (wx) => (wx - S.cam.x) * ZOOM;
const sy = (wy) => (wy - S.cam.y) * ZOOM;

/* ═══════════ 이동 · 충돌 ═══════════ */
function furnBox(f) {
  const d = FURN[f.type];
  if (!d) return null;
  let w = d.solid[0], h = d.solid[1];
  if (f.rot % 2) { const t = w; w = h; h = t; }
  return { x: f.x - w / 2, y: f.y - h, w, h };
}
function hitSolid(x, y) {
  const hw = 7, hh = 3;
  for (const s of MAP.solids) {
    if (x + hw > s.x && x - hw < s.x + s.w && y + hh > s.y && y - hh < s.y + s.h) return true;
  }
  for (const f of S.furn) {
    const b = furnBox(f);
    if (!b) continue;
    if (x + hw > b.x && x - hw < b.x + b.w && y + hh > b.y && y - hh < b.y + b.h) return true;
  }
  return false;
}
function walkable(x, y) {
  if (x < WORLD.minX || x > WORLD.maxX || y < WORLD.minY || y > WORLD.maxY) return false;
  return !hitSolid(x, y);
}

function charList() {
  const arr = [];
  for (const p of S.players.values()) if (!S.me || p.nick !== S.me.nick) arr.push({ kind: 'p', e: p });
  for (const b of S.bots.values()) {
    if (b.controlled) continue;
    if (b.mode === 'test') continue; /* 테스트 캐릭터는 통과 */
    arr.push({ kind: 'b', e: b });
  }
  if (S.me) arr.push({ kind: 'me', e: S.me });
  return arr;
}
function blockedByChar(x, y, me) {
  for (const c of charList()) {
    if (c.e === me) continue;
    if (dist(x, y, c.e.rx, c.e.ry) < 30) return true;
  }
  return false;
}
function moveBy(me, dx, dy) {
  if (dx) { const nx = me.x + dx; if (walkable(nx, me.y) && !blockedByChar(nx, me.y, me)) me.x = nx; }
  if (dy) { const ny = me.y + dy; if (walkable(me.x, ny) && !blockedByChar(me.x, ny, me)) me.y = ny; }
}
function separate(me, dt) {
  for (const c of charList()) {
    if (c.e === me) continue;
    const o = c.e;
    const d = dist(me.x, me.y, o.rx, o.ry);
    if (d > 0.01 && d < 31) {
      const push = Math.min(31 - d, 21 * dt + 0.15); /* 33% 속도의 묵직한 밀림 */
      const nx = me.x + (me.x - o.rx) / d * push;
      const ny = me.y + (me.y - o.ry) / d * push;
      if (walkable(nx, ny)) { me.x = nx; me.y = ny; }
    }
  }
}

/* ═══════════ 스프라이트 준비 ═══════════ */
let ready = false;
initSprites().then(() => { ready = true; drawRandPreview(); buildDojo(); buildInvite(); });

/* ═══════════ 날씨 · 시간 ═══════════ */
function applyWx(code) {
  let wx = 'none';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) wx = 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) wx = 'snow';
  if (SKY.wx !== wx) { SKY.wx = wx; skyKey = ''; }
}
async function refreshWeather() {
  let cache = null;
  try { cache = JSON.parse(localStorage.getItem('somi.wx') || 'null'); } catch (e) {}
  if (cache && Date.now() - cache.ts < 20 * 60 * 1000) { applyWx(cache.code); return; }
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=37.3749&longitude=126.9610&current=weather_code&timezone=Asia%2FSeoul');
    const j = await r.json();
    const code = (j && j.current && typeof j.current.weather_code === 'number') ? j.current.weather_code : 0;
    try { localStorage.setItem('somi.wx', JSON.stringify({ ts: Date.now(), code })); } catch (e) {}
    applyWx(code);
  } catch (e) { /* 오프라인이면 지난 캐시 유지 */ }
}

/* ═══════════ 네트워크 ═══════════ */
function send(o) {
  if (S.ws && S.ws.readyState === 1) { try { S.ws.send(JSON.stringify(o)); } catch (e) {} }
}
function connect(nick, pw, prof, mode, claimSomi) {
  S.logout = false;
  if (S.ws) { try { S.ws.onclose = null; S.ws.close(); } catch (e) {} S.ws = null; }
  const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
  const ws = new WebSocket(proto + location.host + '/ws');
  S.ws = ws;
  ws.onopen = () => {
    S.online = true;
    if (mode === 'register') send({ t: 'register', nick, pw, prof, claimSomi: claimSomi ? 1 : 0 });
    else send({ t: 'login', nick, pw });
  };
  ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
  ws.onclose = () => {
    S.online = false;
    updateBadge();
    if (S.logout) return;
    setTimeout(() => { if (!S.logout && S.joined) connect(readProfile().nick, readProfile().pw); }, 1500);
  };
}

function onMsg(m) {
  switch (m.t) {
    case 'welcome': {
      S.me = {
        nick: m.you.nick, prof: m.you.prof, x: m.you.x, y: m.you.y, rx: m.you.x, ry: m.you.y,
        dir: 'down', walking: false, sleeping: false, bubble: null
      };
      S.role = m.you.role || (m.you.prof && m.you.prof.role) || '';
      S.meta = m.meta || { somi: true };
      S.bgmVer = (m.meta && m.meta.bgm) || 0;
      S.players.clear();
      (m.players || []).forEach((p) => { if (p.nick !== m.you.nick) addPlayer(p); });
      S.chat = m.chat || [];
      renderChat();
      S.bots.clear();
      (m.bots || []).forEach((b) => addBot(b));
      S.furn = m.furn || [];
      S.joined = true;
      if (!walkable(S.me.x, S.me.y)) {
        const spot = findSpot(S.me.x, S.me.y);
        S.me.x = S.me.rx = spot.x; S.me.y = S.me.ry = spot.y;
        send({ t: 'move', x: spot.x, y: spot.y, d: 'down', w: 0 });
      }
      hideScreens();
      applyRole();
      sys(m.you.nick + '님이 아지트에 들어왔어요');
      updateBadge();
      BGM.start();
      tryBgm();
      break;
    }
    case 'new': {
      S.meta = m.meta || S.meta;
      if (!S.meta.somi) { $('#claim').classList.remove('hidden'); }
      else { showCreate(); }
      break;
    }
    case 'err': {
      const msg = m.code === 'pw' ? '비밀번호가 달라요. 다시 확인해 주세요.'
        : m.code === 'taken' ? '이미 누군가 쓰고 있는 닉네임이에요.'
        : m.code === 'somi_taken' ? '주인공 이솜은 이미 아지트에 있어요.'
        : m.code === 'big' ? '캐릭터 사진이 너무 커요. 다른 사진으로 해 주세요.'
        : '닉네임과 4자리 비밀번호를 다시 확인해 주세요.';
      if (!$('#create').classList.contains('hidden')) createErr(msg); else loginErr(msg);
      break;
    }
    case 'join':
    case 'wake': {
      const p = m.p || m;
      addPlayer({ nick: p.nick, prof: p.prof, x: p.x, y: p.y, dir: 'down', sleeping: false, role: p.role });
      sys(p.nick + (m.t === 'wake' ? '님이 돌아왔어요' : '님이 들어왔어요'));
      updateBadge();
      break;
    }
    case 'move': {
      const p = S.players.get(m.nick);
      if (!p) break;
      p.tx = m.x; p.ty = m.y; p.dir = m.d || p.dir; p.walking = !!m.w;
      if (Math.abs(p.rx - m.x) > 90 || Math.abs(p.ry - m.y) > 90) { p.rx = m.x; p.ry = m.y; }
      break;
    }
    case 'chat': {
      S.chat.push({ nick: m.nick, txt: m.txt, ts: m.ts });
      if (S.chat.length > 90) S.chat.shift();
      appendChat(m.nick, m.txt, m.ts);
      const who = (S.me && S.me.nick === m.nick) ? S.me : S.players.get(m.nick);
      if (who) who.bubble = { txt: m.txt, until: performance.now() + 5200 };
      break;
    }
    case 'sleep': {
      const p = S.players.get(m.nick);
      if (p) { p.sleeping = true; p.walking = false; p.bubble = null; }
      sys(m.nick + '님이 잠들었어요 (Zzz)');
      updateBadge();
      break;
    }
    case 'bots': {
      const keep = new Map();
      for (const b of S.bots.values()) keep.set(b.id, b);
      S.bots.clear();
      (m.list || []).forEach((b) => {
        const old = keep.get(b.id);
        addBot(b, old);
      });
      refreshDojoButtons();
      refreshInviteCards();
      break;
    }
    case 'bot_move': {
      const b = S.bots.get(m.id);
      if (!b) break;
      b.tx = m.x; b.ty = m.y; b.dir = m.d || b.dir; b.walking = !!m.w;
      const d = dist(b.rx, b.ry, m.x, m.y);
      if (d > 260) { b.rx = m.x; b.ry = m.y; }
      break;
    }
    case 'bot_say': {
      const b = S.bots.get(m.id);
      if (b) b.bubble = { txt: m.txt, until: performance.now() + 5200 };
      break;
    }
    case 'haku_ctl': {
      const b = S.bots.get('haku');
      if (b) b.controlled = !!m.on;
      break;
    }
    case 'furn': {
      S.furn = m.list || [];
      if (S.sel) { const f = S.furn.find((x) => x.id === S.sel); if (!f) S.sel = null; }
      break;
    }
    case 'bgm':
      S.bgmVer = m.v;
      loadCustomBgm();
      break;
    case 'gone': {
      S.players.delete(m.nick);
      const hb = S.bots.get('haku');
      if (hb && m.nick === '하쿠') hb.controlled = false;
      sys(m.nick + '님이 나갔어요');
      updateBadge();
      break;
    }
    case 'replaced':
      S.logout = true;
      sys('다른 창에서 접속했어요.');
      break;
  }
}

function addPlayer(p) {
  const old = S.players.get(p.nick);
  const base = {
    nick: p.nick, prof: p.prof || { kind: 'kit', kit: 'girl1' }, role: p.role || '',
    x: p.x, y: p.y, rx: p.x, ry: p.y, tx: p.x, ty: p.y,
    dir: p.dir || 'down', walking: !!p.walking, sleeping: !!p.sleeping, bubble: null
  };
  if (old) { old.x = p.x; old.y = p.y; old.tx = p.x; old.ty = p.y; old.sleeping = !!p.sleeping; old.prof = p.prof || old.prof; }
  else S.players.set(p.nick, base);
}
function addBot(b, old) {
  const rec = {
    id: b.id, char: b.char, mode: b.mode || 'bot', controlled: !!b.controlled,
    x: b.x, y: b.y, rx: b.x, ry: b.y, tx: b.x, ty: b.y,
    dir: b.dir || 'down', walking: !!b.walking, bubble: old ? old.bubble : null
  };
  if (old) { rec.rx = old.rx; rec.ry = old.ry; }
  S.bots.set(b.id, rec);
}
function findSpot(x0, y0) {
  const pts = [[520, 760], [430, 820], [610, 820], [520, 640], [350, 720], [700, 720], [560, 960], [860, 640]];
  for (const [x, y] of pts) if (walkable(x, y)) return { x, y };
  for (let r = 1; r < 40; r++) {
    for (let a = 0; a < 12; a++) {
      const x = x0 + Math.cos(a / 12 * 7) * r * 14, y = y0 + Math.sin(a / 12 * 7) * r * 12;
      if (walkable(x, y)) return { x, y };
    }
  }
  return { x: 520, y: 760 };
}

/* ═══════════ 입력 ═══════════ */
function screenToWorld(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return { x: (cx - r.left) / ZOOM + S.cam.x, y: (cy - r.top) / ZOOM + S.cam.y };
}
function hitFurn(wx, wy) {
  for (let i = S.furn.length - 1; i >= 0; i--) {
    const f = S.furn[i];
    const d = FURN[f.type];
    if (!d) continue;
    const left = f.x - d.w / 2, top = f.y - d.h;
    if (wx >= left - 6 && wx <= left + d.w + 6 && wy >= top - 6 && wy <= f.y + 6) return f;
  }
  return null;
}
canvas.addEventListener('pointerdown', (e) => {
  if (S.edit) {
    const p = screenToWorld(e.clientX, e.clientY);
    const f = hitFurn(p.x, p.y);
    if (f) {
      S.sel = f.id;
      S.drag = { id: f.id, dx: p.x - f.x, dy: p.y - f.y, cx: e.clientX, cy: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (S.sel) {
      const item = S.furn.find((x) => x.id === S.sel);
      if (item && walkable(p.x, p.y)) {
        item.x = p.x; item.y = p.y;
        send({ t: 'furn_move', id: item.id, x: Math.round(p.x), y: Math.round(p.y) });
      }
      return;
    }
    return;
  }
  if (!S.me) return;
  const p = screenToWorld(e.clientX, e.clientY);
  let spot = { x: p.x, y: p.y };
  if (!walkable(spot.x, spot.y)) {
    const near = findSpot(spot.x, spot.y);
    if (dist(near.x, near.y, spot.x, spot.y) > 220) return;
    spot = near;
  }
  S.target = spot;
});
canvas.addEventListener('pointermove', (e) => {
  if (!S.drag) return;
  const p = screenToWorld(e.clientX, e.clientY);
  const f = S.furn.find((x) => x.id === S.drag.id);
  if (!f) return;
  f.x = clampS(p.x - S.drag.dx); f.y = clampS(p.y - S.drag.dy);
  S.drag.cx = e.clientX; S.drag.cy = e.clientY;
  const r = canvas.getBoundingClientRect();
  const edge = 54;
  S.edge = e.clientX - r.left < edge ? -1 : (r.right - e.clientX < edge ? 1 : 0);
});
function clampS(v) { return clamp(v, WORLD.minX, WORLD.maxX); }
function endDrag() {
  if (!S.drag) return;
  const f = S.furn.find((x) => x.id === S.drag.id);
  if (f) send({ t: 'furn_move', id: f.id, x: Math.round(f.x), y: Math.round(f.y) });
  S.drag = null; S.edge = 0;
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', () => { if (S.drag) endDrag(); });

document.querySelectorAll('.key[data-dir]').forEach((el) => {
  const dir = el.dataset.dir;
  const on = (e) => { e.preventDefault(); el.classList.add('on'); S.held.add(dir); S.target = null; };
  const off = () => { el.classList.remove('on'); S.held.delete(dir); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
});
window.addEventListener('keydown', (e) => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault(); S.keys.add(e.key); S.target = null;
  }
});
window.addEventListener('keyup', (e) => S.keys.delete(e.key));

/* ═══════════ 갱신 ═══════════ */
let lastT = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t;
  if (S.me) update(dt, t);
  draw(t);
  requestAnimationFrame(loop);
}

function update(dt, now) {
  const me = S.me;
  const ph = S.forcePhase || phaseNow();
  if (ph !== SKY.phase) { SKY.phase = ph; skyKey = ''; }
  if (S.forceWx && SKY.wx !== S.forceWx) { SKY.wx = S.forceWx; skyKey = ''; }

  /* 가구 끌기 : 화면 가장자리 자동 스크롤 */
  if (S.drag && S.edge) {
    const before = S.cam.x;
    S.cam.x = clamp(S.cam.x + S.edge * 260 * dt, 0, Math.max(0, WORLD.W - VW / ZOOM));
    if (S.cam.x !== before) {
      const p = screenToWorld(S.drag.cx, S.drag.cy);
      const f = S.furn.find((x) => x.id === S.drag.id);
      if (f) { f.x = clampS(p.x - S.drag.dx); f.y = clampS(p.y - S.drag.dy); }
    }
  }

  if (!me || me.sleeping) { updateBots(dt, now); return; }
  let vx = 0, vy = 0;
  if (S.held.has('left') || S.keys.has('ArrowLeft')) vx -= 1;
  if (S.held.has('right') || S.keys.has('ArrowRight')) vx += 1;
  if (S.held.has('up') || S.keys.has('ArrowUp')) vy -= 1;
  if (S.held.has('down') || S.keys.has('ArrowDown')) vy += 1;
  const speed = 78;
  if (vx || vy) {
    S.target = null;
    const len = Math.hypot(vx, vy) || 1;
    moveBy(me, (vx / len) * speed * dt, (vy / len) * speed * dt);
    me.dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : (vy < 0 ? 'up' : 'down');
    me.walking = true;
  } else if (S.target) {
    const dx = S.target.x - me.x, dy = S.target.y - me.y;
    const d = Math.hypot(dx, dy);
    if (d < 3) { S.target = null; me.walking = false; }
    else {
      const step = Math.min(speed * dt, d);
      const bx = me.x, by = me.y;
      moveBy(me, (dx / d) * step, (dy / d) * step);
      if (dist(me.x, me.y, bx, by) < 0.01) {
        const side = Math.abs(dx) > Math.abs(dy);
        if (side) moveBy(me, 0, (dy > 0 ? 1 : -1) * step); else moveBy(me, (dx > 0 ? 1 : -1) * step, 0);
        if (dist(me.x, me.y, bx, by) < 0.01) S.target = null;
      }
      me.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      me.walking = true;
    }
  } else me.walking = false;

  separate(me, dt);
  me.rx = me.x; me.ry = me.y;

  if (now - S.lastSend > 80) {
    send({ t: 'move', x: Math.round(me.x), y: Math.round(me.y), d: me.dir, w: me.walking ? 1 : 0 });
    S.lastSend = now;
  }
  for (const p of S.players.values()) {
    p.rx += (p.tx - p.rx) * Math.min(1, dt * 11);
    p.ry += (p.ty - p.ry) * Math.min(1, dt * 11);
  }
  updateBots(dt, now);
}

function updateBots(dt, now) {
  for (const b of S.bots.values()) {
    if (b.controlled) continue;
    const dx = b.tx - b.rx, dy = b.ty - b.ry;
    const d = Math.hypot(dx, dy);
    const sp = b.char === 'soot' ? 54 : b.char === 'noface' ? 26 : 44;
    if (d < 0.6) b.walking = false;
    else {
      const st = Math.min(sp * dt, d);
      b.rx += dx / d * st; b.ry += dy / d * st;
      b.walking = true;
      if (Math.abs(dx) > Math.abs(dy)) b.dir = dx < 0 ? 'left' : 'right';
      else b.dir = dy < 0 ? 'up' : 'down';
    }
    /* 캐릭터끼리 겹치지 않게 : 봇은 사람과 다른 봇에게서 살짝 비켜 선다 */
    const keep = b.mode === 'test' ? 0 : 58;
    if (keep) {
      const others = [];
      if (S.me && !S.me.sleeping) others.push(S.me);
      for (const o of S.bots.values()) if (o !== b && !o.controlled) others.push(o);
      for (const o of others) {
        const ox = b.rx - o.rx, oy = b.ry - o.ry;
        const od = Math.hypot(ox, oy);
        if (od > 0.01 && od < keep) {
          const push = Math.min(keep - od, 110 * dt + 0.2);
          b.rx += ox / od * push;
          b.ry += oy / od * push;
        }
      }
    }
  }
}

/* ═══════════ 그리기 ═══════════ */
function draw(now) {
  g2.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
  g2.clearRect(0, 0, VW, VH);
  g2.fillStyle = '#0d0907';
  g2.fillRect(0, 0, VW, VH);
  camera();
  const smooth = ZOOM < 0.98;
  g2.imageSmoothingEnabled = smooth;

  /* 방 */
  const viewW = VW / ZOOM, viewH = VH / ZOOM;
  const cxs = Math.max(0, S.cam.x), cys = Math.max(0, S.cam.y);
  const sw = Math.min(WORLD.W - cxs, viewW), sh = Math.min(WORLD.H - cys, viewH);
  if (sw > 0 && sh > 0) {
    g2.drawImage(MAP.cv, cxs, cys, sw, sh, (cxs - S.cam.x) * ZOOM, (cys - S.cam.y) * ZOOM, sw * ZOOM, sh * ZOOM);
  }

  /* 창밖 */
  MAP.windows.forEach((wd, wi) => {
    const wx = sx(wd.x), wy = sy(wd.y), ww = wd.w * ZOOM, wh = wd.h * ZOOM;
    if (wx > VW || wy > VH || wx + ww < 0 || wy + wh < 0) return;
    g2.save();
    g2.beginPath(); g2.rect(wx, wy, ww, wh); g2.clip();
    if (wi % 2) {
      g2.translate(wx + ww, wy);
      g2.scale(-1, 1);
      g2.drawImage(ensureSky(wd.w, wd.h), 0, 0, ww, wh);
      g2.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      g2.beginPath(); g2.rect(wx, wy, ww, wh); g2.clip();
    } else {
      g2.drawImage(ensureSky(wd.w, wd.h), wx, wy, ww, wh);
    }
    drawWeather(g2, wx, wy, ww, wh, now);
    g2.restore();
    g2.drawImage(ensureBars(wd.w, wd.h), wx, wy, ww, wh);
  });

  /* 시간대 색조 */
  g2.save();
  if (SKY.phase === 'night') {
    g2.globalCompositeOperation = 'multiply';
    g2.fillStyle = 'rgba(120,142,196,.78)';
    g2.fillRect(0, 0, VW, VH);
    g2.globalCompositeOperation = 'lighter';
    g2.fillStyle = 'rgba(255,170,90,.05)';
    g2.fillRect(0, 0, VW, VH);
  } else if (SKY.phase === 'dusk') {
    g2.globalCompositeOperation = 'multiply';
    g2.fillStyle = 'rgba(255,196,158,.86)';
    g2.fillRect(0, 0, VW, VH);
  } else {
    g2.fillStyle = 'rgba(255,242,210,.06)';
    g2.fillRect(0, 0, VW, VH);
  }
  g2.restore();

  /* 밤의 작은 불빛 */
  if (SKY.phase === 'night') {
    for (let i = 0; i < 18; i++) {
      const bx = ((i * 149.7 + Math.sin(now / 2600 + i) * 26 + now / 320) % (WORLD.W + 40)) - 20;
      const by = 420 + ((i * 61.3 + Math.sin(now / 1900 + i * 2) * 18 + now / 900) % 720);
      const px = sx(bx), py = sy(by);
      if (px < -6 || px > VW + 6 || py < -6 || py > VH + 6) continue;
      const a = 0.16 + 0.32 * (0.5 + 0.5 * Math.sin(now / 900 + i * 1.7));
      g2.fillStyle = 'rgba(255,214,140,' + a.toFixed(3) + ')';
      g2.fillRect(Math.round(px), Math.round(py), 1.5, 1.5);
      g2.fillStyle = 'rgba(255,196,110,' + (a * 0.3).toFixed(3) + ')';
      g2.fillRect(Math.round(px) - 1, Math.round(py), 4, 1);
    }
  }

  /* 꾸미기 격자 */
  if (S.edit) {
    g2.save();
    g2.strokeStyle = 'rgba(255,226,150,.13)';
    g2.lineWidth = 1;
    const step = 60;
    for (let x = 0; x < WORLD.W; x += step) {
      const px = Math.round(sx(x)) + 0.5;
      if (px < -2 || px > VW + 2) continue;
      g2.beginPath(); g2.moveTo(px, Math.max(0, sy(WORLD.FLOOR))); g2.lineTo(px, Math.min(VH, sy(WORLD.H))); g2.stroke();
    }
    for (let y = WORLD.FLOOR; y < WORLD.H; y += step) {
      const py = Math.round(sy(y)) + 0.5;
      if (py < -2 || py > VH + 2) continue;
      g2.beginPath(); g2.moveTo(Math.max(0, sx(0)), py); g2.lineTo(Math.min(VW, sx(WORLD.W)), py); g2.stroke();
    }
    g2.restore();
  }

  /* 목적지 마커 */
  if (S.target && !S.edit) {
    const px = sx(S.target.x), py = sy(S.target.y);
    const t = (now % 1200) / 1200;
    g2.save();
    g2.strokeStyle = 'rgba(255,236,150,' + (0.85 - t * 0.6).toFixed(2) + ')';
    g2.lineWidth = 1.5;
    g2.beginPath(); g2.ellipse(px, py, 5 + t * 9, (5 + t * 9) * 0.5, 0, 0, 7); g2.stroke();
    g2.strokeStyle = 'rgba(255,224,120,.95)';
    g2.beginPath(); g2.ellipse(px, py, 4.5, 2.4, 0, 0, 7); g2.stroke();
    g2.fillStyle = 'rgba(255,246,200,.95)';
    g2.beginPath(); g2.arc(px, py, 1.6, 0, 7); g2.fill();
    for (let k = 0; k < 4; k++) {
      const a = now / 400 + k * Math.PI / 2;
      g2.fillStyle = 'rgba(255,220,140,' + (0.45 + 0.35 * Math.sin(now / 220 + k)).toFixed(2) + ')';
      g2.fillRect(px + Math.cos(a) * 8 - 0.8, py + Math.sin(a) * 4.4 - 0.8, 1.8, 1.8);
    }
    g2.restore();
  }

  /* 가구 + 캐릭터 (y 순) */
  tagBoxes.length = 0;
  const list = [];
  for (const f of S.furn) list.push({ y: f.y, kind: 'f', e: f });
  for (const p of S.players.values()) if (!S.me || p.nick !== S.me.nick) list.push({ y: p.ry, kind: 'p', e: p });
  for (const b of S.bots.values()) { if (b.controlled) continue; list.push({ y: b.ry, kind: 'b', e: b }); }
  if (S.me) list.push({ y: S.me.ry, kind: 'me', e: S.me });
  list.sort((a, b) => a.y - b.y);

  for (const item of list) {
    if (item.kind === 'f') {
      const f = item.e;
      g2.save();
      g2.translate(sx(f.x), sy(f.y));
      g2.scale(ZOOM, ZOOM);
      g2.translate(-FURN[f.type].w / 2, -FURN[f.type].h);
      if (f.rot) {
        g2.translate(FURN[f.type].w / 2, FURN[f.type].h);
        g2.rotate(f.rot * Math.PI / 2);
        g2.translate(-FURN[f.type].w / 2, -FURN[f.type].h);
      }
      FURN[f.type].draw(g2);
      if (S.edit && S.sel === f.id) {
        g2.strokeStyle = 'rgba(255,224,130,.95)';
        g2.lineWidth = 1.5;
        g2.setLineDash([5, 4]);
        g2.strokeRect(1, 1, FURN[f.type].w - 2, FURN[f.type].h - 2);
        g2.setLineDash([]);
      }
      g2.restore();
      continue;
    }
    drawChar(item.e, item.kind === 'b', now);
  }

  positionBubbles(now);
}

function spriteFor(e, isBot) {
  if (isBot) {
    const s = SPR[e.char];
    if (!s) return null;
    return s;
  }
  return spriteOf(e.prof);
}

function drawChar(e, isBot, now) {
  const spr = spriteFor(e, isBot);
  const px = sx(e.rx), py = sy(e.ry);
  const name = isBot ? BOTNAME[e.char] || e.char : e.nick;
  const liftBase = 0;
  let h = (spr && spr.h ? spr.h : 196) * ZOOM;
  if (px < -140 || px > VW + 140 || py < -60 || py > VH + 140) {
    hideBubble(e);
    e._tagY = null;
    return;
  }
  /* 그림자 */
  g2.fillStyle = 'rgba(24,10,6,.28)';
  g2.beginPath();
  g2.ellipse(px, py - 1 * ZOOM, Math.max(10, h * 0.24), Math.max(3, h * 0.055), 0, 0, 7);
  g2.fill();

  if (e.sleeping && spr && spr.cv) {
    const sl = sleepCanvas(spr);
    const dw = sl.width * ZOOM, dh = sl.height * ZOOM;
    g2.drawImage(sl, Math.round(px - dw / 2), Math.round(py - dh + 6 * ZOOM), Math.round(dw), Math.round(dh));
    h = (sl.height - 22) * ZOOM;
    drawZzz(px + 34 * ZOOM, py - h - 6, now);
  } else if (spr && spr.cv) {
    const bob = e.walking ? (Math.floor(now / 165) % 2 ? -1.4 : 0) * ZOOM : 0;
    let float = 0;
    if (isBot && e.char === 'noface') float = Math.sin(now / 700) * 3 * ZOOM;
    if (isBot && e.char === 'soot') float = -Math.abs(Math.sin(now / 230)) * 7 * ZOOM;
    const w = spr.w * ZOOM;
    g2.save();
    g2.translate(px, py + bob + float);
    if (e.dir === 'left') g2.scale(-1, 1);
    g2.drawImage(spr.cv, Math.round(-w / 2), Math.round(-h), Math.round(w), Math.round(h));
    g2.restore();
  }
  /* 이름표 (항상) */
  const tagY = py - h - 7 * ZOOM - 4;
  let label = name;
  if (!isBot && (e.role === 'somi' || e.nick === '이솜')) label = '👑 ' + name;
  if (!isBot && (e.role === 'haku' || e.nick === '하쿠')) label = '🐉 ' + name;
  e._tagY = tag(px, tagY, label, nameColor(name));
}

const tagBoxes = [];
function tag(x, y, text, color) {
  g2.font = '700 9.5px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  const w = g2.measureText(text).width + 10;
  const hh = 13;
  /* 이름표가 겹치면 위로 쌓아 올린다 */
  for (let guard = 0; guard < 6; guard++) {
    let hit = false;
    for (const b of tagBoxes) {
      if (Math.abs(b.x - x) < (b.w + w) / 2 + 2 && Math.abs(b.y - y) < hh + 2) { hit = true; break; }
    }
    if (!hit) break;
    y -= hh + 3;
  }
  tagBoxes.push({ x, y, w });
  g2.fillStyle = 'rgba(16,9,5,.62)';
  roundRect(x - w / 2, y - hh / 2, w, hh, 6);
  g2.fill();
  g2.strokeStyle = 'rgba(255,214,150,.28)';
  g2.lineWidth = 1;
  roundRect(x - w / 2, y - hh / 2, w, hh, 6);
  g2.stroke();
  g2.fillStyle = color;
  g2.fillText(text, x, y + 0.5);
  return y;
}
function roundRect(x, y, w, h, r) {
  g2.beginPath();
  g2.moveTo(x + r, y);
  g2.lineTo(x + w - r, y);
  g2.quadraticCurveTo(x + w, y, x + w, y + r);
  g2.lineTo(x + w, y + h - r);
  g2.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g2.lineTo(x + r, y + h);
  g2.quadraticCurveTo(x, y + h, x, y + h - r);
  g2.lineTo(x, y + r);
  g2.quadraticCurveTo(x, y, x + r, y);
  g2.closePath();
}
function drawZzz(x, y, now) {
  const t = (now / 1000) % 2.4;
  g2.textAlign = 'left';
  g2.textBaseline = 'alphabetic';
  g2.font = '700 10px sans-serif';
  g2.fillStyle = 'rgba(214,226,255,' + Math.max(0.15, 0.4 + 0.6 * Math.sin(Math.min(1, t / 1.2) * Math.PI)).toFixed(2) + ')';
  g2.fillText('z', x, y - t * 6);
  g2.font = '700 12px sans-serif';
  g2.fillStyle = 'rgba(224,234,255,' + Math.max(0.2, 1 - t / 2.4).toFixed(2) + ')';
  g2.fillText('Z', x + 7, y - 10 - t * 8);
}

/* ═══════════ 말풍선 ═══════════ */
const bubbleEls = new Map();
function hideBubble(e) {
  const key = e.nick || e.id;
  const el = bubbleEls.get(key);
  if (el) { el.remove(); bubbleEls.delete(key); }
}
function positionBubbles(now) {
  const all = [];
  for (const p of S.players.values()) all.push(p);
  if (S.me) all.push(S.me);
  for (const b of S.bots.values()) if (!b.controlled) all.push(b);
  for (const e of all) {
    const key = e.nick || e.id;
    const el = bubbleEls.get(key);
    if (e.bubble && e.bubble.until > now && e._tagY != null) {
      let d = el;
      if (!d) {
        d = document.createElement('div');
        d.className = 'bubble';
        $('#bubbles').appendChild(d);
        bubbleEls.set(key, d);
      }
      if (d.textContent !== e.bubble.txt) d.textContent = e.bubble.txt;
      d.style.display = 'block';
      const bw = d.offsetWidth || 100;
      d.style.left = clamp(sx(e.rx), bw / 2 + 4, VW - bw / 2 - 4) + 'px';
      d.style.top = Math.max(16, e._tagY - 14) + 'px';
    } else if (el) { el.remove(); bubbleEls.delete(key); }
  }
}
function nameColor(nick) {
  let h = 0;
  for (let i = 0; i < nick.length; i++) h = (h * 31 + nick.charCodeAt(i)) % 997;
  return NAME_COLORS[h % NAME_COLORS.length];
}

/* ═══════════ 채팅 ═══════════ */
function appendChat(nick, txt, ts) {
  const log = $('#log');
  const ph = document.getElementById('ph');
  if (ph) ph.remove();
  const d = document.createElement('div');
  d.className = 'ln';
  const t = new Date(ts || Date.now());
  const hh = String(t.getHours()).padStart(2, '0'), mm = String(t.getMinutes()).padStart(2, '0');
  const crown = nick === '이솜' ? '👑' : nick === '하쿠' ? '🐉' : '';
  d.innerHTML = crown + '<b style="color:' + nameColor(nick) + '">' + esc(nick) + '</b> ' + esc(txt) +
    ' <span style="color:#7a5a44;font-size:9px">' + hh + ':' + mm + '</span>';
  log.appendChild(d);
  trimLog();
  log.scrollTop = log.scrollHeight;
}
function sys(txt) {
  const log = $('#log');
  const d = document.createElement('div');
  d.className = 'ln sys';
  d.textContent = '· ' + txt;
  log.appendChild(d);
  trimLog();
  log.scrollTop = log.scrollHeight;
}
function trimLog() {
  const log = $('#log');
  while (log.children.length > 90) log.removeChild(log.firstChild);
}
function renderChat() {
  $('#log').innerHTML = '';
  (S.chat || []).forEach((m) => appendChat(m.nick, m.txt, m.ts));
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function sendChat() {
  const el = $('#msg');
  const txt = el.value.trim();
  if (!txt || !S.me) return;
  send({ t: 'chat', txt });
  el.value = '';
  el.blur();
}
$('#send').addEventListener('click', sendChat);
$('#msg').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });
let chatFolded = false;
$('#chatFold').addEventListener('click', () => {
  chatFolded = !chatFolded;
  $('#chatPanel').style.flexBasis = chatFolded ? '19px' : '168px';
  $('#log').classList.toggle('hidden', chatFolded);
  $('#inputRow').classList.toggle('hidden', chatFolded);
  $('#chatFold').textContent = chatFolded ? '펴기' : '접기';
  setTimeout(resize, 60);
});

function updateBadge() {
  const n = [...S.players.values()].filter((p) => !p.sleeping).length + (S.me && !S.me.sleeping ? 1 : 0);
  $('#online').textContent = n + '명';
}

/* ═══════════ 역할별 도구 ═══════════ */
function applyRole() {
  const role = S.role || '';
  const isSomi = role === 'somi';
  const isHaku = role === 'haku';
  const anyTool = isSomi || isHaku;
  $('#tools').classList.toggle('hidden', !anyTool);
  $('#btnDojo').classList.toggle('hidden', !isHaku);
  $('#btnBgm').classList.toggle('hidden', !isHaku);
  $('#btnInvite').classList.toggle('hidden', !isSomi);
  $('#btnDeco').classList.toggle('hidden', !isSomi);
  if (!isSomi && S.edit) setEdit(false);
}

/* ═══════════ 도감 (하쿠) ═══════════ */
function buildDojo() {
  const grid = $('#dojoGrid');
  grid.innerHTML = '';
  ['chihiro', 'noface', 'soot', 'lin', 'haku'].forEach((id) => {
    const s = SPR[id];
    if (!s) return;
    const card = document.createElement('div');
    card.className = 'dojoCard';
    card.dataset.char = id;
    const cv = mk(s.w, s.h);
    cv.getContext('2d').drawImage(s.img, 0, 0, s.w, s.h);
    card.appendChild(cv);
    const nm = document.createElement('i');
    nm.textContent = BOTNAME[id];
    card.appendChild(nm);
    const btn = document.createElement('button');
    btn.textContent = '소환';
    btn.addEventListener('click', () => {
      const cur = [...S.bots.values()].find((b) => b.char === id && b.mode === 'test');
      if (cur) send({ t: 'bot_remove', id: cur.id });
      else send({ t: 'bot_spawn', char: id });
    });
    card.appendChild(btn);
    grid.appendChild(card);
  });
  refreshDojoButtons();
}
function refreshDojoButtons() {
  document.querySelectorAll('.dojoCard').forEach((card) => {
    const id = card.dataset.char;
    const on = [...S.bots.values()].some((b) => b.char === id && b.mode === 'test');
    card.classList.toggle('on', on);
    card.querySelector('button').textContent = on ? '해제' : '소환';
  });
}
$('#btnDojo').addEventListener('click', () => { buildDojo(); $('#dojo').classList.remove('hidden'); });
$('#dojoClose').addEventListener('click', () => $('#dojo').classList.add('hidden'));

/* ═══════════ 친구 초대 (이솜) ═══════════ */
function buildInvite() {
  const row = $('#inviteRow');
  row.innerHTML = '';
  ['chihiro', 'lin', 'noface', 'soot'].forEach((id) => {
    const s = SPR[id];
    if (!s) return;
    const card = document.createElement('div');
    card.className = 'icard';
    card.dataset.char = id;
    const cv = mk(s.w, s.h);
    cv.getContext('2d').drawImage(s.img, 0, 0, s.w, s.h);
    card.appendChild(cv);
    const b = document.createElement('b'); b.textContent = BOTNAME[id]; card.appendChild(b);
    const i = document.createElement('i'); i.textContent = BOTDESC[id] || ''; card.appendChild(i);
    const btn = document.createElement('button');
    btn.textContent = '초대하기';
    btn.addEventListener('click', () => {
      const on = [...S.bots.values()].some((x) => x.char === id && x.mode === 'invite');
      if (on) send({ t: 'bot_remove', id: on.id });
      else send({ t: 'bot_spawn', char: id });
    });
    card.appendChild(btn);
    row.appendChild(card);
  });
  refreshInviteCards();
}
function refreshInviteCards() {
  const row = $('#inviteRow');
  const cards = [...row.children];
  const state = cards.map((card) => {
    const id = card.dataset.char;
    const on = [...S.bots.values()].find((b) => b.char === id && b.mode === 'invite');
    return { card, on };
  });
  state.sort((a, b) => (a.on ? 1 : 0) - (b.on ? 1 : 0));
  state.forEach(({ card, on }) => {
    row.appendChild(card);
    card.classList.toggle('done', !!on);
    card.querySelector('button').textContent = on ? '초대됨' : '초대하기';
    card.querySelector('button').disabled = !!on;
  });
}
$('#btnInvite').addEventListener('click', () => {
  const open = $('#invite').classList.toggle('open');
  $('#btnInvite').classList.toggle('on', open);
});
$('#inviteClose').addEventListener('click', () => {
  $('#invite').classList.remove('open');
  $('#btnInvite').classList.remove('on');
});

/* ═══════════ 방 꾸미기 (이솜) ═══════════ */
const DECO_ORDER = ['cushion', 'table', 'lamp', 'plant', 'shelf', 'bear'];
function buildDecoBar() {
  const row = $('#decoRow');
  row.innerHTML = '';
  DECO_ORDER.forEach((type) => {
    const b = document.createElement('button');
    b.className = 'fchip';
    b.textContent = FURN[type].label;
    b.addEventListener('click', () => {
      const wx = clamp(S.cam.x + VW / ZOOM / 2, WORLD.minX, WORLD.maxX);
      const wy = clamp(S.cam.y + VH / ZOOM * 0.62, WORLD.minY + 40, WORLD.maxY);
      let spot = walkable(wx, wy) ? { x: wx, y: wy } : findSpot(wx, wy);
      /* 새 가구는 서로 겹치지 않게 조금씩 비켜 놓는다 */
      for (let k = 0; k < 8; k++) {
        const tx = spot.x + (Math.random() * 120 - 60), ty = spot.y + (Math.random() * 80 - 40);
        const clash = S.furn.some((f) => dist(f.x, f.y, tx, ty) < 70);
        const near = charList().some((c) => dist(c.e.rx, c.e.ry, tx, ty) < 66);
        if (!clash && !near && walkable(tx, ty)) { spot = { x: tx, y: ty }; break; }
      }
      send({ t: 'furn_add', type, x: Math.round(spot.x), y: Math.round(spot.y) });
    });
    row.appendChild(b);
  });
}
function setEdit(on) {
  S.edit = on;
  S.sel = null;
  if (S.drag) endDrag();
  $('#decoBar').classList.toggle('hidden', !on);
  $('#pad').classList.toggle('hidden', on);
  $('#btnDeco').classList.toggle('on', on);
  $('#btnDeco').textContent = on ? '🛋️ 꾸미기 중' : '🛋️ 방 꾸미기';
  if (on) buildDecoBar();
}
$('#btnDeco').addEventListener('click', () => setEdit(!S.edit));
$('#decoRot').addEventListener('click', () => {
  const f = S.furn.find((x) => x.id === S.sel);
  if (!f) return;
  f.rot = (f.rot + 1) % 4;
  send({ t: 'furn_rot', id: f.id, rot: f.rot });
});
$('#decoDel').addEventListener('click', () => {
  const f = S.furn.find((x) => x.id === S.sel);
  if (!f) return;
  S.furn = S.furn.filter((x) => x.id !== f.id);
  S.sel = null;
  send({ t: 'furn_del', id: f.id });
});
$('#decoDone').addEventListener('click', () => setEdit(false));

/* ═══════════ 배경 음악 ═══════════ */
const BGM = {
  ac: null, master: null, timer: null, step: 0, audio: null, custom: false,
  ensure() {
    if (this.ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ac = new AC();
    this.master = this.ac.createGain();
    this.master.gain.value = S.vol * 0.42;
    const lp = this.ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2400;
    const delay = this.ac.createDelay(1.0);
    delay.delayTime.value = 0.3;
    const fb = this.ac.createGain(); fb.gain.value = 0.24;
    this.master.connect(lp); lp.connect(this.ac.destination);
    this.master.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(lp);
  },
  start() {
    this.ensure();
    if (!this.ac) return;
    if (this.ac.state === 'suspended') this.ac.resume();
    if (this.custom) { this.playCustom(); return; }
    if (this.timer) return;
    this.step = 0;
    this.timer = setInterval(() => this.tick(), 470);
  },
  note(freq, when, dur, gain, type) {
    const ac = this.ac;
    if (!ac) return;
    const o = ac.createOscillator();
    const o2 = ac.createOscillator();
    const gn = ac.createGain();
    o.type = type || 'sine';
    o2.type = 'triangle';
    o.frequency.value = freq;
    o2.frequency.value = freq * 2.004;
    gn.gain.setValueAtTime(0.0001, when);
    gn.gain.exponentialRampToValueAtTime(gain, when + 0.012);
    gn.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    const g2n = ac.createGain();
    g2n.gain.value = 0.22;
    o.connect(gn); o2.connect(g2n); g2n.connect(gn);
    gn.connect(this.master);
    o.start(when); o2.start(when);
    o.stop(when + dur + 0.05); o2.stop(when + dur + 0.05);
  },
  tick() {
    const ac = this.ac;
    if (!ac || ac.state !== 'running') return;
    if (this.audio && !this.audio.paused) return;
    const t = ac.currentTime + 0.05;
    const night = SKY.phase === 'night';
    const scale = night ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    const root = night ? 146.83 : 164.81;
    this.step++;
    /* 멜로디 */
    if (Math.random() < 0.78) {
      const oct = Math.random() < 0.28 ? 2 : 1;
      const deg = scale[Math.floor(Math.random() * scale.length)];
      const freq = root * Math.pow(2, (deg + 12 * (oct - 1)) / 12);
      this.note(freq, t, 1.4 + Math.random() * 0.8, 0.085, 'sine');
      if (Math.random() < 0.2) this.note(freq * 2, t + 0.23, 1.0, 0.03, 'sine');
    }
    /* 낮은 패드 */
    if (this.step % 8 === 0) {
      this.note(root / 2, t, 3.6, 0.05, 'sine');
      this.note(root * 0.75, t + 0.12, 3.2, 0.03, 'sine');
    }
    /* 종소리 */
    if (this.step % 16 === 3) {
      const freq = root * Math.pow(2, (scale[2] + 24) / 12);
      this.note(freq, t, 2.2, 0.028, 'sine');
    }
  },
  setVolume(v) {
    S.vol = v;
    if (this.master) this.master.gain.value = v * 0.42;
    if (this.audio) this.audio.volume = v;
  },
  playCustom() {
    if (!this.audio) return;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.audio.volume = S.vol;
    this.audio.play().catch(() => {});
  }
};

function tryBgm() {
  if (S.bgmVer) loadCustomBgm();
}
function loadCustomBgm() {
  const ver = S.bgmVer || Date.now();
  if (!BGM.audio) {
    BGM.audio = new Audio();
    BGM.audio.loop = true;
    BGM.audio.preload = 'auto';
  }
  BGM.audio.src = '/api/bgm?v=' + ver;
  BGM.custom = true;
  if (BGM.timer) { clearInterval(BGM.timer); BGM.timer = null; }
  BGM.audio.volume = S.vol;
  BGM.audio.play().catch(() => {});
}
$('#bgmFile').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  sys('BGM 올리는 중…');
  try {
    const buf = await f.arrayBuffer();
    const r = await fetch('/api/bgm', { method: 'POST', headers: { 'content-type': f.type || 'audio/mpeg' }, body: buf });
    const j = await r.json();
    if (j && j.ok) sys('BGM을 바꿨어요 (' + Math.round(j.size / 1024) + 'KB)');
    else sys('BGM을 올리지 못했어요');
  } catch (err) { sys('BGM을 올리지 못했어요'); }
});
$('#btnBgm').addEventListener('click', () => $('#bgmFile').click());

/* ═══════════ 볼륨 ═══════════ */
function paintVolume() {
  const v = Math.round(S.vol * 100);
  $('#vol').value = String(v);
  $('#volBtn').textContent = (S.vol <= 0.005 || S.muted) ? '🔇' : S.vol < 0.34 ? '🔉' : '🔊';
}
(function initVolume() {
  let v = 0.55;
  try { const s = localStorage.getItem('somi.vol'); if (s !== null) v = clamp(parseFloat(s), 0, 1); } catch (e) {}
  S.vol = isNaN(v) ? 0.55 : v;
  paintVolume();
})();
$('#vol').addEventListener('input', (e) => {
  S.vol = clamp(parseInt(e.target.value, 10) / 100, 0, 1);
  S.muted = S.vol <= 0.005;
  BGM.setVolume(S.vol);
  paintVolume();
  try { localStorage.setItem('somi.vol', String(S.vol)); } catch (e) {}
  if (S.vol > 0) BGM.start();
});
$('#volBtn').addEventListener('click', () => {
  S.muted = !S.muted;
  const target = S.muted ? 0 : 0.55;
  S.vol = target;
  BGM.setVolume(target);
  paintVolume();
  try { localStorage.setItem('somi.vol', String(target)); } catch (e) {}
  if (target > 0) BGM.start();
});

/* ═══════════ 로그인 · 캐릭터 ═══════════ */
function readProfile() {
  try { const v = JSON.parse(localStorage.getItem('somi.profile') || 'null'); return v && v.nick && v.pw ? v : null; }
  catch (e) { return null; }
}
function writeProfile(nick, pw) {
  try { localStorage.setItem('somi.profile', JSON.stringify({ nick, pw })); } catch (e) {}
}
function hideScreens() { $('#login').classList.add('hidden'); $('#create').classList.add('hidden'); $('#claim').classList.add('hidden'); }
function loginErr(t) { $('#lErr').textContent = t; }
function createErr(t) { $('#crErr').textContent = t; }

$('#lGo').addEventListener('click', () => {
  const nick = $('#lNick').value.trim();
  const pw = $('#lPw').value.trim();
  if (!nick) return loginErr('닉네임을 적어 주세요.');
  if (!/^\d{4}$/.test(pw)) return loginErr('비밀번호는 숫자 4자리예요.');
  loginErr('');
  S.pending = { nick, pw };
  S.claimSomi = 0;
  writeProfile(nick, pw);
  BGM.ensure();
  connect(nick, pw);
});
$('#lPw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lGo').click(); });
$('#claimYes').addEventListener('click', () => {
  S.claimSomi = 1;
  S.pending.nick = '이솜';
  $('#claim').classList.add('hidden');
  showCreate();
});
$('#claimNo').addEventListener('click', () => {
  S.claimSomi = 0;
  $('#claim').classList.add('hidden');
  /* '이솜' 이라고 적었는데 아니라면 다른 닉네임으로 */
  if (S.pending.nick === '이솜') {
    S.pending.nick = '';
    $('#lNick').value = '';
    $('#login').classList.remove('hidden');
    loginErr('주인공이 아니라면 다른 닉네임으로 들어와 주세요.');
    return;
  }
  showCreate();
});

/* 랜덤 조합 */
const RAND = { gender: 'girl', kit: 'girl1', hair: null, outfit: null };
const HAIR_HUES = [null, 12, 28, 45, 150, 205, 265, 330];
const OUTFIT_HUES = [null, 0, 30, 60, 120, 185, 240, 300];
const HAIR_CSS = ['#3a2a20', '#c2692e', '#8a4a2c', '#d9a83a', '#3f8a6a', '#3f5fa0', '#7a4aa0', '#c05a86'];
const OUTFIT_CSS = ['#b98a5e', '#c0503f', '#d08a3a', '#c8b84a', '#4f8a58', '#3f7fa0', '#5a5fa8', '#a050a0'];

function drawRandPreview() {
  if (!ready) return;
  RAND.kit = RAND.gender === 'girl' ? (RAND.kit.startsWith('girl') ? RAND.kit : 'girl1')
    : (RAND.kit.startsWith('boy') ? RAND.kit : 'boy1');
  const cv = variant(RAND.kit, RAND.hair, RAND.outfit);
  const out = $('#randPrev');
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, out.width, out.height);
  const scale = Math.min(out.width / cv.width, out.height / cv.height);
  const w = cv.width * scale, h = cv.height * scale;
  c.drawImage(cv, (out.width - w) / 2, out.height - h, w, h);
}
function reroll() {
  const pool = RAND.gender === 'girl' ? ['girl1', 'girl2'] : ['boy1', 'boy2'];
  RAND.kit = pool[Math.floor(Math.random() * pool.length)];
  RAND.hair = HAIR_HUES[Math.floor(Math.random() * HAIR_HUES.length)];
  RAND.outfit = OUTFIT_HUES[Math.floor(Math.random() * OUTFIT_HUES.length)];
  syncSwatches();
  drawRandPreview();
}
function syncSwatches() {
  document.querySelectorAll('#hairRow .sw').forEach((el, i) => el.classList.toggle('sel', HAIR_HUES[i] === RAND.hair));
  document.querySelectorAll('#outfitRow .sw').forEach((el, i) => el.classList.toggle('sel', OUTFIT_HUES[i] === RAND.outfit));
}
$('#reroll').addEventListener('click', reroll);
document.querySelectorAll('.genders button').forEach((b) => {
  b.addEventListener('click', () => {
    RAND.gender = b.dataset.g;
    document.querySelectorAll('.genders button').forEach((x) => x.classList.toggle('sel', x === b));
    RAND.kit = RAND.gender === 'girl' ? 'girl1' : 'boy1';
    reroll();
  });
});
(function buildSwatches() {
  const h = $('#hairRow'), o = $('#outfitRow');
  HAIR_HUES.forEach((hue, i) => {
    const d = document.createElement('div');
    d.className = 'sw';
    d.style.background = HAIR_CSS[i];
    d.addEventListener('click', () => { RAND.hair = hue; syncSwatches(); drawRandPreview(); });
    h.appendChild(d);
  });
  OUTFIT_HUES.forEach((hue, i) => {
    const d = document.createElement('div');
    d.className = 'sw';
    d.style.background = OUTFIT_CSS[i];
    d.addEventListener('click', () => { RAND.outfit = hue; syncSwatches(); drawRandPreview(); });
    o.appendChild(d);
  });
})();

/* 탭 */
document.querySelectorAll('.tabs button').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('sel', x === b));
    ['rand', 'face', 'cut'].forEach((k) => $('#tab-' + k).classList.toggle('hidden', k !== b.dataset.tab));
    S.tab = b.dataset.tab;
  });
});

/* 사진 처리 도구 */
function loadImgFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}
function faceCrop(img, size) {
  const side = Math.min(img.width, img.height);
  const sx0 = (img.width - side) / 2;
  const sy0 = Math.max(0, Math.min(img.height - side, img.height * 0.06));
  const cv = mk(size, size);
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = true;
  c.drawImage(img, sx0, sy0, side, side, 0, 0, size, size);
  return cv;
}
function drawPreviewInto(sel, sprCv) {
  const out = $(sel);
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, out.width, out.height);
  if (!sprCv) return;
  const scale = Math.min(out.width / sprCv.width, out.height / sprCv.height);
  const w = sprCv.width * scale, h = sprCv.height * scale;
  c.drawImage(sprCv, (out.width - w) / 2, out.height - h, w, h);
}
let faceThumbCanvas = null, faceSpr = null;
async function handleFaceFile(file) {
  try {
    const img = await loadImgFile(file);
    faceThumbCanvas = faceCrop(img, 128);
    faceSpr = composeFace(RAND.kit, faceThumbCanvas);
    drawPreviewInto('#facePrev', faceSpr);
    $('#faceOk').disabled = false;
    $('#faceMsg').textContent = '마음에 들면 확인을 눌러 주세요';
  } catch (e) {
    $('#faceMsg').textContent = '사진을 읽지 못했어요. 다른 사진으로 해 주세요.';
  }
}
$('#camBtn').addEventListener('click', () => $('#camIn').click());
$('#faceBtn').addEventListener('click', () => $('#faceIn').click());
$('#camIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleFaceFile(f); });
$('#faceIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleFaceFile(f); });
$('#faceOk').addEventListener('click', () => {
  if (!faceThumbCanvas) return;
  S.faceData = faceThumbCanvas.toDataURL('image/jpeg', 0.84);
  $('#faceMsg').textContent = '확인! 이 얼굴로 아지트에 갈게요';
});
$('#faceAgain').addEventListener('click', () => {
  faceThumbCanvas = null; faceSpr = null; S.faceData = null;
  $('#faceOk').disabled = true;
  drawPreviewInto('#facePrev', null);
  $('#faceMsg').textContent = '얼굴이 잘 보이게 찍어 주세요';
  $('#camIn').click();
});

/* 사진 누끼 */
function cutout(img) {
  const maxSide = 420;
  const k = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const cv = mk(w, h);
  const c = cv.getContext('2d');
  c.drawImage(img, 0, 0, w, h);
  const idata = c.getImageData(0, 0, w, h);
  const d = idata.data;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const pushIfBg = (x, y, r0, g0, b0) => {
    const i = y * w + x;
    if (seen[i]) return;
    const p = i * 4;
    const a = d[p + 3];
    const dr = d[p] - r0, dg = d[p + 1] - g0, db = d[p + 2] - b0;
    if (a < 26 || (dr * dr + dg * dg + db * db) < 30 * 30) {
      seen[i] = 1; stack.push([x, y]);
    }
  };
  for (let x = 0; x < w; x++) { pushIfBg(x, 0, d[(0 * w + x) * 4], d[(0 * w + x) * 4 + 1], d[(0 * w + x) * 4 + 2]); pushIfBg(x, h - 1, d[((h - 1) * w + x) * 4], d[((h - 1) * w + x) * 4 + 1], d[((h - 1) * w + x) * 4 + 2]); }
  for (let y = 0; y < h; y++) { pushIfBg(0, y, d[(y * w) * 4], d[(y * w) * 4 + 1], d[(y * w) * 4 + 2]); pushIfBg(w - 1, y, d[(y * w + w - 1) * 4], d[(y * w + w - 1) * 4 + 1], d[(y * w + w - 1) * 4 + 2]); }
  let removed = 0;
  while (stack.length) {
    const [x, y] = stack.pop();
    const i = (y * w + x) * 4;
    d[i + 3] = 0;
    removed++;
    const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
    if (x > 0) pushIfBg(x - 1, y, r0, g0, b0);
    if (x < w - 1) pushIfBg(x + 1, y, r0, g0, b0);
    if (y > 0) pushIfBg(x, y - 1, r0, g0, b0);
    if (y < h - 1) pushIfBg(x, y + 1, r0, g0, b0);
  }
  c.putImageData(idata, 0, 0);
  /* 잘라내기 */
  let minX = w, minY = h, maxX = 0, maxY = 0, any = false;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 40) {
        any = true;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (!any) { minX = 0; minY = 0; maxX = w - 1; maxY = h - 1; }
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  const targetH = 196;
  const nw = Math.max(1, Math.round(bw * targetH / bh));
  const out = mk(nw, targetH);
  const oc = out.getContext('2d');
  oc.imageSmoothingEnabled = true;
  oc.drawImage(cv, minX, minY, bw, bh, 0, 0, nw, targetH);
  /* 팔레트 정리 */
  const od = oc.getImageData(0, 0, nw, targetH);
  const odata = od.data;
  for (let i = 0; i < odata.length; i += 4) {
    for (let kk = 0; kk < 3; kk++) {
      let v = odata[i + kk];
      v = Math.round((v + 14) / 28) * 28;
      odata[i + kk] = clamp(v + 4, 0, 255);
    }
  }
  oc.putImageData(od, 0, 0);
  return out;
}
let cutCanvas = null;
async function handleCutFile(file) {
  try {
    const img = await loadImgFile(file);
    cutCanvas = cutout(img);
    drawPreviewInto('#cutPrev', cutCanvas);
    $('#cutMsg').textContent = '배경을 지우고 캐릭터를 만들었어요 (다른 사진을 넣어도 돼요)';
  } catch (e) {
    $('#cutMsg').textContent = '사진을 읽지 못했어요.';
  }
}
$('#cutBtn').addEventListener('click', () => $('#cutIn').click());
$('#cutIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleCutFile(f); });

/* 만들기 화면 */
function showCreate() {
  $('#login').classList.add('hidden');
  $('#claim').classList.add('hidden');
  $('#create').classList.remove('hidden');
  $('#crWho').textContent = (S.claimSomi ? '👑 이솜' : S.pending.nick) + ' 의 캐릭터';
  $('#lErr').textContent = '';
  drawRandPreview();
}
$('#crBack').addEventListener('click', () => {
  $('#create').classList.add('hidden');
  $('#login').classList.remove('hidden');
});
$('#crGo').addEventListener('click', () => {
  const tab = S.tab || 'rand';
  let prof = null;
  if (tab === 'face') {
    if (!S.faceData) return createErr('얼굴 사진을 먼저 찍어 주세요.');
    prof = { kind: 'face', kit: RAND.kit, face: S.faceData };
  } else if (tab === 'cut') {
    if (!cutCanvas) return createErr('사진을 먼저 넣어 주세요.');
    prof = { kind: 'cut', img: cutCanvas.toDataURL('image/png') };
  } else {
    prof = { kind: 'kit', kit: RAND.kit, hair: RAND.hair, outfit: RAND.outfit };
  }
  createErr('');
  writeProfile(S.pending.nick, S.pending.pw);
  S.pending.prof = prof;
  connect(S.pending.nick, S.pending.pw, prof, 'register', S.claimSomi);
});

/* 로그아웃 */
$('#logout').addEventListener('click', () => {
  if (S.me) send({ t: 'bye', role: S.role });
  S.logout = true;
  localStorage.removeItem('somi.profile');
  setTimeout(() => {
    try { S.ws && S.ws.close(); } catch (e) {}
    location.reload();
  }, 260);
});

/* ═══════════ 시작 그림 ═══════════ */
function drawLoginArt() {
  const c = document.getElementById('loginArt');
  if (!c) return;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const W = c.width, H = c.height;
  for (let y = 0; y < H; y++) {
    const t = y / H;
    x.fillStyle = 'rgb(' + Math.round(8 + t * 18) + ',' + Math.round(16 + t * 34) + ',' + Math.round(38 + t * 54) + ')';
    x.fillRect(0, y, W, 1);
  }
  for (let i = 0; i < 44; i++) {
    const sxx = (Math.sin(i * 37.1) * 0.5 + 0.5) * W, syy = (Math.sin(i * 91.7) * 0.5 + 0.5) * H * 0.6;
    x.fillStyle = i % 5 ? 'rgba(210,230,255,.55)' : '#ffffff';
    x.fillRect(Math.round(sxx), Math.round(syy), 1, 1);
  }
  const mx = W - 54, my = 15, mr = 10;
  x.fillStyle = 'rgba(250,246,220,.10)'; x.beginPath(); x.arc(mx, my, mr + 8, 0, 7); x.fill();
  x.fillStyle = '#fdf7dc'; x.beginPath(); x.arc(mx, my, mr, 0, 7); x.fill();
  x.fillStyle = '#fffbee'; x.beginPath(); x.arc(mx - 1, my - 1, mr - 3, 0, 7); x.fill();
  x.fillStyle = '#0d2136'; x.fillRect(0, H - 11, W, 11);
  for (let i = 0; i < 14; i++) {
    x.fillStyle = 'rgba(240,240,205,' + (0.10 + (i % 3) * 0.05) + ')';
    x.fillRect(mx - 6 + Math.round(Math.sin(i) * 3), H - 9 + i, 4 + (i % 4) * 2, 1);
  }
  x.fillStyle = '#7a2219'; x.fillRect(16, 7, 12, H - 7);
  x.fillStyle = '#a53a29'; x.fillRect(17, 7, 4, H - 7);
  x.fillStyle = '#2a1810'; x.fillRect(0, 5, W, 4);
  const lx = 46, ly = 25;
  x.fillStyle = 'rgba(255,170,80,.18)'; x.beginPath(); x.arc(lx, ly, 15, 0, 7); x.fill();
  x.fillStyle = '#e6933c'; x.beginPath(); x.ellipse(lx, ly, 7, 8, 0, 0, 7); x.fill();
  x.fillStyle = '#c06a24';
  for (let i = -6; i <= 6; i += 3) x.fillRect(lx - 6, ly + i, 12, 1);
  x.fillStyle = '#2b1b12'; x.fillRect(lx - 3, ly - 11, 6, 3); x.fillRect(lx - 3, ly + 8, 6, 3);
}

/* ═══════════ 부팅 ═══════════ */
resize();
(function fitViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const fit = () => {
    document.documentElement.style.setProperty('--vvh', Math.round(vv.height) + 'px');
    resize();
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
})();
drawLoginArt();
/* 처음엔 밤 → 지금 시각으로 */
SKY.phase = phaseNow();
refreshWeather();
setInterval(refreshWeather, 18 * 60 * 1000);
requestAnimationFrame(loop);
(function boot() {
  const saved = readProfile();
  if (saved) {
    $('#lNick').value = saved.nick;
    $('#lPw').value = saved.pw;
    S.pending = { nick: saved.nick, pw: saved.pw };
    connect(saved.nick, saved.pw);
  }
})();
})();
