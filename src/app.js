/* 솜이 아지트 · 클라이언트 (v3) */
(function () {
'use strict';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

const WORLD = { W: 1160, H: 1260, FLOOR: 380, minX: 44, maxX: 1116, minY: 400, maxY: 1212 };
const MAP = buildMap(WORLD.W, WORLD.H, WORLD.FLOOR);
/* 바깥 맵 (밤의 온천 거리 · 붉은 다리) : 다실의 2배 크기 */
/* 바깥 필드 : v16 4640×2520 → v42 : 6560×3560 (면적 2배 — 4640×2520 의 2배 넓이) */
const OUTWORLD = { W: 6560, H: 3560, FLOOR: 1272, minX: 70, maxX: 6490, minY: 1296, maxY: 3440 };
let OMAP = buildOutside(OUTWORLD.W, OUTWORLD.H, OUTWORLD.FLOOR);
window.__somiOut = () => OMAP;   /* 검증·디버깅용 (바깥 지도 사본을 다시 만들 수 있으므로 함수로 준다) */
/* v19 : 안전지대는 가로(safeRx) × 세로(safeRy) 타원 — 크기가 바뀌면 결계를 다시 그린다 (한 번만 다시 만든다) */
function fieldSafeX(R) {
  const n = Number(R && R.safeRx);
  /* v47 : 상한 해제 — 최소 1px 안전선만 둔다 */
  return Math.max(1, Math.floor(Number.isFinite(n) && n > 0 ? n : (Number(R && R.safeR) || 410)));
}
function fieldSafeY(R) {
  const n = Number(R && R.safeRy);
  /* v47 : 상한 해제 — 최소 1px 안전선만 둔다 */
  return Math.max(1, Math.floor(Number.isFinite(n) && n > 0 ? n : (Number(R && R.safeR) || 410)));
}
function applySafeSize(rx, ry) {
  /* v47 : 상한 해제 — 최소 1px 안전선만 둔다 */
  const wantX = Math.max(1, Math.floor(Number(rx) || 410));
  const wantY = Math.max(1, Math.floor(Number(ry) || 410));
  if (OMAP.safe && OMAP.safe.rx === wantX && OMAP.safe.ry === wantY) return;
  OUT2.SAFE = safeGeom(wantX, wantY, OUT2.DOOR.y + OUT2.DOOR.h);
  OMAP = buildOutside(OUTWORLD.W, OUTWORLD.H, OUTWORLD.FLOOR);
  if (S.scene === 'out') zoneKind = '';
}
/* 예전 한 값(safeR)만 있던 설정과도 호환 */
function applySafeRadius(r) { applySafeSize(r, r); }
function applyFieldSafe(R) { applySafeSize(fieldSafeX(R), fieldSafeY(R)); }
/* v18 : 다실·필드 가로 시야 분리 — 화면 폭이 달라도 논리 시야는 설정값(px)으로 고정 */
function viewWidth() {
  const R = S.field || {};
  const n = S.scene === 'out' ? (Number(R.outView) || 1160) : (Number(R.roomView) || 860);
  /* v47 : 상한 해제 — 최소 1px 안전선만 둔다 */
  return Math.max(1, Math.floor(n));
}
function applyViewZoom() {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.floor(VW * dpr);
  canvas.height = Math.floor(VH * dpr);
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  /* v47 : 시야 설정값을 그대로 반영한다 (상한 해제, viewWidth 는 최소 1) */
  ZOOM = VW / viewWidth();
}
const OUT_SPAWN = { x: 3280, y: 3250 };      /* 바깥 입구 문 앞 (원형 안전 구역 안) */
const curWorld = () => (S.scene === 'out' ? OUTWORLD : WORLD);
const curMap = () => (S.scene === 'out' ? OMAP : MAP);

const BOTDESC = { chihiro: '포니테일 소녀', lin: '탕집 언니',
  noface: '가까이서 터치 → 5분마다 별 1개를 뿌려요', soot: '작고 부지런한 친구',
  dalgu: '가까이 다가가면 밥·간식 버튼 / 가까이서 터치 → 산책 · 밥먹이기',
  koko: '가까이 다가가면 먹이 버튼 → 풀잎(🍀) 위로 올라가 먹어요', fubao: '동글동글 아기 판다',
  chiikawa: '눈망울 촉촉한 작은 친구', hachiware: '씩씩하고 다정한 파란 가르마', usagi: '자유로운 영혼 노란 토끼' };
/* 그림이 원래 바라보는 방향 (하쿠 그림은 왼쪽을 보고 그려져 있어 좌·우가 뒤집히지 않게 한다) */
const SPR_FACING = { haku: 'left' };
const NAME_COLORS = ['#ffb3c8', '#ffd98a', '#9be3b4', '#a9c9ff', '#e0b0ff', '#ffc09b'];

const S = {
  ws: null, online: false, me: null, players: new Map(), bots: new Map(), chat: [], furn: [],
  starMap: new Map(), notes: [], chars: [], invites: [], rank: [], myStars: 0,
  counts: { bots: 0, online: 0, sleeping: 0, ai: 0 },
  cam: { x: 0, y: 0 }, target: null, held: new Set(), keys: new Set(),
  joined: false, lastSend: 0, logout: false, role: '',
  pending: { nick: '', pw: '', invite: '' }, claimSomi: 0, meta: { somi: false },
  edit: false, sel: null, drag: null, edge: 0,
  vol: 0.55, muted: false, bgmVer: 0, phase: '',
  pickSent: new Set(), pickAt: new Map(), train: null, trainNext: 0, falling: [], emo: new Map(),
  tab: 'rand', changeMode: false, adminStars: [], adminUsers: [], adminBots: [], adminInvites: [],
  /* v5 */
  skills: [], skillMatrix: null, myFriends: [], aiInvites: [], aiPending: [],
  aiMode: null, aiUntil: 0, aiSel: 'asrarada', aiDay: 0, pickSleep: 0, friendCut: null,
  joinCode: '', joinSomi: false,
  /* v6 */
  scene: 'in', outStars: [], outBan: 0, outHits: 0, outInv: 0, outGain: 0, outDay: '',
  posIn: null, yokai: [], tut: 1, tutRel: '', tutKind: '', tutStep: 0, tutPreview: false,
  outFx: [], outPop: null, outFlash: 0, outTrips: 0, outTripMax: 0, starRules: null, starStats: null,
  outKnock: null, outLock: 0, shakeT0: 0, shakeDur: 0, shakeAmp: 0,
  tutTimers: [], joy: { x: 0, y: 0, on: false }, joyId: null, secretSeen: [], photoData: '', sleepDrag: null,
  /* v16 */
  field: null, fieldSkills: { teleport: 0, return: 0, invis: 0 }, seat: {}, absorb: [], invisUntil: 0,
  bossSwing: [], bossNear: 0, dog: {}, botMenu: null, fieldShopMsg: '', yokaiRules: null,
  /* v17 */ elite: [], yokaiSeen: false, strikeFx: [], moveBuf: { dir: 'down', t: 0 }, retRise: null, landedAt: 0,
  /* v44 */ lanterns: [], lanternShots: [],
  /* v18 */ fieldBgmVer: 0, galeUntil: 0, comboPop: null,
  /* v21 */ fieldVolPct: null, tpGhosts: [], tpNote: null,
  /* v26 */ dogLv: {}, dogCfg: null, lossFx: [],
  /* v36 */ petLove: {}, petFx: [], petChipId: ''
};
window.__somi = S;
window.__spriteFor = (e, isBot) => spriteFor(e, !!isBot);
S.map = MAP;

const stage = $('#stage');
const canvas = $('#game');
const g2 = canvas.getContext('2d');
let VW = 390, VH = 600, ZOOM = 1;

/* ═══════════ 화면 크기 · 카메라 ═══════════ */
function resize() {
  const r = stage.getBoundingClientRect();
  VW = Math.max(240, Math.floor(r.width));
  VH = Math.max(240, Math.floor(r.height));
  /* v18 : 다실 860px · 필드 1160px — 하쿠가 [🌉 필드] 에서 각각 바꿀 수 있다 */
  applyViewZoom();
}
window.addEventListener('resize', resize);

function camera() {
  const me = S.me;
  const viewW = VW / ZOOM, viewH = VH / ZOOM;
  let tx, ty;
  const CW = curWorld();
  if (me) { tx = me.rx - viewW / 2; ty = me.ry - viewH * 0.6; }
  else { tx = (CW.W - viewW) / 2; ty = (CW.H - viewH) / 2; }
  if (viewW >= CW.W) tx = (CW.W - viewW) / 2;
  else tx = clamp(tx, 0, CW.W - viewW);
  if (viewH >= CW.H) ty = (CW.H - viewH) / 2;
  else ty = clamp(ty, 0, CW.H - viewH);
  S.cam.x += (tx - S.cam.x) * 0.14;
  S.cam.y += (ty - S.cam.y) * 0.14;
}
/* 화면 흔들림(카메라 셰이크) : 순간마다 sx/sy 가 더해지는 미세 오프셋 */
let SHX = 0, SHY = 0;
const sx = (wx) => (wx - S.cam.x) * ZOOM + SHX;

const sy = (wy) => (wy - S.cam.y) * ZOOM + SHY;
S.sx = sx; S.sy = sy;
Object.defineProperty(S, 'zoom', { get: () => ZOOM });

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
  for (const s of curMap().solids) {
    if (x + hw > s.x && x - hw < s.x + s.w && y + hh > s.y && y - hh < s.y + s.h) return true;
  }
  if (S.scene === 'out') return false;
  for (const f of S.furn) {
    const b = furnBox(f);
    if (!b) continue;
    if (x + hw > b.x && x - hw < b.x + b.w && y + hh > b.y && y - hh < b.y + b.h) return true;
  }
  return false;
}
function walkable(x, y) {
  const CW = curWorld();
  if (x < CW.minX || x > CW.maxX || y < CW.minY || y > CW.maxY) return false;
  return !hitSolid(x, y);
}
/* 몸집이 큰 캐릭터(요괴)용 : 반경을 넣어 벽·물·난간을 확인한다 */
function walkableR(x, y, r) {
  const CW = curWorld();
  const hw = r || 12, hh = (r || 12) * 0.62;
  if (x < CW.minX + hw || x > CW.maxX - hw || y < CW.minY || y > CW.maxY) return false;
  for (const s of curMap().solids) {
    if (x + hw > s.x && x - hw < s.x + s.w && y + hh > s.y && y - hh < s.y + s.h) return false;
  }
  return true;
}
/* 바깥 입구 앞 안전 구역(결계) 안인가 — v16 : 큰 원형 */
function inSafeZone(x, y) {
  if (S.scene !== 'out') return false;
  const SZ = OMAP.safe;
  if (!SZ) return false;
  /* v19 : 서버(worker inFieldSafe)와 똑같은 타원 판정 */
  const rx = SZ.rx || SZ.r, ry = SZ.ry || SZ.r;
  const nx = (x - SZ.cx) / rx, ny = (y - SZ.cy) / ry;
  return nx * nx + ny * ny < 1;
}

function charList() {
  const arr = [];
  const zoneNow = S.scene === 'out' ? 'out' : '';
  for (const p of S.players.values()) if ((!S.me || p.nick !== S.me.nick) && (p.zone || '') === zoneNow) arr.push({ kind: 'p', e: p });
  if (S.scene === 'in') for (const b of S.bots.values()) {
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
    const d = dist(x, y, c.e.rx, c.e.ry);
    if (d < 30) {
      /* v24(3) : 이미 겹쳐 있을 때는 멀어지는 방향으로는 막지 않는다 — 갇혀서 못 움직이는 일 방지 */
      if (me && d > dist(me.x, me.y, c.e.rx, c.e.ry) + 0.01) continue;
      return true;
    }
  }
  return false;
}
/* v21 : 요괴 몸(36px)으로 걸어 들어가지 못하게 한다 — 빠져나오는 방향은 막지 않는다 */
function blockedByYokai(x, y, me) {
  if (S.scene !== 'out' || !me) return false;
  const list = (S.yokai || []).concat(S.elite || [], S.lanterns || []);
  for (const y0 of list) {
    const px = y0.rx === undefined ? y0.x : y0.rx;
    const py = y0.ry === undefined ? y0.y : y0.ry;
    const dNew = dist(x, y, px, py);
    if (dNew >= 34) continue;
    const dOld = dist(me.x, me.y, px, py);
    if (dNew < dOld - 0.01) return true;   /* 더 가까워지는 걸음만 막는다 */
  }
  return false;
}
function moveBy(me, dx, dy) {
  if (dx) { const nx = me.x + dx; if (walkable(nx, me.y) && !blockedByChar(nx, me.y, me) && !blockedByYokai(nx, me.y, me)) me.x = nx; }
  if (dy) { const ny = me.y + dy; if (walkable(me.x, ny) && !blockedByChar(me.x, ny, me) && !blockedByYokai(me.x, ny, me)) me.y = ny; }
}
function separate(me, dt) {
  for (const c of charList()) {
    if (c.e === me) continue;
    const o = c.e;
    const d = dist(me.x, me.y, o.rx, o.ry);
    if (d > 0.01 && d < 31) {
      const push = Math.min(31 - d, 21 * dt + 0.15);
      const nx = me.x + (me.x - o.rx) / d * push;
      const ny = me.y + (me.y - o.ry) / d * push;
      if (walkable(nx, ny)) { me.x = nx; me.y = ny; }
    }
  }
}
/* v24(8) : 방석에 앉은 자리(가구 충돌 상자 안)에서 일어설 때 발을 디딜 수 있는 가까운 빈 자리를 찾는다 */
function standSpot(me, vx, vy) {
  if (walkable(me.x, me.y)) return { x: me.x, y: me.y };
  const base = (vx || vy) ? Math.atan2(vy || 0, vx || 0) : -Math.PI / 2;
  for (let rad = 12; rad <= 90; rad += 8) {
    for (let k = 0; k < 16; k++) {
      const a = base + ((k + 1) / 2) * (k % 2 ? -1 : 1) * (Math.PI / 8);
      const x = me.x + Math.cos(a) * rad, y = me.y + Math.sin(a) * rad * 0.9;
      if (walkable(x, y) && !blockedByChar(x, y, me)) return { x, y };
    }
  }
  return { x: me.x, y: me.y };
}
function standUpSeat(me, vx, vy) {
  if (!S.seat || !S.seat[me.nick]) return;
  delete S.seat[me.nick];
  send({ t: 'seat', furn: '' });
  const sp = standSpot(me, vx, vy);
  me.x = sp.x; me.y = sp.y;
  me.rx = sp.x; me.ry = sp.y;
}

/* ═══════════ 스프라이트 준비 ═══════════ */
let ready = false;
initSprites().then(() => { ready = true; drawRandPreview(); buildAdminArts(); });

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
  } catch (e) {}
}

/* ═══════════ 네트워크 ═══════════ */
let lastReconnect = 0;
let lastOfflineToast = 0;
let netHideTimer = 0;
/* v24(14) : 좀비 WebSocket 감지 — 마지막 서버 메시지 수신 시각 · 마지막 핑 시각 */
let lastMsgAt = 0;
let pingAt = 0;
let pongWaitTimer = 0;
function netBanner(txt, show, sticky) {
  const el = $('#netBanner');
  const t = $('#netBannerTxt');
  if (!el || !t) return;
  clearTimeout(netHideTimer);
  if (!show) { el.classList.add('hidden'); return; }
  t.textContent = txt;
  el.classList.remove('hidden');
  if (!sticky) netHideTimer = setTimeout(() => el.classList.add('hidden'), 4000);
}
function send(o) {
  if (S.ws && S.ws.readyState === 1) { try { S.ws.send(JSON.stringify(o)); } catch (e) {} return; }
  if (S.logout) return;
  /* 끊긴 상태에서 버튼을 눌렀을 때 조용히 삼키지 않고 바로 다시 연결한다
     (이동·상태 메시지가 계속 나가므로 안내는 2.5초에 한 번만) */
  const t = Date.now();
  if (t - lastOfflineToast > 2500) {
    lastOfflineToast = t;
    toast('서버와 다시 연결 중이에요. 잠시 후 다시 눌러 주세요');
    netBanner('서버와 다시 연결 중이에요…', true);
  }
  reconnectNow();
}
function reconnectNow() {
  if (S.logout) return;
  if (S.ws && (S.ws.readyState === 0 || S.ws.readyState === 1)) return;
  const prof = readProfile();
  if (!prof || !S.joined) return;
  if (Date.now() - lastReconnect < 1200) return;
  lastReconnect = Date.now();
  connect(prof.nick, prof.pw);
}
if ($('#netReload')) $('#netReload').addEventListener('click', () => location.reload());
function connect(nick, pw, prof, mode, claimSomi) {
  S.logout = false;
  clearTimeout(pongWaitTimer);
  if (S.ws) { try { S.ws.onclose = null; S.ws.close(); } catch (e) {} S.ws = null; }
  const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
  const ws = new WebSocket(proto + location.host + '/ws');
  S.ws = ws;
  ws.onopen = () => {
    const wasOffline = $('#netBanner') && !$('#netBanner').classList.contains('hidden');
    S.online = true;
    lastMsgAt = Date.now(); pingAt = 0;
    if (wasOffline) netBanner('서버와 다시 연결됐어요', true);
    else netBanner('', false);
    if (mode === 'register') send({ t: 'register', nick, pw, prof, claimSomi: claimSomi ? 1 : 0, invite: S.pending.invite || '' });
    else send({ t: 'login', nick, pw });
    /* v22 : 끊긴 사이 저장 버튼을 눌렀던 필드 설정을 재연결 즉시 보낸다 */
    setTimeout(() => { try { flushPendingFieldSave(); } catch (e) {} }, 700);
  };
  ws.onmessage = (ev) => { lastMsgAt = Date.now(); let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
  ws.onclose = () => {
    S.online = false;
    if (S.logout) return;
    netBanner('서버와 연결이 끊겼어요. 다시 연결하는 중이에요…', true);
    setTimeout(() => { if (!S.logout && S.joined) connect(readProfile().nick, readProfile().pw); }, 1500);
  };
}
/* v24(14) : 핑을 보내고(check2s=true) 2초 안에 아무 메시지도 없으면 좀비 연결로 보고 즉시 재연결 */
function pingNow(check2s) {
  if (!S.ws || S.ws.readyState !== 1) return;
  const ws = S.ws;
  const sentAt = Date.now();
  pingAt = sentAt;
  try { ws.send(JSON.stringify({ t: 'ping' })); } catch (e) {}
  if (!check2s) return;
  clearTimeout(pongWaitTimer);
  pongWaitTimer = setTimeout(() => {
    if (S.ws !== ws) return;
    if (lastMsgAt >= sentAt) return;   /* 2초 안에 pong(또는 다른 메시지) 도착 — 살아 있음 */
    const prof = readProfile();
    try { ws.onclose = null; ws.close(); } catch (e) {}
    if (S.ws === ws) S.ws = null;
    S.online = false;
    if (!S.logout && !S.joined) return;
    if (!S.logout && prof && S.joined) connect(prof.nick, prof.pw);
    else if (!S.logout && S.aiMode && S.aiMode.token) startAiVisit(S.aiMode.token);
  }, 2000);
}
function resyncOnWake() {
  if (S.logout || !S.joined) return;
  if (S.ws && S.ws.readyState === 1) pingNow(true);
  else reconnectNow();
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resyncOnWake(); });
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pageshow', () => resyncOnWake());
  window.addEventListener('online', () => resyncOnWake());
}
/* 20초 넘게 서버 메시지가 없으면 주기적으로 핑 — 응답이 없으면 pingNow 가 즉시 재연결한다 */
setInterval(() => {
  if (!S.joined || S.logout) return;
  if (!S.ws || S.ws.readyState !== 1) { reconnectNow(); return; }
  const now = Date.now();
  if (now - lastMsgAt >= 20000 && now - pingAt >= 5000) pingNow(true);
}, 5000);

function onMsg(m) {
  if (m && m.t === 'pong') return;   /* v24(14) : 핑 응답 — onmessage 에서 lastMsgAt 은 이미 갱신됨 */
  switch (m.t) {
    case 'welcome': {
      S.me = {
        nick: m.you.nick, prof: m.you.prof, x: m.you.x, y: m.you.y, rx: m.you.x, ry: m.you.y,
        dir: 'down', walking: false, sleeping: false, bubble: null
      };
      S.role = m.you.role || (m.you.prof && m.you.prof.role) || '';
      S.meta = m.meta || { somi: true };
      S.bgmVer = (m.meta && m.meta.bgm) || 0;
      S.fieldBgmVer = (m.meta && m.meta.fieldBgm) || 0;
      S.myStars = m.you.stars || 0;
      S.field = m.field || (m.meta && m.meta.field) || S.field;
      syncDogCfg();
      if (m.meta && m.meta.out && m.meta.out.safe) applySafeSize(m.meta.out.safe.rx || m.meta.out.safe.r, m.meta.out.safe.ry || m.meta.out.safe.r);
      S.fieldSkills = m.fieldSkills || { teleport: 0, return: 0, invis: 0 };
      S.seat = {};
      if (m.seated) S.seat[m.you.nick] = m.seated;
      /* v26 : 달구 레벨 목록을 받아 둔다 */
      send({ t: 'dog_level_get' });
      /* v36 : 달구·코코 친밀도 */
      S.petLove = m.petLove || {};
      S.players.clear();
      (m.players || []).forEach((p) => { if (p.nick !== m.you.nick) addPlayer(p); });
      S.chat = m.chat || [];
      renderChat();
      S.bots.clear();
      (m.bots || []).forEach((b) => addBot(b));
      S.furn = m.furn || [];
      S.starMap.clear();
      (m.stars || []).forEach((s) => S.starMap.set(s.id, s));
      S.notes = m.notes || [];
      S.chars = m.chars || [];
      registerCharSprites();
      S.invites = m.invites || [];
      S.rank = m.rank || [];
      S.counts = m.counts || S.counts;
      S.skills = m.skills || [];
      S.skillMatrix = m.skillMatrix || null;
      S.myFriends = m.myFriends || [];
      registerFriends();
      S.aiInvites = m.aiInvites || [];
      S.aiPending = m.aiPending || [];
      if (m.ai) {
        S.aiMode = { name: m.ai.name, ai: m.ai.ai, until: m.ai.until, token: m.ai.token };
        S.aiUntil = m.ai.until;
        S.role = 'ai';
      }
      S.adminStars = [];
      S.adminUsers = [];
      S.adminBots = [];
      S.train = m.train ? { id: m.train.id, wi: m.train.wi, t0: performance.now() - Math.max(0, Date.now() - m.train.t0), dur: m.train.dur, tapped: false } : null;
      S.joined = true;
      if (!walkable(S.me.x, S.me.y)) {
        const spot = findSpot(S.me.x, S.me.y);
        S.me.x = S.me.rx = spot.x; S.me.y = S.me.ry = spot.y;
        send({ t: 'move', x: spot.x, y: spot.y, d: 'down', w: 0 });
      }
      hideScreens();
      applyRole();
      paintStars();
      updateCounts();
      /* v6 : 오프닝 튜토리얼 상태 */
      S.tut = (typeof m.tut === 'number') ? m.tut : 1;
      S.tutRel = m.rel || '';
      S.outBan = 0;   /* v13 : 자정까지 재입장 금지 폐지 */
      S.outGain = Number(m.outGain) || 0;
      S.outDay = m.outDay || '';
      S.outTrips = Number(m.outTrips) || 0;
      S.outTripMax = Number(m.outTripMax) || 0;
      if (m.meta && m.meta.starRules) S.starRules = m.meta.starRules;
      syncInviteCost();
      S.scene = 'in';
      S.outStars = [];
      S.yokai = [];
      applyViewZoom();
      setSceneUI();
      if (S.role !== 'haku' && m.you.nick !== '하쿠') sys(m.you.nick + '님이 다실에 들어왔어요');
      if (S.tut === 0) maybeTutorial();
      if (S.aiMode) {
        $('#aiVisitBox').classList.remove('hidden');
        paintAiVisitBox();
        sys(S.aiMode.name + '이(가) 10분 방문을 시작했어요');
      } else {
        BGM.start();
        BGM.applyZone();
      }
      if (m.newUser) showShare();
      break;
    }
    case 'new': {
      S.meta = m.meta || S.meta;
      if (S.pending.fromJoin) { S.pending.nick = S.pending.nick || m.nick; showCreate(); break; }
      if (!S.meta.somi) { S.pending.nick = S.pending.nick || m.nick; $('#claim').classList.remove('hidden'); break; }
      loginErr('처음이시라면 [캐릭터 생성]으로 초대장 코드를 확인해 주세요.');
      break;
    }
    case 'err': {
      const msg = m.code === 'pw' ? '비밀번호가 달라요. 다시 확인해 주세요.'
        : m.code === 'taken' ? '이미 누군가 쓰고 있는 닉네임이에요.'
        : m.code === 'somi_taken' ? '주인공 이솜은 이미 아지트에 있어요.'
        : m.code === 'big' ? '캐릭터 사진이 너무 커요. 다른 사진으로 해 주세요.'
        : m.code === 'invite_need' ? '이솜이에게 받은 초대장 코드가 필요해요.'
        : m.code === 'invite_bad' ? '쓸 수 없는 초대장이에요. 코드를 다시 확인해 주세요.'
        : m.code === 'invite_gone' ? '이미 썼거나 회수된 초대장이에요.'
        : m.code === 'invite_max' ? '초대장은 한 번에 3장까지만 만들 수 있어요.'
        : m.code === 'stars' ? ('별이 ' + (m.need - (m.have || 0)) + '개 더 필요해요 (필요 ' + m.need + ' / 보유 ' + (m.have || 0) + ')')
        : m.code === 'entry_limit' ? ('오늘 필드 입장 횟수를 다 썼어요 (하루 ' + (m.max || 5) + '번)')        : m.code === 'dup' ? ((m.name || '그 캐릭터') + '는 이미 방에 있어요.')
        : m.code === 'kick_protect' ? '이솜과 하쿠는 내보내거나 지울 수 없어요.'
        : m.code === 'kick_none' ? '그 사람은 방에 없어요.'
        : m.code === 'note_perm' ? '본인이 쓴 메모만 지울 수 있어요.'
        : m.code === 'haku_fixed' ? '하쿠는 원래 하쿠 모습으로 고정되어 있어요.'
        : m.code === 'skill_off' ? '하쿠가 꺼 둔 스킬이에요.'
        : m.code === 'not_sleeping' ? '그 친구는 지금 잠들어 있지 않아요.'
        : m.code === 'no_floor' ? '그 자리에는 옮길 수 없어요. 빈 바닥을 찍어 주세요.'
        : m.code === 'ai_daymax' ? '같은 AI 카드는 하루에 2번까지만 예약할 수 있어요.'
        : m.code === 'ai_time' ? '방문 시간을 지금 이후로 정해 주세요.'
        : m.code === 'ai_none' ? '없는 AI 방문 예약이에요.'
        : m.code === 'ai_used' ? '이미 10분 방문이 끝난 링크예요.'
        : m.code === 'gift_offline' ? '지금 그 친구는 접속도 자지도 않아서 선물할 수 없어요.'
        : m.code === 'protect' ? '그건 바꿀 수 없어요.'
        : '닉네임과 4자리 비밀번호를 다시 확인해 주세요.';
      /* v27(16) : 달구 바로 옆 바닥을 누른 경우 — '그 자리에는 옮길 수 없어요' 대신 달구 메뉴를 연다 */
      if (m.code === 'no_floor' && S.scene === 'in' && S.me) {
        const dg = dogAtTap(86);
        if (dg) {
          if (S.pickSleep) {
            S.pickSleep = 0;
            S.sleepSel = null;
            const wh = $('#walkHint');
            if (wh) wh.classList.add('hidden');
          }
          const dacts = botActions(dg);
          if (dacts.length) {
            const tp = S.lastTap || { cx: VW / 2, cy: VH / 2 };
            openBotMenu(dg, dacts, tp.cx, tp.cy);
            break;
          }
        }
      }
      if (!$('#create').classList.contains('hidden')) createErr(msg);
      else if (!$('#login').classList.contains('hidden')) loginErr(msg);
      else toast(msg);
      /* AI 초대 예약 중 실패(별 부족 등)는 모달 안에도 그대로 적어 준다 */
      if ($('#aiReserve') && !$('#aiReserve').classList.contains('hidden') && (m.code === 'stars' || String(m.code || '').indexOf('ai_') === 0)) {
        const ae = $('#aiReserveErr');
        if (ae) ae.textContent = msg;
      }
      /* 잠자는 친구 옮기기 : 놓을 수 없는 자리면 고른 친구를 그대로 두고 다른 바닥을 찍게 한다 */
      if (S.pickSleep === 2 && m.code !== 'no_floor') {
        S.pickSleep = 0;
        S.sleepSel = null;
        const hm = $('#walkHint');
        if (hm) hm.classList.add('hidden');
      }
      break;
    }
    case 'join':
    case 'wake': {
      const p = m.p || m;
      addPlayer({ nick: p.nick, prof: p.prof, x: p.x, y: p.y, dir: 'down', sleeping: false, role: p.role });
      if (p.nick !== '하쿠' && p.role !== 'haku') sys(p.nick + (m.t === 'wake' ? '님이 다실로 돌아왔어요' : '님이 다실에 들어왔어요'));
      updateCounts();
      break;
    }
    case 'move': {
      const p = S.players.get(m.nick);
      if (!p) break;
      if ((m.zone || '') !== (S.scene === 'out' ? 'out' : '')) break;
      p.tx = m.x; p.ty = m.y; p.dir = m.d || p.dir; p.walking = !!m.w;
      if (Math.abs(p.rx - m.x) > 90 || Math.abs(p.ry - m.y) > 90) { p.rx = m.x; p.ry = m.y; }
      break;
    }
    case 'chat_clear': {
      /* 하쿠의 [🗑️ 채팅 비우기] : 모든 접속자의 채팅창을 즉시 깨끗하게 */
      S.chat = [];
      S.players.forEach((p) => { p.bubble = null; });
      S.bots.forEach((b) => { b.bubble = null; });
      if (S.me) S.me.bubble = null;
      renderChat();
      toast('🧹 채팅을 모두 비웠어요');
      break;
    }
    case 'chat': {
      /* 22번 : 다른 장면(다실 ↔ 바깥)의 대화는 이 화면에 섞이지 않는다 */
      if ((m.zone || '') !== (S.scene === 'out' ? 'out' : '')) break;
      S.chat.push({ nick: m.nick, txt: m.txt, ts: m.ts });
      if (S.chat.length > 240) S.chat.shift();
      appendChat(m.nick, m.txt, m.ts);
      const who = (S.me && S.me.nick === m.nick) ? S.me : S.players.get(m.nick);
      const bot = who ? null : [...S.bots.values()].find((x) => x.name === m.nick || x.id === m.nick);
      const speaker = who || bot;
      if (speaker) speaker.bubble = { txt: m.txt, until: performance.now() + 5200 };
      break;
    }
    case 'emote': {
      if ((m.zone || '') !== (S.scene === 'out' ? 'out' : '')) break;
      const who = (S.me && S.me.nick === m.nick) ? S.me : S.players.get(m.nick);
      const b = [...S.bots.values()].find((x) => x.name === m.nick || x.id === m.nick);
      const e = who || b;
      if (e) e.emo = { e: m.e, until: performance.now() + 2600 };
      if (m.nick !== (S.me && S.me.nick)) SFX.pop();
      break;
    }
    case 'sleep': {
      const p = S.players.get(m.nick);
      if (p) { p.sleeping = true; p.walking = false; p.bubble = null; p.emo = null; }
      sys(m.nick + '님이 잠들었어요 (Zzz)');
      updateCounts();
      break;
    }
    case 'away': {
      S.players.delete(m.nick);
      sys(m.nick + (m.why === 'kick' ? '님이 내보내졌어요' : m.why === 'deleted' ? '님의 계정이 하쿠에 의해 삭제됐어요' : '님이 48시간이 지나 방을 떠났어요'));
      updateCounts();
      break;
    }
    case 'prof': {
      if (S.me && S.me.nick === m.nick) S.me.prof = m.prof;
      const p = S.players.get(m.nick);
      if (p) p.prof = m.prof;
      break;
    }
    case 'deleted':
    case 'unregistered': {
      S.logout = true;
      S.joined = false;
      localStorage.removeItem('somi.profile');
      try { localStorage.setItem('somi.kicked', m.t === 'deleted' ? ('!' + (m.by || '하쿠') + '님이 계정을 삭제했어요') : '!탈퇴했어요. 다시 들어오려면 새 초대장이 필요해요.'); } catch (e) {}
      toast(m.t === 'deleted' ? '계정이 삭제되었어요' : '탈퇴했어요. 다음에 또 봐요');
      setTimeout(() => location.reload(), 900);
      break;
    }
    case 'gone': {
      S.players.delete(m.nick);
      const hb = S.bots.get('haku');
      if (hb && m.nick === '하쿠') hb.controlled = false;
      /* 하쿠(관리자)의 퇴장은 채팅에 알리지 않는다 (캐릭터만 조용히 사라진다) */
      if (!m.silent && m.nick !== '하쿠') sys(m.nick + '님이 나갔어요');
      updateCounts();
      break;
    }
    case 'kicked':
      S.logout = true;
      S.joined = false;
      localStorage.removeItem('somi.profile');
      try { localStorage.setItem('somi.kicked', m.by || '1'); } catch (e) {}
      toast('방에서 내보내졌어요');
      setTimeout(() => location.reload(), 900);
      break;
    case 'bots': {
      const keep = new Map();
      for (const b of S.bots.values()) keep.set(b.id, b);
      S.bots.clear();
      (m.list || []).forEach((b) => addBot(b, keep.get(b.id)));
      refreshDojoButtons();
      refreshInviteCards();
      updateCounts();
      break;
    }
    case 'admin_bots': {
      S.adminBots = m.list || [];
      renderAdminBots();
      break;
    }
    case 'admin_stars': {
      S.adminStars = m.list || [];
      renderAdminStars();
      break;
    }
    case 'admin_users': {
      S.adminUsers = m.list || [];
      renderAdminUsers();
      if ($('#atab-tut') && !$('#atab-tut').classList.contains('hidden')) renderTutAdmin();
      break;
    }
    case 'admin_invites': {
      S.adminInvites = m.list || [];
      renderAdminInvites();
      if ($('#ticket') && !$('#ticket').classList.contains('hidden')) renderTickets();
      break;
    }
    case 'invite_revoked':
      toast(m.by + '님의 초대장 ' + m.code + '를 회수했어요');
      break;
    case 'stars_you':
      if (S.role !== 'haku' && typeof m.n === 'number') setStars(m.n);
      if (m.spent) toast('⭐ ' + m.spent + '개를 썼어요');
      break;
    case 'bot_move': {
      const b = S.bots.get(m.id);
      if (!b) break;
      /* 예약된 걸음 : dl(ms) 뒤에 그 목적지로 스스로 출발한다
         (서버 알람 박자와 상관없이 캐릭터마다 다른 시각에 걷기 시작) */
      if (typeof m.gx === 'number' && typeof m.gy === 'number' && m.dl > 40) {
        b.queue = { gx: m.gx, gy: m.gy, at: performance.now() + m.dl, dir: m.d || b.dir };
        break;
      }
      b.queue = null;
      const gx = typeof m.gx === 'number' ? m.gx : m.x;
      const gy = typeof m.gy === 'number' ? m.gy : m.y;
      b.tx = gx; b.ty = gy; b.dir = m.d || b.dir; b.walking = !!m.w;
      if (dist(b.rx, b.ry, gx, gy) > 300) { b.rx = gx; b.ry = gy; }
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
      /* v23 : 다실에 크리스마스 트리가 놓였으면 처음 한 번 반겨 준다 */
      if ((m.list || []).some((f) => f.type === 'xmas_tree') && !S.xmasSeen) {
        S.xmasSeen = true;
        try { localStorage.setItem('somi.xmas', '1'); } catch (e) {}
        toast('🎄 다실에 반짝이는 크리스마스 트리가 놓였어요!');
        if (SFX && SFX.chime) SFX.chime();
      }
      break;
    }
    /* v23 : 크리스마스 트리 선물 */
    case 'furn_gift':
      if (!S.me || m.to !== S.me.nick) {
        toast('🎁 ' + (m.from || '하쿠') + '님이 ' + (m.to || '친구') + '님에게 🎄 크리스마스 트리를 선물했어요');
      }
      break;
    case 'furn_gift_ok':
      toast('🎄 ' + (m.to || '친구') + '님에게 크리스마스 트리를 선물했어요!');
      if (SFX && SFX.chime) SFX.chime();
      break;
    case 'furn_gift_in':
      toast('🎁 ' + (m.from || '하쿠') + '님이 🎄 크리스마스 트리를 선물했어요!');
      if (SFX && SFX.chime) SFX.chime();
      break;
    case 'bgm':
      S.bgmVer = m.v;
      BGM.loadCustom(m.v);
      break;
    /* v18 : 필드 전용 BGM 등록·삭제 */
    case 'field_bgm':
      S.fieldBgmVer = m.v || 0;
      BGM.applyZone();
      fieldBgmStatus();
      break;
    case 'field_star_done':
      if ($('#frStarMsg')) $('#frStarMsg').textContent = m.what === 'rain' ? ('별 ' + m.n + '개를 뿌렸어요 · 지금 필드 별 ' + m.live + '개') : ('필드 별을 모두 비웠어요 · 지금 ' + m.live + '개');
      break;
    case 'stars': {
      const before = S.starMap;
      S.starMap = new Map();
      let added = 0;
      (m.list || []).forEach((s) => { if (!before.has(s.id)) added++; S.starMap.set(s.id, s); });
      for (const id of [...S.pickSent]) if (!S.starMap.has(id)) S.pickSent.delete(id);
      /* 다실에 새 별이 생기면 다실 안에 있는 사람에게만 알린다 (바깥에서는 절대 보이지 않게) */
      if (added > 0 && S.scene === 'in') showStarNotice();
      break;
    }
    case 'star_gift_ok':
      if (typeof m.total === 'number') setStars(m.total, true);
      toast('⭐ ' + (m.name || '친구') + '님에게 별 ' + m.n + '개를 선물했어요');
      $('#gift').classList.add('hidden');
      break;
    case 'star_gift_in':
      if (typeof m.total === 'number') setStars(m.total);
      toast('⭐ ' + (m.from || '친구') + '님이 별 ' + m.n + '개를 선물했어요!');
      SFX.chime();
      break;
    case 'star_miss': {
      /* 서버가 거리 판정에서 놓쳤다 : 이 별은 잠시 뒤 다시 시도한다 */
      S.pickSent.delete(Number(m.id));
      S.pickAt.delete(Number(m.id));
      break;
    }
    case 'star_taken': {
      S.starMap.delete(m.id);
      if (m.nick === (S.me && S.me.nick)) {
        setStars(m.total);
        SFX.take();
      } else {
        toast('⭐ ' + m.nick + '님이 별사탕을 주웠어요');
      }
      break;
    }
    case 'star_gain':
      if (typeof m.total === 'number') setStars(m.total);
      else if (typeof m.n === 'number' && m.why !== 'pick') setStars(Math.max(0, (Number(S.myStars) || 0) + m.n));
      else paintStars();
      /* v18 : 별 연속 획득 콤보 (4.5초 안에 이어 먹으면 단수가 올라간다) */
      if (m.why === 'out') bumpCombo();
      if (m.why === 'invite_revoke' || m.why === 'invite_expired') toast('초대장 별 ' + m.n + '개를 돌려받았어요');
      else if (m.why === 'ai_invite_cancel') toast('AI 초대 별 ' + m.n + '개를 돌려받았어요');
      break;
    case 'train': {
      /* 기차는 다실 창밖에만 지나간다 : 바깥 필드에서는 안내도 기차 그림도 띄우지 않는다 */
      if (S.scene !== 'in') { S.train = null; break; }
      S.train = { id: m.id, wi: m.wi, t0: performance.now() - Math.max(0, Date.now() - m.t0), dur: m.dur || 12000, tapped: false };
      showTrainMsg();
      SFX.train();
      break;
    }
    case 'train_ok': {
      if (typeof m.total === 'number') setStars(m.total);
      trainFall(m.win);
      toast('바다기차가 별사탕을 하나 줬어요 ⭐');
      SFX.chime();
      break;
    }
    case 'train_already':
      toast('이번 기차에서는 이미 별을 받았어요');
      break;
    case 'train_no':
      toast('하쿠는 별을 받지 않아요');
      break;
    case 'train_over':
      toast('기차가 이미 지나갔어요');
      break;
    case 'notes':
      S.notes = m.list || [];
      renderNotes();
      break;
    case 'chars':
      S.chars = m.list || [];
      registerCharSprites();
      buildDojo();
      buildInvite();
      buildAdminRows();
      break;
    case 'char_costs_ok':
      restoreSaveAll();
      toast('소환 별 개수가 모두 저장되었어요');
      break;
    case 'invite_ok':
      toast('🎟️ 초대장을 만들었어요' + (m.code ? ' · ' + m.code : ''));
      break;
    case 'invites':
      S.invites = m.list || [];
      renderTickets();
      break;
    case 'rank':
      S.rank = m.list || [];
      renderRank();
      break;
    case 'counts':
      S.counts = m.c || S.counts;
      updateCounts();
      break;
    /* ── v5 ── */
    case 'skills':
      S.skills = m.list || [];
      buildSkills();
      break;
    case 'skill_matrix':
      S.skillMatrix = m.data || null;
      renderSkillAdmin();
      break;
    case 'skill_common_saved':
      if (S.skillMatrix) S.skillMatrix.common = m.on ? 1 : 0;
      toast(m.on ? '✅ 다실 스킬을 모든 이용자에게 공통 적용해요' : '다실 스킬 공통 적용을 껐어요');
      break;
    case 'myfriends':
      S.myFriends = m.list || [];
      registerFriends();
      break;
    case 'ai_invites':
      S.aiInvites = m.list || [];
      renderAiList();
      break;
    case 'ai_pending':
      S.aiPending = m.list || [];
      renderAiList();
      break;
    case 'moved':
      S.pickSleep = 0;
      S.sleepSel = null;
      {
        const h = $('#walkHint');
        if (h) h.classList.add('hidden');
      }
      /* 새 자리에 톡 안착 바운스 + 스파클 */
      dropNow(m.bot ? 'b:' + m.bot : 'p:' + (m.nick || ''));
      if (typeof m.x === 'number' && typeof m.y === 'number') addDropFx(m.x, m.y);
      toast('잠자는 친구를 옮겼어요' + (m.name ? ' · ' + m.name : ''));
      break;
    case 'stars_spawned':
      toast('⭐ ' + m.n + '개를 뿌렸어요');
      if ($('#starCtlMsg')) $('#starCtlMsg').textContent = '⭐ ' + m.n + '개를 즉시 만들었어요';
      break;
    case 'ai_err':
      aiVisitError(m);
      break;
    case 'replaced':
      S.logout = true;
      sys('다른 창에서 접속했어요.');
      netBanner('다른 화면에서 같은 계정으로 접속했어요. 이 화면은 멈춘 상태예요. [새로고침]을 눌러 다시 들어와 주세요.', true, true);
      break;
    /* ── v6 ── */
    case 'roster':
      /* 바깥/다실을 옮겨 다닐 때 : 지금 세계에 있는 사람들의 위치·방 안팎을 한 번에 맞춘다 */
      applyRoster(m.list || []);
      break;
    case 'zone': {
      /* 한 사람이 다실 ↔ 바깥으로 옮겼다 : 같은 장면에 있으면 서로 보인다 */
      if (!m.nick || (S.me && m.nick === S.me.nick)) break;
      if (m.zone) addPlayer({ nick: m.nick, prof: m.prof, x: m.x, y: m.y, dir: m.dir, walking: !!m.walking, sleeping: !!m.sleeping, role: m.role, zone: m.zone });
      else {
        let p = S.players.get(m.nick);
        /* v43 : 목록에 없던 사람도 다실로 돌아왔으면 추가한다 (필드에서 로그아웃해 다실 자리로 잠든 경우) */
        if (!p && m.prof && typeof m.x === 'number' && typeof m.y === 'number') {
          addPlayer({ nick: m.nick, prof: m.prof, x: m.x, y: m.y, dir: m.dir || 'down', walking: false, sleeping: !!m.sleeping, role: m.role, zone: '' });
          p = S.players.get(m.nick);
        }
        if (p) {
          p.zone = ''; p.bubble = null; p.emo = null; p._drawn = 0;
          /* v43 : 다실 좌표·잠든 모습을 바로 반영 (필드에서 돌아와 잠든 사람이 그 자리에 Zzz) */
          if (typeof m.x === 'number') { p.x = m.x; p.tx = m.x; p.rx = m.x; }
          if (typeof m.y === 'number') { p.y = m.y; p.ty = m.y; p.ry = m.y; }
          if (m.prof) p.prof = m.prof;
          if (m.sleeping !== undefined) p.sleeping = !!m.sleeping;
          if (m.role !== undefined && m.role) p.role = m.role;
        }
      }
      updateCounts();
      break;
    }
    case 'out_state':
      S.outStars = m.list || [];
      if (m.field) S.field = m.field;
      S.outTrips = typeof m.trips === 'number' ? m.trips : S.outTrips;
      S.outTripMax = typeof m.tripMax === 'number' ? m.tripMax : S.outTripMax;
      if (m.fieldSkills) S.fieldSkills = m.fieldSkills;
      if (Array.isArray(m.players)) applyRoster(m.players);
      if (Array.isArray(m.chat)) { S.chat = m.chat; renderChat(); }
      if (typeof m.stars === 'number') setStars(m.stars, true);
      S.outBan = 0;
      if (m.zone === 'out') {
        if (S.scene !== 'out') enterOutScene();
        if (typeof m.x === 'number' && typeof m.y === 'number') {
          S.me.x = S.me.rx = m.x; S.me.y = S.me.ry = m.y;
        }
      } else if (S.scene === 'out') {
        /* v17 : 귀환 상승 연출(1초)이 끝나기 전에는 화면을 넘기지 않는다 */
        if (!S.retRise) leaveOutScene(true);
      }
      paintOutHud();
      paintZone();
      paintFieldSkills();
      break;
    case 'out_stars':
      S.outStars = m.list || [];
      paintOutHud();
      break;
    /* v27(15) : 정예 ⚡ 벼락 도깨비가 몸에서 튀어내는 보너스 별 */
    case 'elite_bonus': {
      /* v28(21) : 사라지기까지의 시간(life)을 함께 저장 — 별 아래 소멸 게이지가 이 값으로 찬다 */
      const bLife = Math.max(1000, Number(m.life) || 15000);
      const st = { id: m.id, x: m.x, y: m.y, gold: true, bonus: true, val: m.val, life: bLife, until: Date.now() + bLife };
      S.outStars = (S.outStars || []).filter((o) => o.id !== st.id).concat([st]);
      bonusBurst(m.ex, m.ey, m.x, m.y, m.val, m.id);
      break;
    }
    case 'out_hit_ok':
      if (typeof m.total === 'number') setStars(m.total, true);
      paintOutHud();
      SFX.hit();
      break;
    case 'out_rescue':
      if (typeof m.total === 'number') setStars(m.total, true);
      S.outBan = 0;
      outRescued();
      break;
    case 'out_cap':
      toast('오늘 바깥에서 모을 수 있는 별을 다 모았어요 (하루 20개)');
      break;
    case 'out_ban':
      S.outBan = 0;
      toast('지금은 언제든 바깥에 나갈 수 있어요.');
      break;
    case 'out_limit':
      S.outTrips = 0;
      S.outTripMax = 0;
      toast('지금은 횟수 제한 없이 언제든 나갈 수 있어요.');
      break;
    case 'out_trips':
      S.outTrips = 0;
      S.outTripMax = 0;
      break;
    case 'tut_reset':
      S.tut = 0;
      toast('오프닝을 처음부터 다시 볼 수 있어요 (다음 입장 때)');
      break;
    case 'star_rules':
      S.starRules = m.rules || S.starRules;
      S.starStats = m.stats || S.starStats;
      /* 규칙이 바뀌면 초대장 화면의 별 개수도 바로 맞춘다 */
      if (S.starRules) {
        S.meta = S.meta || {};
        S.meta.starRules = Object.assign({}, S.meta.starRules || {}, S.starRules);
      }
      renderStarRules();
      syncInviteCost();
      break;
    case 'star_rules_saved':
      S.starRules = m.rules || S.starRules;
      S.starStats = m.stats || S.starStats;
      if (S.starRules) {
        S.meta = S.meta || {};
        S.meta.starRules = Object.assign({}, S.meta.starRules || {}, S.starRules);
      }
      renderStarRules();
      syncInviteCost();
      toast('📜 별 생성 규칙을 저장했어요 — 다음 생성부터 바로 적용돼요');
      if ($('#srMsg')) $('#srMsg').textContent = '저장했어요 · 다음 별 생성부터 적용돼요';
      break;
    /* ── v16 : 필드 설정 · 필드스킬 · 몬스터 동기화 ── */
    case 'field_rules':
      S.field = m.rules || S.field;
      syncDogCfg();
      if (m.stats) S.fieldStats = m.stats;
      applyFieldSafe(S.field);
      mergeYokaiRules(m.rules);
      applyViewZoom();
      paintFieldSkills();
      /* v22 : 관리창을 열어 둔 채로 다른 곳에서 저장이 날아와도 입력 중이던 값을 덮어쓰지 않는다.
         화면은 오직 '내가 저장 버튼을 눌렀을 때의 field_rules_saved' 에서만 새로 그린다. */
      if (!adminOpen()) renderFieldAdmin();
      renderFieldShop();
      if (S.meta) S.meta.field = S.field;
      break;
    case 'field_rules_saved':
      S.field = m.rules || S.field;
      syncDogCfg();
      S.fieldStats = m.stats || S.fieldStats;
      applyFieldSafe(S.field);
      mergeYokaiRules(m.rules);
      applyViewZoom();
      paintFieldSkills();
      renderFieldAdmin();
      if ($('#frMsg')) $('#frMsg').textContent = '저장했어요 · 다음 틱부터 바로 적용돼요';
      toast('🌉 필드 설정을 저장했어요');
      break;
    case 'field_skills':
    case 'field_buy_ok':
      if (m.list) S.fieldSkills = m.list;
      paintFieldSkills();
      if (m.t === 'field_buy_ok') toast('🛒 ' + m.name + ' ' + m.count + '회를 별 ' + m.price + '개로 샀어요' + (m.stars === undefined ? '' : ' (남은 별 ' + m.stars + '개)'));
      renderFieldShop();
      break;
    case 'field_use_ok':
      if (m.list) S.fieldSkills = m.list;
      if (m.id === 'return') {
        /* v18 : 하쿠가 옆에 나타나 함께 하늘로 솟은 뒤(1.5초) 다실로 넘어간다 */
        if (!S.retRise) S.retRise = { t0: performance.now(), dur: 1500 };
        SFX.ret();
      } else if (m.id === 'gale') {
        const gsec = Number(m.galeSec) || Number(S.field && S.field.galeSec) || 5;
        const gspd = Number(m.galeSpeed) || Number(S.field && S.field.galeSpeed) || 1.8;
        S.galeUntil = performance.now() + gsec * 1000;
        S.galeMs = gsec * 1000;
        toast('💨 축지법! ' + gsec + '초 동안 이동 속도 ' + gspd + '배');
        SFX.gale();
      } else if (m.id === 'invis') {
        S.invisUntil = performance.now() + 5000;
        toast('👻 5초 동안 몸이 투명해져요');
        SFX.pop();
      } else if (m.id === 'teleport' && typeof m.x === 'number') {
        /* v17 : 서버가 확정한 도착지로 내 캐릭터도 실제로 옮긴다 (출발·도착 잔상) */
        if (S.me) {
          S.absorb.push({ kind: 'tp', x: S.me.rx, y: S.me.ry, t0: performance.now() });
          /* v21 : 질풍 — 지나온 경로를 따라 반투명 잔상 5겹 */
          spawnTpGhosts(S.me.rx, S.me.ry, m.x, m.y);
          S.me.x = S.me.rx = m.x;
          S.me.y = S.me.ry = m.y;
          S.me.walking = false;
          S.target = null;
        }
        S.absorb.push({ kind: 'tp', x: m.x, y: m.y, t0: performance.now() });
        toast('⚡ 질풍!');
        SFX.take();
      }
      paintFieldSkills();
      renderFieldShop();
      break;
    case 'field_use_no':
      if (m.list) S.fieldSkills = m.list;
      paintFieldSkills();
      if (m.reason === 'seen') toast('몬스터가 나를 보고 있어요 — 탐지를 피한 뒤에 쓸 수 있어요');
      else toast('그 스킬부적이 없어요 — 스킬부적 상점에서 사 주세요');
      break;
    case 'yokai':
      applyYokai(m);
      break;
    case 'boss_swing':
      S.bossSwing.push({ x: m.x, y: m.y, tx: m.tx, ty: m.ty, t0: performance.now() });
      SFX.pop();
      break;
    /* v17 : 정예 ⚡ 벼락 도깨비의 낙뢰 */
    /* v24(1) : 낙뢰는 대상 캐릭터 자리 한 곳에만 떨어진다.
       같은 몬스터 자리(몬스터 좌표)로 그리던 대체 낙뢰가 중복으로 그려지지 않게 id·시각을 표시해 둔다 */
    case 'elite_strike': {
      const nowS = performance.now();
      S.strikeFx = S.strikeFx || [];
      /* 이미 같은 순간에 같은 몬스터의 낙뢰가 대체 그려졌으면 또 그리지 않는다 */
      const dup = S.strikeFx.some((f) => f.id && m.id && f.id === m.id && nowS - f.t0 < 400);
      if (!dup) S.strikeFx.push({ x: m.x, y: m.y, t0: nowS, seed: Math.random() * 6.28, id: m.id || '', nick: m.nick || '' });
      while (S.strikeFx.length > 6) S.strikeFx.shift();
      /* 이 몬스터의 이번 낙뢰가 왔다는 표식 — 서버 스냅샷의 charge 0 을 보고 대체 낙뢰를 또 그리지 않게 */
      for (const y of (S.elite || []).concat(S.yokai || [])) if (m.id && y.id === m.id) { y.strikeEvT = nowS; y.strikeEvNick = m.nick || ''; y._chPrev = 0; }
      if (S.me && m.nick === S.me.nick) {
        S.shakeT0 = performance.now(); S.shakeDur = 420; S.shakeAmp = 12;
        /* 하쿠는 별이 깎이지 않으니 잃었다는 안내를 띄우지 않는다 */
        if (S.role !== 'haku') {
          /* v28(20) : 별 공격력은 상한 없이 설정값 그대로 — 서버가 보낸 잃은 개수를 그대로 보여 준다 */
          const lost = Math.max(1, Math.floor(Number(m.n) || 1));
          toast('⚡ 벼락에 맞았어! 별 -' + lost);
          addLossFx(lost);
        }
      } else if (S.scene === 'out') {
        S.shakeT0 = performance.now(); S.shakeDur = 240; S.shakeAmp = 5;
      }
      /* v20 : 번개가 터지면 천둥·방전음을 확실히 (오디오가 잠들어 있으면 깨워서) */
      if (S.scene === 'out') SFX.thunder();
      break;
    }
    /* v44 : 🏮 붉은 초롱 귀신 — 불씨 탄환 발사 · 착탄 */
    case 'lantern_fire': {
      S.lanternShots = S.lanternShots || [];
      const nowS = performance.now();
      if (!S.lanternShots.some((s) => s.id === m.id)) {
        S.lanternShots.push({ id: m.id, x: m.x, y: m.y, vx: m.vx, vy: m.vy, spd: m.spd || Math.hypot(m.vx, m.vy) || 240, recvT: nowS, nick: m.nick || '', born: nowS });
      }
      if (S.scene === 'out' && S.me) {
        const dd = Math.hypot(m.x - S.me.x, m.y - S.me.y);
        if (dd < 900) SFX.ember();
      }
      break;
    }
    case 'lantern_burst': {
      const nowS = performance.now();
      const bxw = Number(m.x) || 0, byw = Number(m.y) || 0;
      S.outFx = S.outFx || [];
      if (m.hit) {
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 70 + Math.random() * 190;
          S.outFx.push({ x: bxw, y: byw - 40, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, t0: nowS, life: 340 + Math.random() * 260,
            c: i % 3 === 0 ? '255,224,130' : i % 3 === 1 ? '255,110,50' : '255,70,30' });
        }
        while (S.outFx.length > 360) S.outFx.shift();
        if (S.scene === 'out') {
          if (S.me && m.nick === S.me.nick && S.role !== 'haku') {
            S.outFlash = nowS;
            S.shakeT0 = nowS; S.shakeDur = 300; S.shakeAmp = 8;
            const lost = Math.max(1, Math.floor(Number(m.n) || 1));
            toast('🏮 불씨에 맞았어! 별 -' + lost);
            addLossFx(lost);
          }
          SFX.pop();
        }
      } else if (S.scene === 'out') {
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 40 + Math.random() * 90;
          S.outFx.push({ x: bxw, y: byw - 30, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: nowS, life: 240 + Math.random() * 160, c: '255,150,70' });
        }
        while (S.outFx.length > 360) S.outFx.shift();
      }
      if (m.id && Array.isArray(S.lanternShots)) S.lanternShots = S.lanternShots.filter((s) => s.id !== m.id);
      break;
    }
    case 'train_soon': {
      if (S.scene !== 'in') break;
      showTrainSoon();
      break;
    }
    case 'seat': {
      if (m.furn) S.seat[m.nick] = m.furn;
      else delete S.seat[m.nick];
      break;
    }
    case 'dog_bark': {
      SFX.bark();
      if (S.fieldDog) S.fieldDog.barkT = performance.now();
      break;
    }
    case 'dog_levels':
      S.dogLv = m.list || {};
      if (m.cfg) S.dogCfg = m.cfg;
      break;
    case 'dog_level': {
      /* v42 : 공용 달구 레벨 — 누가 올리든 모든 화면이 같은 lv 를 보이게 공용 키·소유자·닉까지 함께 맞춘다 */
      const nlv = Math.max(1, Math.min(10, Number(m.lv) || 1));
      if (!S.dogLv) S.dogLv = {};
      S.dogLv.dalgu = nlv;
      if (m.owner) S.dogLv[m.owner] = nlv;
      if (m.nick) S.dogLv[m.nick] = nlv;
      if (m.cfg) S.dogCfg = m.cfg;
      if (m.nick && S.me && m.nick === S.me.nick) {
        toast('🐕 달구가 lv.' + m.lv + ' 이 되었어요!' + (m.spent ? ' (별 ' + m.spent + '개 사용)' : ''));
        SFX.chime();
        closeBotMenu();
      }
      paintDogBadge();
      break;
    }
    case 'dog_state':
      if (!m.id) break;
      S.dog[m.id] = { walk: !!m.walk, walkUntil: m.walkUntil || 0, follow: !!m.follow, followUntil: m.followUntil || 0, feed: !!m.feed, nick: m.nick || '' };
      /* v22 : 목줄 쿨타임 중이면 누구든 바로 알 수 있게 */
      if (m.cool) toast('🐕 달구가 아직 쉬는 중이에요 — ' + m.cool + '초 뒤에 다시 맬 수 있어요');
      paintDogTimer();
      break;
    case 'bot_rest':
      if (m.id) {
        S.dog[m.id] = S.dog[m.id] || {};
        S.dog[m.id].rest = !!m.on;
        S.dog[m.id].house = m.on ? { x: m.x, y: m.y } : null;
      }
      break;
    /* v36 : 달구·코코 — 먹는 중·풀잎 위 자세 */
    case 'pet_state': {
      const b = S.bots.get(m.id);
      if (!b) break;
      if (m.eat !== undefined) b.eat = !!m.eat;
      if (m.perch !== undefined) b.perch = !!m.perch;
      break;
    }
    /* v36 : 밥·먹이를 받은 순간 — 머리 위로 하트가 올라간다 */
    case 'pet_heart': {
      const b = S.bots.get(m.id);
      if (!b) break;
      const n = Math.max(1, Math.min(6, Number(m.n) || 3));
      for (let i = 0; i < n; i++) {
        S.petFx.push({
          x: b.rx + (Math.random() * 30 - 15), y: b.ry - 26 - Math.random() * 16,
          t0: performance.now() + i * 150, art: m.art || '', ph: Math.random() * 6.283
        });
      }
      while (S.petFx.length > 40) S.petFx.shift();
      break;
    }
    /* v36 : 친밀도 — 먹이를 준 사람에게만 토스트로 알려 준다 */
    case 'pet_love': {
      if (!m.art) break;
      const prev = Math.max(0, Number(S.petLove[m.art] || 0));
      S.petLove[m.art] = Math.max(0, Number(m.love) || 0);
      if (S.me && m.by && m.by === S.me.nick) {
        const nm = m.art === 'koko' ? '코코' : '달구';
        const lv = petLoveLv(S.petLove[m.art]);
        const add = S.petLove[m.art] - prev;
        if (add > 0) toast('❤️ ' + nm + ' 친밀도 +' + add + ' → ' + lv + '단계');
        if (add > 0 && m.up) { toast('❤️❤️ ' + nm + '와 더 친해졌어요! (' + lv + '단계)'); if (SFX && SFX.chime) SFX.chime(); }
      }
      break;
    }
    case 'ai_star_gift':
      toast('🤖 ' + (m.name || 'AI') + '가 별 ' + m.n + '개를 바닥에 뿌렸어요!');
      SFX.chime();
      break;
  }
}

/* v19 : 하쿠가 탐지 범위를 바꾸면 새로고침 없이 바로 화면에 반영 (field_rules 브로드캐스트) */
function mergeYokaiRules(rules) {
  if (!rules || typeof rules !== 'object') return;
  const keep = S.yokaiRules || {};
  const out = Object.assign({}, keep);
  ['monDetect', 'bossDetect', 'monShow', 'bossShow', 'monScale', 'bossScale', 'monStar', 'bossStar', 'monSpeed', 'bossSpeed',
    'monDetectRx', 'monDetectRy', 'monDetectOffX', 'monDetectOffY',
    'bossDetectRx', 'bossDetectRy', 'bossDetectOffX', 'bossDetectOffY', 'bossChargeSec',
    /* v44 : 초롱 귀신 설정 */
    'lanternSpeed', 'lanternDetectRx', 'lanternDetectRy', 'lanternRange', 'lanternShotSpeed', 'lanternStar', 'lanternCoolSec', 'lanternScale'].forEach((k) => {
    if (rules[k] !== undefined) out[k] = rules[k];
  });
  S.yokaiRules = out;
}
/* v20 : 0.8초 스냅샷 두 장으로 요괴 속도를 재되, 방향이 뒤집히면 새 속도만 믿는다.
   (급격한 방향 전환에서 과도하게 외삽해 튀던 문제 방지) */
function yokaiSmoothVel(old, y, span) {
  const dt = Math.max(0.15, span / 1000);
  /* 직전 스냅샷(old.x/y)과의 차이로 속도를 잰다.
     그 전 좌표(old.px/py)를 쓰면 두 구간 거리를 한 구간 시간으로 나눠 속도가 약 2배로 잡힌다. */
  let nvx = (y.x - (old.x === undefined ? y.x : old.x)) / dt;
  let nvy = (y.y - (old.y === undefined ? y.y : old.y)) / dt;
  const sp = Math.hypot(nvx, nvy), cap = 240;
  if (sp > cap) { nvx = nvx / sp * cap; nvy = nvy / sp * cap; }
  if (Math.hypot(nvx, nvy) < 1) return [0, 0];   /* 멈춘 요괴는 외삽하지 않는다 */
  const ovx = old.vx || 0, ovy = old.vy || 0;
  const rev = (nvx * ovx + nvy * ovy) < 0;
  const a = rev ? 0.85 : 0.65;
  const vx = ovx + (nvx - ovx) * a, vy = ovy + (nvy - ovy) * a;
  return [vx, vy];
}
/* v34 : 같은 id 라도 새 자리가 180px 넘게 벌어지면(재입장·재배치로 자리가 다시 뽑힘)
   이전 좌표에서 끌어오지 않고 새 자리에 즉시 세운다 — 몬스터가 옛 자리에 머무는 현상 방지 */
const YOKAI_SNAP_DIST = 180;
function yokaiJumped(old, y) {
  if (!old) return false;
  const d = Math.hypot(Number(y.x) - Number(old.rx), Number(y.y) - Number(old.ry));
  return Number.isFinite(d) && d >= YOKAI_SNAP_DIST;
}
/* v16 : 서버가 보낸 몬스터 위치를 그대로 쓴다 (모든 화면이 같은 자리) */
function applyYokai(m) {
  if (S.scene !== 'out') return;
  const now = performance.now();
  /* v19 : 서버 시각(Date.now) → 이 화면의 시계(performance.now) 로 옮긴다.
     그래야 빨간 '!' 의 남은 시간이 제대로 맞는다. */
  const srvNow = Number((m.rules && m.rules.serverNow) || 0) || Date.now();
  const toPerf = (at) => {
    const t = Number(at) || 0;
    if (t <= 0) return 0;
    const left = t - srvNow;
    return left > 0 ? now + left : 0;
  };
  const seen = new Set(m.seen || []);
  S.yokaiSeen = !!(S.me && seen.has(S.me.nick));
  const prev = new Map((S.yokai || []).map((y) => [y.id, y]));
  const sync = (y) => {
    const o0 = prev.get(y.id);
    const old = yokaiJumped(o0, y) ? null : o0;   /* v34 : 멀리 새로 놓였으면 새 자리로 */
    const alertPerf = toPerf(y.at || y.alert || 0);
    if (!old) return Object.assign({}, y, { rx: y.x, ry: y.y, px: y.x, py: y.y, st0: now, dt0: 0, vx: 0, vy: 0, dvx: 0, dvy: 0, walking: !!y.w, chAt: now, seed: 1 + Math.random() * 5, alert: alertPerf, at: alertPerf });
    const span = Math.max(60, now - (old.st0 || now));
    const vel = yokaiSmoothVel(old, y, span);
    return Object.assign({}, y, {
      rx: old.rx, ry: old.ry,
      px: old.x, py: old.y,          /* 지난 좌표 (속도 추정용) */
      st0: now, dt0: span, vx: vel[0], vy: vel[1],
      dvx: old.dvx || 0, dvy: old.dvy || 0, walking: !!y.w,
      seed: old.seed || 1 + Math.random() * 5,
      step: old.step || 0,
      /* v20.2 : 보조 천둥 트리거가 쓰는 직전 차오름 값을 새 스냅샷에 넘겨 준다(날아가면 트리거가 죽는다) */
      _chPrev: old._chPrev,
      chAt: (y.ch || 0) > (old.ch || 0) ? now : (old.chAt || now),   /* v19 : 경고 원 차오름 보간용 */
      alert: alertPerf, at: alertPerf
    });
  };
  S.yokai = (m.list || []).map(sync);
  const prevElite = new Map(((S.elite || []).length ? S.elite : (S.boss ? [S.boss] : [])).map((y) => [y.id, y]));
  const syncE = (y) => {
    const o0 = prevElite.get(y.id);
    const old = yokaiJumped(o0, y) ? null : o0;   /* v34 : 멀리 새로 놓였으면 새 자리로 */
    const alertPerf = toPerf(y.at || y.alert || 0);
    if (!old) return Object.assign({}, y, { rx: y.x, ry: y.y, px: y.x, py: y.y, st0: now, dt0: 0, vx: 0, vy: 0, dvx: 0, dvy: 0, walking: !!y.w, seed: 1 + Math.random() * 5, chAt: now, alert: alertPerf, at: alertPerf });
    const span = Math.max(60, now - (old.st0 || now));
    const vel = yokaiSmoothVel(old, y, span);
    return Object.assign({}, y, {
      rx: old.rx, ry: old.ry, px: old.x, py: old.y, st0: now, dt0: span, vx: vel[0], vy: vel[1],
      dvx: old.dvx || 0, dvy: old.dvy || 0, walking: !!y.w,
      seed: old.seed, step: old.step, alerted: old.alerted,
      _chPrev: old._chPrev,   /* v20.2 : 스냅샷이 덮어써도 보조 트리거 값 유지 */
      /* v24(1) : 이 몬스터의 낙뢰 이벤트가 이미 왔다는 표식 유지 */
      strikeEvT: old.strikeEvT || 0, strikeEvNick: old.strikeEvNick || '',
      chAt: (y.ch || 0) > (old.ch || 0) ? now : (old.chAt || now),
      alert: alertPerf, at: alertPerf
    });
  };
  S.elite = (m.elite || (m.boss ? [m.boss] : [])).map(syncE);
  S.boss = S.elite[0] || null;
  /* v44 : 🏮 붉은 초롱 귀신 위치를 일반 요괴와 같은 방식으로 이어 그린다 */
  {
    const prevL = new Map((S.lanterns || []).map((y) => [y.id, y]));
    S.lanterns = (m.lanterns || []).map((y) => {
      const o0 = prevL.get(y.id);
      const old = yokaiJumped(o0, y) ? null : o0;
      const alertPerf = toPerf(y.at || y.alert || 0);
      if (!old) return Object.assign({}, y, { kind: y.kind || 'lantern', rx: y.x, ry: y.y, px: y.x, py: y.y, st0: now, dt0: 0, vx: 0, vy: 0, dvx: 0, dvy: 0, walking: !!y.w, seed: 1 + Math.random() * 5, alert: alertPerf, at: alertPerf });
      const span = Math.max(60, now - (old.st0 || now));
      const vel = yokaiSmoothVel(old, y, span);
      return Object.assign({}, y, {
        kind: y.kind || 'lantern', rx: old.rx, ry: old.ry, px: old.x, py: old.y, st0: now, dt0: span, vx: vel[0], vy: vel[1],
        dvx: old.dvx || 0, dvy: old.dvy || 0, walking: !!y.w,
        seed: old.seed || 1 + Math.random() * 5, step: old.step || 0,
        alert: alertPerf, at: alertPerf
      });
    });
  }
  /* v44 : 불씨 탄환 — 서버 좌표를 받아 직선으로 이어 그린다 (lantern_fire 사건이 먼저 오면 잠시 유지) */
  if (Array.isArray(m.shots)) {
    const prevS = new Map((S.lanternShots || []).map((s) => [s.id, s]));
    const got = new Set();
    S.lanternShots = m.shots.map((s) => {
      got.add(s.id);
      const old = prevS.get(s.id);
      return { id: s.id, x: s.x, y: s.y, vx: s.vx, vy: s.vy, spd: s.spd || Math.hypot(s.vx, s.vy) || 240, recvT: now, nick: s.nick || '', born: old ? old.born : now };
    });
    for (const s of prevS.values()) {
      if (!got.has(s.id) && now - (s.recvT || 0) < 600) S.lanternShots.push(s);
    }
  }
  S.yokaiRules = m.rules || S.yokaiRules;
  /* v20 : 목줄을 맨 달구가 필드에 함께 나와 있으면 그 자리를 받아 둔다 */
  const dg = m.dog;
  if (!dg) S.fieldDog = null;
  else {
    const old = S.fieldDog && S.fieldDog.nick === dg.nick ? S.fieldDog : null;
    S.fieldDog = {
      id: dg.id || '', nick: dg.nick || '', ax: dg.x, ay: dg.y, a0: now,
      rx: old ? old.rx : dg.x, ry: old ? old.ry : dg.y,
      dir: dg.d || (old ? old.dir : 'down'), walking: !!dg.w, b: dg.b || 0, tg: dg.tg || '',
      barkT: old ? old.barkT : 0
    };
    /* v21 : dog_bark 이벤트를 놓쳐도 barkSeq 가 올라가면 반드시 '멍멍!' 소리를 낸다 */
    if (old && (dg.b || 0) > (old.b || 0) && (now - (old.barkT || 0)) > 400) {
      S.fieldDog.barkT = now;
      SFX.bark();
    }
  }
}

function addPlayer(p) {
  const old = S.players.get(p.nick);
  const base = {
    nick: p.nick, prof: p.prof || { kind: 'kit', kit: 'girl1' }, role: p.role || '', zone: p.zone || '',
    x: p.x, y: p.y, rx: p.x, ry: p.y, tx: p.x, ty: p.y,
    dir: p.dir || 'down', walking: !!p.walking, sleeping: !!p.sleeping, bubble: null, emo: null
  };
  if (old) {
    old.x = p.x; old.y = p.y; old.tx = p.x; old.ty = p.y;
    old.sleeping = !!p.sleeping; old.prof = p.prof || old.prof;
    /* 방 안팎(zone)과 역할도 함께 맞춘다 — 바깥으로 나간 사람이 서로 보이게 */
    old.zone = p.zone === undefined ? (old.zone || '') : (p.zone || '');
    old.role = p.role || old.role;
  }
  else S.players.set(p.nick, base);
}
/* 서버가 준 사람 목록으로 이 화면의 사람들을 한 번에 맞춘다 (없는 사람은 지운다) */
function applyRoster(list) {
  const seen = new Set();
  (list || []).forEach((p) => {
    if (!p || !p.nick) return;
    seen.add(p.nick);
    if (S.me && p.nick === S.me.nick) return;
    addPlayer(p);
  });
  for (const nick of [...S.players.keys()]) if (!seen.has(nick)) S.players.delete(nick);
}
function addBot(b, old) {
  const rec = {
    id: b.id, char: b.char, name: b.name || b.char, mode: b.mode || 'bot', controlled: !!b.controlled,
    owner: b.owner || '',
    sleeping: !!b.sleeping,
    x: b.x, y: b.y, rx: b.x, ry: b.y, tx: b.x, ty: b.y,
    dir: b.dir || 'down', walking: !!b.walking && !b.sleeping,
    bubble: old && !b.sleeping ? old.bubble : null, emo: old ? old.emo : null
  };
  if (old) { rec.rx = old.rx; rec.ry = old.ry; rec.tx = old.tx; rec.ty = old.ty; }
  if (b.sleeping && old) { rec.rx = b.x; rec.ry = b.y; rec.tx = b.x; rec.ty = b.y; }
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
function inRect(p, r) { return r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

canvas.addEventListener('pointerdown', (e) => {
  BGM.unlock();
  const p = screenToWorld(e.clientX, e.clientY);
  /* v27(16) : 마지막으로 누른 자리 — 바닥 이동이 거절되면 이 자리 둘레의 달구를 다시 찾는다 */
  S.lastTap = { x: p.x, y: p.y, cx: e.clientX, cy: e.clientY, t: Date.now() };
  /* v6 : 바깥으로 나가는 발문 · 하쿠에게 말 걸기 */
  if (S.scene === 'in' && MAP.door && inRect(p, MAP.door)) { openOutGate(); return; }
  if (S.scene === 'out' && OMAP.door && inRect(p, OMAP.door)) { openInGate(); return; }
  if (S.scene === 'in' && S.me && !S.edit) {
    const hk = hakuHit(p.x, p.y);
    if (hk) { talkHaku(); return; }
    /* v16 : 소환 캐릭터 가까이서 터치 → 원형 버튼 메뉴 */
    const bt = botAt(p.x, p.y);
    if (bt) {
      /* v27(16) : 달구는 더 멀리서 눌러도 잡히게 — 터치가 자꾸 바닥으로 새던 문제 */
      const dogTap = (bt.char || bt.art) === 'dalgu';
      const near = dist(S.me.x, S.me.y, bt.rx, bt.ry) < (dogTap ? 150 : 104);
      const acts = botActions(bt);
      if (acts.length) {
        if (!near) { toast('조금 더 가까이 붙어서 터치해 주세요'); return; }
        openBotMenu(bt, acts, e.clientX, e.clientY);
        return;
      }
    }
    /* v16 : 방석을 터치하면 앉는다 · v26(11) : 바이킹·회전목마·미끄럼틀·그네·트램폴린은 타고 논다 */
    const furn = hitFurn(p.x, p.y);
    const RIDE = ['cushion', 'viking', 'carousel', 'slide', 'swing', 'trampoline'];
    if (furn && RIDE.indexOf(furn.type) >= 0) {
      if (dist(S.me.x, S.me.y, furn.x, furn.y) > 190) { toast('조금 더 가까이 가서 터치해 주세요'); return; }
      seatMe(furn);
      return;
    }
    /* v23 : 크리스마스 트리를 터치하면 전구가 반짝이고 따뜻한 한마디 */
    if (furn && furn.type === 'xmas_tree') {
      xmasTapFx(furn.id);
      const TREE_SAY = [
        '🎄 전구가 반짝반짝 — 메리 크리스마스!',
        '🎄 꼭대기 별이 환하게 빛나고 있어요',
        '🎄 따뜻한 다실에 크리스마스가 찾아왔어요',
        '🎄 이솜이의 소원이 별빛에 담겼어요',
        '🎄 오너먼트 전구가 짱짱 울려요'
      ];
      toast(TREE_SAY[Math.floor(Math.random() * TREE_SAY.length)]);
      if (SFX && SFX.chime) SFX.chime();
      return;
    }
  }
  /* 창밖 바다기차 터치 (한 편에 한 번만) — 어떤 창문을 터치해도 된다 */
  if (S.train && !S.train.tapped) {
    for (let wi = 0; wi < MAP.windows.length; wi++) {
      const wd = MAP.windows[wi];
      /* v16 : 기차 터치 범위를 넉넉히 (창틀 바깥 여백까지) */
      if (wd && inRect(p, { x: wd.x - 40, y: wd.y - 26, w: wd.w + 80, h: wd.h + 52 })) {
        S.train.tapped = true;
        S.train.tapWi = wi;
        send({ t: 'train_bonus', tid: S.train.id });
        return;
      }
    }
  }
  /* 현관 쪽지판 터치 */
  if (MAP.board && inRect(p, MAP.board)) { openNotes(); return; }

  if (S.edit) {
    const f = hitFurn(p.x, p.y);    if (f) {
      S.sel = f.id;
      S.drag = { id: f.id, dx: p.x - f.x, dy: p.y - f.y, cx: e.clientX, cy: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (S.sel) {
      const item = S.furn.find((x) => x.id === S.sel);
      if (item && walkable(p.x, p.y)) {
        item.x = p.x; item.y = p.y;
        dropNow('f:' + item.id);
        addDropFx(item.x, item.y);
        send({ t: 'furn_move', id: item.id, x: Math.round(item.x), y: Math.round(item.y) });
      }
      return;
    }
    return;
  }
  if (!S.me) return;
  /* 잠자는 친구 옮기기 : 잠든 친구 터치 → 바닥 터치 */
  if (S.pickSleep) {
    if (S.pickSleep === 1) {
      const hit = sleepingAt(p.x, p.y);
      if (!hit) {
        if (!anySleeper()) { S.pickSleep = 0; toast('지금은 잠자는 친구가 없어요'); }
        else toast('잠자는(Zzz) 친구를 정확히 터치해 주세요');
        return;
      }
      S.sleepSel = hit;
      S.pickSleep = 2;
      /* 잡은 그대로 끌어서 원하는 자리에 놓을 수 있다 (가구 옮기기와 같은 드래그) */
      startSleepDrag(hit, e, p);
      toast(hit.label + ' → 끌어서 놓거나, 옮길 바닥을 터치하세요');
      const h = $('#walkHint');
      if (h) { h.classList.remove('hidden'); h.textContent = hit.label + '을(를) 끌어다 놓거나, 옮길 바닥을 터치하세요'; }
      return;
    }
    const sel = S.sleepSel;
    if (!sel) { S.pickSleep = 0; const h0 = $('#walkHint'); if (h0) h0.classList.add('hidden'); return; }
    /* 이미 고른 친구를 다시 잡으면 그대로 드래그 */
    const grab = sleepingAt(p.x, p.y);
    if (grab && grab.kind === sel.kind && grab.id === sel.id) {
      startSleepDrag(sel, e, p);
      return;
    }
    /* 서버 응답(moved)을 받을 때까지 선택을 유지한다 — 놓을 수 없는 자리면 다시 찍게 안내 */
    send({ t: 'move_sleeper', nick: sel.kind === 'p' ? sel.id : '', bot: sel.kind === 'b' ? sel.id : '', x: Math.round(p.x), y: Math.round(p.y) });
    return;
  }
  let spot = { x: p.x, y: p.y };
  if (!walkable(spot.x, spot.y)) {
    const near = findSpot(spot.x, spot.y);
    if (dist(near.x, near.y, spot.x, spot.y) > 220) return;
    spot = near;
  }
  S.target = spot;
});
/* ── 잠자는 친구 드래그 : 가구 옮기기와 같은 방식 (잡아서 끌고, 놓으면 그 자리로) ── */
function sleepEntity(sel) {
  if (!sel) return null;
  return sel.kind === 'p' ? S.players.get(sel.id) : S.bots.get(sel.id);
}
function startSleepDrag(sel, e, p) {
  const ent = sleepEntity(sel);
  S.sleepDrag = { sel, moved: false, sx: e.clientX, sy: e.clientY, wx: p.x, wy: p.y, dx: ent ? p.x - ent.rx : 0, dy: ent ? p.y - ent.ry : 0 };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  S.target = null;
}
function moveSleepDrag(e) {
  const d = S.sleepDrag;
  if (!d) return;
  const p = screenToWorld(e.clientX, e.clientY);
  const ent = sleepEntity(d.sel);
  if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 7) d.moved = true;
  d.wx = p.x; d.wy = p.y;
  if (ent) { ent.rx = ent.tx = p.x; ent.ry = ent.ty = p.y; }
}
function endSleepDrag() {
  const d = S.sleepDrag;
  S.sleepDrag = null;
  if (!d || !d.moved) return;
  const sel = d.sel;
  send({ t: 'move_sleeper', nick: sel.kind === 'p' ? sel.id : '', bot: sel.kind === 'b' ? sel.id : '', x: Math.round(d.wx), y: Math.round(d.wy) });
}
canvas.addEventListener('pointermove', (e) => {
  if (S.sleepDrag) { moveSleepDrag(e); return; }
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
  if (f) {
    /* 놓았을 때 톡 안착 + 스파클 */
    dropNow('f:' + f.id);
    addDropFx(f.x, f.y);
    send({ t: 'furn_move', id: f.id, x: Math.round(f.x), y: Math.round(f.y) });
  }
  S.drag = null; S.edge = 0;
}
canvas.addEventListener('pointerup', () => { endSleepDrag(); endDrag(); });
canvas.addEventListener('pointercancel', () => { S.sleepDrag = null; endDrag(); });
canvas.addEventListener('pointerleave', () => { if (S.sleepDrag) endSleepDrag(); if (S.drag) endDrag(); });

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
  /* v20.1 : 목줄을 맨 달구는 그린 자리도 주인 곁 110px 를 넘지 않는다 (줄 끝과 달구가 1:1) */
  leashStep(t);
  draw(t);
  paintBuffHud();
  paintFieldSkillTimers(t);
  paintPetChip();
  requestAnimationFrame(loop);
}

function update(dt, now) {
  const me = S.me;
  const ph = phaseNow();
  if (ph !== SKY.phase) { SKY.phase = ph; skyKey = ''; }

  if (S.drag && S.edge) {
    const before = S.cam.x;
    S.cam.x = clamp(S.cam.x + S.edge * 260 * dt, 0, Math.max(0, WORLD.W - VW / ZOOM));
    if (S.cam.x !== before) {
      const p = screenToWorld(S.drag.cx, S.drag.cy);
      const f = S.furn.find((x) => x.id === S.drag.id);
      if (f) { f.x = clampS(p.x - S.drag.dx); f.y = clampS(p.y - S.drag.dy); }
    }
  }

  if (!me || me.sleeping) { updateBots(dt, now); scheduleTrain(now); return; }
  /* v17 : 🏮 귀환 — 필드에서 1초 동안 하늘로 솟은 뒤에 다실로 넘어간다 */
  if (S.retRise) {
    me.walking = false;
    me.rx = me.x; me.ry = me.y;
    if (now - S.retRise.t0 >= S.retRise.dur) {
      S.retRise = null;
      leaveOutScene(true);
      S.landedAt = performance.now();
      toast('🏮 하쿠가 다실까지 데려다줬어요');
      SFX.chime();
      return;
    }
    updateYokai(dt, now);
    paintZone();
    return;
  }
  let vx = 0, vy = 0;
  let analog = 1;
  const knockLock = !!(S.outLock && now < S.outLock);
  if (knockLock) {
    /* 넉백 직후 짧은 경직 : 입력을 받지 않아 밀려나는 모습이 그대로 보인다 */
    vx = 0; vy = 0;
  } else if (S.joy.on) {
    /* 360도 가상 조이스틱 : 기울인 방향으로 그대로 */
    const jm = Math.hypot(S.joy.x, S.joy.y);
    vx = S.joy.x; vy = S.joy.y;
    analog = clamp(jm * 1.25, 0.25, 1);
  } else {
    if (S.held.has('left') || S.keys.has('ArrowLeft')) vx -= 1;
    if (S.held.has('right') || S.keys.has('ArrowRight')) vx += 1;
    if (S.held.has('up') || S.keys.has('ArrowUp')) vy -= 1;
    if (S.held.has('down') || S.keys.has('ArrowDown')) vy += 1;
  }
  /* v24(6) : 💨 축지법 — 하쿠가 정한 지속 시간(초)·이동 속도 배율(배) */
  const galeOn = !!(S.galeUntil && performance.now() < S.galeUntil);
  const galeMult = Number(S.field && S.field.galeSpeed) || 1.8;
  const speed = ((S.field && S.field.charSpeed) || 78) * (galeOn ? galeMult : 1);
  if (vx || vy) {
    S.target = null;
    /* v24(8) : 방석에 앉은 채 이동 입력이 오면 먼저 일어서서 바로 걸을 수 있게 */
    standUpSeat(me, vx, vy);
    const len = Math.hypot(vx, vy) || 1;
    moveBy(me, (vx / len) * speed * analog * dt, (vy / len) * speed * analog * dt);
    me.dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : (vy < 0 ? 'up' : 'down');
    me.walking = true;
    /* v17 : 마지막 이동 방향·시각을 기억한다 (순간이동 조이스틱 버퍼) */
    S.moveBuf = { dir: me.dir, t: now };
  } else if (S.target && !knockLock) {
    standUpSeat(me, 0, 0);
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

  /* 앉아 있다가 움직이면 일어난다 (다른 화면에도 알린다) */
  if (me.walking && S.seat && S.seat[me.nick]) {
    delete S.seat[me.nick];
    send({ t: 'seat', furn: '' });
  }
  separate(me, dt);
  updateKnock(now);
  me.rx = me.x; me.ry = me.y;

  /* 출입문 : 가까이 가면 안내 팝업 (다실 → 바깥 / 바깥 → 다실) */
  if (S.scene === 'in' && S.role !== 'ai' && MAP.door) {
    const dcx = MAP.door.x + MAP.door.w / 2, dcy = MAP.door.y + MAP.door.h;
    const near = dist(me.x, me.y, dcx, dcy) < 126;
    if (near && !S.doorNearIn && (!S.doorAtIn || now - S.doorAtIn > 5000)) { S.doorAtIn = now; openOutGate(); }
    S.doorNearIn = near;
  } else if (S.scene === 'out' && OMAP.door) {
    const dcx = OMAP.door.x + OMAP.door.w / 2, dcy = OMAP.door.y + OMAP.door.h;
    const near = dist(me.x, me.y, dcx, dcy) < 132;
    /* 밖에 막 나온 직후에는 안내를 띄우지 않는다 (문 앞에서 바로 팝업이 뜨면 놀란다) */
    const settled = !S.outArriveAt || now - S.outArriveAt > 3500;
    if (near && settled && !S.doorNearOut && (!S.doorAtOut || now - S.doorAtOut > 5000)) { S.doorAtOut = now; openInGate(); }
    S.doorNearOut = near;
  }

  /* 별사탕 줍기 : 가까이 가면 자동으로 주워진다 (하쿠·AI는 별을 먹지 않는다) */
  if (S.scene === 'in') {
    /* 별 획득 판정 : 발 위치뿐 아니라 몸통(가슴) 중심에서도 잰다.
       서버가 한 번 놓쳐도(star_miss) 3초 뒤 다시 시도할 수 있게 한다. */
    if (S.role !== 'haku' && S.role !== 'ai') for (const st of S.starMap.values()) {
      if (S.pickSent.has(st.id) && now - (S.pickAt.get(st.id) || 0) < 3000) continue;
      const d1 = dist(me.x, me.y, st.x, st.y);
      const d2 = dist(me.x, me.y - 46, st.x, st.y);
      if (Math.min(d1, d2) < 54) {
        S.pickSent.add(st.id);
        S.pickAt.set(st.id, now);
        addAbsorb(st.x, st.y - 8, 1);
        send({ t: 'star_take', id: st.id });
      }
    }
  } else {
    /* 바깥 별 : 하쿠는 받지 않는다(닿아도 그냥 지나간다) · 투명(5초) 중에도 줍지 않는다 */
    const invisibleNow = !!(S.invisUntil && performance.now() < S.invisUntil);
    if (S.role !== 'haku' && !invisibleNow) for (const st of S.outStars) {
      /* v27(15) : 시간이 다 된 보너스 별은 줍지 않는다 */
      if (st.bonus && st.until && Number(st.until) <= Date.now()) continue;
      /* v30(1) : 바깥 별 재시도 대기를 3초 → 0.8초로 줄여 스쳐 지나가거나 렉이 걸려도 곧바로 다시 줍는다 */
      if (S.pickSent.has('o' + st.id) && now - (S.pickAt.get('o' + st.id) || 0) < 800) continue;
      const d1 = dist(me.x, me.y, st.x, st.y);
      const d2 = dist(me.x, me.y - 46, st.x, st.y);
      /* v30(1) : 정예 보너스 별은 판정 반경을 56 → 76 으로 넓힌다 (발 위치·몸통 중심 모두) */
      const pickR = st.bonus ? 76 : 56;
      if (Math.min(d1, d2) < pickR) {
        S.pickSent.add('o' + st.id);
        S.pickAt.set('o' + st.id, now);
        addAbsorb(st.x, st.y - 8, 1);
        SFX.take();
        send({ t: 'out_star_take', id: st.id });
      }
    }
    updateYokai(dt, now);
  }

  if (now - S.lastSend > 80) {
    if (S.aiMode) send({ t: 'bot_ctl', x: Math.round(me.x), y: Math.round(me.y), d: me.dir, w: me.walking ? 1 : 0 });
    else send({ t: 'move', x: Math.round(me.x), y: Math.round(me.y), d: me.dir, w: me.walking ? 1 : 0 });
    S.lastSend = now;
  }
  for (const p of S.players.values()) {
    p.rx += (p.tx - p.rx) * Math.min(1, dt * 11);
    p.ry += (p.ty - p.ry) * Math.min(1, dt * 11);
  }
  updateBots(dt, now);
  scheduleTrain(now);
  if (S.scene === 'out') {
    paintZone();
    /* 순간이동 버튼 활성(움직임 0.45초 버퍼)과 투명 버튼(탐지 여부)이 바뀔 때만 다시 칠한다 */
    const tpOn = !!(me.walking || (now - ((S.moveBuf && S.moveBuf.t) || 0) < 450));
    const gOn = !!(S.galeUntil && performance.now() < S.galeUntil);
    const ivOn = !!(S.invisUntil && performance.now() < S.invisUntil);
    const rrOn = !!S.retRise;
    if (S._tpOn !== tpOn || S._seenDraw !== !!S.yokaiSeen || S._galeOn !== gOn || S._invisOn !== ivOn || S._rrOn !== rrOn) {
      S._tpOn = tpOn; S._seenDraw = !!S.yokaiSeen; S._galeOn = gOn; S._invisOn = ivOn; S._rrOn = rrOn;
      paintFieldSkills();
      paintFieldSkillTimers(performance.now());
    }
  }
  paintDogTimer();
}

function updateBots(dt, now) {
  for (const b of S.bots.values()) {
    if (b.controlled) continue;
    if (b.sleeping) { b.walking = false; b.queue = null; continue; }
    /* 예약된 걸음 : 출발 시각이 되면 그 때 걷기 시작한다 */
    if (b.queue) {
      if (now >= b.queue.at) {
        b.tx = b.queue.gx; b.ty = b.queue.gy; b.dir = b.queue.dir || b.dir;
        b.queue = null;
      } else {
        b.walking = false;
        continue;
      }
    }
    const dx = b.tx - b.rx, dy = b.ty - b.ry;
    const d = Math.hypot(dx, dy);
    /* v20.1 : 목줄을 맨 달구는 서버가 178px/s 로 끌고 가므로 화면에서도 그만큼 빨리 따라붙는다 */
    const dgl = b.char === 'dalgu' ? S.dog[b.id] : null;
    const leashed = !!(dgl && dgl.walk && dgl.walkUntil >= Date.now());
    const sp = b.char === 'soot' ? 54 : b.char === 'noface' ? 26 : (leashed ? 260 : 44);
    if (d < 0.6) b.walking = false;
    else {
      const st = Math.min(sp * dt, d);
      b.rx += dx / d * st; b.ry += dy / d * st;
      b.walking = true;
      if (Math.abs(dx) > Math.abs(dy)) b.dir = dx < 0 ? 'left' : 'right';
      else b.dir = dy < 0 ? 'up' : 'down';
    }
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

/* ═══════════ 바다기차 이벤트 (서버가 띄우는 한 편을 모두가 함께 본다) ═══════════ */
function scheduleTrain(now) {
  if (S.train && now - S.train.t0 > S.train.dur) {
    S.train = null;
    const el = $('#trainMsg');
    if (el) el.classList.add('hidden');
  }
}
let trainMsgTimer = 0;
function showTrainMsg() {
  const el = $('#trainMsg');
  if (!el || S.scene !== 'in') return;
  el.innerHTML = '🚂 기차가 지나가요!<span>창밖 기차를 터치하면 별을 받을 수 있어요 ⭐</span>';
  el.classList.add('hidden');
  void el.offsetWidth;
  el.classList.remove('hidden');
  clearTimeout(trainMsgTimer);
  trainMsgTimer = setTimeout(() => el.classList.add('hidden'), 5200);
}
function trainFall(wi) {
  const useWi = typeof wi === 'number' ? wi : (S.train && typeof S.train.tapWi === 'number' ? S.train.tapWi : (S.train ? S.train.wi : 0));
  const wd = MAP.windows[useWi] || MAP.windows[0];
  if (!wd || !S.me) return;
  const x0 = wd.x + wd.w * 0.5, y0 = wd.y + wd.h * 0.58;
  const x1 = S.me.rx, y1 = S.me.ry - 8;
  for (let i = 0; i < 8; i++) {
    S.falling.push({
      x0: x0 + (Math.random() * 40 - 20), y0: y0 + (Math.random() * 10 - 5),
      x1: x1 + (Math.random() * 80 - 40), y1: y1 + (Math.random() * 46 - 23),
      arc: -150 - Math.random() * 110,
      t0: performance.now() + i * 70, dur: 1050 + Math.random() * 280,
      spin: Math.random() * 6.28
    });
  }
}

/* ═══════════ 그리기 ═══════════ */
function draw(now) {
  g2.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
  g2.clearRect(0, 0, VW, VH);
  g2.fillStyle = '#0d0907';
  g2.fillRect(0, 0, VW, VH);
  camera();
  /* 요괴에게 맞은 직후 0.3초 남짓 화면이 가볍게 흔들린다 */
  const sk = now - (S.shakeT0 === undefined ? -1e9 : S.shakeT0);
  if (sk >= 0 && sk < (S.shakeDur || 0)) {
    const k = 1 - sk / S.shakeDur;
    const amp = (S.shakeAmp || 6) * k * k;
    SHX = Math.sin(sk * 0.21) * amp;
    SHY = Math.cos(sk * 0.27) * amp * 0.8;
  } else { SHX = 0; SHY = 0; }
  g2.imageSmoothingEnabled = ZOOM < 0.98;

  const CM = curMap();
  const CW = curWorld();
  const viewW = VW / ZOOM, viewH = VH / ZOOM;
  const cxs = Math.max(0, S.cam.x), cys = Math.max(0, S.cam.y);
  const sw = Math.min(CW.W - cxs, viewW), sh = Math.min(CW.H - cys, viewH);
  if (sw > 0 && sh > 0) {
    g2.drawImage(CM.cv, cxs, cys, sw, sh, (cxs - S.cam.x) * ZOOM + SHX, (cys - S.cam.y) * ZOOM + SHY, sw * ZOOM, sh * ZOOM);
  }

  /* 창밖 */
  CM.windows.forEach((wd, wi) => {
    const wx = sx(wd.x), wy = sy(wd.y), ww = wd.w * ZOOM, wh = wd.h * ZOOM;
    if (wx > VW || wy > VH || wx + ww < 0 || wy + wh < 0) return;
    g2.save();
    g2.beginPath(); g2.rect(wx, wy, ww, wh); g2.clip();
    if (wi % 2) {
      g2.translate(wx + ww, wy);
      g2.scale(-1, 1);
      g2.drawImage(ensureSky(wd.w, wd.h, wi), 0, 0, ww, wh);
      g2.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      g2.beginPath(); g2.rect(wx, wy, ww, wh); g2.clip();
    } else {
      g2.drawImage(ensureSky(wd.w, wd.h, wi), wx, wy, ww, wh);
    }
    drawWeather(g2, wx, wy, ww, wh, now);
    /* 기차 1대가 세 창문을 가로질러 연속으로 지나간다 (창문마다 따로 그리지 않는다) */
    if (S.train) drawTrainSpan(now);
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

  if (SKY.phase === 'night') {
    for (let i = 0; i < 18; i++) {
      const bx = ((i * 149.7 + Math.sin(now / 2600 + i) * 26 + now / 320) % (WORLD.W + 40)) - 20;
      const by = 420 + ((i * 61.3 + Math.sin(now / 1900 + i * 2) * 18 + now / 900) % 720);
      const px = sx(bx), py = sy(by);
      if (px < -6 || px > VW + 6 || py < -6 || py > VH + 6) continue;
      const a = 0.16 + 0.32 * (0.5 + 0.5 * Math.sin(now / 900 + i * 1.7));
      g2.fillStyle = 'rgba(255,214,140,' + a.toFixed(3) + ')';
      g2.fillRect(Math.round(px), Math.round(py), 1.5, 1.5);
    }
  }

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
    g2.restore();
  }

  /* 가구 + 캐릭터 (y 순) */
  /* 바깥 입구 안전 구역 : 숨쉬는 황금빛 테두리 (캐릭터 뒤) */
  if (S.scene === 'out') drawSafeFx(now);
  /* v26(8) : 달구 탐지 원의 뒤쪽(위) 반원은 캐릭터를 그리기 전에 바닥에 깐다 */
  if (S.scene === 'out') drawDogRing(now, 'back');

  tagBoxes.length = 0;
  const list = [];
  const zoneNow = S.scene === 'out' ? 'out' : '';
  if (S.scene === 'in') for (const f of S.furn) list.push({ y: f.y, kind: 'f', e: f });
  for (const p of S.players.values()) if ((!S.me || p.nick !== S.me.nick) && (p.zone || '') === zoneNow) list.push({ y: p.ry, kind: 'p', e: p });
  if (S.scene === 'in') for (const b of S.bots.values()) { if (b.controlled) continue; list.push({ y: b.ry, kind: 'b', e: b }); }
  if (S.me) list.push({ y: S.me.ry, kind: 'me', e: S.me });
  list.sort((a, b) => a.y - b.y);

  for (const item of list) {
    if (item.kind === 'f') {
      const f = item.e;
      const FD = FURN[f.type];
      const FW = FD.w, FH = FD.h;
      const isSel = S.edit && S.sel === f.id;
      /* 놓았을 때 톡 안착하는 짧은 탄성 바운스 (월드 px) */
      const bnc = bounceOffset('f:' + f.id, now);
      /* 잡았을 때 살짝 커지며 둥실 떠오름 */
      const lift = (isSel ? 7.5 : 0) + bnc;
      const sc = isSel ? 1.085 : 1;
      g2.save();
      g2.translate(sx(f.x), sy(f.y) - lift * ZOOM);
      g2.scale(ZOOM, ZOOM);
      g2.translate(-FW / 2, -FH);
      if (sc !== 1) {
        g2.translate(FW / 2, FH);
        g2.scale(sc, sc);
        g2.translate(-FW / 2, -FH);
      }
      if (isSel) {
        /* 선택 : 강조 그림자 */
        g2.save();
        g2.shadowColor = 'rgba(255,196,96,.85)';
        g2.shadowBlur = 16;
        g2.fillStyle = 'rgba(0,0,0,0)';
        g2.fillRect(0, 0, FW, FH);
        g2.restore();
      }
      FD.draw(g2, (f.rot | 0) % 4);
      /* v23 : 크리스마스 트리를 터치하면 잠깐 반짝인다 */
      if (f.type === 'xmas_tree') {
        const k = xmasTapK(f.id);
        if (k >= 0) drawXmasTapBurst(g2, FW, FH, k);
      }
      /* 꾸미기 모드 : 옮길 수 있는 가구마다 빙글빙글 도는 점선·반짝이 테두리 */
      if (S.edit) editRing(g2, FW, FH, now, isSel);
      g2.restore();
      continue;
    }
    drawChar(item.e, item.kind === 'b', now);
  }

  /* v21 : 질풍 잔상 (캐릭터 뒤 · 요괴 앞) */
  if (S.scene === 'out') drawTpGhosts(now);
  /* v16 : 달구 산책 목줄 */
  if (S.scene === 'in') drawDogLeash(now);
  /* 별사탕 (콘페이토) */
  if (S.scene === 'in') for (const st of S.starMap.values()) drawStar(st, now);
  /* 바깥 별 : 일반 +1 · 황금 +3 */
  if (S.scene === 'out') {
    for (const st of S.outStars) drawOutStar(st, now);
    /* v20 : 목줄을 맨 달구가 함께 나와 있으면 사람과 줄로 이어 그린다 */
    drawFieldDog(now);
    for (const y of S.yokai) drawYokai(y, now);
    for (const e of (S.elite || [])) drawYokai(e, now);
    for (const l of (S.lanterns || [])) drawYokai(l, now);
    drawLanternShots(now);
    drawBossSwing(now);
    drawStrikeFx(now);
    drawOutFx(now);
    /* v20 : 은신·질풍 같은 지속 효과는 오른쪽 위 버프 HUD 한 곳에 모아 보여 준다 */
    drawSafeArrow(now);
    drawComboPop(now);
    drawGaleFx(now);
  }
  drawAbsorb(now);
  /* v26(2) : 벼락에 잃은 별 수(-N) */
  if (S.scene === 'out') drawLossFx(now);
  /* 기차가 떨어뜨린 별 */
  drawFalling(now);
  /* 가구·잠자는 친구를 놓았을 때의 스파클 */
  drawDropFx(now);
  /* v36 : 밥·먹이를 받은 달구·코코의 하트 */
  if (S.scene === 'in') drawPetFx(now);

  positionBubbles(now);
  if (S.scene === 'in') positionBoardTag();
  else { const el = $('#boardTag'); if (el) el.style.display = 'none'; }
}

/* 안전 구역(결계) 테두리 : 숨쉬듯 밝아졌다 어두워지는 황금빛 글로우 + 선 위를 흐르는 별빛 스파클 */
function drawSafeFx(now) {
  const SZ = OMAP.safe;
  if (!SZ) return;
  /* v19 : 가로 rx · 세로 ry 타원 결계 */
  const cx = sx(SZ.cx), cy = sy(SZ.cy);
  const rx = (SZ.rx || SZ.r) * ZOOM, ry = (SZ.ry || SZ.r) * ZOOM;
  const rMax = Math.max(rx, ry);
  if (cx + rx < -60 || cx - rx > VW + 60 || cy + ry < -60 || cy - ry > VH + 60) return;
  const pulseC = 0.5 - 0.5 * Math.cos(now / 760);
  g2.save();
  const grC = g2.createRadialGradient(cx, cy, rMax * 0.1, cx, cy, rMax);
  grC.addColorStop(0, 'rgba(255,224,150,' + (0.05 + 0.10 * pulseC).toFixed(3) + ')');
  grC.addColorStop(0.7, 'rgba(255,214,140,' + (0.035 + 0.05 * pulseC).toFixed(3) + ')');
  grC.addColorStop(1, 'rgba(255,200,110,0)');
  g2.fillStyle = grC;
  g2.beginPath(); g2.ellipse(cx, cy, rx, ry, 0, 0, 7); g2.fill();
  g2.strokeStyle = 'rgba(255,206,110,' + (0.18 + 0.36 * pulseC).toFixed(3) + ')';
  g2.lineWidth = 3 + 4 * pulseC;
  g2.shadowColor = 'rgba(255,204,110,' + (0.45 + 0.5 * pulseC).toFixed(3) + ')';
  g2.shadowBlur = 12 + 22 * pulseC;
  g2.beginPath(); g2.ellipse(cx, cy, rx, ry, 0, 0, 7); g2.stroke();
  g2.strokeStyle = 'rgba(255,250,222,' + (0.30 + 0.55 * pulseC).toFixed(3) + ')';
  g2.lineWidth = 1.4;
  g2.shadowBlur = 6;
  g2.beginPath(); g2.ellipse(cx, cy, rx, ry, 0, 0, 7); g2.stroke();
  g2.restore();
  /* 테두리를 따라 흐르는 별빛 */
  for (let i = 0; i < 16; i++) {
    const a = (i / 16 + now / 14000) % 1 * Math.PI * 2;
    const px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry;
    if (px < -20 || px > VW + 20 || py < -20 || py > VH + 20) continue;
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(now / 430 + i * 1.9));
    const sz = (1.6 + 2.4 * tw) * Math.max(0.8, ZOOM);
    g2.fillStyle = 'rgba(255,246,196,' + tw.toFixed(2) + ')';
    g2.beginPath(); g2.arc(px, py, sz, 0, 7); g2.fill();
  }
  return;
}
function positionBoardTag() {
  const el = $('#boardTag');
  if (!el || !MAP.board || S.scene !== 'in') return;
  const b = MAP.board;
  const px = sx(b.x + b.w / 2), py = sy(b.y + 11);
  if (px < -70 || px > VW + 70 || py < -16 || py > VH + 16) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.style.left = clamp(px, 40, VW - 40) + 'px';
  el.style.top = Math.max(10, py) + 'px';
}

/* 기차 1대가 창문 3개를 가로질러 지나간다 :
   세 창문의 전체 폭을 하나의 선로로 보고 그 위에 한 편만 그린다.
   각 창문은 자기 유리 영역으로 잘라서 보여 주므로, 기차는 창틀에 가려지며 이어진다. */
function drawTrainSpan(now) {
  const wins = MAP.windows;
  if (!wins || !wins.length || !S.train) return;
  const wx0 = wins[0].x;
  const last = wins[wins.length - 1];
  const wx1 = last.x + last.w;
  const spanPx = (wx1 - wx0) * ZOOM;
  if (spanPx <= 0) return;
  const h = wins[0].h * ZOOM;
  const carH = h * 0.215;
  const carW = spanPx * 0.19;
  const cars = 5;
  const total = carW * cars;
  const p = clamp((now - S.train.t0) / S.train.dur, 0, 1);
  const railY = sy(wins[0].y + wins[0].h * 0.60);
  const x0 = sx(wx0) - total - 24 + p * (spanPx + total + 48);
  const trY = railY - carH;
  /* 선로 그늘 */
  g2.fillStyle = 'rgba(6,12,20,.34)';
  g2.fillRect(sx(wx0), railY - 1, spanPx, 3);
  for (let i = 0; i < cars; i++) {
    const cx = x0 + i * carW;
    if (cx > sx(wx1) || cx + carW < sx(wx0)) continue;
    const cw = carW - 2;
    g2.fillStyle = '#0e1824';
    g2.fillRect(cx, trY, cw, carH);
    g2.fillStyle = '#243548';
    g2.fillRect(cx - 1, trY - carH * 0.10, cw + 2, carH * 0.12);
    const wy2 = trY + carH * 0.26, wht = carH * 0.34;
    for (let k = 0; k < 4; k++) {
      const ww2 = cw * 0.18;
      const wx2 = cx + cw * (0.06 + k * 0.235);
      g2.fillStyle = (i === 0 && k === 0) ? 'rgba(255,246,200,.95)' : 'rgba(255,214,138,.92)';
      g2.fillRect(wx2, wy2, ww2, wht);
      g2.fillStyle = 'rgba(255,255,255,.32)';
      g2.fillRect(wx2, wy2, ww2, 1);
    }
    g2.fillStyle = '#1b2836';
    g2.fillRect(cx, trY + carH * 0.68, cw, carH * 0.10);
    g2.fillStyle = '#070d14';
    for (let k = 0; k < 3; k++) g2.fillRect(cx + cw * (0.12 + k * 0.32), trY + carH * 0.80, cw * 0.10, carH * 0.14);
    if (i < cars - 1) { g2.fillStyle = '#101a26'; g2.fillRect(cx + cw, trY + carH * 0.34, 2, carH * 0.36); }
    g2.fillStyle = 'rgba(150,196,238,.20)';
    g2.fillRect(cx, railY + 2, cw, 1);
  }
  const headX = x0 + total;
  if (headX > sx(wx0) - 20 && headX < sx(wx1) + 20) {
    const hg = g2.createRadialGradient(headX, trY + carH * 0.5, 1, headX, trY + carH * 0.5, carH * 0.9);
    hg.addColorStop(0, 'rgba(255,246,200,.75)');
    hg.addColorStop(1, 'rgba(255,220,140,0)');
    g2.fillStyle = hg;
    g2.beginPath(); g2.arc(headX, trY + carH * 0.5, carH * 0.9, 0, 7); g2.fill();
  }
  g2.fillStyle = 'rgba(220,232,244,.22)';
  for (let i = 0; i < 10; i++) {
    const cx = x0 + i * carW * 0.5 + Math.sin(now / 400 + i) * 5;
    const cy = trY - carH * 0.18 - ((now / 260 + i * 7) % 10);
    g2.fillRect(cx, cy, 4, 2);
  }
}
const STAR_COLORS = [['#ffe9a8', '#ffc44d', '#e8981f'], ['#ffd0e0', '#ff8fb4', '#e05a86'], ['#cdf3d8', '#7fe0a8', '#33b070'], ['#d6e6ff', '#8fbaff', '#4a76d8']];
/* ── v16 : 별이 캐릭터 쪽으로 빨려들어가며 작아지는 모션 ── */
/* v26(2) : 벼락에 맞아 잃은 별 수(-N)를 캐릭터 위에 크게 띄운다 */
function addLossFx(n) {
  S.lossFx.push({ n: Math.max(1, n || 1), t0: performance.now() });
  while (S.lossFx.length > 4) S.lossFx.shift();
}
function drawLossFx(now) {
  if (!S.lossFx.length || !S.me) return;
  const K = Math.max(0.9, Math.min(1.35, VW / 400));
  const px = sx(S.me.rx), py = sy(S.me.ry);
  for (const f of S.lossFx) {
    const age = now - f.t0;
    if (age < 0 || age > 1400) continue;
    const p = age / 1400;
    const rise = Math.pow(p, 0.72) * 64 * K;
    const a = age < 900 ? 1 : Math.max(0, 1 - (age - 900) / 500);
    const pop = age < 170 ? 1.5 - 0.5 * (age / 170) : 1;
    g2.save();
    g2.globalAlpha = a;
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.font = '900 ' + (25 * K * pop).toFixed(1) + 'px "Arial Black","Noto Sans KR",sans-serif';
    g2.lineJoin = 'round';
    g2.lineWidth = 5 * K;
    g2.strokeStyle = 'rgba(58,4,0,.92)';
    g2.strokeText('-' + f.n, px, py - 96 * K - rise);
    g2.fillStyle = '#ff4a2a';
    g2.shadowColor = 'rgba(255,90,40,.9)';
    g2.shadowBlur = 16 * K;
    g2.fillText('-' + f.n, px, py - 96 * K - rise);
    g2.shadowBlur = 0;
    g2.font = '900 ' + (12 * K * pop).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g2.fillStyle = '#ffd98a';
    g2.fillText('⭐ ' + f.n + '개 잃었어요', px, py - 96 * K - rise + 20 * K);
    g2.restore();
  }
  S.lossFx = S.lossFx.filter((f) => now - f.t0 <= 1500);
}
function addAbsorb(x, y, n) {
  const now = performance.now();
  for (let i = 0; i < Math.max(1, Math.min(3, n || 1)); i++) {
    S.absorb.push({ kind: 'star', x: x + (Math.random() * 16 - 8), y: y + (Math.random() * 12 - 6), t0: now + i * 60, dur: 430 });
  }
  while (S.absorb.length > 40) S.absorb.shift();
}
function drawAbsorb(now) {
  if (!S.absorb || !S.absorb.length) return;
  const keep = [];
  for (const a of S.absorb) {
    const t = (now - a.t0) / (a.dur || 430);
    if (t >= 1) continue;
    if (t < 0) { keep.push(a); continue; }
    keep.push(a);
    if (a.kind === 'tp') {
      const px = sx(a.x), py = sy(a.y);
      for (let i = 0; i < 3; i++) {
        const p = clamp(t - i * 0.12, 0, 1);
        g2.strokeStyle = 'rgba(160,235,255,' + (0.75 * (1 - p)).toFixed(3) + ')';
        g2.lineWidth = 2.2 * (1 - p) + 0.6;
        g2.beginPath(); g2.ellipse(px, py - 40, (8 + p * 40) * ZOOM, (4 + p * 16) * ZOOM, 0, 0, 7); g2.stroke();
      }
      continue;
    }
    const me = S.me;
    const tx = me ? me.rx : a.x, ty = me ? me.ry - 44 : a.y;
    const e = 1 - Math.pow(1 - t, 2.2);
    const ax = a.x + (tx - a.x) * e, ay = a.y + (ty - a.y) * e - Math.sin(Math.PI * t) * 26;
    const px = sx(ax), py = sy(ay);
    const sc = Math.max(0.12, 1 - t * 0.92);
    g2.save();
    g2.globalAlpha = Math.max(0, 1 - t * 0.5);
    g2.translate(px, py);
    g2.scale(sc, sc);
    const R = 7.2 * Math.max(0.9, ZOOM) * 1.5;
    const halo = g2.createRadialGradient(0, 0, 1, 0, 0, R * 2.2);
    halo.addColorStop(0, 'rgba(255,240,180,.75)');
    halo.addColorStop(1, 'rgba(255,210,100,0)');
    g2.fillStyle = halo;
    g2.beginPath(); g2.arc(0, 0, R * 2.2, 0, 7); g2.fill();
    g2.beginPath();
    for (let i = 0; i < 16; i++) {
      const ang = -Math.PI / 2 + i * Math.PI / 8;
      const rr = i % 2 ? R * 0.42 : R;
      const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
      if (i === 0) g2.moveTo(x, y); else g2.lineTo(x, y);
    }
    g2.closePath();
    const gd = g2.createLinearGradient(-R, -R, R, R);
    gd.addColorStop(0, '#fffbe0'); gd.addColorStop(0.5, '#ffdc72'); gd.addColorStop(1, '#e8a02a');
    g2.fillStyle = gd;
    g2.fill();
    g2.restore();
  }
  S.absorb = keep;
}

/* ═══════════ v21 : 질풍 잔상 — 출발지→도착지 경로를 따라 반투명 캐릭터 5겹 ═══════════ */
function spawnTpGhosts(x0, y0, x1, y1) {
  if (!S.me) return;
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 8) return;
  const now = performance.now();
  const N = 5;
  S.tpGhosts = S.tpGhosts || [];
  for (let i = 0; i < N; i++) {
    const t = (i + 0.55) / (N + 0.4);          /* 0.10 … 0.92 : 출발지에서 도착지로 차례대로 */
    S.tpGhosts.push({
      x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t,
      dir: S.me.dir || 'down',
      t0: now + i * 28, dur: 360 + i * 45
    });
  }
  while (S.tpGhosts.length > 12) S.tpGhosts.shift();
}
function drawTpGhosts(now) {
  if (!S.tpGhosts || !S.tpGhosts.length) return;
  const keep = [];
  const spr = S.me ? spriteFor(S.me, false) : null;
  const w0 = spr && spr.w ? spr.w : 196;
  let base = 'right';
  if (S.me && S.me.prof && S.me.prof.kind === 'spr' && S.me.prof.spr && SPR_FACING[S.me.prof.spr]) base = SPR_FACING[S.me.prof.spr];
  else if (S.me) base = (S.me.prof && S.me.prof.facing) || 'right';
  for (const g of S.tpGhosts) {
    const p = (now - g.t0) / g.dur;
    if (p < 0) { keep.push(g); continue; }
    if (p >= 1) continue;
    keep.push(g);
    const px = sx(g.x), py = sy(g.y);
    if (px < -120 || px > VW + 120 || py < -80 || py > VH + 120) continue;
    const w = w0 * ZOOM, h = (spr && spr.h ? spr.h : 196) * ZOOM;
    const a = 0.42 * Math.pow(1 - p, 1.5);
    const flip = !(spr && spr.noFlip) && ((g.dir === 'left' && base === 'right') || (g.dir === 'right' && base === 'left'));
    /* 발밑 하늘빛 잔물결 */
    g2.save();
    g2.globalAlpha = Math.min(1, a * 1.6);
    g2.strokeStyle = 'rgba(150,235,255,.9)';
    g2.lineWidth = 1.6 * ZOOM;
    g2.beginPath(); g2.ellipse(px, py, (13 + p * 12) * ZOOM, (4.5 + p * 4) * ZOOM, 0, 0, 7); g2.stroke();
    g2.restore();
    if (!spr || !spr.cv) continue;
    g2.save();
    g2.globalAlpha = a;
    g2.translate(px, py);
    if (flip) g2.scale(-1, 1);
    g2.drawImage(spr.cv, Math.round(-w / 2), Math.round(-h), Math.round(w), Math.round(h));
    /* 잔상만의 하늘빛 덧칠 — 실루엣이 배경에 묻히지 않게 */
    g2.globalCompositeOperation = 'source-atop';
    g2.globalAlpha = a * 0.5;
    g2.fillStyle = '#9fe8ff';
    g2.fillRect(Math.round(-w / 2), Math.round(-h), Math.round(w), Math.round(h));
    g2.restore();
  }
  S.tpGhosts = keep;
}

function drawStar(st, now) {
  const k = Math.max(0.9, ZOOM) * 1.62;   /* 별사탕을 1.6배 크게 */
  const px = sx(st.x), py = sy(st.y) + Math.sin(now / 620 + st.id * 1.7) * 3.2 * k;
  if (px < -30 || px > VW + 30 || py < -30 || py > VH + 30) return;
  const col = STAR_COLORS[st.id % STAR_COLORS.length];
  const tw = 0.55 + 0.45 * Math.sin(now / 240 + st.id);
  /* 반짝임 후광 */
  const halo = g2.createRadialGradient(px, py, 1, px, py, 20 * k);
  halo.addColorStop(0, 'rgba(255,236,170,' + (0.32 * tw).toFixed(3) + ')');
  halo.addColorStop(0.45, 'rgba(255,214,120,' + (0.12 * tw).toFixed(3) + ')');
  halo.addColorStop(1, 'rgba(255,200,90,0)');
  g2.fillStyle = halo;
  g2.beginPath(); g2.arc(px, py, 20 * k, 0, 7); g2.fill();
  /* 콘페이토 : 뾰족한 별사탕 */
  g2.save();
  g2.translate(px, py);
  /* 그림자 */
  g2.fillStyle = 'rgba(20,10,6,.22)';
  g2.beginPath(); g2.ellipse(0, 6 * k, 6.5 * k, 2.2 * k, 0, 0, 7); g2.fill();
  const R = 7.2 * k;
  g2.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 8;
    const rr = i % 2 ? R * 0.42 : R;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) g2.moveTo(x, y); else g2.lineTo(x, y);
  }
  g2.closePath();
  const gd = g2.createLinearGradient(-R, -R, R, R);
  gd.addColorStop(0, col[0]); gd.addColorStop(0.55, col[1]); gd.addColorStop(1, col[2]);
  g2.fillStyle = gd;
  g2.fill();
  g2.strokeStyle = 'rgba(120,70,20,.35)';
  g2.lineWidth = 0.7;
  g2.stroke();
  g2.fillStyle = 'rgba(255,255,255,.85)';
  g2.beginPath(); g2.arc(-2 * k, -2.4 * k, 1.5 * k, 0, 7); g2.fill();
  g2.restore();
  /* 반짝이 */
  const sp = 0.5 + 0.5 * Math.sin(now / 180 + st.id * 2);
  g2.strokeStyle = 'rgba(255,248,210,' + (0.45 + 0.5 * sp).toFixed(2) + ')';
  g2.lineWidth = 1;
  const d1 = 9 * k + sp * 4 * k;
  g2.beginPath();
  g2.moveTo(px - d1, py); g2.lineTo(px - d1 + 4 * k, py);
  g2.moveTo(px + d1 - 4 * k, py); g2.lineTo(px + d1, py);
  g2.moveTo(px, py - d1); g2.lineTo(px, py - d1 + 4 * k);
  g2.moveTo(px, py + d1 - 4 * k); g2.lineTo(px, py + d1);
  g2.stroke();
}
function drawFalling(now) {
  if (!S.falling.length) return;
  S.falling = S.falling.filter((f) => now - f.t0 < f.dur);
  for (const f of S.falling) {
    if (now < f.t0) continue;
    const t = clamp((now - f.t0) / f.dur, 0, 1);
    const e = t * (2 - t);                    /* 포물선 : 빠르게 떠올랐다가 천천히 떨어진다 */
    const x = f.x0 + (f.x1 - f.x0) * e;
    const y = f.y0 + (f.y1 - f.y0) * e + f.arc * Math.sin(Math.PI * e);
    const px = sx(x), py = sy(y);
    if (px < -26 || px > VW + 26 || py < -26 || py > VH + 26) continue;
    drawDropStar(px, py, 1 - t * 0.12, f.spin + t * 3.4);
  }
}
function drawDropStar(px, py, alpha, rot) {
  const R = 6.4 * Math.max(0.95, ZOOM);
  g2.save();
  g2.globalAlpha = Math.max(0, alpha);
  g2.translate(px, py);
  g2.rotate(rot);
  const halo = g2.createRadialGradient(0, 0, 1, 0, 0, R * 2.4);
  halo.addColorStop(0, 'rgba(255,238,170,.55)');
  halo.addColorStop(1, 'rgba(255,214,110,0)');
  g2.fillStyle = halo;
  g2.beginPath(); g2.arc(0, 0, R * 2.4, 0, 7); g2.fill();
  g2.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? R * 0.45 : R;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) g2.moveTo(x, y); else g2.lineTo(x, y);
  }
  g2.closePath();
  const gd = g2.createLinearGradient(-R, -R, R, R);
  gd.addColorStop(0, '#fff3c4'); gd.addColorStop(0.5, '#ffd766'); gd.addColorStop(1, '#e89a22');
  g2.fillStyle = gd;
  g2.fill();
  g2.restore();
}
function spriteFor(e, isBot) {
  const d = e.dir || 'down';
  if (isBot) return botSprite(e.char, d) || SPR[e.char] || null;
  return spriteOfDir(e.prof, d);
}

function drawChar(e, isBot, now) {
  const spr = spriteFor(e, isBot);
  const name = isBot ? (e.name || e.char) : e.nick;
  const ckey = isBot ? 'b:' + e.id : 'p:' + e.nick;
  /* 잠자는 친구 옮기기 : 고른 친구는 살짝 떠오른다 · 놓은 친구는 톡 튄다 */
  const isSel = !!(e.sleeping && S.pickSleep && S.sleepSel &&
    ((!isBot && S.sleepSel.kind === 'p' && S.sleepSel.id === e.nick) ||
     (isBot && S.sleepSel.kind === 'b' && S.sleepSel.id === e.id)));
  const lift = (isSel ? 6 + Math.sin(now / 240) * 1.5 : 0) * ZOOM;
  const bnc = bounceOffset(ckey, now) * ZOOM;
  const px = sx(e.rx), py0 = sy(e.ry), py = py0 - lift - bnc;
  let h = (spr && spr.h ? spr.h : 196) * ZOOM;
  if (px < -140 || px > VW + 140 || py < -60 || py > VH + 140) {
    hideBubble(e);
    e._tagY = null;
    e._drawn = 0;
    return;
  }
  /* 이번 화면에 실제로 그려진 캐릭터만 말풍선·감정표현을 단다 (다른 장면의 캐릭터 말풍선 차단) */
  e._drawn = now;
  /* 감정 표현 점프 */
  let jump = 0;
  if (e.emo && e.emo.until > now) {
    const passed = 2600 - (e.emo.until - now);
    jump = -Math.abs(Math.sin(passed / 105)) * 10 * ZOOM;
  }
  /* v17 : 귀환 상승(필드) / 다실 착지 */
  if (!isBot && S.me && e === S.me) {
    const pn = performance.now();
    if (S.retRise) {
      const p = clamp((pn - S.retRise.t0) / S.retRise.dur, 0, 1);
      jump -= Math.pow(p, 1.7) * 760 * ZOOM;
    } else if (S.landedAt && pn - S.landedAt < 700) {
      const p = clamp((pn - S.landedAt) / 700, 0, 1);
      jump -= Math.pow(1 - p, 2) * 230 * ZOOM;
    }
  }
  /* v18 : 🏮 귀환 — 하쿠가 빛·바람 입자와 함께 옆에 나타나 함께 하늘로 솟는다 */
  if (!isBot && S.me && e === S.me && S.retRise) {
    const pn = performance.now();
    const p = clamp((pn - S.retRise.t0) / S.retRise.dur, 0, 1);
    const top = py0 - VH * 1.15;
    const rise = Math.pow(p, 1.7) * 720 * ZOOM;    /* 둘이 같이 떠오르는 높이 (내 점프와 같은 곡선) */
    /* 빛기둥 */
    const grad = g2.createLinearGradient(0, py0, 0, top);
    grad.addColorStop(0, 'rgba(255,240,190,' + (0.58 * (1 - p)).toFixed(3) + ')');
    grad.addColorStop(0.45, 'rgba(255,216,124,' + (0.28 * (1 - p)).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(255,200,90,0)');
    g2.save();
    g2.fillStyle = grad;
    const w0 = 42 * ZOOM, w1 = 12 * ZOOM;
    g2.beginPath();
    g2.moveTo(px - w0, py0);
    g2.lineTo(px - w1, top);
    g2.lineTo(px + w1, top);
    g2.lineTo(px + w0, py0);
    g2.closePath();
    g2.fill();
    g2.restore();
    /* 하쿠 : 플레이어 오른쪽에 나란히 떠오른다 (부드럽게 따라붙는 느낌) */
    const hs = SPR['haku'];
    /* 내가 하쿠 계정이면 나와 똑같은 하쿠를 또 그리지 않는다 (빛·바람 연출만) */
    const iAmHaku = S.role === 'haku' || (S.me.prof && S.me.prof.spr === 'haku');
    if (hs && hs.cv && !iAmHaku) {
      const hx = px + 34 * ZOOM;
      const hy = py0 - rise * 0.94;
      const appear = clamp((pn - S.retRise.t0) / 320, 0, 1);
      g2.save();
      g2.globalAlpha = 0.25 + 0.75 * appear;
      /* 하쿠 주변 푸른 빛 */
      const hg = g2.createRadialGradient(hx, hy - 40 * ZOOM, 4, hx, hy - 40 * ZOOM, 60 * ZOOM);
      hg.addColorStop(0, 'rgba(190,240,255,.46)');
      hg.addColorStop(1, 'rgba(150,210,255,0)');
      g2.fillStyle = hg;
      g2.beginPath(); g2.arc(hx, hy - 40 * ZOOM, 60 * ZOOM, 0, 7); g2.fill();
      const hw = hs.w * ZOOM * 1.18, hh2 = hs.h * ZOOM * 1.18;
      g2.drawImage(hs.cv, Math.round(hx - hw / 2), Math.round(hy - hh2 + 4 * ZOOM), Math.round(hw), Math.round(hh2));
      g2.restore();
      /* '같이 가자' 말풍선은 과하지 않게 한 줄만 */
      if (appear > 0.55 && p < 0.88) {
        g2.save();
        g2.globalAlpha = (1 - p) * 0.95;
        g2.textAlign = 'center';
        g2.font = '900 ' + (11 * Math.max(0.9, ZOOM)).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
        g2.fillStyle = 'rgba(8,16,24,.72)';
        const bw2 = 84 * ZOOM, bh2 = 19 * ZOOM;
        const by2 = py0 - rise * 0.94 - (spr && spr.h ? spr.h : 196) * ZOOM - 40 * ZOOM;
        const bx2 = px + 30 * ZOOM;
        roundRect(bx2 - bw2 / 2, by2 - bh2, bw2, bh2, 9 * ZOOM); g2.fill();
        g2.fillStyle = '#e8fbff';
        g2.fillText('같이 가자!', bx2, by2 - bh2 / 2);
        g2.restore();
      }
    }
    /* 빛·바람 입자 : 위로 솟으며 감기는 가닥 */
    g2.save();
    g2.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) {
      const ph = ((pn / 520) + i * 0.13) % 1;
      const yy = py0 - ph * 260 * ZOOM - rise * 0.85;
      const aa = i * 1.7 + pn / 260;
      const rr = (10 + 26 * ph) * ZOOM;
      const xx = px + Math.cos(aa) * rr * 0.9;
      const a2 = (0.55 * (1 - ph) * (1 - p * 0.6)).toFixed(3);
      g2.fillStyle = i % 3 === 0 ? 'rgba(200,244,255,' + a2 + ')' : 'rgba(255,246,206,' + a2 + ')';
      g2.beginPath(); g2.arc(xx, yy, Math.max(1, (1.6 + ph * 2.2) * ZOOM), 0, 7); g2.fill();
    }
    /* 하늘로 이어지는 빛줄기 */
    g2.strokeStyle = 'rgba(255,246,214,' + (0.5 * (1 - p)).toFixed(3) + ')';
    g2.lineWidth = 2.4 * ZOOM;
    g2.beginPath();
    g2.moveTo(px + Math.sin(pn / 120) * 6 * ZOOM, py0);
    g2.quadraticCurveTo(px + 18 * ZOOM, py0 - rise * 0.6, px + 34 * ZOOM, py0 - rise * 0.94);
    g2.stroke();
    g2.restore();
  }
  /* 그림자 */
  g2.fillStyle = 'rgba(24,10,6,.28)';
  g2.beginPath();
  g2.ellipse(px, py0 - 1 * ZOOM, Math.max(10, h * 0.24), Math.max(3, h * 0.055), 0, 0, 7);
  g2.fill();
  /* 잠자는 친구 옮기기 모드 : 잠든 사람·AI 캐릭터마다 도는 표시 */
  if (e.sleeping && S.pickSleep) sleeperMark(px, py0, now, isSel);

  /* v16 : 달구집에서 쉬는 달구 — 몸은 집 안에, 머리만 밖으로 내밀고 Zzz */
  const restInfo = isBot ? S.dog[e.id] : null;
  if (restInfo && restInfo.rest && spr && spr.cv) {
    const w = spr.w * ZOOM, h2 = spr.h * ZOOM;
    const headH = h2 * 0.46;
    g2.save();
    g2.beginPath();
    g2.rect(px - w * 0.6, py - h2 - 6 * ZOOM, w * 1.2, headH + 10 * ZOOM);
    g2.clip();
    g2.drawImage(spr.cv, Math.round(px - w / 2), Math.round(py - 6 * ZOOM - h2), Math.round(w), Math.round(h2));
    g2.restore();
    drawZzz(px + 30 * ZOOM, py - headH - 10 * ZOOM, now);
    e._tagY = S.photoMode ? null : tag(px, py - headH - 12 * ZOOM, name, nameColor(name));
    return;
  }

  if (e.sleeping && spr && spr.cv) {
    const sl = sleepCanvas(spr);
    const dw = sl.width * ZOOM, dh = sl.height * ZOOM;
    g2.drawImage(sl, Math.round(px - dw / 2), Math.round(py - dh + 6 * ZOOM), Math.round(dw), Math.round(dh));
    h = (sl.height - 22) * ZOOM;
    drawZzz(px + 34 * ZOOM, py - h - 6, now);
  } else if (spr && spr.cv) {
    const seated = !isBot && !!(S.seat && S.seat[e.nick]);
    const bob = e.walking ? (Math.floor(now / 165) % 2 ? -1.4 : 0) * ZOOM : 0;
    let float = 0;
    if (isBot && e.char === 'noface') float = Math.sin(now / 700) * 3 * ZOOM;
    if (isBot && e.char === 'soot') float = -Math.abs(Math.sin(now / 230)) * 7 * ZOOM;
    /* v36 : 코코가 풀잎 위에 올라앉으면 잎 높이만큼 떠 보인다 (살짝 흔들림 포함) */
    if (isBot && e.perch) float += -34 * ZOOM + Math.sin(now / 420) * 1.6 * ZOOM;
    /* v36 : 먹는 동안 고개를 까딱까딱 (달구·코코) */
    const eating = isBot && (e.eat || (e.char === 'dalgu' && S.dog[e.id] && S.dog[e.id].feed));
    const eatNod = eating ? Math.abs(Math.sin(now / 105)) * 2.4 * ZOOM : 0;
    const w = spr.w * ZOOM;
    /* 캐릭터이미지가 바라보는 방향과 이동 방향을 맞춘다 */
    let base = 'right';
    if (isBot) base = SPR_FACING[e.char] || (spr && spr.facing) || 'right';
    else if (e.prof && e.prof.kind === 'spr' && e.prof.spr && SPR_FACING[e.prof.spr]) base = SPR_FACING[e.prof.spr];
    else base = (e.prof && e.prof.facing) || 'right';
    const flip = !(spr && spr.noFlip) && ((e.dir === 'left' && base === 'right') || (e.dir === 'right' && base === 'left'));
    g2.save();
    /* 요괴에게 맞은 직후 1.5초는 깜빡이며 무적 */
    if (!isBot && S.me && e === S.me && performance.now() < (S.outInv || 0)) {
      g2.globalAlpha = Math.floor(performance.now() / 90) % 2 ? 0.32 : 0.95;
    }
    /* v16 : 투명 스킬 — 남은 5초 동안 반투명 + 잔상 */
    if (!isBot && S.me && e === S.me && S.invisUntil && performance.now() < S.invisUntil) {
      const left = (S.invisUntil - performance.now()) / 5000;
      g2.globalAlpha = Math.min(g2.globalAlpha, 0.28 + 0.16 * Math.abs(Math.sin(now / 220)));
      if (left < 0.25) g2.globalAlpha = Math.min(0.8, g2.globalAlpha + (0.25 - left) * 2);
    }
    g2.translate(px, py + bob + float + eatNod + jump + (seated ? 8 * ZOOM : 0));
    if (flip) g2.scale(-1, 1);
    /* 앉으면 살짝 낮아지고 조금 눌린 모습 */
    if (seated) g2.scale(1, 0.9);
    g2.drawImage(spr.cv, Math.round(-w / 2), Math.round(-h), Math.round(w), Math.round(h));
    g2.restore();
  }
  /* 이름표 */
  const tagY = py - h - 7 * ZOOM - 4 + jump;
  let label = name;
  if (!isBot && e.role === 'somi') label = '👑 ' + name;
  if (!isBot && (e.role === 'haku' || e.nick === '하쿠')) label = '🐉 ' + name;
  e._tagY = S.photoMode ? null : tag(px, tagY, label, nameColor(name));
  /* v26(10) : 달구 이름 위에 이름보다 작은 lv.N 배지 */
  if (isBot && e.char === 'dalgu' && !S.photoMode && e._tagY) {
    const lv = dogLvOf(e);
    const txt = 'lv.' + lv;
    const K = Math.max(0.9, ZOOM);
    g2.save();
    g2.font = '900 ' + (7.4 * K).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    const bw = g2.measureText(txt).width + 8 * K;
    const bh = 10.5 * K;
    /* v28(18) : 이름표(높이 13px)를 파고들지 않게 이름표 위로 배지 높이만큼 띄운다 — 이름표 윗변 + 2px 여백 */
    const by = e._tagY - (6.5 + 2 + bh / 2);
    g2.fillStyle = 'rgba(58,32,10,.86)';
    roundRect(px - bw / 2, by - bh / 2, bw, bh, 4 * K);
    g2.fill();
    g2.strokeStyle = 'rgba(255,206,120,.7)';
    g2.lineWidth = 1;
    roundRect(px - bw / 2, by - bh / 2, bw, bh, 4 * K);
    g2.stroke();
    g2.fillStyle = '#ffe3a3';
    g2.fillText(txt, px, by + 0.4 * K);
    g2.restore();
  }
  /* v36 : 달구·코코 친밀도 ❤ 배지 — 이름표 위 (달구는 lv 배지 위에 한 줄 더) */
  if (isBot && (e.char === 'dalgu' || e.char === 'koko') && !S.photoMode && e._tagY) {
    const lv = petLoveLv(S.petLove[e.char] || 0);
    const txt = '❤' + lv;
    const K = Math.max(0.9, ZOOM);
    g2.save();
    g2.font = '900 ' + (7.4 * K).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    const bw = g2.measureText(txt).width + 8 * K;
    const bh = 10.5 * K;
    const bump = e.char === 'dalgu' ? bh + 1.5 : 0;
    const by = e._tagY - (6.5 + 2 + bh / 2) - bump;
    g2.fillStyle = 'rgba(86,22,34,.86)';
    roundRect(px - bw / 2, by - bh / 2, bw, bh, 4 * K);
    g2.fill();
    g2.strokeStyle = 'rgba(255,150,170,.75)';
    g2.lineWidth = 1;
    roundRect(px - bw / 2, by - bh / 2, bw, bh, 4 * K);
    g2.stroke();
    g2.fillStyle = '#ffc7d6';
    g2.fillText(txt, px, by + 0.4 * K);
    g2.restore();
  }
}

/* ═══════════ 꾸미기 · 옮기기 시각 피드백 ═══════════ */
const DROP_MS = 430;
const dropBounce = new Map();   /* key → 시작 시각 */
const dropFx = [];              /* { x, y, t0 } : 톡 안착 스파클 */
function addDropFx(x, y) {
  dropFx.push({ x, y, t0: performance.now() });
  while (dropFx.length > 8) dropFx.shift();
}
/* 놓았을 때 0 → 위로 솟았다가 제자리로 돌아오는 짧은 탄성 (px) */
function bounceOffset(key, now) {
  const t0 = dropBounce.get(key);
  if (!t0) return 0;
  const p = (now - t0) / DROP_MS;
  if (p >= 1 || p < 0) { dropBounce.delete(key); return 0; }
  return Math.abs(Math.sin(p * Math.PI * 1.6)) * (1 - p) * 6;
}
function dropNow(key) { dropBounce.set(key, performance.now()); }

/* 꾸미기 모드 : 옮길 수 있는 가구 테두리를 따라 빙글빙글 도는 빛 · 반짝이 */
function editRing(g, W, H, now, sel) {
  const pad = sel ? 3 : 2;
  const x = -pad, y = -pad, w = W + pad * 2, h = H + pad * 2;
  g.save();
  g.strokeStyle = sel ? 'rgba(255,244,178,1)' : 'rgba(255,214,140,.55)';
  g.lineWidth = sel ? 2.6 : 1.2;
  g.setLineDash(sel ? [7, 5] : [5, 7]);
  g.lineDashOffset = -(now / 55) % 12;
  g.shadowColor = 'rgba(255,208,120,.9)';
  g.shadowBlur = sel ? 14 : 4;
  g.strokeRect(x, y, w, h);
  g.setLineDash([]);
  /* 테두리를 한 바퀴 도는 반짝이 */
  const per = 2 * (w + h);
  const n = sel ? 4 : 2;
  for (let k = 0; k < n; k++) {
    let d = ((now / 1000) * per + k * per / n) % per;
    let bx, by;
    if (d < w) { bx = x + d; by = y; }
    else if ((d -= w) < h) { bx = x + w; by = y + d; }
    else if ((d -= h) < w) { bx = x + w - d; by = y + h; }
    else { d -= w; bx = x; by = y + h - d; }
    const tw = 0.5 + 0.5 * Math.sin(now / 140 + k * 1.9);
    g.fillStyle = 'rgba(255,250,214,' + (0.45 + tw * 0.55).toFixed(2) + ')';
    const s = 1.5 + tw * 1.7;
    g.beginPath(); g.arc(bx, by, s, 0, 7); g.fill();
  }
  g.restore();
}

/* 잠자는 친구 옮기기 : 대상 주변에 빙글빙글 도는 표시 */
function sleeperMark(px, py, now, sel) {
  const rx = 21 * ZOOM, ry = 7.5 * ZOOM;
  g2.save();
  g2.strokeStyle = sel ? 'rgba(255,238,160,.98)' : 'rgba(255,220,140,.55)';
  g2.lineWidth = sel ? 2.2 : 1.4;
  g2.setLineDash(sel ? [6, 4] : [4, 6]);
  g2.lineDashOffset = -(now / 45) % 10;
  g2.shadowColor = 'rgba(255,208,120,.85)';
  g2.shadowBlur = sel ? 10 : 4;
  g2.beginPath(); g2.ellipse(px, py, rx, ry, 0, 0, 7); g2.stroke();
  g2.setLineDash([]);
  g2.restore();
  const n = sel ? 5 : 3;
  for (let k = 0; k < n; k++) {
    const a = now / 850 + k * Math.PI * 2 / n;
    const bx = px + Math.cos(a) * rx, by = py + Math.sin(a) * ry;
    const tw = 0.5 + 0.5 * Math.sin(now / 120 + k * 2.1);
    g2.fillStyle = 'rgba(255,248,206,' + (0.35 + tw * 0.6).toFixed(2) + ')';
    const s = (1.3 + tw * 1.7) * ZOOM;
    g2.fillRect(bx - s / 2, by - s / 2, s, s);
  }
}

/* 톡 안착 스파클 · 링 (월드 좌표) */
function drawDropFx(now) {
  for (let i = dropFx.length - 1; i >= 0; i--) {
    const fx = dropFx[i];
    const p = (now - fx.t0) / 620;
    if (p >= 1 || p < 0) { dropFx.splice(i, 1); continue; }
    const px = sx(fx.x), py = sy(fx.y);
    g2.save();
    g2.strokeStyle = 'rgba(255,238,170,' + (0.9 * (1 - p)).toFixed(3) + ')';
    g2.lineWidth = 0.8 + 2 * (1 - p);
    g2.beginPath();
    g2.ellipse(px, py, (7 + p * 32) * ZOOM, (3.5 + p * 13) * ZOOM, 0, 0, 7);
    g2.stroke();
    g2.restore();
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + p * 1.2;
      const bx = px + Math.cos(a) * (9 + p * 28) * ZOOM;
      const by = py + Math.sin(a) * (4 + p * 12) * ZOOM - p * 9;
      const al = Math.max(0, 1 - p) * 0.95;
      g2.fillStyle = 'rgba(255,246,196,' + al.toFixed(3) + ')';
      const s = (1.6 + (1 - p) * 1.6) * ZOOM;
      g2.fillRect(bx - s / 2, by - s / 2, s, s);
    }
  }
}

/* v36 : 밥·먹이를 받은 반려 친구(달구·코코) 머리 위로 두둥실 올라가는 하트 */
function drawPetFx(now) {
  if (!S.petFx.length) return;
  for (let i = S.petFx.length - 1; i >= 0; i--) {
    const f = S.petFx[i];
    const p = (now - f.t0) / 1500;
    if (p < 0) continue;
    if (p >= 1) { S.petFx.splice(i, 1); continue; }
    const px = sx(f.x) + Math.sin(p * 6.2 + f.ph) * 8 * ZOOM;
    const py = sy(f.y) - p * 46 * ZOOM;
    const a = Math.max(0, 1 - p * p);
    const s = (4 + Math.sin(p * Math.PI) * 2.4) * ZOOM;
    g2.save();
    g2.globalAlpha = a;
    g2.fillStyle = i % 3 === 0 ? 'rgba(255,150,178,.98)' : 'rgba(255,96,140,.96)';
    g2.beginPath();
    g2.moveTo(px, py + s * 0.72);
    g2.bezierCurveTo(px - s * 1.25, py - s * 0.15, px - s * 0.55, py - s * 1.1, px, py - s * 0.36);
    g2.bezierCurveTo(px + s * 0.55, py - s * 1.1, px + s * 1.25, py - s * 0.15, px, py + s * 0.72);
    g2.fill();
    g2.fillStyle = 'rgba(255,255,255,.72)';
    g2.beginPath(); g2.arc(px - s * 0.34, py - s * 0.4, s * 0.16, 0, 7); g2.fill();
    g2.restore();
  }
}

const tagBoxes = [];
function tag(x, y, text, color) {
  g2.font = '700 9.5px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  const w = g2.measureText(text).width + 10;
  const hh = 13;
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

/* ═══════════ 말풍선 · 감정 표현 ═══════════ */
const bubbleEls = new Map();
const emoEls = new Map();
function clearWorldBubbles() {
  for (const el of bubbleEls.values()) el.remove();
  bubbleEls.clear();
  for (const el of emoEls.values()) el.remove();
  emoEls.clear();
  for (const p of S.players.values()) { p.bubble = null; p.emo = null; p._drawn = 0; }
  for (const b of S.bots.values()) { b.bubble = null; b.emo = null; b._drawn = 0; }
  if (S.me) { S.me.bubble = null; S.me.emo = null; }
}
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
    const shown = e._tagY != null && e._drawn && now - e._drawn < 260;
    /* v28(19) : 캐릭터(이름표 기준점)가 화면 밖으로 나가면 말풍선을 화면 가장자리에 붙여 두지 않고 숨긴다.
       화면 안에 있을 때만 캐릭터를 따라 움직인다. (말풍선은 이름표 위로 뜨므로 화면 위쪽은 잘리지 않는 높이까지) */
    const bpx = sx(e.rx), bpy = e._tagY == null ? -1e9 : e._tagY;
    const inX = bpx > -6 && bpx < VW + 6;
    const inView = shown && inX && bpy >= 70 && bpy <= VH + 6;
    const emoView = shown && inX && bpy >= 34 && bpy <= VH + 6;
    if (e.bubble && e.bubble.until > now && inView) {
      let d = el;
      if (!d) {
        d = document.createElement('div');
        d.className = 'bubble pop';
        $('#bubbles').appendChild(d);
        bubbleEls.set(key, d);
      }
      if (d.textContent !== e.bubble.txt) d.textContent = e.bubble.txt;
      d.style.display = 'block';
      const bw = d.offsetWidth || 100;
      d.style.left = clamp(bpx, bw / 2 + 4, VW - bw / 2 - 4) + 'px';
      d.style.top = (bpy - 14) + 'px';
    } else if (el) { el.remove(); bubbleEls.delete(key); }

    /* 감정 표현 말풍선 */
    const ee = emoEls.get(key);
    if (e.emo && e.emo.until > now && emoView) {
      let d = ee;
      if (!d) {
        d = document.createElement('div');
        d.className = 'ebubble';
        $('#bubbles').appendChild(d);
        emoEls.set(key, d);
        d.textContent = e.emo.e;
      }
      d.style.left = clamp(bpx, 18, VW - 18) + 'px';
      d.style.top = (bpy - 18) + 'px';
    } else if (ee) { ee.remove(); emoEls.delete(key); }
  }
}
/* 닉네임 하나로 그 사람의 역할(주인공·하쿠)을 찾는다 — '이솜' 문자열 대신 role 기준 */
function roleOfNick(nick) {
  if (S.me && S.me.nick === nick) return S.role || '';
  const p = S.players.get(nick);
  if (p && p.role) return p.role;
  const u = (S.adminUsers || []).find((x) => x.nick === nick);
  if (u && u.role) return u.role;
  return '';
}
function isSomiNick(nick) { return roleOfNick(nick) === 'somi'; }
function nameColor(nick) {
  let h = 0;
  for (let i = 0; i < nick.length; i++) h = (h * 31 + nick.charCodeAt(i)) % 997;
  return NAME_COLORS[h % NAME_COLORS.length];
}

/* ═══════════ 채팅 ═══════════ */
function chatLine(nick, txt, ts) {
  const d = document.createElement('div');
  d.className = 'ln';
  const t = new Date(ts || Date.now());
  const hh = String(t.getHours()).padStart(2, '0'), mm = String(t.getMinutes()).padStart(2, '0');
  const role = roleOfNick(nick);
  const crown = role === 'somi' ? '👑' : (role === 'haku' || nick === '하쿠') ? '🐉' : '';
  d.innerHTML = crown + '<b style="color:' + nameColor(nick) + '">' + esc(nick) + '</b> ' + esc(txt) +
    ' <span style="color:#7a5a44;font-size:9px">' + hh + ':' + mm + '</span>';
  return d;
}
function dayKey(ts) { const t = new Date(ts || Date.now()); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); }
function dayLabel(ts) { const t = new Date(ts || Date.now()); return t.getFullYear() + '년 ' + (t.getMonth() + 1) + '월 ' + t.getDate() + '일'; }
function dateSep(ts) {
  const d = document.createElement('div');
  d.className = 'dsep';
  d.dataset.day = dayKey(ts);
  d.textContent = dayLabel(ts);
  return d;
}
/* 날짜 구분선은 하루에 한 번만 */
function appendTo(box, el, ts) {
  if (box.dataset.day !== dayKey(ts)) { box.appendChild(dateSep(ts)); box.dataset.day = dayKey(ts); }
  box.appendChild(el);
}
/* 채팅창이 고정 높이라도, 손으로 위로 올려 과거 글을 볼 때는 강제로 내리지 않는다 */
['#log', '#chatFullLog'].forEach((sel) => {
  const el = $(sel);
  if (!el) return;
  el.addEventListener('scroll', () => {
    el.dataset.stuck = el.scrollHeight - el.scrollTop - el.clientHeight < 42 ? '1' : '0';
  });
});
function appendChat(nick, txt, ts) {
  const log = $('#log');
  const ph = document.getElementById('ph');
  if (ph) ph.remove();
  const stick = log.dataset.stuck !== '0';
  appendTo(log, chatLine(nick, txt, ts), ts);
  trimLog();
  if (stick) log.scrollTop = log.scrollHeight;
  /* 전체 채팅이 열려 있으면 거기에도 이어 붙인다 */
  if ($('#chatFull').classList.contains('open')) {
    const full = $('#chatFullLog');
    const st2 = full.dataset.stuck !== '0';
    appendTo(full, chatLine(nick, txt, ts), ts);
    while (full.children.length > 260) full.removeChild(full.firstChild);
    if (st2) full.scrollTop = full.scrollHeight;
  }
}
function renderChatFull() {
  const box = $('#chatFullLog');
  box.innerHTML = '';
  delete box.dataset.day;
  (S.chat || []).forEach((m) => appendTo(box, chatLine(m.nick, m.txt, m.ts), m.ts));
  while (box.children.length > 260) box.removeChild(box.firstChild);
  box.scrollTop = box.scrollHeight;
  box.dataset.stuck = '1';
}
function openChatFull() {
  renderChatFull();
  $('#chatFull').classList.add('open');
}
function closeChatFull() { $('#chatFull').classList.remove('open'); }
$('#chatOpen').addEventListener('click', openChatFull);
$('#chatFullClose').addEventListener('click', closeChatFull);
/* 최근 채팅 글 영역을 손가락으로 왼쪽으로 밀면 전체 채팅이 오른쪽에서 슬라이드한다 */
(function chatSwipe() {
  const zone = $('#chatMain');
  let x0 = 0, y0 = 0, act = false;
  zone.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,input')) return;
    x0 = e.clientX; y0 = e.clientY; act = true;
  });
  zone.addEventListener('pointermove', (e) => {
    if (!act) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      act = false;
      if (dx < 0) openChatFull(); else closeChatFull();
    }
  });
  zone.addEventListener('pointerup', () => { act = false; });
  zone.addEventListener('pointercancel', () => { act = false; });
})();
/* 전체 채팅을 오른쪽으로 밀면 닫힌다 */
(function fullSwipe() {
  const zone = $('#chatFullLog');
  let x0 = 0, y0 = 0, act = false;
  zone.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; act = true; });
  zone.addEventListener('pointermove', (e) => {
    if (!act) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      act = false;
      if (dx > 0) closeChatFull();
    }
  });
  zone.addEventListener('pointerup', () => { act = false; });
  zone.addEventListener('pointercancel', () => { act = false; });
})();
function sys(txt) {
  const log = $('#log');
  const d = document.createElement('div');
  d.className = 'ln sys';
  d.textContent = '· ' + txt;
  const stick = log.dataset.stuck !== '0';
  appendTo(log, d, Date.now());
  trimLog();
  if (stick) log.scrollTop = log.scrollHeight;
}
function trimLog() {
  const log = $('#log');
  while (log.children.length > 90) log.removeChild(log.firstChild);
}
function renderChat() {
  const log = $('#log');
  log.innerHTML = '';
  delete log.dataset.day;
  (S.chat || []).forEach((m) => appendChat(m.nick, m.txt, m.ts));
  log.scrollTop = log.scrollHeight;
  log.dataset.stuck = '1';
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
document.querySelectorAll('.emo').forEach((b) => {
  b.addEventListener('click', () => {
    if (!S.me) return;
    BGM.unlock();
    send({ t: 'emote', e: b.dataset.e });
    if (S.me) S.me.emo = { e: b.dataset.e, until: performance.now() + 2600 };
    SFX.pop();
  });
});
let chatFolded = false;
$('#chatFold').addEventListener('click', () => {
  chatFolded = !chatFolded;
  $('#chatPanel').classList.toggle('folded', chatFolded);
  $('#chatFold').textContent = chatFolded ? '펴기' : '접기';
  setTimeout(resize, 60);
});

/* ═══════════ 상태 표시 ═══════════ */
function updateCounts() {
  const c = S.counts || {};
  $('#cBots').textContent = c.bots || 0;
  $('#cOnline').textContent = c.online || 0;
  $('#cSleep').textContent = c.sleeping || 0;
  const ai = c.ai || 0;
  $('#cAiWrap').classList.toggle('hidden', !ai);
  $('#cAi').textContent = ai;
}
function paintStars() {
  const el = $('#myStars');
  if (el) el.textContent = String(S.myStars || 0);
  /* v25(7) : 화면 상단 중앙의 큰 별 개수 */
  const ts = $('#topStars');
  if (ts) ts.textContent = String(S.myStars || 0);
  const os = $('#outStars');
  if (os) os.textContent = String(S.myStars || 0);
  paintOutGuideShop();
  checkSecrets();
}
/* 별이 늘었을 때 : 조이스틱 위 ⭐ 배지에 크게 튀는 바운스 + 황금빛 번쩍임 + 반짝이 파티클 */
let starFxTimer = 0;
function starGainFx(n) {
  /* v26(1) : 조이스틱 위 별 배지는 없앴다 — 상단 중앙 별 배지 하나로만 효과를 보인다 */
  const b = $('#starBtn') || $('#topStar');
  if (!b) return;
  if ($('#starBtn')) {
    b.classList.remove('fx');
    void b.offsetWidth;
    b.classList.add('fx');
    clearTimeout(starFxTimer);
    starFxTimer = setTimeout(() => b.classList.remove('fx'), 760);
  }
  /* v25(7) : 상단 중앙 별 배지도 같이 튀어 오른다 */
  const tb = $('#topStar');
  if (tb && tb !== b) {
    tb.classList.remove('fx');
    void tb.offsetWidth;
    tb.classList.add('fx');
    setTimeout(() => tb.classList.remove('fx'), 760);
  }
  const host = $('#panelLeft');
  if (!host) return;
  const plus = document.createElement('div');
  plus.className = 'sbPlus';
  plus.textContent = '+' + n;
  host.appendChild(plus);
  setTimeout(() => plus.remove(), 980);
  const glyphs = ['⭐', '✨', '🌟', '✦', '✧'];
  for (let i = 0; i < 11; i++) {
    const s = document.createElement('div');
    s.className = 'sbP';
    const a = (i / 11) * Math.PI * 2 + Math.random() * 0.5;
    const r = 26 + Math.random() * 32;
    s.style.setProperty('--dx', Math.round(Math.cos(a) * r) + 'px');
    s.style.setProperty('--dy', Math.round(Math.sin(a) * r * 0.9 - 6) + 'px');
    s.style.top = Math.round(b.offsetHeight * 0.5) + 'px';
    s.style.fontSize = Math.round(9 + Math.random() * 9) + 'px';
    s.style.animationDelay = Math.round(Math.random() * 90) + 'ms';
    s.textContent = glyphs[i % glyphs.length];
    host.appendChild(s);
    setTimeout(() => s.remove(), 900);
  }
}
/* 서버가 보낸 새 별 개수로 맞추면서, 늘었으면 축하 효과를 낸다 */
function setStars(n, silent) {
  const old = Number(S.myStars) || 0;
  const now = Number(n) || 0;
  S.myStars = now;
  paintStars();
  if (!silent && now > old) {
    starGainFx(now - old);
    if ($('#starMenuN')) $('#starMenuN').textContent = String(now);
  }
}

/* ⭐ 별 메뉴 : 조이스틱 위 배지를 누르면 열린다 */
function starMenuProg() {
  const el = $('#starMenuProg');
  if (!el) return;
  const n = Number(S.myStars) || 0;
  const next = SECRET_FURN.find((sf) => n < sf.need);
  if (!next) {
    el.textContent = '🔓 비밀 가구 3종을 모두 열었어요!';
    return;
  }
  el.innerHTML = '🔒 다음 비밀 가구: <b>' + next.label + '</b> — 별 <b>' + next.need + '</b>개 필요 (지금 ' + n + '개 · ' + Math.max(0, next.need - n) + '개 남았어요)';
}
function openStarMenu() {
  const n = Number(S.myStars) || 0;
  if ($('#starMenuN')) $('#starMenuN').textContent = String(n);
  if ($('#starMenuSub')) {
    $('#starMenuSub').textContent = (S.role === 'haku')
      ? '하쿠는 별을 모으지 않아요. 친구에게 선물만 할 수 있어요.'
      : '모은 별은 다실·바깥에 떨어진 별을 주워서 늘려요.';
  }
  starMenuProg();
  const gb = $('#starMenuGift');
  if (gb) gb.classList.toggle('hidden', S.role === 'haku' ? false : !(S.skills || []).some((s) => s.id === 'stargift'));
  $('#starMenu').classList.remove('hidden');
}
/* ── 다실에 별 생성하기 (하쿠) ── */
document.querySelectorAll('#starRain [data-rain]').forEach((b) => {
  b.addEventListener('click', () => {
    const n = Number(b.dataset.rain) || 1;
    send({ t: 'star_rain', n });
    if ($('#starRainMsg')) $('#starRainMsg').textContent = '⭐ ' + n + '개를 다실 바닥에 뿌렸어요';
  });
});
if ($('#starRainClose')) $('#starRainClose').addEventListener('click', () => $('#starRain').classList.add('hidden'));

(function starMenuWire() {
  const b = $('#starBtn');
  if (b) b.addEventListener('click', openStarMenu);
  const tb = $('#topStar');
  if (tb) tb.addEventListener('click', openStarMenu);
  if ($('#starMenuClose')) $('#starMenuClose').addEventListener('click', () => $('#starMenu').classList.add('hidden'));
  if ($('#starMenuGift')) $('#starMenuGift').addEventListener('click', () => { $('#starMenu').classList.add('hidden'); openGift(); });
  if ($('#starMenuRank')) $('#starMenuRank').addEventListener('click', () => { $('#starMenu').classList.add('hidden'); renderRank(); $('#rank').classList.remove('hidden'); });
})();
/* 다실에 별이 새로 생겼다는 알림 : 화면 위에서 내려와 사라진다 */
let starNoticeTimer = 0, starNoticeAt = 0;
function showStarNotice() {
  const el = $('#starNotice');
  if (!el || S.scene !== 'in') return;
  const now = performance.now();
  if (now - starNoticeAt < 1200) return;
  starNoticeAt = now;
  el.classList.add('hidden');
  void el.offsetWidth;
  el.classList.remove('hidden');
  clearTimeout(starNoticeTimer);
  starNoticeTimer = setTimeout(() => el.classList.add('hidden'), 3000);
}
function toast(txt) {
  const wrap = $('#toast');
  const d = document.createElement('div');
  d.className = 'tst';
  d.textContent = txt;
  wrap.appendChild(d);
  setTimeout(() => { d.style.opacity = '0'; d.style.transition = 'opacity .4s'; }, 2100);
  setTimeout(() => d.remove(), 2600);
  while (wrap.children.length > 3) wrap.removeChild(wrap.firstChild);
}

/* ═══════════ 역할별 도구 ═══════════ */
function applyRole() {
  const role = S.role || '';
  const isSomi = role === 'somi';
  const isHaku = role === 'haku';
  const isAi = role === 'ai';
  const admin = isSomi || isHaku;
  const show = (sel, on) => { const el = $(sel); if (el) el.classList.toggle('hidden', !on); };
  /* 하단 도구 6개 가로 바 : [✨ 스킬] 하나로 통합 (AI 방문객은 도구를 쓰지 않아요) */
  const toolsEl = $('#tools');
  if (toolsEl) toolsEl.classList.toggle('hidden', isAi);
  show('#btnChar', !isAi);
  show('#btnRank', !isAi);
  show('#btnSkill', !isAi && (S.skills || []).length > 0);
  show('#btnPhoto', !isAi);
  show('#btnInvite', false);
  show('#btnDeco', false);
  show('#btnTicket', false);
  show('#btnKick', false);
  show('#btnAdmin', false);
  if ($('#inviteField')) $('#inviteField').classList.remove('hidden');
  if (!admin && S.edit) setEdit(false);
  buildInvite();
  buildDojo();
  renderTickets();
  buildSkills();
}

/* ═══════════ 내 캐릭터 · 캐릭터 변경 · 탈퇴 ═══════════ */
function openMe() {
  if (!S.me) return;
  const roleTxt = S.role === 'haku' ? ' · 하쿠(관리자)' : S.role === 'somi' ? ' · 아지트 주인공(👑)' : '';
  $('#meNick').textContent = S.me.nick + roleTxt;
  $('#meChange').classList.toggle('hidden', S.role === 'haku');
  $('#meDelete').classList.toggle('hidden', S.role === 'haku');
  if ($('#meDelNote')) $('#meDelNote').classList.toggle('hidden', S.role === 'haku');
  $('#meNote').classList.toggle('hidden', S.role !== 'haku');
  $('#me').classList.remove('hidden');
}
function startChange() {
  if (!S.me || S.role === 'haku') return;
  S.changeMode = true;
  $('#me').classList.add('hidden');
  $('#create').classList.remove('hidden');
  $('#crWho').textContent = S.me.nick + ' 의 새 캐릭터';
  $('#crGo').textContent = '캐릭터 저장';
  S.pending = { nick: S.me.nick, pw: (readProfile() || {}).pw || '', invite: '' };
  drawRandPreview();
  paintFacing();
}
$('#btnChar').addEventListener('click', openMe);
$('#meClose').addEventListener('click', () => $('#me').classList.add('hidden'));
$('#meChange').addEventListener('click', startChange);
$('#meLogout').addEventListener('click', () => { $('#me').classList.add('hidden'); logoutNow(); });
$('#meDelete').addEventListener('click', () => {
  const n = S.me ? S.me.nick : '';
  askConfirm('정말 캐릭터를 삭제할까요?', (S.role === 'somi' ? '👑 주인공 계정이라 아지트가 [주인공 이솜이 맞나요?] 첫 상태로 돌아가요. ' : '') + '모은 별과 캐릭터 정보가 사라져요. 되돌릴 수 없어요.',
    () => { toast('캐릭터를 지우는 중…'); send({ t: 'unregister' }); });
});

/* ═══════════ 확인창 (실수 방지 1회) ═══════════ */
let cfFn = null;
/* v27(17) : 확인창의 오른쪽 버튼 이름·색을 부를 때마다 정할 수 있다.
   기본(아무것도 안 주면)은 지금까지처럼 빨간 [삭제] — 계정·초대장·채팅 비우기 같은 삭제 확인은 그대로 둔다.
   달구 레벨업처럼 삭제가 아닌 확인은 { yes:'레벨업', warm:true } 로 따뜻한 강조색을 쓴다. */
const CF_STYLE_DELETE = 'background:#a8321f;color:#fff6e4;box-shadow:inset 0 -3px 0 #7a2014';
const CF_STYLE_WARM = 'background:linear-gradient(#f2c072,#d98c35);color:#3a1c06;box-shadow:inset 0 -3px 0 #a8641e';
function askConfirm(title, body, fn, opts) {
  const o = opts || {};
  $('#cfTitle').textContent = title;
  const bodyEl = $('#cfBody');
  if (o.bodyHtml) bodyEl.innerHTML = o.bodyHtml;
  else bodyEl.textContent = body || '';
  cfFn = fn;
  const yes = $('#cfYes'), no = $('#cfNo');
  if (yes) {
    yes.textContent = o.yes || '삭제';
    yes.setAttribute('style', o.warm ? CF_STYLE_WARM : CF_STYLE_DELETE);
  }
  if (no) no.textContent = o.no || '취소';
  $('#confirm').classList.remove('hidden');
}
$('#cfYes').addEventListener('click', () => {
  const f = cfFn; cfFn = null;
  $('#confirm').classList.add('hidden');
  if (f) f();
});
$('#cfNo').addEventListener('click', () => { cfFn = null; $('#confirm').classList.add('hidden'); });

/* ── v22 : 필드 설정 저장 — 끊긴 사이에 눌러도 큐에 담아 재연결 즉시 보낸다 ── */
let pendingFieldSave = null;
function adminOpen() {
  const el = $('#admin');
  return !!el && !el.classList.contains('hidden');
}
function fieldSave(rules) {
  if (S.role !== 'haku') return;
  const msg = $('#frMsg');
  if (!(S.ws && S.ws.readyState === 1)) {
    pendingFieldSave = rules;
    if (msg) msg.textContent = '연결이 잠깐 끊겼어요 — 다시 연결되면 바로 저장할게요';
    toast('📶 연결이 끊겨 있어요 — 다시 연결되면 이 설정을 자동으로 보낼게요');
    reconnectNow();
    return;
  }
  pendingFieldSave = null;
  if (msg) msg.textContent = '저장하는 중…';
  send({ t: 'field_rules_set', rules });
}
function flushPendingFieldSave() {
  if (!pendingFieldSave) return;
  const r = pendingFieldSave;
  pendingFieldSave = null;
  if (!(S.ws && S.ws.readyState === 1)) { pendingFieldSave = r; return; }
  if (S.role !== 'haku') return;
  send({ t: 'field_rules_set', rules: r });
  toast('🌉 끊겼던 필드 설정을 다시 연결되자마자 저장했어요');
}
/* ═══════════ 하쿠 관리 : 별 수치 · 이용자 · 소환 캐릭터 ═══════════ */
function openAdmin() {
  if (S.role !== 'haku') return;
  $('#admin').classList.remove('hidden');
  setAdminTab(adminTab);
  send({ t: 'admin_stars' });
  send({ t: 'admin_users' });
  send({ t: 'admin_bots' });
  send({ t: 'admin_invites' });
  send({ t: 'skill_list' });
  send({ t: 'star_rules' });
}
let adminTab = 'stars';
function setAdminTab(t) {
  adminTab = t;
  document.querySelectorAll('#admin .tabs button').forEach((b) => b.classList.toggle('sel', b.dataset.atab === t));
  ['stars', 'starctl', 'room', 'users', 'skills', 'bots', 'invites', 'tut', 'field', 'new'].forEach((k) => {
    const el = $('#atab-' + k);
    if (el) el.classList.toggle('hidden', t !== k);
  });
  if (t === 'rules') {
    renderStarRules();
    send({ t: 'star_rules' });
  }
  if (t === 'skills') {
    renderSkillAdmin();
    if (!S.skillMatrix) send({ t: 'skill_list' });
  }
  if (t === 'tut') renderTutAdmin();
  if (t === 'field') { renderFieldAdmin(); send({ t: 'field_rules' }); }
  if (t === 'room') {
    renderFieldAdmin();
    renderStarRules();
    send({ t: 'star_rules' });
    send({ t: 'field_rules' });
  }
  if (t === 'bots') renderFieldAdmin();
}
function smallBtn(txt, fn, danger) {
  const b = document.createElement('button');
  b.textContent = txt;
  if (danger) b.className = 'danger';
  b.addEventListener('click', fn);
  return b;
}
/* ── 하쿠 관리 : 별 생성 규칙 (실시간 통계 + 한도 수정) ── */
function renderStarRules() {
  /* v22 : 별 생성 규칙은 [🏠 다실] 탭 안으로 들어갔다 (예전 #atab-rules 상자 대신 다실 탭을 기준으로 그린다) */
  const box = $('#atab-room') || $('#atab-rules');
  if (!box) return;
  const R = S.starRules || {};
  const st = S.starStats || {};
  const set = (sel, v) => { const el = $(sel); if (el && v !== undefined && v !== null) el.textContent = String(v); };
  set('#srH1', st.h1 === undefined ? '–' : st.h1);
  set('#srH24', st.h24 === undefined ? '–' : st.h24);
  set('#srLive', st.live === undefined ? '–' : st.live);
  set('#srPerHourMax', R.perHour === undefined ? 5 : R.perHour);
  set('#srPer24Max', R.per24h === undefined ? 30 : R.per24h);
  const inp = (sel, v) => {
    const el = $(sel);
    if (el && v !== undefined && v !== null && document.activeElement !== el) el.value = String(v);
  };
  inp('#srPerHour', R.perHour);
  inp('#srPer24h', R.per24h);
  inp('#srMaxLive', R.maxLive);
}
$('#srSave').addEventListener('click', () => {
  const rules = {
    perHour: Number($('#srPerHour').value) || 0,
    per24h: Number($('#srPer24h').value) || 0,
    maxLive: Number($('#srMaxLive').value) || 0
  };
  if ($('#srMsg')) $('#srMsg').textContent = '저장하는 중…';
  send({ t: 'star_rules_set', rules });
});
function renderAdminStars() {
  const box = $('#starAdminList');
  if (!box) return;
  box.innerHTML = '';
  const list = S.adminStars || [];
  const sum = list.reduce((n, u) => n + (u.stars || 0), 0);
  const head = document.createElement('div');
  head.className = 'li';
  head.innerHTML = '<span class="nm">월드 별 합계</span><span class="st">⭐ ' + sum + '</span>' +
    '<span class="tm">이용자 ' + list.length + '명</span>';
  const zeroAll = smallBtn('모두 0으로', () => askConfirm('모든 이용자의 별을 0으로?', '월드의 별을 모두 지워요. 되돌릴 수 없어요.', () => send({ t: 'star_reset_all' })), true);
  head.appendChild(zeroAll);
  box.appendChild(head);
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '아직 이용자가 없어요.';
    box.appendChild(p);
    return;
  }
  list.forEach((u) => {
    const d = document.createElement('div');
    d.className = 'li';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = (u.role === 'somi' ? '👑 ' : '') + u.nick;
    const st = document.createElement('span');
    st.className = 'st';
    st.textContent = '⭐ ' + (u.stars || 0);
    const inp = document.createElement('input');
    inp.type = 'number'; inp.min = '0'; inp.max = '9999'; inp.value = String(u.stars || 0);
    inp.style.width = '54px'; inp.style.height = '28px'; inp.style.textAlign = 'center';
    inp.style.fontFamily = 'inherit'; inp.style.fontSize = '12px';
    inp.style.background = '#fffaf0'; inp.style.border = '1.5px solid #b89468'; inp.style.borderRadius = '3px';
    d.appendChild(nm); d.appendChild(st); d.appendChild(inp);
    d.appendChild(smallBtn('저장', () => send({ t: 'star_set', nick: u.nick, n: Number(inp.value) || 0 })));
    d.appendChild(smallBtn('0으로', () => send({ t: 'star_set', nick: u.nick, n: 0 })));
    box.appendChild(d);
  });
}
function renderAdminUsers() {
  const box = $('#userAdminList');
  if (!box) return;
  box.innerHTML = '';
  const label = { online: '접속 중', sleeping: '수면 중', away: '퇴장', offline: '오프라인' };
  const list = S.adminUsers || [];
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '아직 가입한 이용자가 없어요.';
    box.appendChild(p);
    return;
  }
  list.forEach((u) => {
    const d = document.createElement('div');
    d.className = 'li';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = (u.role === 'somi' ? '👑 ' : u.role === 'haku' ? '🐉 ' : '') + u.nick;
    const st = document.createElement('span');
    st.className = 'zz';
    st.textContent = label[u.state] || u.state;
    if (u.state === 'online') st.style.color = '#3f8a5a';
    d.appendChild(nm); d.appendChild(st);
    if (u.nick !== '하쿠' && u.role !== 'haku') {
      const somiRow = u.role === 'somi';
      d.appendChild(smallBtn('🎄 트리 선물', () => {
        send({ t: 'furn_gift', nick: u.nick, type: 'xmas_tree' });
      }));
      d.appendChild(smallBtn('계정 삭제', () => askConfirm(
        (somiRow ? '👑 ' : '') + u.nick + ' 계정을 삭제할까요?',
        somiRow ? '주인공 계정이라 아지트가 다시 [주인공 이솜이 맞나요?] 첫 질문 상태로 돌아가요. 되돌릴 수 없어요.'
                : '계정·캐릭터·별 기록이 완전히 지워져요. 되돌릴 수 없어요.',
        () => send(somiRow ? { t: 'admin_user_del', nick: u.nick, resetSomi: 1 } : { t: 'admin_user_del', nick: u.nick })), true));
    }
    box.appendChild(d);
  });
}
function renderAdminBots() {
  const box = $('#botAdminList');
  if (!box) return;
  box.innerHTML = '';
  const list = S.adminBots || [];
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '지금 방에 소환된 캐릭터가 없어요.';
    box.appendChild(p);
    return;
  }
  list.forEach((b) => {
    const d = document.createElement('div');
    d.className = 'li';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = b.name || b.char;
    const st = document.createElement('span');
    st.className = 'zz';
    st.textContent = b.mode === 'test' ? '하쿠 테스트' : '소환됨';
    d.appendChild(nm); d.appendChild(st);
    d.appendChild(smallBtn('제거', () => send({ t: 'bot_remove', id: b.id }), true));
    box.appendChild(d);
  });
}
/* ── 하쿠 : 사진으로 새 소환 캐릭터 만들기 ── */
let newCut = null, newFacing = 'right', newCutL = null, newCutR = null, newCutB = null;
function paintNewPrev() {
  const cv = $('#newPrev');
  if (!cv) return;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  if (!newCut) return;
  const k = clamp((Number($('#newScale').value) || 100) / 100, 0.5, 2);
  const w = newCut.width * k, h = newCut.height * k;
  const scale = Math.min(cv.width / w, cv.height / h);
  c.imageSmoothingEnabled = false;
  c.save();
  if (newFacing === 'left') { c.translate(cv.width, 0); c.scale(-1, 1); }
  c.drawImage(newCut, (cv.width - w * scale) / 2, cv.height - h * scale, w * scale, h * scale);
  c.restore();
}
$('#newImgBtn').addEventListener('click', () => $('#newImgIn').click());
$('#newFrontBtn').addEventListener('click', () => $('#newImgIn').click());
$('#newLeftBtn').addEventListener('click', () => $('#newLeftIn').click());
$('#newRightBtn').addEventListener('click', () => $('#newRightIn').click());
$('#newBackBtn').addEventListener('click', () => $('#newBackIn').click());
async function handleNewImg(file, which) {
  try {
    const img = await loadImgFile(file);
    let cv = cutout(img);
    if ($('#newDot').checked) cv = dotify(cv);
    if (which === 'left') newCutL = cv;
    else if (which === 'right') newCutR = cv;
    else if (which === 'back') newCutB = cv;
    else newCut = cv;
    paintNewPrev();
    const label = which === 'left' ? '왼쪽면' : which === 'right' ? '오른쪽면' : which === 'back' ? '뒷면' : '앞면';
    $('#newCharMsg').textContent = label + '을 넣었어요. 이름과 별을 정해 주세요';
  } catch (err) {
    $('#newCharMsg').textContent = '사진을 읽지 못했어요. 다른 사진으로 해 주세요.';
  }
}
$('#newImgIn').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) handleNewImg(f, 'front'); });
$('#newLeftIn').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) handleNewImg(f, 'left'); });
$('#newRightIn').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) handleNewImg(f, 'right'); });
$('#newBackIn').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) handleNewImg(f, 'back'); });
$('#newMulti').addEventListener('change', () => {
  const on = $('#newMulti').checked;
  $('#newViews').classList.toggle('hidden', !on);
  $('#newImgBtn').classList.toggle('hidden', on);
  const faceRow = document.querySelector('#atab-new .facing');
  if (faceRow) faceRow.classList.toggle('hidden', on);
  $('#newCharMsg').textContent = on ? '앞면·뒷면·왼쪽면·오른쪽면을 각각 넣어 주세요' : '';
});
$('#newDot').addEventListener('change', () => {
  $('#newCharMsg').textContent = $('#newDot').checked ? '2D 도트 필터를 켰어요' : '';
});
$('#newFaceR').addEventListener('click', () => { newFacing = 'right'; $('#newFaceR').classList.add('sel'); $('#newFaceL').classList.remove('sel'); paintNewPrev(); });
$('#newFaceL').addEventListener('click', () => { newFacing = 'left'; $('#newFaceL').classList.add('sel'); $('#newFaceR').classList.remove('sel'); paintNewPrev(); });
$('#newScale').addEventListener('input', () => { $('#newScaleV').textContent = $('#newScale').value; paintNewPrev(); });
$('#newCharAdd').addEventListener('click', () => {
  if (!newCut) return toast('[캐릭터이미지]를 먼저 넣어 주세요');
  const name = $('#newCharName').value.trim();
  if (!name) return toast('이름을 적어 주세요');
  const cost = Math.max(0, Math.min(99, Number($('#newCharCost').value) || 0));
  const scale = clamp((Number($('#newScale').value) || 100) / 100, 0.5, 2);
  const msg = { t: 'char_add', name, cost, img: newCut.toDataURL('image/png'), facing: newFacing, scale };
  if ($('#newMulti').checked) {
    if (newCutB) msg.back = newCutB.toDataURL('image/png');
    if (newCutL) msg.left = newCutL.toDataURL('image/png');
    if (newCutR) msg.right = newCutR.toDataURL('image/png');
    msg.facing = 'right';
  }
  send(msg);
  $('#newCharName').value = '';
  newCut = null; newCutL = null; newCutR = null; newCutB = null;
  paintNewPrev();
  $('#newCharMsg').textContent = '추가했어요. [✨ 친구 초대하기] 카드에 나타나요';
  toast(name + ' 캐릭터를 추가했어요');
});

/* 하쿠가 올린 캐릭터 그림(앞·왼쪽·오른쪽)을 그릴 수 있게 SPR 에 등록한다 */
function registerCharSprites() {
  (S.chars || []).forEach((c) => {
    if (!c.img) return;
    const k = clamp(Number(c.scale) || 1, 0.5, 2);
    const reg = (key, src, noFlip) => {
      if (!src) return;
      const tag = src.length + '|' + src.slice(-28) + '|' + k;
      const old = SPR[key];
      if (old && old._key === tag) return;
      const im = new Image();
      const rec = { img: im, cv: null, w: 100, h: 196, face: null, facing: c.facing || 'right', noFlip: !!noFlip, _key: tag };
      im.onload = () => {
        const cv = mk(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k)));
        const g = cv.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(im, 0, 0, cv.width, cv.height);
        rec.cv = cv; rec.w = cv.width; rec.h = cv.height;
        buildInvite(); buildDojo();
      };
      im.src = src;
      SPR[key] = rec;
    };
    const multi = !!(c.left || c.right);
    reg(c.art, c.img, multi);
    reg(c.art + '|L', c.left || c.img, multi);
    reg(c.art + '|R', c.right || c.img, multi);
    if (c.back) reg(c.art + '|U', c.back, true);
  });
}

function renderAdminInvites() {
  const box = $('#invAdminList');
  if (!box) return;
  box.innerHTML = '';
  const list = S.adminInvites || [];
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '아직 만든 초대장이 없어요.';
    box.appendChild(p);
    return;
  }
  list.forEach((inv) => {
    const d = document.createElement('div');
    d.className = 'li';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = inv.code + ' · ' + (inv.by || '?');
    const st = document.createElement('span');
    st.className = 'zz';
    st.textContent = inv.used ? ('사용됨 ' + (inv.used_by || '')) : inv.revoked ? '회수·만료' : '사용 전';
    d.appendChild(nm); d.appendChild(st);
    if (!inv.used && !inv.revoked) {
      d.appendChild(smallBtn('회수', () => askConfirm(inv.code + ' 초대장을 회수할까요?', (inv.by || '만든 사람') + '에게 별 ' + ((S.meta && S.meta.starRules && S.meta.starRules.inviteCost) || 5) + '개가 돌려가요.', () => send({ t: 'invite_revoke', code: inv.code })), true));
    }
    box.appendChild(d);
  });
}
$('#btnAdmin').addEventListener('click', openAdmin);
$('#adminClose').addEventListener('click', () => $('#admin').classList.add('hidden'));
$('#adminRefresh').addEventListener('click', () => { send({ t: 'admin_stars' }); send({ t: 'admin_users' }); send({ t: 'admin_bots' }); send({ t: 'admin_invites' }); });
$('#adminDojo').addEventListener('click', () => { buildDojo(); $('#dojo').classList.remove('hidden'); });
$('#adminChatClear').addEventListener('click', () => askConfirm('채팅을 모두 비울까요?', '다실·바깥의 모든 채팅 기록이 지금 접속한 모두의 화면에서 즉시 사라져요. 되돌릴 수 없어요.', () => send({ t: 'chat_clear' })));
$('#adminBgm').addEventListener('click', () => $('#bgmFile').click());
document.querySelectorAll('#admin .tabs button').forEach((b) => {
  b.addEventListener('click', () => setAdminTab(b.dataset.atab));
});

/* ═══════════ 도감 (하쿠) · 소환 캐릭터 관리 ═══════════ */
function buildDojo() {
  const grid = $('#dojoGrid');
  if (!grid) return;
  grid.innerHTML = '';
  (S.chars || []).forEach((c) => {
    const s = SPR[c.art];
    if (!s) return;
    const card = document.createElement('div');
    card.className = 'dojoCard';
    card.dataset.char = c.id;
    const cv = mk(s.w, s.h);
    cv.getContext('2d').drawImage(s.img, 0, 0, s.w, s.h);
    card.appendChild(cv);
    const nm = document.createElement('i');
    nm.textContent = c.name;
    card.appendChild(nm);
    const cost = document.createElement('u');
    cost.textContent = '별 ' + c.cost;
    card.appendChild(cost);
    const btn = document.createElement('button');
    btn.textContent = '테스트';
    btn.addEventListener('click', () => {
      const cur = [...S.bots.values()].find((b) => b.char === c.art && b.mode === 'test');
      if (cur) send({ t: 'bot_remove', id: cur.id });
      else send({ t: 'bot_spawn', char: c.id, test: 1 });
    });
    card.appendChild(btn);
    grid.appendChild(card);
  });
  refreshDojoButtons();
  buildAdminRows();
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  buildAdminArts();
}
function refreshDojoButtons() {
  document.querySelectorAll('.dojoCard').forEach((card) => {
    const id = card.dataset.char;
    const c = (S.chars || []).find((x) => x.id === id);
    const on = c && [...S.bots.values()].some((b) => b.char === c.art && b.mode === 'test');
    card.classList.toggle('on', !!on);
    card.querySelector('button').textContent = on ? '해제' : '테스트';
  });
}
function buildAdminArts() {
  const sel = $('#newArt');
  if (!sel || sel.options.length) return;
  ['chihiro', 'lin', 'noface', 'soot', 'dalgu', 'koko', 'fubao', 'chiikawa', 'hachiware', 'usagi', 'girl1', 'girl2', 'boy1', 'boy2'].forEach((a) => {
    const o = document.createElement('option');
    o.value = a;
    const nm = (SPR[a] && (a === 'chihiro' ? '치히로' : a === 'lin' ? '린' : a === 'noface' ? '가오나시' : a === 'soot' ? '숯검댕이' : a === 'dalgu' ? '달구' : a === 'koko' ? '코코' : a === 'fubao' ? '푸바오' : a === 'chiikawa' ? '치이카와' : a === 'hachiware' ? '하치와레' : a === 'usagi' ? '우사기' : a === 'girl1' ? '소녀①' : a === 'girl2' ? '소녀②' : a === 'boy1' ? '소년①' : '소년②')) || a;
    o.textContent = nm;
    sel.appendChild(o);
  });
}
/* ── 별 개수 저장 : 값 보호를 위해 목록은 '제자리 갱신'만 한다 ── */
const CHAR_KEEP = ['soot', 'chihiro', 'lin', 'noface', 'dalgu', 'koko', 'fubao', 'chiikawa', 'hachiware', 'usagi'];
const CHAR_SAVE_ALL_LABEL = '💾 모두 저장';
/* 아직 서버 확인 전인 입력값 : chars 브로드캐스트가 와도 덮어쓰지 않는다 */
const charDraft = new Map();
function clampCost(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(99, Math.round(n)));
}
function charCostById(id) {
  return (S.chars || []).find((x) => x.id === id);
}
/* 한 줄 저장 ([저장] · 입력 후 다른 곳 누름 · 포커스 이동) */
function saveCharCost(id, inp, btn) {
  if (!inp) return;
  const cost = clampCost(inp.value);
  if (inp.value !== String(cost)) inp.value = String(cost);
  const c = charCostById(id);
  if (c) c.cost = cost;
  if (inp.dataset.sent !== String(cost)) {
    inp.dataset.sent = String(cost);
    charDraft.set(id, cost);
    send({ t: 'char_cost', id, cost });
  }
  if (btn) {
    btn.textContent = '✓ 완료';
    btn.classList.add('done');
    clearTimeout(btn._okT);
    btn._okT = setTimeout(() => { btn.textContent = '저장'; btn.classList.remove('done'); }, 1200);
  }
}
function charCostRow(c) {
  const row = document.createElement('div');
  row.className = 'adminRow';
  row.dataset.cid = c.id;
  const lb = document.createElement('label');
  lb.textContent = c.name;
  const inp = document.createElement('input');
  inp.type = 'number'; inp.min = '0'; inp.max = '99'; inp.inputMode = 'numeric';
  inp.value = String(c.cost);
  inp.dataset.sent = String(c.cost);
  const btn = document.createElement('button');
  btn.textContent = '저장';
  btn.dataset.role = 'save';
  /* 입력을 마치면 바로 저장 : change 는 물론, 포커스만 옮겨도 빠지지 않게 blur 도 받는다 */
  inp.addEventListener('change', () => saveCharCost(c.id, inp, btn));
  inp.addEventListener('blur', () => saveCharCost(c.id, inp, btn));
  btn.addEventListener('click', () => saveCharCost(c.id, inp, btn));
  row.appendChild(lb); row.appendChild(inp); row.appendChild(btn);
  if (!CHAR_KEEP.includes(c.id)) {
    const del = document.createElement('button');
    del.textContent = '삭제';
    del.dataset.role = 'del';
    del.addEventListener('click', () => send({ t: 'char_del', id: c.id }));
    row.appendChild(del);
  }
  return row;
}
/* 한 칸(도감 · 관리 탭)을 맞춘다 : 줄 수가 그대로면 지우지 않고 값만 갱신 */
function fillCharCostBox(box) {
  if (!box) return;
  const chars = S.chars || [];
  const rows = [...box.children];
  const sameShape = rows.length === chars.length && chars.every((c, i) => rows[i] && rows[i].dataset.cid === c.id);
  if (!sameShape) {
    /* 캐릭터가 늘거나 줄었을 때만 다시 그린다. 입력 중이던 값·포커스는 그 줄에 옮겨 둔다 */
    const act = document.activeElement;
    const keepRow = act && act.tagName === 'INPUT' ? act.closest('.adminRow') : null;
    const keepId = keepRow && box.contains(keepRow) ? keepRow.dataset.cid : '';
    const keepVal = keepId ? act.value : '';
    const keepPos = keepId && act.selectionStart != null ? act.selectionStart : 0;
    box.innerHTML = '';
    chars.forEach((c) => box.appendChild(charCostRow(c)));
    if (keepId) {
      const row = [...box.children].find((r) => r.dataset.cid === keepId);
      const inp = row && row.querySelector('input');
      if (inp) {
        inp.value = keepVal;
        inp.dataset.sent = keepVal;
        charDraft.set(keepId, clampCost(keepVal));
        inp.focus();
        try { inp.setSelectionRange(keepPos, keepPos); } catch (e) {}
      }
    }
    return;
  }
  chars.forEach((c, i) => {
    const row = rows[i];
    const lb = row.querySelector('label');
    if (lb && lb.textContent !== c.name) lb.textContent = c.name;
    const inp = row.querySelector('input');
    if (!inp) return;
    if (charDraft.get(c.id) === c.cost) charDraft.delete(c.id);
    /* 포커스가 있는 칸, 아직 저장 확인 전인 칸은 서버 값으로 되돌리지 않는다 */
    if (document.activeElement === inp || charDraft.has(c.id)) return;
    if (inp.value !== String(c.cost)) inp.value = String(c.cost);
    inp.dataset.sent = String(c.cost);
  });
}
function buildAdminRows() {
  fillCharCostBox($('#adminRows'));
  fillCharCostBox($('#adminRows2'));
}
/* ── 초대장 · AI 초대에 드는 별 개수 : 소환 탭에서 함께 바꾸고 저장 ── */
const COST_ROWS = {
  inviteCost: { input: '#inviteCost', btn: '#inviteCostSave', msg: 'invite_cost' },
  aiInviteCost: { input: '#aiInviteCost', btn: '#aiInviteCostSave', msg: 'ai_invite_cost' }
};
const costDraft = { inviteCost: null, aiInviteCost: null };
function ruleNum(key, dflt) {
  const R = (S.starRules && S.starRules[key] != null) ? S.starRules : ((S.meta && S.meta.starRules) || {});
  const n = Number(R[key]);
  return Number.isFinite(n) ? Math.max(0, Math.min(99, Math.floor(n))) : dflt;
}
function ticketCostNow() { return ruleNum('inviteCost', 5); }
function aiInviteCostNow() { return ruleNum('aiInviteCost', 0); }
function applyTicketCost() {
  const n = String(ticketCostNow());
  const a = $('#ticketCost');
  if (a) a.textContent = n;
  const b = $('#ticketCost2');
  if (b) b.textContent = n;
}
/* AI 초대 모달 안내 : 0이면 무료, N개면 별 N개 소모 · 방문 전 취소하면 환불 */
function applyAiCostNote() {
  const el = $('#aiCostNote');
  if (!el) return;
  const n = aiInviteCostNow();
  el.textContent = n > 0
    ? '⭐ 예약에 별 ' + n + '개가 들어요 · 방문 전에 취소하면 별을 돌려받아요'
    : '⭐ 지금은 AI 초대가 무료예요 (별 0개)';
}
/* 서버가 준 값과 입력칸을 맞춘다 (포커스·미확인 입력값은 건드리지 않는다) */
function syncInviteCost() {
  Object.keys(COST_ROWS).forEach((key) => {
    const n = key === 'inviteCost' ? ticketCostNow() : aiInviteCostNow();
    if (costDraft[key] === n) costDraft[key] = null;
    const el = $(COST_ROWS[key].input);
    if (el && document.activeElement !== el && costDraft[key] === null) {
      el.value = String(n);
      el.dataset.sent = String(n);
    }
  });
  applyTicketCost();
  applyAiCostNote();
}
function setRuleLocal(key, cost) {
  if (!S.starRules) S.starRules = {};
  S.starRules[key] = cost;
  S.meta = S.meta || {};
  const patch = {};
  patch[key] = cost;
  S.meta.starRules = Object.assign({}, S.meta.starRules || {}, patch);
}
function saveRuleCost(key, btn) {
  const cfg = COST_ROWS[key];
  if (!cfg) return;
  const el = $(cfg.input);
  if (!el) return;
  const cost = clampCost(el.value);
  if (el.value !== String(cost)) el.value = String(cost);
  if (el.dataset.sent !== String(cost)) {
    el.dataset.sent = String(cost);
    costDraft[key] = cost;
    setRuleLocal(key, cost);
    send({ t: cfg.msg, cost });
    applyTicketCost();
    applyAiCostNote();
  }
  const b = btn || $(cfg.btn);
  if (b) {
    b.disabled = true;
    b.textContent = '✓ 완료';
    b.classList.add('done');
    clearTimeout(b._okT);
    b._okT = setTimeout(() => { b.disabled = false; b.textContent = '저장'; b.classList.remove('done'); }, 1200);
  }
}
/* ── [💾 모두 저장] : 지금 보이는 칸의 모든 줄을 한 번에 ── */
function saveAllButtons() {
  return ['#charSaveAll', '#charSaveAll2'].map((s) => $(s)).filter(Boolean);
}
function restoreSaveAll() {
  saveAllButtons().forEach((b) => {
    clearTimeout(b._t);
    b.disabled = false;
    b.textContent = CHAR_SAVE_ALL_LABEL;
  });
}
function saveAllCharCosts() {
  const boxes = [$('#adminRows'), $('#adminRows2')].filter(Boolean);
  const box = boxes.find((b) => b.offsetParent !== null) || boxes[0];
  if (!box) return;
  const costs = [...box.children].map((row) => {
    const inp = row.querySelector('input');
    return { id: row.dataset.cid, cost: clampCost(inp ? inp.value : 0) };
  }).filter((x) => x.id);
  if (!costs.length) return;
  costs.forEach(({ id, cost }) => {
    const c = charCostById(id);
    if (c) c.cost = cost;
    charDraft.set(id, cost);
  });
  /* 칸에 찍힌 값도 0~99 로 맞춰 둔다 */
  [...box.children].forEach((row) => {
    const inp = row.querySelector('input');
    if (!inp) return;
    const v = String(clampCost(inp.value));
    if (inp.value !== v) inp.value = v;
    inp.dataset.sent = v;
  });
  /* 소환 탭에서는 초대장·AI 초대 별 개수도 같은 버튼으로 저장한다 */
  const payload = { t: 'char_costs', costs };
  if (box.id === 'adminRows2') {
    const inviteEl = $('#inviteCost');
    if (inviteEl) {
      const iv = clampCost(inviteEl.value);
      if (inviteEl.value !== String(iv)) inviteEl.value = String(iv);
      inviteEl.dataset.sent = String(iv);
      costDraft.inviteCost = iv;
      setRuleLocal('inviteCost', iv);
      payload.invite = iv;
    }
    const aiEl = $('#aiInviteCost');
    if (aiEl) {
      const av = clampCost(aiEl.value);
      if (aiEl.value !== String(av)) aiEl.value = String(av);
      aiEl.dataset.sent = String(av);
      costDraft.aiInviteCost = av;
      setRuleLocal('aiInviteCost', av);
      payload.ai = av;
    }
    applyTicketCost();
    applyAiCostNote();
  }
  send(payload);
  saveAllButtons().forEach((b) => {
    b.disabled = true;
    b.textContent = '저장 중…';
    clearTimeout(b._t);
    b._t = setTimeout(() => { b.disabled = false; b.textContent = CHAR_SAVE_ALL_LABEL; }, 6000);
  });
}
$('#charSaveAll').addEventListener('click', saveAllCharCosts);
$('#charSaveAll2').addEventListener('click', saveAllCharCosts);
/* 초대장·AI 초대 별 개수 : 입력을 마치면 바로 저장 */
$('#inviteCost').addEventListener('change', () => saveRuleCost('inviteCost'));
$('#inviteCost').addEventListener('blur', () => saveRuleCost('inviteCost'));
$('#inviteCostSave').addEventListener('click', () => saveRuleCost('inviteCost'));
$('#aiInviteCost').addEventListener('change', () => saveRuleCost('aiInviteCost'));
$('#aiInviteCost').addEventListener('blur', () => saveRuleCost('aiInviteCost'));
$('#aiInviteCostSave').addEventListener('click', () => saveRuleCost('aiInviteCost'));
$('#newAdd').addEventListener('click', () => {
  const name = $('#newName').value.trim();
  if (!name) return toast('이름을 적어 주세요');
  send({ t: 'char_add', name, art: $('#newArt').value, cost: Number($('#newCost').value) || 0 });
  $('#newName').value = '';
});
$('#dojoClose').addEventListener('click', () => $('#dojo').classList.add('hidden'));

/* ═══════════ 초대하기 슬라이드 : 사람초대 → AI 아스라다 → AI 건빵이 → 원작 캐릭터 ═══════════ */
function buildInvite() {
  const row = $('#inviteRow');
  if (!row) return;
  row.innerHTML = '';
  row.appendChild(personInviteCard());
  ['asrarada', 'gunppang'].forEach((ai) => row.appendChild(aiInviteCard(ai)));
  (S.chars || []).forEach((c) => {
    const s = SPR[c.art];
    if (!s) return;
    const card = document.createElement('div');
    card.className = 'icard';
    card.dataset.char = c.id;
    card.dataset.kind = 'char';
    const cv = mk(s.w, s.h);
    cv.getContext('2d').drawImage(s.img, 0, 0, s.w, s.h);
    card.appendChild(cv);
    const b = document.createElement('b'); b.textContent = c.name; card.appendChild(b);
    const i = document.createElement('i'); i.textContent = BOTDESC[c.art] || '함께 놀 친구'; card.appendChild(i);
    const cost = document.createElement('span'); cost.className = 'cost'; cost.textContent = '⭐ ' + c.cost; card.appendChild(cost);
    const btn = document.createElement('button');
    btn.textContent = '소환';
    btn.addEventListener('click', () => {
      const on = [...S.bots.values()].find((x) => x.char === c.art && x.mode === 'invite');
      if (on) send({ t: 'bot_remove', id: on.id });
      else send({ t: 'bot_spawn', char: c.id });
    });
    card.appendChild(btn);
    row.appendChild(card);
  });
  refreshInviteCards();
}
function personInviteCard() {
  const card = document.createElement('div');
  card.className = 'icard';
  card.dataset.kind = 'person';
  card.style.flexBasis = '124px';
  const big = document.createElement('div');
  big.style.cssText = 'font-size:34px;line-height:1.1;margin:6px 0 2px';
  big.textContent = '🎟️';
  card.appendChild(big);
  const b = document.createElement('b'); b.textContent = '사람 초대'; card.appendChild(b);
  const i = document.createElement('i'); i.textContent = '기차 티켓 초대장'; card.appendChild(i);
  const pcost = document.createElement('span');
  pcost.className = 'cost';
  pcost.textContent = S.role === 'haku' ? '⭐ 무료 (하쿠)' : ('⭐ ' + ticketCostNow() + ' (초대장 1장)');
  if (S.role !== 'haku' && ticketCostNow() > (S.myStars || 0)) pcost.classList.add('short');
  card.appendChild(pcost);
  const btn = document.createElement('button');
  btn.textContent = '초대장 열기';
  btn.addEventListener('click', () => { closeInviteSlide(); openTickets(); });
  card.appendChild(btn);
  return card;
}
function aiInviteCard(ai) {
  const meta = (S.meta && S.meta.aiChars && S.meta.aiChars[ai]) || { name: ai === 'asrarada' ? '아스라다' : '건빵이', desc: '' };
  const card = document.createElement('div');
  card.className = 'icard';
  card.dataset.kind = 'ai';
  card.dataset.ai = ai;
  const s = SPR[ai];
  if (s) {
    const cv = mk(s.w, s.h);
    cv.getContext('2d').drawImage(s.img, 0, 0, s.w, s.h);
    card.appendChild(cv);
  }
  const b = document.createElement('b'); b.textContent = meta.name; card.appendChild(b);
  const i = document.createElement('i'); i.textContent = 'AI · 10분 방문'; card.appendChild(i);
  /* v16 : 필요한 별 개수를 확실하게 (0이면 무료) */
  const cost = document.createElement('span');
  cost.className = 'cost';
  cost.dataset.ai = ai;
  cost.textContent = '⭐ ' + aiInviteCostNow() + ' (10분 방문)';
  card.appendChild(cost);
  /* v16 : 하쿠 카드 = [소환](테스트) 과 [예약·목록] 두 버튼 */
  const row = document.createElement('div');
  row.className = 'aiBtnRow';
  row.style.cssText = 'display:flex;gap:3px;margin-top:5px';
  const spawn = document.createElement('button');
  spawn.style.cssText = 'flex:1;min-width:0;padding:4px 0;font-size:9.5px';
  spawn.dataset.act = 'spawn';
  spawn.textContent = '소환';
  spawn.addEventListener('click', () => {
    if (S.role === 'haku') send({ t: 'ai_test_spawn', ai });
    else { toast('AI 소환은 하쿠(관리자)만 할 수 있어요'); }
  });
  const book = document.createElement('button');
  book.style.cssText = 'flex:1;min-width:0;padding:4px 0;font-size:9.5px;background:#3a2318;border-color:#8a6a3a;color:#ffe3b8';
  book.dataset.act = 'book';
  book.textContent = '예약·목록';
  book.addEventListener('click', () => { closeInviteSlide(); openAiReserve(ai); });
  row.appendChild(spawn);
  row.appendChild(book);
  card.appendChild(row);
  if (S.role !== 'haku') {
    /* 하쿠가 아니면 소환 버튼은 숨기고 예약 버튼을 크게 */
    spawn.classList.add('hidden');
    book.style.background = '#c8813c';
    book.style.borderColor = '#8a4f1e';
    book.style.color = '#2a1408';
    book.style.fontWeight = '900';
  }
  return card;
}
function openInviteSlide(part) {
  buildInvite();
  $('#invite').classList.add('open');
  const row = $('#inviteRow');
  setTimeout(() => {
    if (!row) return;
    const first = part === 'ai' ? row.querySelector('[data-kind="ai"]') : part === 'chars' ? row.querySelector('[data-kind="char"]') : row.firstElementChild;
    if (first) row.scrollTo({ left: first.offsetLeft - 12, behavior: 'smooth' });
  }, 60);
}
function closeInviteSlide() { $('#invite').classList.remove('open'); }
function refreshInviteCards() {
  const row = $('#inviteRow');
  if (!row) return;
  const cards = [...row.children];
  /* AI 카드 : 하쿠는 테스트 캐릭터로 바로 소환/내리기 */
  cards.forEach((card) => {
    if (card.dataset.kind !== 'ai') return;
    const ai = card.dataset.ai;
    const on = [...S.bots.values()].find((b) => b.char === ai && b.mode === 'test');
    const spawn = card.querySelector('button[data-act="spawn"]');
    if (spawn && S.role === 'haku') {
      spawn.textContent = on ? '내리기' : '소환';
      spawn.disabled = false;
    }
    /* 필요한 별 개수 · 모자라면 색으로 알린다 */
    const cost = card.querySelector('.cost');
    if (cost) {
      const need = aiInviteCostNow();
      cost.textContent = need > 0 ? ('⭐ ' + need + ' (10분 방문)') : '⭐ 무료 (10분 방문)';
      const short = S.role !== 'haku' && need > (S.myStars || 0);
      cost.classList.toggle('short', short);
      if (short) cost.textContent = '⭐ ' + need + ' 필요 · 지금 ' + (S.myStars || 0) + '개';
    }
  });
  const state = cards.map((card) => {
    if (!card.dataset.char) return { card, on: null };
    const c = (S.chars || []).find((x) => x.id === card.dataset.char);
    const on = c ? [...S.bots.values()].find((b) => b.char === c.art && b.mode === 'invite') : null;
    return { card, on };
  });
  state.sort((a, b) => (a.on ? 1 : 0) - (b.on ? 1 : 0));
  state.forEach(({ card, on }) => {
    row.appendChild(card);
    if (!card.dataset.char) return;
    card.classList.toggle('done', !!on);
    const btn = card.querySelector('button');
    btn.textContent = on ? '소환됨' : '소환';
    btn.disabled = !!on;
  });
}
$('#btnInvite').addEventListener('click', () => {
  const open = $('#invite').classList.toggle('open');
  $('#btnInvite').classList.toggle('on', open);
});
$('#inviteClose').addEventListener('click', closeInviteSlide);

/* ═══════════ 초대장 (기차 티켓) ═══════════ */
/* 주소 만들기 : https:// 의 콜론이 빠진 'http//' 같은 문자열이 생기지 않게 직접 조립한다 */
function absLink(path) {
  const proto = location.protocol === 'http:' ? 'http:' : 'https:';
  const host = (location.host || 'somi-world.wass8800.workers.dev').replace(/^\/+|\/+$/g, '');
  return proto + '//' + host + (path.charAt(0) === '/' ? path : '/' + path);
}
function inviteLink(code) { return absLink('/?invite=' + encodeURIComponent(String(code || '').trim())); }
function renderTickets() {
  const box = $('#ticketList');
  if (!box) return;
  box.innerHTML = '';
  if (!S.invites.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '아직 만든 초대장이 없어요.';
    box.appendChild(p);
  }
  S.invites.forEach((inv) => {
    const d = document.createElement('div');
    d.className = 'ticket' + (inv.used || inv.revoked ? ' off' : '');
    const left = inv.expires - Date.now();
    const hh = Math.max(0, Math.floor(left / 3600000));
    const mm = Math.max(0, Math.floor((left % 3600000) / 60000));
    const stateTxt = inv.used ? ('사용됨 · ' + esc(inv.used_by || ''))
      : inv.revoked ? (inv.refunded ? '회수·만료 (별 환불됨)' : '회수됨')
      : ('남은 시간 ' + hh + '시간 ' + mm + '분');
    d.innerHTML =
      '<div class="tk">SOMI AGIT · 기차 티켓 · INVITATION</div>' +
      '<div class="code">' + esc(inv.code) + '</div>' +
      '<div class="meta">' + stateTxt + '</div>' +
      (inv.used || inv.revoked ? '<div class="stamp">' + (inv.used ? 'USED' : 'VOID') + '</div>' : '');
    const acts = document.createElement('div');
    acts.className = 'acts';
    acts.appendChild(ticketShareBtn(inv, 'kakao'));
    acts.appendChild(ticketShareBtn(inv, 'sms'));
    acts.appendChild(ticketShareBtn(inv, 'copy'));
    d.appendChild(acts);
    const acts2 = document.createElement('div');
    acts2.className = 'acts';
    if (!inv.used && !inv.revoked) {
      const rev = document.createElement('button');
      rev.textContent = '🧺 회수 (별 환불)';
      rev.addEventListener('click', () => send({ t: 'invite_revoke', code: inv.code }));
      acts2.appendChild(rev);
    }
    /* 초대장 삭제 : 이솜·하쿠 모두 가능 (미사용은 별 환불, 사용·만료 기록은 정리) */
    if (S.role === 'somi' || S.role === 'haku') {
      const del = document.createElement('button');
      del.textContent = inv.used || inv.revoked ? '🗑 기록 삭제' : '🗑 삭제 (별 환불)';
      del.style.background = '#a8321f';
      del.style.color = '#fff6e4';
      del.style.borderColor = '#5a1a12';
      del.addEventListener('click', () => {
        askConfirm(inv.used || inv.revoked ? '이 초대장 기록을 지울까요?' : '이 초대장을 삭제할까요?',
          inv.used || inv.revoked ? '목록에서만 사라져요. 되돌릴 수 없어요.' : '미사용 초대장이라 별 5개를 돌려받고 목록에서 사라져요.',
          () => send({ t: 'invite_del', code: inv.code }));
      });
      acts2.appendChild(del);
    }
    if (acts2.children.length) d.appendChild(acts2);
    box.appendChild(d);
  });
  /* 하쿠는 솜이가 만든 초대장도 볼 수 있다 (하쿠가 만든 초대장은 솜이에게 보이지 않음) */
  if (S.role === 'haku') {
    const others = (S.adminInvites || []).filter((i) => i.by !== (S.me && S.me.nick) && !i.used && !i.revoked);
    if (others.length) {
      const h = document.createElement('p');
      h.className = 'modalSub';
      h.style.margin = '10px 0 6px';
      h.textContent = '다른 사람이 만든 초대장 (하쿠는 회수할 수 있어요)';
      box.appendChild(h);
      others.forEach((inv) => {
        const d = document.createElement('div');
        d.className = 'li';
        d.innerHTML = '<span class="nm">' + esc(inv.code) + ' · ' + esc(inv.by || '?') + '</span><span class="zz">사용 전</span>';
        d.appendChild(smallBtn('회수', () => send({ t: 'invite_revoke', code: inv.code }), true));
        box.appendChild(d);
      });
    }
  }
  $('#ticketCost').textContent = String(ticketCostNow());
  $('#ticketCost2').textContent = String(ticketCostNow());
}
function ticketShareBtn(inv, kind) {
  const b = document.createElement('button');
  const link = inviteLink(inv.code);
  const text = '🏮 솜이 아지트 초대장\n기차 티켓 코드: ' + inv.code + '\n' + link;
  /* 사용·회수·만료된 초대장은 공유 버튼을 잠근다 (기록 삭제만 남긴다) */
  if (inv.used || inv.revoked) {
    b.textContent = kind === 'kakao' ? '💬 카톡' : kind === 'sms' ? '✉️ 문자' : '🔗 링크 복사';
    b.disabled = true;
    b.classList.add('off');
    b.setAttribute('aria-disabled', 'true');
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    return b;
  }
  if (kind === 'kakao') {
    b.textContent = '💬 카톡';
    b.addEventListener('click', async () => {
      if (navigator.share) {
        try { await navigator.share({ title: '🏮 솜이 아지트 초대장', text }); toast('카톡으로 보냈어요'); return; } catch (e) {}
      }
      copyAsk(text, '복사했어요. 카톡에 붙여 넣어 주세요');
    });
  } else if (kind === 'sms') {
    b.textContent = '✉️ 문자';
    b.addEventListener('click', () => { location.href = 'sms:?&body=' + encodeURIComponent(text); });
  } else {
    b.textContent = '🔗 링크 복사';
    b.addEventListener('click', () => {
      /* 카드에 주소를 덧붙이지 않는다 (누를 때마다 쌓이던 문제) — 복사 안내만 */
      copyAsk(link, '초대 링크를 복사했어요');
    });
  }
  return b;
}
function openTickets() {
  renderTickets();
  if (S.role === 'haku') send({ t: 'admin_invites' });
  $('#ticket').classList.remove('hidden');
}
$('#ticketClose').addEventListener('click', () => $('#ticket').classList.add('hidden'));
$('#ticketNew').addEventListener('click', () => send({ t: 'invite_new' }));

/* ═══════════ 방 꾸미기 ═══════════ */
const DECO_ORDER = ['xmas_tree', 'cushion', 'table', 'lamp', 'plant', 'shelf', 'bear', 'drawers',
  /* v26(11) : 아이들 놀이 가구 */
  'viking', 'carousel', 'slide', 'swing', 'trampoline', 'ballpool', 'sandbox',
  /* v36 : 코코 풀잎 놀이터 · 달구 밥그릇 */
  'leaf_park', 'bowl'];
/* v26 : 탈 수 있는 놀이 가구 가격(별) — 서버 FURN_PRICE 와 같은 값 */
const FURN_PRICE = { viking: 20, carousel: 25, slide: 12, swing: 10, trampoline: 15 };
function buildDecoBar() {
  const row = $('#decoRow');
  row.innerHTML = '';
  DECO_ORDER.forEach((type) => {
    if (!FURN[type]) return;
    const price = FURN_PRICE[type] || 0;
    const canBuy = !price || S.role === 'haku' || (S.myStars || 0) >= price;
    const b = document.createElement('button');
    b.className = 'fchip' + (canBuy ? '' : ' locked');
    b.textContent = FURN[type].label + (price ? ' · ★' + price : '');
    if (!canBuy) {
      b.addEventListener('click', () => toast('별 ' + price + '개가 있어야 놓을 수 있어요 (지금 ' + (S.myStars || 0) + '개)'));
      row.appendChild(b);
      return;
    }
    b.addEventListener('click', () => {
      const wx = clamp(S.cam.x + VW / ZOOM / 2, WORLD.minX, WORLD.maxX);
      const wy = clamp(S.cam.y + VH / ZOOM * 0.62, WORLD.minY + 40, WORLD.maxY);
      let spot = walkable(wx, wy) ? { x: wx, y: wy } : findSpot(wx, wy);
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
  /* 비밀 가구 : 별을 모으면 열린다 */
  SECRET_FURN.forEach((sf) => {
    if (!FURN[sf.type]) return;
    const on = S.myStars >= sf.need;
    const b = document.createElement('button');
    b.className = 'fchip' + (on ? '' : ' locked');
    b.textContent = (on ? '🔓 ' : '🔒 ') + sf.label + ' (★' + sf.need + ')';
    if (on) {
      b.addEventListener('click', () => {
        const wx = clamp(S.cam.x + VW / ZOOM / 2, WORLD.minX, WORLD.maxX);
        const wy = clamp(S.cam.y + VH / ZOOM * 0.62, WORLD.minY + 40, WORLD.maxY);
        const spot = walkable(wx, wy) ? { x: wx, y: wy } : findSpot(wx, wy);
        send({ t: 'furn_add', type: sf.type, x: Math.round(spot.x), y: Math.round(spot.y) });
      });
    } else {
      b.addEventListener('click', () => toast('별을 ' + sf.need + '개 모으면 열리는 비밀 가구예요'));
    }
    row.appendChild(b);
  });
}
function setEdit(on) {
  S.edit = on;
  S.sel = null;
  if (S.drag) endDrag();
  $('#decoBar').classList.toggle('hidden', !on);
  const padEl = $('#pad') || $('#joy');
  if (padEl) padEl.classList.toggle('hidden', on);
  $('#btnDeco').classList.toggle('on', on);
  const dlab = $('#btnDeco').querySelector('b');
  if (dlab) dlab.textContent = on ? '꾸미기중' : '꾸미기';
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

/* ═══════════ 소리 ═══════════ */
const BGM = {
  ac: null, master: null, amb: null, timer: null, step: 0, audio: null, custom: false, want: false, live: new Set(),
  ensure() {
    if (this.ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ac = new AC();
    this.master = this.ac.createGain();
    this.master.gain.value = volGain();
    /* 앰비언트 멜로디는 전용 gain 을 거친다 — 업로드 음악이 나오면 이 gain 을 0 으로 끊는다 */
    this.amb = this.ac.createGain();
    this.amb.gain.value = 1;
    this.amb.connect(this.master);
    const lp = this.ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2400;
    const delay = this.ac.createDelay(1.0);
    delay.delayTime.value = 0.3;
    const fb = this.ac.createGain(); fb.gain.value = 0.24;
    this.master.connect(lp); lp.connect(this.ac.destination);
    this.master.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(lp);
    /* v20.2 : 효과음은 배경음과 따로 나간다.
       배경음 갈래는 저역 통과(2400Hz)·딜레이·낮은 볼륨(0.18배)을 타서, 그 길로 효과음을 보내면
       음소거·볼륨에 함께 묶이고 고음이 깎여 폰 스피커에서 거의 안 들린다.
       → 효과음 전용 gain 을 destination 에 직결하고, 겹칠 때 찌그러지지 않게 리미터 하나만 둔다. */
    this.sfx = this.ac.createGain();
    this.sfx.gain.value = sfxGain();
    const lim = this.ac.createDynamicsCompressor();
    lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 8;
    lim.attack.value = 0.003; lim.release.value = 0.14;
    this.sfx.connect(lim); lim.connect(this.ac.destination);
  },
  unlock() {
    this.ensure();
    if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    this.want = true;
    /* v21 : 어떤 곡을 틀지는 장면(다실·필드)이 정한다 */
    if (this.audio && this.audio.paused) { try { this.applyZone(); } catch (e) {} }
  },
  start() {
    this.ensure();
    if (!this.ac) return;
    this.want = true;
    if (this.ac.state === 'suspended') this.ac.resume();
    this.applyZone();
    this.watch();
  },
  /* v26(6) : 배경음이 저절로 멈추거나 끊기면 다시 틀어 준다 (폰 화면 잠금·앱 전환 뒤 복귀) */
  watch() {
    if (this.watchT) return;
    this.watchT = setInterval(() => {
      const a = this.audio;
      if (!a || !this.want) return;
      if (document.visibilityState === 'hidden') return;
      const need = S.scene === 'out' || !!S.bgmVer || !!S.fieldBgmVer;
      if (!need) return;
      if (a.paused) {
        try { const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      }
    }, 2500);
  },
  /* v26(6) : 필드 BGM 을 끊기지 않게 — 곡 전체를 blob 으로 받아 두고 그 주소로 튼다
     (스트리밍 도중 범위 요청이 밀려 '중간중간 끊기던' 문제를 없앤다) */
  blob: {},
  async localSrc(v, src) {
    if (this.blob[v]) return this.blob[v];
    try {
      const r = await fetch(src, { cache: 'force-cache' });
      if (!r.ok) return src;
      const b = await r.blob();
      if (!b || !b.size) return src;
      const u = URL.createObjectURL(b);
      this.blob[v] = u;
      return u;
    } catch (e) { return src; }
  },
  /* v18 : 다실 · 필드마다 다른 배경 음악 (v21 : 필드에는 올린 곡이 없으면 내장 기본 필드 음악이 나온다) */
  applyZone() {
    this.ensure();
    if (S.scene === 'out') { this.playFile(S.fieldBgmVer || 0, 'field'); return; }
    if (S.bgmVer) { this.playFile(S.bgmVer, 'in'); return; }
    /* 올린 음악이 하나도 없으면 내장 앰비언트 */
    this.custom = false;
    if (this.audio) { try { this.audio.pause(); } catch (e) {} }
    this.startAmbient();
  },
  /* 앰비언트 : 타이머와 살아 있는 오디오 노드를 즉시 모두 끊는다 */
  stopAmbient() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    for (const n of this.live) { try { n.stop(0); } catch (e) {} }
    this.live.clear();
    if (this.amb) {
      try { this.amb.gain.cancelScheduledValues(this.ac.currentTime); } catch (e) {}
      try { this.amb.gain.setValueAtTime(0, this.ac.currentTime); } catch (e) { this.amb.gain.value = 0; }
    }
  },
  startAmbient() {
    if (!this.ac || this.custom || S.bgmVer || S.scene === 'out') return;
    if (this.timer) return;
    try { this.amb.gain.setValueAtTime(1, this.ac.currentTime); } catch (e) { this.amb.gain.value = 1; }
    this.step = 0;
    this.timer = setInterval(() => this.tick(), 470);
  },
  note(freq, when, dur, gain, type) {
    const ac = this.ac;
    if (!ac || !this.amb) return;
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
    gn.connect(this.amb);
    o.onended = () => { try { this.live.delete(o); } catch (e) {} };
    this.live.add(o); this.live.add(o2);
    o.start(when); o2.start(when);
    o.stop(when + dur + 0.05); o2.stop(when + dur + 0.05);
  },
  tick() {
    const ac = this.ac;
    if (!ac || ac.state !== 'running') return;
    /* 업로드 음악이 나오는 동안에는 앰비언트를 절대 울리지 않는다 */
    if (this.custom || (this.audio && !this.audio.paused)) return;
    const t = ac.currentTime + 0.05;
    const night = SKY.phase === 'night';
    const scale = night ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    const root = night ? 146.83 : 164.81;
    this.step++;
    if (Math.random() < 0.78) {
      const oct = Math.random() < 0.28 ? 2 : 1;
      const deg = scale[Math.floor(Math.random() * scale.length)];
      const freq = root * Math.pow(2, (deg + 12 * (oct - 1)) / 12);
      this.note(freq, t, 1.4 + Math.random() * 0.8, 0.085, 'sine');
      if (Math.random() < 0.2) this.note(freq * 2, t + 0.23, 1.0, 0.03, 'sine');
    }
    if (this.step % 8 === 0) {
      this.note(root / 2, t, 3.6, 0.05, 'sine');
      this.note(root * 0.75, t + 0.12, 3.2, 0.03, 'sine');
    }
    if (this.step % 16 === 3) {
      const freq = root * Math.pow(2, (scale[2] + 24) / 12);
      this.note(freq, t, 2.2, 0.028, 'sine');
    }
  },
  setVolume(v) {
    S.vol = v;
    if (this.master) this.master.gain.value = volGain();
    if (this.sfx) this.sfx.gain.value = sfxGain();
    if (this.audio) this.audio.volume = S.scene === 'out' ? fieldVolGain() : volAudio();
  },
  /* 업로드 BGM : <audio> 한 갈래로만 재생한다 (WebAudio 디코딩·앰비언트와 절대 겹치지 않게) */
  async loadCustom(ver) {
    this.custom = true;
    this.stopAmbient();
    this.applyZone();
  },
  playFile(ver, which) {
    const field = which === 'field';
    this.custom = true;
    this.stopAmbient();
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.loop = true;
      this.audio.preload = 'auto';
      this.audio.setAttribute('playsinline', '');
      /* v26(6) : 끝에 닿아 멈춰도 바로 이어서 다시 튼다 */
      this.audio.addEventListener('ended', () => {
        try { this.audio.currentTime = 0; const p = this.audio.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      });
      this.audio.addEventListener('stalled', () => {
        try { const p = this.audio.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
      });
    }
    this.watch();
    const used = ver || (field ? S.fieldBgmVer : S.bgmVer) || 0;
    const v = (field ? 'f' : 'r') + String(used);
    const target = field ? fieldVolGain() : volAudio();
    /* v21 : 필드에 올린 곡이 없으면 내장 기본 필드 음악(/bgm-field.mp3) */
    const src = field
      ? (used ? '/field-bgm.mp3?v=' + String(used) : '/bgm-field.mp3')
      : '/bgm.mp3?v=' + String(used);
    if (this.audio.dataset.v !== v) {
      /* 곡이 바뀔 때 갑자기 끊기지 않게 : 지금 곡을 살짝 줄이고 → 새 곡을 올리며 키운다 */
      this.swapSrc(v, src, target);
      return;
    }
    this.fadeTo(target, 260);
    try {
      const p = this.audio.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  },
  /* v21 : 볼륨을 부드럽게 옮긴다 (곡 전환 · 장면 전환 시 튀지 않게) */
  fadeTo(target, ms) {
    const a = this.audio;
    if (!a) return;
    if (this.fadeT) { clearInterval(this.fadeT); this.fadeT = null; }
    const to = clamp(Number(target) || 0, 0, 1);
    const from = a.volume;
    if (Math.abs(from - to) < 0.02) { a.volume = to; return; }
    const t0 = performance.now(), d = Math.max(60, ms || 240);
    this.fadeT = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / d);
      try { a.volume = clamp(from + (to - from) * p, 0, 1); } catch (e) {}
      if (p >= 1) { clearInterval(this.fadeT); this.fadeT = null; }
    }, 40);
  },
  swapSrc(v, src, target) {
    const a = this.audio;
    if (!a) return;
    if (this.fadeT) { clearInterval(this.fadeT); this.fadeT = null; }
    const start = () => {
      a.dataset.v = v;
      a.src = src;
      try { a.volume = 0; a.load(); } catch (e) {}
      try {
        const p = a.play();
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
      this.fadeTo(target, 420);
    };
    /* v26(6) : 먼저 곡을 통째로 받아 blob 주소로 튼다 — 받는 동안은 지금 곡을 계속 틀어 둔다 */
    const begin = () => {
      this.localSrc(v, src).then((u) => {
        if (a.dataset.v === v) return;      /* 그 사이 다른 곡으로 바뀌었으면 버린다 */
        a.dataset.v = v;
        const wasPlaying = !a.paused && a.src;
        if (u === src) { if (!wasPlaying) start(); return; }
        const from = a.volume;
        a.src = u;
        try { a.load(); } catch (e) {}
        a.volume = wasPlaying ? from : 0;
        try { const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
        this.fadeTo(target, 420);
      });
    };
    if (!a.src || a.paused) { begin(); return; }
    const from = a.volume, t0 = performance.now(), d = 220;
    this.fadeT = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / d);
      try { a.volume = clamp(from * (1 - p), 0, 1); } catch (e) {}
      if (p >= 1) { clearInterval(this.fadeT); this.fadeT = null; start(); }
    }, 40);
  },
  fallbackAudio(ver) { this.playFile(ver); }
};
window.__bgm = BGM;

/* ═══════════ v18 : 내장 게임 효과음 (Web Audio 신시사이저 · ON/OFF) ═══════════
   외부 파일 없이 그 자리에서 소리를 만든다. 설정에서 끄면 아무 소리도 내지 않는다. */
const SFX = {
  on: true,
  load() {
    try { const v = localStorage.getItem('somi.sfx'); if (v === '0') this.on = false; } catch (e) {}
  },
  setOn(v) {
    this.on = !!v;
    try { localStorage.setItem('somi.sfx', this.on ? '1' : '0'); } catch (e) {}
    paintSfx();
  },
  /* v20.2 : 효과음은 배경음 마스터(BGM.master)가 아니라 전용 출력(BGM.sfx)으로 보낸다 */
  out() { return (BGM.sfx && BGM.ac) ? BGM.sfx : null; },
  ctx() {
    if (!this.on) return null;
    BGM.ensure();
    /* v20 : 모바일 브라우저는 오디오가 잠들어 있으면 소리가 안 난다 — 낼 때마다 깨운다 */
    if (BGM.ac && BGM.ac.state === 'suspended') { try { BGM.ac.resume(); } catch (e) {} }
    return BGM.ac;
  },
  blip(freq, when, dur, gain, type) {
    const ac = this.ctx();
    if (!ac) return;
    const t = when === undefined ? ac.currentTime + 0.01 : when;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out() || ac.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  /* 쉭- 하는 바람·번개용 잡음 한 덩이 */
  noise(when, dur, gain, freq, q) {
    const ac = this.ctx();
    if (!ac) return;
    const t = when === undefined ? ac.currentTime + 0.01 : when;
    const n = Math.max(1, Math.floor(ac.sampleRate * Math.min(1.2, dur)));
    const buf = ac.createBuffer(1, n, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = freq || 1200; bp.Q.value = q || 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain || 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(this.out() || ac.destination);
    src.start(t); src.stop(t + dur + 0.02);
  },
  /* v20 : 달구가 요괴에게 짖는 소리 '멍멍!'
     v21 : BGM.sfx 출력으로 또렷하게 두 번 — 450~1100Hz 대역에서 빠르게 올라갔다 내려오는 개 짖는 모양 */
  bark() {
    const ac = this.ctx();
    if (!ac) return;
    const out = this.out() || ac.destination;
    const t0 = ac.currentTime + 0.01;
    const one = (t, vol) => {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(520, t);
      o.frequency.linearRampToValueAtTime(1080, t + 0.045);
      o.frequency.linearRampToValueAtTime(780, t + 0.115);
      o.frequency.exponentialRampToValueAtTime(460, t + 0.19);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 920; bp.Q.value = 0.9;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.014);
      g.gain.exponentialRampToValueAtTime(vol * 0.55, t + 0.10);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
      o.connect(bp); bp.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.24);
      /* 'ㅁ' 받치기 — 아주 짧은 소리 숨결 */
      this.noise(t, 0.07, vol * 0.5, 700, 0.7);
    };
    one(t0, 0.34);
    one(t0 + 0.26, 0.30);
  },
  take() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    [880, 1174, 1568].forEach((f, i) => this.blip(f, t + i * 0.07, 0.22, 0.07, 'triangle'));
    this.blip(2349, t + 0.21, 0.3, 0.05, 'sine');
  },
  /* v18 : 별 연속 획득 — 단수가 올라갈수록 음이 올라간다 */
  combo(n) {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    const k = Math.min(6, Math.max(2, Number(n) || 2)) - 2;
    const base = 1046 * Math.pow(2, k / 12);
    [0, 4, 7].forEach((d, i) => this.blip(base * Math.pow(2, d / 12), t + i * 0.055, 0.20, 0.075, 'triangle'));
    this.blip(base * 2, t + 0.19, 0.28, 0.05, 'sine');
  },
  pop() { this.blip(520, undefined, 0.12, 0.06, 'sine'); this.blip(780, undefined, 0.1, 0.04, 'sine'); },
  /* v44 : 초롱 귀신이 불씨를 쏠 때 '슈욱' */
  ember() { this.noise(undefined, 0.16, 0.045, 900, 0.7); this.blip(320, undefined, 0.12, 0.035, 'sawtooth'); },
  chime() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    [659, 988, 1318].forEach((f, i) => this.blip(f, t + i * 0.09, 0.4, 0.06, 'sine'));
  },
  /* v18 : 요괴가 나를 발견했을 때 — 짧게 내려가는 경고 두 마디 */
  warn() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    this.blip(392, t, 0.16, 0.06, 'square');
    this.blip(311, t + 0.15, 0.20, 0.05, 'square');
  },
  /* v18 : 창밖 기차 — 나지막한 기적 소리 */
  train() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    this.blip(392, t, 0.55, 0.05, 'sine');
    this.blip(494, t + 0.06, 0.7, 0.045, 'sine');
    this.blip(587, t + 0.14, 0.8, 0.035, 'triangle');
    this.noise(t, 0.7, 0.02, 900, 0.6);
  },
  /* v20.2 : 음을 위에서 아래로 미끄러뜨린다 (번개 방전·천둥 울림) */
  sweep(f0, f1, when, dur, gain, type) {
    const ac = this.ctx();
    if (!ac) return;
    const t = when === undefined ? ac.currentTime + 0.01 : when;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'sawtooth';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out() || ac.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  /* v20.2 : ⚡ 낙뢰 — 폰 스피커가 실제로 내는 300~2800Hz 대역으로 다시 짰다.
     (46~130Hz 초저음은 스마트폰 스피커에서 거의 재생되지 않아 무음에 가까웠다) */
  thunder() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    /* 1) 날카로운 방전 크랙 : 1000~2600Hz 잡음 버스트 + 빠른 피치 하강 */
    this.noise(t, 0.11, 0.55, 1600, 1.2);
    this.noise(t + 0.012, 0.19, 0.44, 2400, 0.9);
    this.noise(t + 0.05, 0.26, 0.26, 1050, 1.5);
    this.sweep(2600, 900, t + 0.004, 0.10, 0.36, 'sawtooth');
    this.sweep(1800, 350, t + 0.02, 0.24, 0.42, 'sawtooth');
    this.sweep(1500, 300, t + 0.05, 0.20, 0.30, 'square');
    /* 2) 묵직한 천둥 울림 : 320Hz → 140Hz 로 내려앉는 중저음 두 겹 */
    this.sweep(320, 140, t + 0.03, 0.95, 0.50, 'sawtooth');
    this.sweep(260, 110, t + 0.08, 1.05, 0.34, 'triangle');
    /* 3) 450~700Hz 여운 0.8초 : 굴러가는 듯한 잔향 */
    this.noise(t + 0.10, 0.80, 0.30, 620, 0.7);
    this.noise(t + 0.34, 0.85, 0.18, 470, 0.6);
    this.noise(t + 0.52, 0.72, 0.10, 700, 0.9);
  },
  /* v18 : 별을 잃었을 때 — 낮은 툭 */
  hit() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    this.blip(196, t, 0.18, 0.09, 'sawtooth');
    this.blip(147, t + 0.04, 0.22, 0.06, 'sine');
  },
  /* v18 : 🏮 하쿠와 함께 귀환 — 위로 솟는 반짝임 */
  ret() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.blip(f, t + i * 0.075, 0.3, 0.055, 'sine'));
    this.noise(t + 0.05, 0.6, 0.03, 3200, 0.9);
  },
  /* v18 : 💨 질풍 — 바람 소리 */
  gale() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    this.noise(t, 0.55, 0.075, 1700, 0.7);
    this.noise(t + 0.12, 0.5, 0.05, 2600, 1.1);
    this.blip(880, t + 0.02, 0.2, 0.03, 'sine');
    this.blip(1174, t + 0.14, 0.22, 0.025, 'sine');
  }
};
SFX.load();
function paintSfx() {
  const b = $('#sfxToggle');
  if (!b) return;
  b.textContent = SFX.on ? '🔔 효과음 켜짐' : '🔕 효과음 꺼짐';
  b.style.opacity = SFX.on ? '1' : '.62';
}

/* ═══════════ 볼륨 팝업 : 10단계 좌우 버튼 (최대여도 크지 않게 상한을 낮춤) ═══════════ */
function volGain() { return (S.muted ? 0 : S.volLv / 10) * 0.18; }
/* v20.2 : 효과음 볼륨 — 배경음처럼 0.18배로 깎지 않고, 슬라이더를 따라가되 바닥을 둬서 폰 스피커에서 늘 들리게 */
function sfxGain() { return 0.60 + 0.40 * (clamp(S.volLv || 4, 1, 10) / 10); }
function volAudio() { return (S.muted ? 0 : S.volLv / 10) * 0.35; }
/* v21 : 필드 배경음 — 하쿠가 정한 기본값(%)을 쓰고, 필드에서 직접 바꾼 값(localStorage)이 있으면 그 값을 쓴다 */
function fieldBgmDefaultPct() {
  const n = Number(S.field && S.field.fieldBgmVol);
  return Number.isFinite(n) ? clamp(n, 0, 100) : 35;
}
function fieldVolPct() {
  /* null(아직 안 정함)을 0 으로 읽지 않게 — 숫자일 때만 내 값을 쓴다 */
  const raw = S.fieldVolPct;
  const own = (raw === null || raw === undefined || raw === '') ? NaN : Number(raw);
  return Number.isFinite(own) ? clamp(own, 0, 100) : fieldBgmDefaultPct();
}
/* 필드 배경음 볼륨 : 기본 35% 만큼 작게 · 전체 볼륨을 낮추면 함께 낮아지고 음소거면 0 */
function fieldVolGain() {
  if (S.muted) return 0;
  const lvl = clamp((S.volLv || 4) / 4, 0, 1.5);
  return clamp((fieldVolPct() / 100) * lvl, 0, 1);
}
function paintVolume() {
  const lv = S.muted ? 0 : S.volLv;
  const val = $('#volVal');
  if (val) val.innerHTML = String(lv) + '<span>/10</span>';
  const bar = $('#volBar');
  if (bar) {
    if (bar.children.length !== 10) { bar.innerHTML = ''; for (let i = 0; i < 10; i++) bar.appendChild(document.createElement('i')); }
    [...bar.children].forEach((el, i) => el.classList.toggle('on', i < lv));
  }
  const mb = $('#volMute');
  if (mb) mb.textContent = S.muted ? '🔇 소리 켜기' : '🔇 음소거';
  const st = $('#setVolLine');
  if (st) st.textContent = S.muted ? '소리가 꺼져 있어요' : '볼륨 ' + S.volLv + '/10';
}
(function initVolume() {
  let lv = 4;
  try {
    const s = localStorage.getItem('somi.volLv');
    if (s !== null) lv = parseInt(s, 10);
    else {
      const old = localStorage.getItem('somi.vol');
      if (old !== null) lv = Math.round(clamp(parseFloat(old), 0, 1) * 10);
    }
  } catch (e) {}
  S.volLv = isNaN(lv) ? 4 : clamp(lv, 0, 10);
  S.muted = S.volLv <= 0;
  if (S.volLv <= 0) S.volLv = 4;
  S.vol = S.volLv / 10;
  /* v21 : 내가 필드에서 맞춰 둔 필드 배경음 볼륨 */
  try {
    const fv = localStorage.getItem('somi.fieldVol');
    if (fv !== null && fv !== '') S.fieldVolPct = clamp(parseFloat(fv), 0, 100);
  } catch (e) {}
  paintVolume();
})();
function setVolume(lv, muted) {
  if (lv !== undefined) S.volLv = clamp(Math.round(lv), 1, 10);
  S.muted = muted === undefined ? false : !!muted;
  S.vol = S.volLv / 10;
  BGM.setVolume(S.vol);
  paintVolume();
  try { localStorage.setItem('somi.volLv', String(S.volLv)); } catch (e) {}
  BGM.unlock();
  if (!S.muted) BGM.start();
}
/* ⚙️ 설정 : 모든 이용자 공통 (볼륨 조절이 여기로 들어왔다) */
function openSettings() {
  paintVolume();
  $('#settings').classList.remove('hidden');
}
$('#btnSettings').addEventListener('click', openSettings);
$('#settingsClose').addEventListener('click', () => $('#settings').classList.add('hidden'));
if ($('#volDown')) $('#volDown').addEventListener('click', () => setVolume(S.muted ? 1 : S.volLv - 1, false));
if ($('#volUp')) $('#volUp').addEventListener('click', () => setVolume(S.muted ? 1 : S.volLv + 1, false));
if ($('#volMute')) $('#volMute').addEventListener('click', () => setVolume(S.volLv, !S.muted));

/* ═══════════ v21 : 필드 화면 배경음 버튼 (왼쪽 위 🎵 — 버프 HUD·스킬 버튼을 가리지 않는 자리) ═══════════ */
function paintFieldVol() {
  const pct = Math.round(fieldVolPct());
  const r = $('#fieldVolRange');
  if (r && document.activeElement !== r) r.value = String(pct);
  const t = $('#fieldVolPct');
  if (t) t.textContent = pct + '%';
  const mb = $('#fieldVolMute');
  if (mb) mb.textContent = S.muted ? '🔇 소리 꺼짐' : '🔊 소리 켜짐';
  const btn = $('#fieldVolBtn');
  if (btn) btn.textContent = (S.muted || pct <= 0) ? '🔇' : '🎵';
}
function setFieldVol(pct) {
  S.fieldVolPct = clamp(Math.round(Number(pct) || 0), 0, 100);
  try { localStorage.setItem('somi.fieldVol', String(S.fieldVolPct)); } catch (e) {}
  paintFieldVol();
  if (S.scene === 'out' && BGM.audio) BGM.fadeTo(fieldVolGain(), 120);
}
(function initFieldVol() {
  const btn = $('#fieldVolBtn'), pop = $('#fieldVolPop'), r = $('#fieldVolRange'), mb = $('#fieldVolMute');
  if (btn && pop) btn.addEventListener('click', (e) => {
    e.stopPropagation();
    pop.classList.toggle('hidden');
    paintFieldVol();
  });
  if (pop) pop.addEventListener('click', (e) => e.stopPropagation());
  if (r) r.addEventListener('input', () => setFieldVol(r.value));
  if (mb) mb.addEventListener('click', () => { setVolume(S.volLv, !S.muted); paintFieldVol(); });
  document.addEventListener('click', () => { if (pop) pop.classList.add('hidden'); });
  paintFieldVol();
})();
if ($('#sfxToggle')) $('#sfxToggle').addEventListener('click', () => { SFX.setOn(!SFX.on); if (SFX.on) SFX.take(); });
paintSfx();

/* ═══════════ BGM 업로드 (하쿠) ═══════════ */
$('#bgmFile').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  sys('BGM 올리는 중…… 잠시만요');
  try {
    const buf = await f.arrayBuffer();
    const r = await fetch('/api/bgm', { method: 'POST', headers: { 'content-type': f.type || 'audio/mpeg' }, body: buf });
    const j = await r.json();
    if (j && j.ok) {
      sys('BGM을 바꿨어요 (' + Math.round(j.size / 1024) + 'KB)');
      S.bgmVer = j.ver;
      BGM.custom = true;
      await BGM.loadCustom(j.ver);
    } else sys('BGM을 올리지 못했어요');
  } catch (err) { sys('BGM을 올리지 못했어요'); }
});

/* ═══════════ 로그인 · 캐릭터 ═══════════ */
function readProfile() {
  try { const v = JSON.parse(localStorage.getItem('somi.profile') || 'null'); return v && v.nick && v.pw ? v : null; }
  catch (e) { return null; }
}
function writeProfile(nick, pw) {
  try { localStorage.setItem('somi.profile', JSON.stringify({ nick, pw })); } catch (e) {}
}
function hideScreens() { $('#login').classList.add('hidden'); $('#create').classList.add('hidden'); $('#claim').classList.add('hidden'); if ($('#join')) $('#join').classList.add('hidden'); }
function loginErr(t) { $('#lErr').textContent = t; }
function createErr(t) { $('#crErr').textContent = t; }

$('#lGo').addEventListener('click', () => {
  const nick = $('#lNick').value.trim();
  const pw = $('#lPw').value.trim();
  const inv = $('#lInvite').value.trim().toUpperCase();
  if (inv) S.pending.invite = inv;
  if (!nick) return loginErr('닉네임을 적어 주세요.');
  if (!/^\d{4}$/.test(pw)) return loginErr('비밀번호는 숫자 4자리예요.');
  loginErr('');
  S.pending = { nick, pw, invite: inv || S.pending.invite || '' };
  S.claimSomi = 0;
  writeProfile(nick, pw);
  BGM.ensure();
  connect(nick, pw);
});
$('#lInvite').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase(); });
/* 4자리 숫자 비밀번호: 숫자 외 문자는 즉시 제거 */
for (const pid of ['lPw', 'jPw', 'jPw2']) {
  const pel = $('#' + pid);
  if (pel) pel.addEventListener('input', () => {
    const v = pel.value.replace(/\D/g, '').slice(0, 4);
    if (pel.value !== v) pel.value = v;
  });
}
$('#lPw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lGo').click(); });
$('#lInvite').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lGo').click(); });
$('#claimYes').addEventListener('click', () => {
  S.claimSomi = 1;
  $('#claim').classList.add('hidden');
  openJoin({ somi: true });
});
$('#claimNo').addEventListener('click', () => {
  S.claimSomi = 0;
  $('#claim').classList.add('hidden');
  openJoin();
});

/* 랜덤 조합 */
const RAND = { gender: 'girl', kit: 'girl1', hair: null, outfit: null, shoe: null };
const HAIR_HUES = [null, 12, 28, 45, 150, 205, 265, 330];
const OUTFIT_HUES = [null, 0, 30, 60, 120, 185, 240, 300];
/* v16 : 구두는 옷과 따로 고른다 (옷 색을 바꿔도 구두 색은 그대로) */
const SHOE_HUES = [null, 0, 25, 45, 130, 200, 250, 310];
const HAIR_CSS = ['#3a2a20', '#c2692e', '#8a4a2c', '#d9a83a', '#3f8a6a', '#3f5fa0', '#7a4aa0', '#c05a86'];
const OUTFIT_CSS = ['#b98a5e', '#c0503f', '#d08a3a', '#c8b84a', '#4f8a58', '#3f7fa0', '#5a5fa8', '#a050a0'];
const SHOE_CSS = ['#5a3b24', '#8a2a20', '#93551f', '#a08626', '#2f5a3a', '#2a4a72', '#3a3a6a', '#6a2a5a'];

function drawRandPreview() {
  if (!ready) return;
  RAND.kit = RAND.gender === 'girl' ? (RAND.kit.startsWith('girl') ? RAND.kit : 'girl1')
    : (RAND.kit.startsWith('boy') ? RAND.kit : 'boy1');
  /* 나의 얼굴 사진을 넣었으면 뽑은 캐릭터 얼굴 위에 크고 둥근 원으로 합성한다 */
  const cv = faceThumbCanvas ? composeFace(RAND.kit, faceThumbCanvas, faceAdj) : variant(RAND.kit, RAND.hair, RAND.outfit, RAND.shoe);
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
  RAND.shoe = SHOE_HUES[Math.floor(Math.random() * SHOE_HUES.length)];
  syncSwatches();
  drawRandPreview();
}
function syncSwatches() {
  document.querySelectorAll('#hairRow .sw').forEach((el, i) => el.classList.toggle('sel', HAIR_HUES[i] === RAND.hair));
  document.querySelectorAll('#outfitRow .sw').forEach((el, i) => el.classList.toggle('sel', OUTFIT_HUES[i] === RAND.outfit));
  document.querySelectorAll('#shoeRow .sw').forEach((el, i) => el.classList.toggle('sel', SHOE_HUES[i] === RAND.shoe));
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
  const h = $('#hairRow'), o = $('#outfitRow'), sh = $('#shoeRow');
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
  if (sh) SHOE_HUES.forEach((hue, i) => {
    const d = document.createElement('div');
    d.className = 'sw';
    d.style.background = SHOE_CSS[i];
    d.addEventListener('click', () => { RAND.shoe = hue; syncSwatches(); drawRandPreview(); });
    sh.appendChild(d);
  });
})();

/* 탭 */
document.querySelectorAll('.tabs button').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('sel', x === b));
    ['rand', 'cut'].forEach((k) => { const el = $('#tab-' + k); if (el) el.classList.toggle('hidden', k !== b.dataset.tab); });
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
let faceThumbCanvas = null, faceSpr = null, faceAdj = { dx: 0, dy: 0, zoom: 1 };
async function handleFaceFile(file) {
  try {
    const img = await loadImgFile(file);
    faceThumbCanvas = faceCrop(img, 200);
    faceAdj = { dx: 0, dy: 0, zoom: 1 };
    $('#fdx').value = '0'; $('#fdy').value = '0'; $('#fdz').value = '100';
    refreshFacePreview();
    $('#faceOk').disabled = false;
    $('#faceMsg').textContent = '위치가 마음에 들면 [확인]을 눌러 주세요';
  } catch (e) {
    $('#faceMsg').textContent = '[얼굴사진]을 읽지 못했어요. 다른 사진으로 해 주세요.';
  }
}
function refreshFacePreview() {
  if (!faceThumbCanvas) return;
  faceAdj = { dx: Number($('#fdx').value) / 100, dy: Number($('#fdy').value) / 100, zoom: Number($('#fdz').value) / 100 };
  $('#fdxv').textContent = String(Math.round(faceAdj.dx * 100));
  $('#fdyv').textContent = String(Math.round(faceAdj.dy * 100));
  $('#fdzv').textContent = String(Math.round(faceAdj.zoom * 100));
  faceSpr = composeFace(RAND.kit, faceThumbCanvas, faceAdj);
  drawRandPreview();
}
['#fdx', '#fdy', '#fdz'].forEach((sel) => $(sel).addEventListener('input', refreshFacePreview));
$('#camBtn').addEventListener('click', () => $('#camIn').click());
$('#faceBtn').addEventListener('click', () => $('#faceIn').click());
$('#camIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleFaceFile(f); });
$('#faceIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleFaceFile(f); });
$('#faceOk').addEventListener('click', () => {
  if (!faceThumbCanvas) return;
  S.faceData = faceThumbCanvas.toDataURL('image/jpeg', 0.86);
  S.faceAdj = { dx: faceAdj.dx, dy: faceAdj.dy, zoom: faceAdj.zoom };
  $('#faceMsg').textContent = '얼굴을 넣었어요. 위치·크기를 맞춰 보세요';
  $('#faceMsg').style.color = '#2c7a3a';
  drawRandPreview();
});
$('#faceAgain').addEventListener('click', () => {
  faceThumbCanvas = null; faceSpr = null; S.faceData = null; S.faceAdj = null;
  $('#faceOk').disabled = true;
  $('#faceMsg').style.color = '';
  $('#faceMsg').textContent = '얼굴 사진을 넣으면 뽑은 캐릭터 얼굴 위에 둥글게 들어가요';
  drawRandPreview();
});

/* 캐릭터이미지 누끼 */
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
  while (stack.length) {
    const [x, y] = stack.pop();
    const i = (y * w + x) * 4;
    d[i + 3] = 0;
    const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
    if (x > 0) pushIfBg(x - 1, y, r0, g0, b0);
    if (x < w - 1) pushIfBg(x + 1, y, r0, g0, b0);
    if (y > 0) pushIfBg(x, y - 1, r0, g0, b0);
    if (y < h - 1) pushIfBg(x, y + 1, r0, g0, b0);
  }
  c.putImageData(idata, 0, 0);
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
let cutCanvas = null, cutLeft = null, cutRight = null, cutBackCv = null;
async function handleCutFile(file, which) {
  try {
    const img = await loadImgFile(file);
    let cv = cutout(img);
    if ($('#cutDot').checked) cv = dotify(cv);
    if (which === 'left') cutLeft = cv;
    else if (which === 'right') cutRight = cv;
    else if (which === 'back') cutBackCv = cv;
    else cutCanvas = cv;
    paintFacing();
    const label = which === 'left' ? '왼쪽면' : which === 'right' ? '오른쪽면' : which === 'back' ? '뒷면' : '앞면';
    $('#cutMsg').textContent = '[캐릭터이미지] ' + label + '으로 만들었어요' + ($('#cutDot').checked ? ' (2D 도트 필터)' : '');
  } catch (e) {
    $('#cutMsg').textContent = '[캐릭터이미지]를 읽지 못했어요.';
  }
}
$('#cutBtn').addEventListener('click', () => $('#cutIn').click());
$('#cutFrontBtn').addEventListener('click', () => $('#cutIn').click());
$('#cutLeftBtn').addEventListener('click', () => $('#cutLeftIn').click());
$('#cutRightBtn').addEventListener('click', () => $('#cutRightIn').click());
$('#cutBackBtn').addEventListener('click', () => $('#cutBackIn').click());
$('#cutIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleCutFile(f, 'front'); });
$('#cutLeftIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleCutFile(f, 'left'); });
$('#cutRightIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleCutFile(f, 'right'); });
$('#cutBackIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleCutFile(f, 'back'); });
$('#cutMulti').addEventListener('change', () => {
  const on = $('#cutMulti').checked;
  $('#cutViews').classList.toggle('hidden', !on);
  $('#cutFacing').classList.toggle('hidden', on);
  $('#cutBtn').classList.toggle('hidden', on);
  $('#cutMsg').textContent = on ? '앞면·뒷면·왼쪽면·오른쪽면을 각각 넣어 주세요' : '';
});
$('#cutDot').addEventListener('change', () => {
  $('#cutMsg').textContent = $('#cutDot').checked ? '2D 도트 필터를 켰어요 — 다시 넣으면 도트로 바뀌어요' : '';
});

/* 캐릭터이미지가 바라보는 방향 */
let facing = 'right';
function paintFacing() {
  $('#faceR').classList.toggle('sel', facing === 'right');
  $('#faceL').classList.toggle('sel', facing === 'left');
  const cv = $('#cutPrev');
  const c = cv.getContext('2d');
  if (!cutCanvas) return;
  c.save();
  c.clearRect(0, 0, cv.width, cv.height);
  c.imageSmoothingEnabled = false;
  const scale = Math.min(cv.width / cutCanvas.width, cv.height / cutCanvas.height);
  const w = cutCanvas.width * scale, h = cutCanvas.height * scale;
  if (facing === 'left') { c.translate(cv.width, 0); c.scale(-1, 1); }
  c.drawImage(cutCanvas, (cv.width - w) / 2, cv.height - h, w, h);
  c.restore();
}
$('#faceR').addEventListener('click', () => { facing = 'right'; paintFacing(); });
$('#faceL').addEventListener('click', () => { facing = 'left'; paintFacing(); });

/* 만들기 화면 */
function showCreate() {
  $('#login').classList.add('hidden');
  $('#claim').classList.add('hidden');
  if ($('#join')) $('#join').classList.add('hidden');
  $('#create').classList.remove('hidden');
  $('#crWho').textContent = (S.claimSomi ? '👑 ' + (S.pending.nick || '주인공') : S.pending.nick) + ' 의 캐릭터' + (S.claimSomi ? ' · 아지트 주인공' : '');
  $('#lErr').textContent = '';
  drawRandPreview();
  paintFacing();
}
$('#crBack').addEventListener('click', () => {
  $('#create').classList.add('hidden');
  if (S.changeMode) {
    S.changeMode = false;
    $('#crGo').textContent = '아지트로 입장';
    return;
  }
  $('#login').classList.remove('hidden');
});
$('#crGo').addEventListener('click', () => {
  const tab = S.tab || 'rand';
  let prof = null;
  if (tab === 'rand' && S.faceData) {
    prof = { kind: 'face', kit: RAND.kit, face: S.faceData, adj: S.faceAdj || { dx: 0, dy: 0, zoom: 1 }, facing: 'right' };
  } else if (tab === 'face') {
    if (!S.faceData) return createErr('[얼굴사진]을 먼저 넣고 [확인]을 눌러 주세요.');
    prof = { kind: 'face', kit: RAND.kit, face: S.faceData, adj: S.faceAdj || { dx: 0, dy: 0, zoom: 1 }, facing: 'right' };
  } else if (tab === 'cut') {
    if (!cutCanvas) return createErr('[캐릭터이미지]를 먼저 넣어 주세요.');
    prof = { kind: 'cut', img: cutCanvas.toDataURL('image/png'), facing };
    if ($('#cutMulti').checked) {
      if (cutBackCv) prof.back = cutBackCv.toDataURL('image/png');
      if (cutLeft) prof.left = cutLeft.toDataURL('image/png');
      if (cutRight) prof.right = cutRight.toDataURL('image/png');
      prof.facing = 'right';
    }
  } else {
    prof = { kind: 'kit', kit: RAND.kit, hair: RAND.hair, outfit: RAND.outfit, shoe: RAND.shoe, facing: 'right' };
  }
  createErr('');
  if (S.changeMode) {
    S.changeMode = false;
    $('#crGo').textContent = '아지트로 입장';
    hideScreens();
    S.me.prof = prof;
    send({ t: 'prof_set', prof });
    toast('캐릭터를 바꿨어요');
    return;
  }
  writeProfile(S.pending.nick, S.pending.pw);
  S.pending.prof = prof;
  connect(S.pending.nick, S.pending.pw, prof, 'register', S.claimSomi);
});

/* 로그아웃 : 세션을 정리하고 곧바로 로그인 화면으로 넘어간다 */
function logoutNow() {
  S.logout = true;
  try { if (S.me) send({ t: 'bye' }); } catch (e) {}
  try { localStorage.removeItem('somi.profile'); } catch (e) {}
  try { S.ws && S.ws.close(); } catch (e) {}
  S.me = null;
  S.joined = false;
  S.players.clear();
  S.bots.clear();
  S.chat = [];
  ['#me', '#settings', '#skills', '#ticket', '#notes', '#rank', '#kick', '#admin', '#invite', '#aiReserve', '#photo', '#confirm', '#share', '#join', '#create', '#aiVisitBox', '#netBanner'].forEach((sel) => {
    const el = $(sel);
    if (el) el.classList.add('hidden');
  });
  const it = $('#invite'); if (it) it.classList.remove('open');
  const cf = $('#chatFull'); if (cf) cf.classList.remove('open');
  if ($('#log')) $('#log').innerHTML = '';
  if ($('#msg')) $('#msg').value = '';
  if ($('#lPw')) $('#lPw').value = '';
  if ($('#lErr')) $('#lErr').textContent = '';
  $('#login').classList.remove('hidden');
  if (window.BGM && BGM.stopAmbient) { try { BGM.stopAmbient(); } catch (e) {} }
  toast('로그아웃했어요');
  setTimeout(() => { try { location.reload(); } catch (e) {} }, 700);
}
$('#logout').addEventListener('click', logoutNow);

/* ═══════════ 가입 후 내 정보 보내기 ═══════════ */
function shareText() {
  const nick = (S.me && S.me.nick) || S.pending.nick;
  const pw = (readProfile() && readProfile().pw) || S.pending.pw;
  return '🏮 솜이 아지트\n닉네임: ' + nick + '\n비밀번호: ' + pw + '\n아지트 주소: ' + absLink('/');
}
function showShare() {
  const nick = (S.me && S.me.nick) || S.pending.nick;
  const pw = (readProfile() && readProfile().pw) || S.pending.pw;
  $('#shareInfo').innerHTML =
    '<div class="r"><span>닉네임</span><b>' + esc(nick) + '</b></div>' +
    '<div class="r"><span>비밀번호</span><b>' + esc(pw) + '</b></div>' +
    '<div class="r"><span>아지트</span><b>' + esc(location.origin + '/') + '</b></div>';
  $('#shareMsg').textContent = '';
  $('#share').classList.remove('hidden');
}
$('#shareGo').addEventListener('click', async () => {
  const text = shareText();
  if (navigator.share) {
    try {
      await navigator.share({ title: '🏮 솜이 아지트', text });
      $('#shareMsg').textContent = '보냈어요!';
      return;
    } catch (e) { /* 취소·미지원 → 복사 안내 */ }
  }
  copyAsk(text, '복사했어요. 카톡에 붙여 넣어 주세요.');
  $('#shareMsg').textContent = '공유 시트를 쓸 수 없어 복사했어요. 카톡에 붙여 넣어 주세요.';
});
$('#shareCopy').addEventListener('click', () => { copyAsk(shareText(), '복사했어요. 카톡 나와의 채팅에 붙여 넣어 주세요.'); $('#shareMsg').textContent = '복사했어요. 카톡 나와의 채팅에 붙여 넣어 주세요.'; });
$('#shareClose').addEventListener('click', () => $('#share').classList.add('hidden'));
function copyText(txt) {
  /* 동기 복사(웹뷰 호환). 실패하면 false 를 돌려주고 복사 안내 창을 띄운다. */
  let ok = false;
  try { ok = fallbackCopy(txt); } catch (e) { ok = false; }
  return ok;
}
/* 클립보드 API → textarea 폴백 → 안내 모달 순서로 확실하게 복사한다 */
function copyAsk(txt, okMsg) {
  const done = (ok) => {
    if (ok) toast(okMsg || '복사했어요');
    else showCopyPop(txt, '이 화면에서는 자동 복사가 막혀 있어요. 아래 내용을 길게 눌러 복사해 주세요.');
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => done(true)).catch(() => done(copyText(txt)));
      return;
    }
  } catch (e) {}
  done(copyText(txt));
}
function showCopyPop(txt, msg) {
  const pop = $('#copyPop');
  if (!pop) return;
  const ta = $('#copyText');
  ta.value = txt;
  $('#copyMsg').textContent = msg || '';
  pop.classList.remove('hidden');
  setTimeout(() => {
    try { ta.focus(); ta.select(); ta.setSelectionRange(0, txt.length); } catch (e) {}
  }, 70);
}
$('#copyDo').addEventListener('click', () => {
  const txt = $('#copyText').value;
  const ok = copyText(txt);
  $('#copyMsg').textContent = ok ? '복사했어요! 이제 붙여 넣어 주세요.' : '자동 복사가 막혀 있어요. 글자를 길게 눌러 [복사]를 선택해 주세요.';
});
$('#copyClose').addEventListener('click', () => $('#copyPop').classList.add('hidden'));
function fallbackCopy(txt) {
  const ta = document.createElement('textarea');
  ta.value = txt;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0.01;border:0;padding:0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  try { ta.setSelectionRange(0, txt.length); } catch (e) {}
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) {}
  ta.remove();
  if (!ok) {
    /* 최후 수단 : 사용자가 길게 눌러 복사할 수 있게 보여 준다 */
    try { window.prompt('아래 링크를 길게 눌러 복사해 주세요', txt); } catch (e) {}
  }
  return ok;
}

/* ═══════════ 쪽지판 · 순위 · 강퇴 ═══════════ */
function fmtTime(ts) {
  const d = new Date(ts);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function renderNotes() {
  const box = $('#noteList');
  if (!box) return;
  box.innerHTML = '';
  if (!S.notes.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '아직 남긴 쪽지가 없어요. 첫 쪽지를 남겨 보세요!';
    box.appendChild(p);
    return;
  }
  [...S.notes].reverse().forEach((n) => {
    const d = document.createElement('div');
    d.className = 'li';
    d.innerHTML = '<span class="nm"><b style="color:' + nameColor(n.nick) + '">' + esc(n.nick) + '</b> ' +
      '<span class="txt" style="display:inline">' + esc(n.txt) + '</span></span>' +
      '<span class="tm">' + fmtTime(n.ts) + '</span>';
    /* 본인 글은 본인이, 하쿠는 모든 글을 지울 수 있다 */
    const mine = S.me && (n.nick === S.me.nick || S.role === 'haku');
    if (mine) {
      const del = document.createElement('button');
      del.textContent = '🗑 삭제';
      del.addEventListener('click', () => send({ t: 'note_del', id: n.id }));
      d.appendChild(del);
    }
    box.appendChild(d);
  });
}
function openNotes() { renderNotes(); $('#notes').classList.remove('hidden'); }
/* 하단 [메모장] 은 없앴다 : 다실 벽의 메모장을 직접 터치해 연다 */
$('#notesClose').addEventListener('click', () => $('#notes').classList.add('hidden'));
$('#noteAdd').addEventListener('click', () => {
  const el = $('#noteTxt');
  const txt = el.value.trim();
  if (!txt) return;
  send({ t: 'note_add', txt });
  el.value = '';
});
$('#noteTxt').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#noteAdd').click(); });

/* v48 : 별순위 옆 로그아웃 시간 — 기기 타임존과 무관하게 UTC+9(한국 시간) 고정으로 MM/DD HH:MM */
function kstStamp(ts) {
  const d = new Date(Number(ts) + 9 * 3600000);
  const p = (n) => (n < 10 ? '0' : '') + n;
  return p(d.getUTCMonth() + 1) + '/' + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}
function renderRank() {
  const box = $('#rankList');
  if (!box) return;
  box.innerHTML = '';
  const rows = (S.rank || []).slice();
  const mine = S.me && S.me.nick;
  if (!rows.some((r) => r.nick === mine) && mine) rows.push({ nick: mine, stars: S.myStars, online: true, lastTs: 0 });
  rows.sort((a, b) => b.stars - a.stars);
  rows.forEach((r, i) => {
    const d = document.createElement('div');
    d.className = 'li';
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1);
    /* v48 : 접속 중이면 초록 배지, 로그아웃했으면 마지막 시각(한국 시간) */
    let stat = '';
    if (r.online === true) stat = '<span class="rk on">접속중</span>';
    else if (r.online === false && Number(r.lastTs) > 0) stat = '<span class="rk time">' + kstStamp(r.lastTs) + '</span>';
    d.innerHTML = '<span class="no">' + medal + '</span><span class="nm">' + esc(r.nick) + (r.nick === mine ? ' (나)' : '') +
      '</span><span class="st">⭐ ' + r.stars + '</span>' + stat;
    box.appendChild(d);
  });
}
/* v25(2) : 상단/도구줄 [순위] 버튼은 삭제 — 순위는 별 메뉴의 [⭐ 별 순위 보기] 로만 연다 */
if ($('#rankClose')) $('#rankClose').addEventListener('click', () => $('#rank').classList.add('hidden'));

function renderKick() {
  const box = $('#kickList');
  box.innerHTML = '';
  const mine = S.me && S.me.nick;
  const list = [];
  for (const p of S.players.values()) list.push({ nick: p.nick, sleeping: p.sleeping });
  if (S.me) list.push({ nick: S.me.nick, sleeping: false });
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '방에 다른 사람이 없어요.';
    box.appendChild(p);
    return;
  }
  list.sort((a, b) => (a.sleeping ? 1 : 0) - (b.sleeping ? 1 : 0));
  list.forEach((p) => {
    const d = document.createElement('div');
    d.className = 'li';
    d.innerHTML = '<span class="nm">' + esc(p.nick) + (p.nick === mine ? ' (나)' : '') + '</span>' +
      (p.sleeping ? '<span class="zz">Zzz 잠자는중</span>' : '<span class="zz" style="color:#3f8a5a">접속중</span>');
    const btn = document.createElement('button');
    btn.textContent = '강퇴';
    const r = roleOfNick(p.nick);
    if (p.nick === mine || r === 'somi' || r === 'haku' || p.nick === '하쿠') btn.disabled = true;
    else {
      btn.className = 'danger';
      btn.addEventListener('click', () => { send({ t: 'kick', nick: p.nick }); d.remove(); });
    }
    d.appendChild(btn);
    box.appendChild(d);
  });
}
$('#btnKick').addEventListener('click', () => { renderKick(); $('#kick').classList.remove('hidden'); });
$('#kickClose').addEventListener('click', () => $('#kick').classList.add('hidden'));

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

/* ═══════════════════════ v5 : 가입 · 스킬 · 초대 · AI · 나만의 친구 ═══════════════════════ */

/* ── 가입 : 초대장 코드 확인 → 닉네임·비밀번호 2번 → 캐릭터 ── */
async function worldStatus() {
  try { const r = await fetch('/api/status', { cache: 'no-store' }); return await r.json(); } catch (e) { return { somi: true }; }
}
function openJoin(opts) {
  opts = opts || {};
  $('#login').classList.add('hidden');
  $('#create').classList.add('hidden');
  $('#claim').classList.add('hidden');
  $('#join').classList.remove('hidden');
  $('#jErr').textContent = '';
  $('#jErr2').textContent = '';
  $('#joinInfoStep').classList.add('hidden');
  $('#joinCodeStep').classList.remove('hidden');
  S.joinSomi = !!opts.somi;
  S.joinCode = '';
  S.pending = { nick: '', pw: '', invite: '', fromJoin: true };
  if (opts.somi) {
    $('#joinWho').textContent = '👑 아지트 주인공이에요 · 원하는 닉네임으로 시작해요';
    $('#joinCodeStep').classList.add('hidden');
    revealJoinInfo('', '✅ 주인공은 초대장 없이 들어와요. 쓰고 싶은 닉네임을 자유롭게 정해 주세요');
    $('#jNick').placeholder = '예: 이솜, 솜이, 치히로…';
    setTimeout(() => { try { $('#jNick').focus(); } catch (e) {} }, 80);
    return;
  }
  $('#joinWho').textContent = '처음 오셨나요?';
  const pre = String(S.pendingInvite || '').trim().toUpperCase();
  if (pre) { $('#jCode').value = pre; checkJoinCode(pre); }
  else { $('#jCode').value = ''; setTimeout(() => $('#jCode').focus(), 80); }
}
async function checkJoinCode(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) { $('#jErr').textContent = '초대장 코드를 넣어 주세요.'; return; }
  try {
    const r = await fetch('/api/invite-check?code=' + encodeURIComponent(c), { cache: 'no-store' });
    const j = await r.json();
    if (!j.ok) { $('#jErr').textContent = '쓸 수 없는 초대장이에요. 코드를 다시 확인해 주세요.'; return; }
    S.joinCode = j.code;
    revealJoinInfo('', '✅ ' + (j.by || '솜이') + '님의 초대장을 확인했어요');
  } catch (e) { $('#jErr').textContent = '초대장을 확인하지 못했어요. 잠시 뒤 다시 해 주세요.'; }
}
function revealJoinInfo(nick, msg) {
  $('#joinCodeStep').classList.add('hidden');
  $('#joinInfoStep').classList.remove('hidden');
  $('#jOkMsg').textContent = msg || '✅ 초대장을 확인했어요';
  $('#jNick').value = nick || '';
  $('#jNick').readOnly = !!nick;
  $('#jPw').value = ''; $('#jPw2').value = '';
}
$('#lNew').addEventListener('click', async () => {
  const st = await worldStatus();
  if (!st.somi) $('#claim').classList.remove('hidden');
  else openJoin();
});
$('#jCodeGo').addEventListener('click', () => checkJoinCode($('#jCode').value));
$('#jCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase(); });
$('#jCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#jCodeGo').click(); });
$('#jGo').addEventListener('click', () => {
  const nick = $('#jNick').value.trim();
  const pw = $('#jPw').value.trim();
  const pw2 = $('#jPw2').value.trim();
  if (!nick) { $('#jErr2').textContent = '닉네임을 적어 주세요.'; return; }
  if (!/^\d{4}$/.test(pw)) { $('#jErr2').textContent = '비밀번호는 숫자 4자리예요.'; return; }
  if (pw !== pw2) { $('#jErr2').textContent = '비밀번호가 서로 달라요. 두 번 똑같이 넣어 주세요.'; return; }
  $('#jErr2').textContent = '';
  S.pending = { nick, pw, invite: S.joinCode, fromJoin: true };
  S.claimSomi = S.joinSomi ? 1 : 0;
  showCreate();
});
$('#jBack').addEventListener('click', () => { $('#join').classList.add('hidden'); $('#login').classList.remove('hidden'); });

/* ── 스킬 ── */
const SKILL_ICON = { deco: '🛋️', friend: '✨', invite: '🎟️', ai: '🤖', kick: '🚪', myfriend: '🐾', movefriend: '💤', stargift: '⭐', star: '⭐', skilladmin: '🎛️', admin: '⚙️', bgm: '🎵', starrain: '✨' };
function buildSkills() {
  const grid = $('#skillGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const list = (S.skills || []).filter((s) => s.on);
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '지금 쓸 수 있는 스킬이 없어요.';
    grid.appendChild(p);
  }
  list.forEach((s) => {
    const b = document.createElement('button');
    b.className = 'skillBtn' + (s.ready ? '' : ' pending');
    b.innerHTML = '<i>' + (SKILL_ICON[s.id] || '✨') + '</i><div><b>' + esc(s.name) + '</b><span>' + esc(s.body || '') + '</span></div>' + (s.ready ? '' : '<em>준비중</em>');
    b.addEventListener('click', () => runSkill(s));
    grid.appendChild(b);
  });
  const who = $('#skillWho');
  if (who) who.textContent = S.role === 'haku' ? '하쿠는 모든 스킬을 쓸 수 있어요.' : S.role === 'somi' ? '솜이는 모든 스킬을 쓸 수 있어요.' : '내가 쓸 수 있는 스킬이에요.';
  if (S.pickSleep) $('#walkHint').classList.remove('hidden'); else $('#walkHint').classList.add('hidden');
}
function closeSkills() { $('#skills').classList.add('hidden'); }
function runSkill(s) {
  if (!s.ready) { toast(s.name + '은(는) 준비 중이에요'); return; }
  closeSkills();
  switch (s.id) {
    case 'deco': setEdit(true); break;
    case 'friend': openInviteSlide('chars'); break;
    case 'invite': openInviteSlide('person'); break;
    case 'ai': openInviteSlide('ai'); break;
    case 'kick': renderKick(); $('#kick').classList.remove('hidden'); break;
    case 'myfriend': openMyFriend(); break;
    case 'movefriend': startMoveSleep(); break;
    case 'stargift': openGift(); break;
    case 'star': openAdmin(); setAdminTab('starctl'); break;
    case 'skilladmin': openAdmin(); setAdminTab('skills'); break;
    case 'admin': openAdmin(); setAdminTab('stars'); break;
    case 'bgm': $('#bgmFile').click(); break;
    case 'starrain': $('#starRain').classList.remove('hidden'); break;
    default: toast(s.name + '은(는) 준비 중이에요');
  }
}
$('#btnSkill').addEventListener('click', () => {
  if (!S.skills || !S.skills.length) send({ t: 'skill_list' });
  buildSkills();
  $('#skills').classList.remove('hidden');
});
$('#skillsClose').addEventListener('click', closeSkills);

/* ── 나만의 친구 (1명 · 기본 캐릭터 이하 크기 · 주인 따라다님) ── */
let mfCut = null;
function paintMfPrev() {
  const cv = $('#mfPrev');
  if (!cv) return;
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, cv.width, cv.height);
  if (!mfCut) return;
  const scale = Math.min(cv.width / mfCut.width, cv.height / mfCut.height);
  const w = mfCut.width * scale, h = mfCut.height * scale;
  c.drawImage(mfCut, (cv.width - w) / 2, cv.height - h, w, h);
}
function openMyFriend() {
  const mine = (S.myFriends || []).find((f) => S.me && f.nick === S.me.nick);
  mfCut = null;
  paintMfPrev();
  $('#mfName').value = mine ? mine.name : '';
  $('#mfMsg').textContent = mine ? ('지금 ' + mine.name + '이가 함께 있어요. 새 그림으로 교체할 수 있어요.') : '';
  $('#myFriend').classList.remove('hidden');
}
$('#mfPick').addEventListener('click', () => $('#mfIn').click());
$('#mfIn').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  try {
    const img = await loadImgFile(f);
    let cv = cutout(img);
    if ($('#mfDot').checked) cv = dotify(cv);
    mfCut = cv;
    paintMfPrev();
    $('#mfMsg').textContent = '친구 그림을 넣었어요. 이름을 적고 소환해 주세요.';
  } catch (err) { $('#mfMsg').textContent = '사진을 읽지 못했어요. 다른 사진으로 해 주세요.'; }
});
$('#mfGo').addEventListener('click', () => {
  if (!mfCut) { $('#mfMsg').textContent = '[캐릭터이미지]를 먼저 넣어 주세요.'; return; }
  const name = $('#mfName').value.trim();
  if (!name) { $('#mfMsg').textContent = '이름을 적어 주세요.'; return; }
  send({ t: 'myfriend_set', name, img: mfCut.toDataURL('image/png'), scale: 1 });
  $('#mfMsg').textContent = '소환했어요. 나를 따라다녀요!';
  toast(name + '이(가) 왔어요');
  $('#myFriend').classList.add('hidden');
});
$('#mfDel').addEventListener('click', () => {
  send({ t: 'myfriend_del' });
  $('#mfMsg').textContent = '친구를 회수했어요.';
  toast('나만의 친구를 회수했어요');
});
$('#mfClose').addEventListener('click', () => $('#myFriend').classList.add('hidden'));
function registerFriends() {
  (S.myFriends || []).forEach((f) => {
    if (!f.img) return;
    const key = 'mf-' + f.nick;
    const tag = f.img.length + '|' + f.img.slice(-24) + '|' + (f.scale || 1);
    const old = SPR[key];
    if (old && old._key === tag) return;
    const im = new Image();
    const rec = { img: im, cv: null, w: 100, h: 196, face: null, facing: 'right', noFlip: false, _key: tag };
    im.onload = () => {
      const k = clamp(Number(f.scale) || 1, 0.4, 1);
      const cv = mk(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k)));
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(im, 0, 0, cv.width, cv.height);
      rec.cv = cv; rec.w = cv.width; rec.h = cv.height;
    };
    im.src = f.img;
    SPR[key] = rec;
  });
}

/* ── AI 초대 예약 ── */
function aiName(ai) { return ((S.meta && S.meta.aiChars && S.meta.aiChars[ai]) || {}).name || ai; }
function openAiReserve(ai) {
  S.aiSel = ai;
  S.aiDay = 0;
  $('#aiTitle').textContent = '🤖 AI ' + aiName(ai) + ' 초대';
  $('#aiReserveErr').textContent = '';
  document.querySelectorAll('#aiReserve .aiChip').forEach((b) => b.classList.toggle('sel', b.id === 'aiToday'));
  const d = new Date(Date.now() + 10 * 60000);
  $('#aiTime').value = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  renderAiList();
  applyAiCostNote();
  send({ t: 'ai_list' });
  $('#aiReserve').classList.remove('hidden');
}
$('#aiToday').addEventListener('click', () => { S.aiDay = 0; $('#aiToday').classList.add('sel'); $('#aiTom').classList.remove('sel'); });
$('#aiTom').addEventListener('click', () => { S.aiDay = 1; $('#aiTom').classList.add('sel'); $('#aiToday').classList.remove('sel'); });
document.querySelectorAll('#aiReserve .aiChip[data-mins]').forEach((b) => {
  b.addEventListener('click', () => {
    const mins = Number(b.dataset.mins) || 0;
    const d = new Date(Date.now() + mins * 60000);
    S.aiDay = 0;
    $('#aiToday').classList.add('sel'); $('#aiTom').classList.remove('sel');
    $('#aiTime').value = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  });
});
function aiAt() {
  const t = $('#aiTime').value || '20:00';
  const parts = t.split(':');
  const hh = Number(parts[0]) || 0, mm = Number(parts[1]) || 0;
  const d = new Date();
  if (S.aiDay) d.setDate(d.getDate() + 1);
  d.setHours(hh, mm, 0, 0);
  return d.getTime();
}
$('#aiMake').addEventListener('click', () => {
  const at = aiAt();
  if (at < Date.now() - 10 * 60000) { $('#aiReserveErr').textContent = '지난 시간이에요. 지금 이후로 정해 주세요.'; return; }
  $('#aiReserveErr').textContent = '';
  send({ t: 'ai_reserve', ai: S.aiSel, at });
});
$('#aiClose').addEventListener('click', () => $('#aiReserve').classList.add('hidden'));
function fmtAt(ts) {
  const d = new Date(ts);
  const w = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
  return (d.getMonth() + 1) + '/' + d.getDate() + '(' + w + ') ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function renderAiList() {
  const box = $('#aiList');
  if (!box) return;
  box.innerHTML = '';
  const rows = [];
  (S.aiInvites || []).forEach((v) => rows.push({ v, mine: true }));
  if (S.role === 'haku') {
    (S.aiPending || []).forEach((v) => { if (!rows.some((r) => r.v.token === v.token)) rows.push({ v, mine: v.by === (S.me && S.me.nick) }); });
  }
  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '예약한 AI 방문이 없어요.';
    box.appendChild(p);
    return;
  }
  rows.sort((a, b) => a.v.at - b.v.at);
  rows.forEach(({ v, mine }) => {
    const d = document.createElement('div');
    d.className = 'aiItem';
    const state = v.canceled ? '취소됨' : v.used ? '방문함' : (v.at < Date.now() ? '시간 지남' : '예약됨');
    d.innerHTML = '<b>' + esc(v.name || aiName(v.ai)) + '</b> · ' + fmtAt(v.at) + ' · ' + state +
      (mine ? '' : ' · ' + esc(v.by || '')) +
      '<div class="tk">' + esc(v.token) + '</div>';
    const acts = document.createElement('div');
    acts.className = 'acts';
    const link = absLink('/?ai_visit=' + encodeURIComponent(v.token));
    if (!v.used && !v.canceled) {
      const cp = document.createElement('button');
      cp.textContent = '🔗 복사';
      cp.addEventListener('click', () => copyAsk(link, '방문 링크를 복사했어요'));
      acts.appendChild(cp);
      const sm = document.createElement('button');
      sm.textContent = '✉️ 문자';
      sm.addEventListener('click', () => { location.href = 'sms:?&body=' + encodeURIComponent('🤖 ' + (v.name || aiName(v.ai)) + ' 방문 초대\n' + link); });
      acts.appendChild(sm);
      const cc = document.createElement('button');
      cc.textContent = '취소';
      cc.addEventListener('click', () => send({ t: 'ai_cancel', token: v.token }));
      acts.appendChild(cc);
    }
    d.appendChild(acts);
    box.appendChild(d);
  });
}

/* ── AI 10분 방문 ── */
function startAiVisit(token) {
  S.logout = false;
  hideScreens();
  const box = $('#aiVisitBox');
  box.classList.remove('hidden');
  box.innerHTML = '🤖 <b>AI 방문</b> 준비 중…';
  const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
  const ws = new WebSocket(proto + location.host + '/ws');
  S.ws = ws;
  ws.onopen = () => { lastMsgAt = Date.now(); pingAt = 0; send({ t: 'ai_login', token }); };
  ws.onmessage = (ev) => { lastMsgAt = Date.now(); let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
  ws.onclose = () => {
    S.online = false;
    /* 방문 시간이 남아 있으면 네트워크가 끊겨도 같은 토큰으로 다시 들어간다 (서버가 10분 내 재접속을 허용) */
    if (S.aiMode && S.aiUntil && Date.now() < S.aiUntil - 1500) {
      setTimeout(() => { if (S.aiMode && S.aiUntil && Date.now() < S.aiUntil) startAiVisit(token); }, 1600);
    }
  };
}
function paintAiVisitBox() {
  const box = $('#aiVisitBox');
  if (!box || !S.aiMode) return;
  const left = Math.max(0, Math.ceil((S.aiUntil - Date.now()) / 1000));
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
  box.innerHTML = '🤖 <b>' + esc(S.aiMode.name) + '</b> 10분 방문 중 · <span class="cd">' + mm + ':' + ss + '</span>';
}
setInterval(() => {
  if (!S.aiMode) return;
  if (!S.aiUntil) return;
  paintAiVisitBox();
  if (Date.now() > S.aiUntil + 4000 && S.ws) {
    S.aiMode = null;
    try { S.ws.close(); } catch (e) {}
    const box = $('#aiVisitBox');
    if (box) box.innerHTML = '🤖 AI가 10분 방문을 마치고 돌아갔어요. <a href="/" style="color:#a9d4ff">아지트로 가기</a>';
  }
}, 1000);
function aiVisitError(m) {
  const title = $('#aiErrTitle'), body = $('#aiErrBody');
  const name = m.name || 'AI';
  let txt = '이 방문 링크는 쓸 수 없어요.';
  if (m.code === 'ai_used') txt = '이미 10분 방문이 끝난 링크예요.';
  else if (m.code === 'ai_canceled') txt = '취소된 방문 예약이에요.';
  else if (m.code === 'ai_none') txt = '없는 방문 링크예요. 링크를 다시 확인해 주세요.';
  else if (m.code === 'ai_early') txt = name + '의 방문 예약 시간은 ' + fmtAt(m.at) + '이에요. 예약 1시간 전부터 들어올 수 있어요.';
  else if (m.code === 'ai_late') txt = name + '의 방문 시간(' + fmtAt(m.at) + ')이 많이 지났어요. 새로 예약해 주세요.';
  if (title) title.textContent = '🤖 ' + name + ' 방문';
  if (body) body.textContent = txt;
  $('#aiErr').classList.remove('hidden');
}
$('#aiErrHome').addEventListener('click', () => { location.href = '/'; });

/* ── ⭐ 별 선물하기 : 접속자·잠자는 사람에게 별을 나눠 준다 ── */
let giftSel = '';
function giftTargets() {
  const out = [];
  for (const p of S.players.values()) {
    if (!p || !p.nick) continue;
    if (S.me && p.nick === S.me.nick) continue;
    if (p.nick === '하쿠' || p.role === 'haku' || p.role === 'ai') continue;
    out.push(p);
  }
  return out;
}
function openGift() {
  giftSel = '';
  renderGift();
  $('#giftMsg').textContent = S.role === 'haku' ? '하쿠는 보유 별과 상관없이 선물할 수 있어요' : ('내 별 ' + (S.myStars || 0) + '개 · 보낼 별을 고르고 친구를 선택하세요');
  $('#gift').classList.remove('hidden');
}
function renderGift() {
  const box = $('#giftList');
  if (!box) return;
  box.innerHTML = '';
  const list = giftTargets();
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '지금 선물할 수 있는 친구가 없어요.';
    box.appendChild(p);
    return;
  }
  list.forEach((p) => {
    const d = document.createElement('div');
    d.className = 'li';
    d.style.cursor = 'pointer';
    if (giftSel === p.nick) { d.style.background = '#ffe9c9'; d.style.borderColor = '#c8813c'; }
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = (p.role === 'somi' ? '👑 ' : p.role === 'haku' ? '🐉 ' : '') + p.nick;
    const st = document.createElement('span');
    st.className = p.sleeping ? 'zz' : 'st';
    st.textContent = p.sleeping ? '💤 잠자는 중' : '접속 중';
    d.appendChild(nm); d.appendChild(st);
    d.addEventListener('click', () => { giftSel = p.nick; renderGift(); $('#giftMsg').textContent = p.nick + '님을 골랐어요'; });
    box.appendChild(d);
  });
}
$('#giftClose').addEventListener('click', () => $('#gift').classList.add('hidden'));
$('#giftList').addEventListener('dblclick', () => {
  if (giftSel) send({ t: 'star_gift', nick: giftSel, n: Number($('#giftN').value) || 1 });
});
(function giftSendBtn() {
  const paper = $('#gift .paper');
  if (!paper) return;
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = '⭐ 별 보내기';
  b.style.marginTop = '8px';
  b.addEventListener('click', () => {
    if (!giftSel) { $('#giftMsg').textContent = '선물할 친구를 먼저 골라 주세요'; return; }
    const n = Math.max(1, Math.min(99, Math.floor(Number($('#giftN').value) || 1)));
    send({ t: 'star_gift', nick: giftSel, n });
  });
  paper.insertBefore(b, $('#giftMsg'));
})();

/* ── 잠자는 친구 옮기기 ── */
function startMoveSleep() {
  if (!S.me) return;
  S.pickSleep = 1;
  S.sleepSel = null;
  toast('잠자는(Zzz) 친구를 터치하세요');
}
/* 잠자는 캐릭터 터치 판정 반경 (모바일 손가락 기준) */
const SLEEP_TAP_R = 80;
function sleepingAt(x, y) {
  /* 잠든 사람 캐릭터와 잠든 AI 캐릭터를 모두 고를 수 있게, 모바일에서 누르기 쉽게 반경을 넓혔다 */
  let best = null, bestD = SLEEP_TAP_R;
  for (const p of S.players.values()) {
    if (!p.sleeping) continue;
    const d = dist(x, y, p.rx, p.ry);
    if (d < bestD) { bestD = d; best = { kind: 'p', id: p.nick, label: p.nick }; }
  }
  for (const b of S.bots.values()) {
    if (!b.sleeping) continue;
    const d = dist(x, y, b.rx, b.ry);
    if (d < bestD) { bestD = d; best = { kind: 'b', id: b.id, label: b.name || b.char || 'AI 친구' }; }
  }
  return best;
}
function anySleeper() {
  for (const p of S.players.values()) if (p.sleeping) return true;
  for (const b of S.bots.values()) if (b.sleeping) return true;
  return false;
}

/* ── 하쿠 : 별 실조종 · 스킬 관리 ── */
$('#starClear').addEventListener('click', () => askConfirm('별을 전부 지울까요?', '월드에 있는 별사탕을 모두 지워요. 되돌릴 수 없어요.', () => send({ t: 'star_clear' })));
document.querySelectorAll('#atab-starctl [data-spawn]').forEach((b) => b.addEventListener('click', () => send({ t: 'star_spawn', n: Number(b.dataset.spawn) })));
$('#starSpawn').addEventListener('click', () => send({ t: 'star_spawn', n: Number($('#starN').value) || 1 }));
$('#skAdd').addEventListener('click', () => {
  const name = $('#skName').value.trim();
  const body = $('#skBody').value.trim();
  if (!name) { $('#skMsg').textContent = '[스킬 이름]을 적어 주세요.'; return; }
  send({ t: 'skill_add', name, body });
  $('#skName').value = ''; $('#skBody').value = '';
  $('#skMsg').textContent = '등록했어요. [스킬 준비중]으로 보여요.';
});
if ($('#skCommon')) $('#skCommon').addEventListener('change', (e) => send({ t: 'skill_common_set', on: e.target.checked ? 1 : 0 }));
/* v26(3) : 공통 1세트에 포함되는 다실 기본 스킬 목록 (서버 ROOM_COMMON_SKILLS 와 같다) */
const ROOM_COMMON_IDS = ['deco', 'invite', 'kick', 'myfriend', 'movefriend', 'stargift'];
function renderSkillAdmin() {
  const box = $('#skillAdminList');
  if (!box) return;
  box.innerHTML = '';
  const data = S.skillMatrix;
  /* v24(9) : 다실 스킬 전체 이용자 공통 적용 체크박스 */
  const cm = $('#skCommon');
  if (cm) cm.checked = !!(data && Number(data.common));
  if (!data || !data.users) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '불러오는 중…';
    box.appendChild(p);
    return;
  }
  /* v26(3) : 공통 적용이 켜져 있으면 이용자별 목록 대신 공통 1세트만 보여 준다 */
  if (Number(data.common)) {
    const d = document.createElement('div');
    d.className = 'li';
    d.style.flexWrap = 'wrap';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.style.flexBasis = '100%';
    nm.textContent = '🌟 전체 이용자 공통 1세트';
    d.appendChild(nm);
    const nm2 = document.createElement('span');
    nm2.className = 'tm';
    nm2.style.flexBasis = '100%';
    nm2.textContent = '아래 한 세트가 모든 이용자에게 똑같이 적용돼요.';
    d.appendChild(nm2);
    const set = data.commonSet || {};
    const ids = Array.isArray(data.commonIds) ? data.commonIds : ROOM_COMMON_IDS;
    ids.forEach((sid) => {
      const s = (data.skills || []).find((x) => x.id === sid) || { id: sid, name: sid, ready: 1 };
      const label = document.createElement('label');
      label.style.cssText = 'display:flex;align-items:center;gap:3px;font-size:9px;font-weight:800;color:#5b3a24;background:#f6e8cd;border:1px solid #d8bd93;border-radius:9px;padding:2px 5px';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = set[sid] === undefined ? true : !!Number(set[sid]);
      cb.style.accentColor = '#7a2418';
      cb.addEventListener('change', () => send({ t: 'skill_common_skill', skill: sid, on: cb.checked ? 1 : 0 }));
      const t = document.createElement('span');
      t.textContent = s.name + (s.ready === 0 ? ' (준비중)' : '');
      label.appendChild(cb); label.appendChild(t);
      d.appendChild(label);
    });
    box.appendChild(d);
    return;
  }
  data.users.forEach((u) => {
    const d = document.createElement('div');
    d.className = 'li';
    d.style.flexWrap = 'wrap';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.style.flexBasis = '100%';
    nm.textContent = (u.role === 'somi' ? '👑 ' : u.role === 'haku' ? '🐉 ' : '') + u.nick;
    d.appendChild(nm);
    data.skills.forEach((s) => {
      const label = document.createElement('label');
      label.style.cssText = 'display:flex;align-items:center;gap:3px;font-size:9px;font-weight:800;color:#5b3a24;background:#f6e8cd;border:1px solid #d8bd93;border-radius:9px;padding:2px 5px';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!u.on[s.id];
      cb.style.accentColor = '#7a2418';
      cb.addEventListener('change', () => send({ t: 'skill_toggle', nick: u.nick, skill: s.id, on: cb.checked ? 1 : 0 }));
      const t = document.createElement('span');
      t.textContent = s.name + (s.ready ? '' : ' (준비중)');
      label.appendChild(cb); label.appendChild(t);
      d.appendChild(label);
    });
    box.appendChild(d);
  });
}

/* ═══════════════════════════════════════════════════════════════
   v6 : 오프닝 튜토리얼 · 바깥(밤의 온천 거리) · 조이스틱 · 4방향 · 기념사진
   ═══════════════════════════════════════════════════════════════ */

/* ── 비밀 가구 (별 30 · 50 · 100) ── */
const SECRET_FURN = [
  { type: 'snack', need: 30, label: '가오나시 간식상' },
  { type: 'dragon', need: 50, label: '하쿠의 용 인형' },
  { type: 'footbath', need: 100, label: '온천 족욕통' }
];
try { S.secretSeen = JSON.parse(localStorage.getItem('somi.secret') || '[]') || []; } catch (e) { S.secretSeen = []; }
/* v23 : 크리스마스 트리 환영 인사는 한 번만 */
try { S.xmasSeen = localStorage.getItem('somi.xmas') === '1'; } catch (e) { S.xmasSeen = false; }
function checkSecrets() {
  SECRET_FURN.forEach((sf) => {
    if ((S.myStars || 0) >= sf.need && S.secretSeen.indexOf(sf.type) < 0) {
      S.secretSeen.push(sf.type);
      toast('🔓 비밀 가구 해금! ' + sf.label + ' (★' + sf.need + ')');
      try { localStorage.setItem('somi.secret', JSON.stringify(S.secretSeen)); } catch (e) {}
      buildDecoBar();
    }
  });
}

/* ── 장면(다실 ↔ 바깥) ── */
function setSceneUI() {
  const out = S.scene === 'out';
  const ob = $('#outBar');
  if (ob) ob.classList.toggle('hidden', !out);
  const oh = $('#outHint');
  if (oh) oh.classList.toggle('hidden', !out);
  if (out && S.edit) setEdit(false);
  /* v16 : 필드에서는 다실용 하단 도구(6개)를 모두 숨기고 필드 스킬 버튼만 보여 준다 */
  const tools = $('#tools');
  if (tools) tools.classList.toggle('hidden', out);
  const fb = $('#fieldBar');
  if (fb) fb.classList.toggle('hidden', !out);
  const zb = $('#zoneBadge');
  if (zb) zb.classList.toggle('hidden', !out);
  const bw = $('#bossWarn');
  if (bw && !out) bw.classList.add('hidden');
  /* v21 : 필드 배경음 버튼은 필드에서만 · 다실로 돌아오면 팝오버도 닫는다 */
  const fv = $('#fieldVol');
  if (fv) fv.classList.toggle('hidden', !out);
  if (!out) { const pv = $('#fieldVolPop'); if (pv) pv.classList.add('hidden'); }
  if (out) { try { paintFieldVol(); } catch (e) {} }
  if (!out) { S.bossNear = 0; }
  closeBotMenu();
  paintOutHud();
  paintFieldSkills();
  paintFieldSkillTimers(performance.now());
  paintZone();
}

/* ── v16 : 안전/위험 구역 배지 ── */
let zoneKind = '';
function paintZone() {
  const el = $('#zoneBadge');
  if (!el) return;
  if (S.scene !== 'out' || !S.me) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const safe = inSafeZone(S.me.x, S.me.y);
  const kind = safe ? 'safe' : 'danger';
  if (kind !== zoneKind) {
    zoneKind = kind;
    el.className = kind;
    el.textContent = safe ? '🛡 안전구역' : '⚠ 위험구역';
  }
}

/* ── v16 : 필드스킬 둥근 버튼 (남은 횟수 · 활성 조건) ── */
/* v19 : 버튼 DOM 을 매번 갈아끼우거나 글자를 다시 쓰면 터치가 한 번에 먹지 않는다.
   값이 바뀔 때만 쓰도록 기억해 둔다 (paintFieldSkills 는 자주 불린다). */
S._fsPaint = {};
function fsSetText(el, key, v) {
  if (!el) return;
  if (S._fsPaint[key] === v) return;
  S._fsPaint[key] = v;
  el.textContent = v;
}
function fsSetClass(el, key, cls, on) {
  if (!el) return;
  const k = key + ':' + cls;
  if (S._fsPaint[k] === on) return;
  S._fsPaint[k] = on;
  el.classList.toggle(cls, on);
}
function paintFieldSkills() {
  const fs = S.fieldSkills || { teleport: 0, return: 0, invis: 0, gale: 0 };
  const setN = (id, n) => {
    const key = String(id).toLowerCase();
    fsSetText($('#fs' + id), 'n' + key, String(n || 0));
    const btn = document.querySelector('.fskill[data-fs="' + key + '"]');
    if (btn) {
      fsSetClass(btn, key, 'off', !(n > 0));
      /* v18 : 하쿠가 꺼 둔 스킬은 버튼 자체를 숨긴다 */
      fsSetClass(btn, key, 'hidden', !fieldSkillShown(key));
    }
  };
  setN('Teleport', fs.teleport);
  setN('Return', fs.return);
  setN('Invis', fs.invis);
  setN('Gale', fs.gale);
  const gl = document.querySelector('.fskill[data-fs="gale"]');
  if (gl) fsSetClass(gl, 'gale', 'on', !!(S.galeUntil && performance.now() < S.galeUntil));
  const tp = document.querySelector('.fskill[data-fs="teleport"]');
  if (tp) {
    /* 순간이동 : 움직이는 중이거나, 조이스틱에서 손을 뗀 직후 0.45초까지 쓸 수 있다 */
    const lock = !(S.me && !S.me.sleeping && S.scene === 'out');
    const sinceMove = performance.now() - ((S.moveBuf && S.moveBuf.t) || 0);
    const moving = !!(S.me && S.me.walking) || sinceMove < 450;
    fsSetClass(tp, 'teleport', 'off', lock || !moving || !(fs.teleport > 0));
  }
  const iv = document.querySelector('.fskill[data-fs="invis"]');
  if (iv) {
    const active = !!(S.invisUntil && performance.now() < S.invisUntil);
    fsSetClass(iv, 'invis', 'on', active);
    /* 몬스터에게 들킨 상태에서는 쓸 수 없도록 */
    fsSetClass(iv, 'invis', 'off', !(fs.invis > 0) || !!S.yokaiSeen);
  }
  paintOutGuideShop();
}
/* v25(5) : 사용 중인 필드스킬 버튼 자체에 남은 시간(초)을 큰 숫자로 표시한다.
   투명(5초) · 축지법(설정 시간) · 귀환(다실로 솟는 연출 시간) — 질풍은 즉시 이동이라 지속시간이 없다. */
function paintFieldSkillTimers(pn) {
  const now = typeof pn === 'number' ? pn : performance.now();
  const out = S.scene === 'out' && S.me;
  const vals = {
    return: out && S.retRise ? Math.max(0, Math.ceil((S.retRise.dur - (now - S.retRise.t0)) / 1000)) : 0,
    invis: out && S.invisUntil && now < S.invisUntil ? Math.max(1, Math.ceil((S.invisUntil - now) / 1000)) : 0,
    gale: out && S.galeUntil && now < S.galeUntil ? Math.max(1, Math.ceil((S.galeUntil - now) / 1000)) : 0
  };
  ['return', 'invis', 'gale'].forEach((id) => {
    const btn = document.querySelector('.fskill[data-fs="' + id + '"]');
    if (!btn) return;
    const sec = vals[id] || 0;
    fsSetClass(btn, id, 'timing', sec > 0);
    const b = btn.querySelector('.fsTimer b');
    if (b) fsSetText(b, 'timer' + id, sec > 0 ? String(sec) : '');
  });
}
function paintOutHud() {
  const a = $('#outStars');
  if (a) a.textContent = String(S.myStars || 0);
  const b = $('#outHits');
  if (b) b.textContent = String(S.outHits || 0);
}
function kstBanText(ts) {
  const d = new Date(ts);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' 00:00';
}
function openOutGate() {
  if (!S.me || S.role === 'ai' || S.scene === 'out') return;
  if (S.role === 'haku') {
    $('#outGuideSay').textContent = '밤 거리를 구경하러 갈까? 하쿠는 별 조건 없이 나가고, 요괴에게도 깎이지 않아.';
    $('#outGuideTip').textContent = '하쿠는 외출 제한도 없어요';
    paintOutGuideShop();
    $('#outGuide').classList.remove('hidden');
    return;
  }
  /* v24(13) : 하쿠가 정한 필드 입장 규칙 — 입장 최소 별(기본 5) · 입장 횟수 제한 없음(기본) · 별 0개 강제 귀환 */
  const fr = S.field || {};
  paintOutGuideShop();
  const gate = fr.entryMinStars === undefined ? 5 : Number(fr.entryMinStars) || 0;
  if ((S.myStars || 0) < gate) {
    hakuSay('별이 최소 ' + gate + '개 있어야 바깥으로 나갈 수 있어! (현재 ' + (S.myStars || 0) + '개)', 5200);
    toast('별이 최소 ' + gate + '개 있어야 바깥으로 나갈 수 있어! (현재 ' + (S.myStars || 0) + '개)');
    return;
  }
  const unlimited = fr.entryUnlimited === undefined ? true : !!Number(fr.entryUnlimited);
  const dayMax = Math.max(1, Number(fr.entryDailyMax) || 5);
  if (!unlimited && (S.outTrips || 0) >= dayMax) {
    const msg = '오늘 필드 입장 횟수를 다 썼어요 (하루 ' + dayMax + '번) — 내일 다시 나갈 수 있어요';
    hakuSay(msg, 5200);
    toast(msg);
    return;
  }
  $('#outGuideSay').textContent = '밖에 나가면 별을 얻을 수 있지만 요괴를 조심해. 닿으면 별이 ' + (fr.monStar || 1) + '개씩 깎여. ' + (fr.zeroRescue === undefined || Number(fr.zeroRescue) ? '별이 다 떨어지면 내가 구해 줄게.' : '별이 0개가 돼도 알아서 다실로 돌아와!');
  $('#outGuideTip').textContent = '지금 별 ' + S.myStars + '개 · 별 ' + gate + '개 이상 있으면 ' + (unlimited ? '횟수 제한 없이 언제든' : ('하루 ' + dayMax + '번까지')) + ' 나갈 수 있어요' + (!unlimited ? (' (오늘 ' + (S.outTrips || 0) + '/' + dayMax + '회)') : '') + ' · 바깥에서는 하루 ' + (fr.starCap || 20) + '개까지 모을 수 있어요';
  paintOutGuideShop();
  $('#outGuide').classList.remove('hidden');
}
/* 하단 [외출] 버튼은 없앴다 : 다실의 출입문으로만 나가고 들어온다 */
function openInGate() {
  if (!S.me || S.role === 'ai' || S.scene !== 'out') return;
  const tip = $('#inGuideTip');
  if (tip) tip.textContent = '지금 별 ' + (S.myStars || 0) + '개 · 다실로 돌아가면 외출 별은 그대로예요';
  $('#inGuide').classList.remove('hidden');
}
$('#inGo').addEventListener('click', () => { $('#inGuide').classList.add('hidden'); send({ t: 'out_leave' }); });
$('#inStay').addEventListener('click', () => $('#inGuide').classList.add('hidden'));
$('#outStay').addEventListener('click', () => $('#outGuide').classList.add('hidden'));
$('#outGo').addEventListener('click', () => {
  $('#outGuide').classList.add('hidden');
  S.outHits = 0;
  send({ t: 'out_enter' });
});
/* v34 : 필드 몬스터 화면 상태를 깨끗이 비운다 — 재입장 때 옛 자리·옛 연출이 남지 않게 */
function clearFieldMonsters() {
  S.yokai = []; S.elite = []; S.boss = null;
  /* v44 : 초롱 귀신 · 불씨 탄환도 깨끗이 비운다 */
  S.lanterns = []; S.lanternShots = [];
  S.bossSwing = []; S.strikeFx = []; S.bossNear = 0; S.yokaiSeen = false;
}
function enterOutScene() {
  if (!S.me) return;
  clearWorldBubbles();
  S.outKnock = null; S.outLock = 0;
  const tm = $('#trainMsg');
  if (tm) tm.classList.add('hidden');
  S.outArriveAt = performance.now();
  S.doorNearOut = false;
  S.posIn = { x: S.me.x, y: S.me.y };
  S.scene = 'out';
  S.outHits = 0;
  S.target = null;
  S.me.x = S.me.rx = OUT_SPAWN.x;
  S.me.y = S.me.ry = OUT_SPAWN.y;
  S.invisUntil = 0;
  clearFieldMonsters();
  zoneKind = '';
  S.cam.x = clamp(S.me.rx - VW / ZOOM / 2, 0, OUTWORLD.W - VW / ZOOM);
  S.cam.y = clamp(S.me.ry - VH / ZOOM * 0.6, 0, OUTWORLD.H - VH / ZOOM);
  applyViewZoom();
  setSceneUI();
  buildSkills();
  BGM.applyZone();
  toast('🌉 밤의 온천 거리에 나왔어요 — 별을 모아 보자!');
}
function leaveOutScene(silent) {
  clearWorldBubbles();
  S.outKnock = null; S.outLock = 0;
  S.retRise = null;
  S.scene = 'in';
  clearFieldMonsters();
  S.invisUntil = 0;
  S.galeUntil = 0; S.comboPop = null; S.outArrow = null;
  const bw = $('#bossWarn'); if (bw) bw.classList.add('hidden');
  S.outHits = 0;
  const p = S.posIn || { x: 520, y: 760 };
  if (S.me) {
    const spot = walkable(p.x, p.y) ? p : findSpot(p.x, p.y);
    S.me.x = S.me.rx = spot.x;
    S.me.y = S.me.ry = spot.y;
    S.target = null;
    send({ t: 'move', x: Math.round(spot.x), y: Math.round(spot.y), d: S.me.dir || 'down', w: 0 });
  }
  applyViewZoom();
  setSceneUI();
  BGM.applyZone();
  if (!silent) toast('🏮 다실로 돌아왔어요');
}
function outRescued() {
  leaveOutScene(true);
  const line = '위험했어! 별이 다 떨어져서 내가 구해 줬어. 별을 다시 모으면 언제든 또 나가 보자.';
  $('#outGuideSay').textContent = line;
  const needBack = S.field && S.field.entryMinStars !== undefined ? Number(S.field.entryMinStars) || 0 : 5;
  $('#outGuideTip').textContent = '다시 나가려면 별 ' + needBack + '개 이상 있으면 돼요';
  $('#outGuide').classList.remove('hidden');
  $('#outGo').classList.add('hidden');
  setTimeout(() => { $('#outGo').classList.remove('hidden'); }, 900);
  SFX.pop();
}
function drawOutFx(now) {
  /* 피격 직후 1.5초 : 화면 가장자리 붉은 섬광 (가운데는 비워 캐릭터가 잘 보이게) */
  const flash = now - (S.outFlash || -1e9);
  if (flash >= 0 && flash < 620) {
    const k = 1 - flash / 620;
    /* 첫 100ms 는 화면 전체가 확 붉게 번쩍 */
    if (flash < 110) {
      g2.fillStyle = 'rgba(200,26,14,' + (0.34 * (1 - flash / 110)).toFixed(3) + ')';
      g2.fillRect(0, 0, VW, VH);
    }
    const vg = g2.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.18, VW / 2, VH / 2, Math.max(VW, VH) * 0.70);
    vg.addColorStop(0, 'rgba(220,40,26,0)');
    vg.addColorStop(0.50, 'rgba(214,36,24,' + (0.30 * k).toFixed(3) + ')');
    vg.addColorStop(1, 'rgba(178,16,8,' + (0.86 * k).toFixed(3) + ')');
    g2.fillStyle = vg;
    g2.fillRect(0, 0, VW, VH);
  }
  /* 무적 시간 동안 옅게 붉은 기운 */
  if (now < S.outInv) {
    const a = Math.min(0.10, 0.10 * ((S.outInv - now) / 1500));   /* 무적이 길어져도 화면이 새빨개지지 않게 */
    g2.fillStyle = 'rgba(190,40,28,' + a.toFixed(3) + ')';
    g2.fillRect(0, 0, VW, VH);
  }
  /* 쨍! 파편 */
  if (S.outFx && S.outFx.length) {
    const keep = [];
    for (const p of S.outFx) {
      const t = (now - p.t0) / p.life;
      if (t >= 1) continue;
      keep.push(p);
      const ax = p.x + p.vx * (now - p.t0) / 1000;
      const ay = p.y + p.vy * (now - p.t0) / 1000 + 260 * Math.pow((now - p.t0) / 1000, 2);
      const px = sx(ax), py = sy(ay);
      const r = (1 - t) * (2.6 + Math.max(1, ZOOM));
      g2.fillStyle = 'rgba(' + p.c + ',' + (0.95 * (1 - t)).toFixed(3) + ')';
      g2.beginPath(); g2.arc(px, py, r, 0, 7); g2.fill();
    }
    S.outFx = keep;
  }
  /* -1 ⭐ : 머리 위로 슝 솟아오르며 사라진다 */
  if (S.outPop) {
    const t = (now - S.outPop.t0) / 1250;
    if (t >= 1) S.outPop = null;
    else {
      const px = sx(S.outPop.x), py = sy(S.outPop.y) - 52 * t;
      g2.save();
      g2.globalAlpha = t < 0.12 ? t / 0.12 : (1 - Math.pow(t, 1.7));
      g2.textAlign = 'center';
      g2.textBaseline = 'middle';
      /* 아주 큼직하게 : 톡 튀어오르며 조금 커졌다가 제자리 크기로 */
      const grow = 1 + 0.22 * Math.max(0, 1 - t * 4.5);
      g2.font = '900 ' + Math.round((30 + 4 * Math.sin(Math.min(1, t * 2.6) * Math.PI)) * grow * Math.max(1, ZOOM)) + 'px "Apple SD Gothic Neo",sans-serif';
      g2.lineWidth = 7;
      g2.lineJoin = 'round';
      g2.strokeStyle = 'rgba(128,12,6,.96)';
      g2.strokeText(S.outPop.txt, px, py);
      g2.lineWidth = 3;
      g2.strokeStyle = 'rgba(255,226,150,.95)';
      g2.strokeText(S.outPop.txt, px, py);
      g2.fillStyle = '#fff8e2';
      g2.shadowColor = 'rgba(255,110,50,.98)';
      g2.shadowBlur = 18;
      g2.fillText(S.outPop.txt, px, py);
      g2.shadowBlur = 0;
      g2.fillText(S.outPop.txt, px, py);
      g2.restore();
    }
  }
  /* v27(15) : 정예가 보너스 별을 튀어내면 그 자리에 '+N ⭐' 가 살짝 떠오른다 */
  if (S.bonusPop) {
    const t = (now - S.bonusPop.t0) / 1100;
    if (t >= 1) S.bonusPop = null;
    else {
      const px = sx(S.bonusPop.x), py = sy(S.bonusPop.y) - 34 * t;
      g2.save();
      g2.globalAlpha = t < 0.12 ? t / 0.12 : (1 - Math.pow(t, 1.8));
      g2.textAlign = 'center';
      g2.textBaseline = 'middle';
      g2.font = '900 ' + Math.round(17 * Math.max(1, ZOOM)) + 'px "Apple SD Gothic Neo",sans-serif';
      g2.lineWidth = 5;
      g2.lineJoin = 'round';
      g2.strokeStyle = 'rgba(122,60,6,.9)';
      g2.strokeText('+' + S.bonusPop.val + ' ⭐', px, py);
      g2.fillStyle = '#fff3c8';
      g2.fillText('+' + S.bonusPop.val + ' ⭐', px, py);
      g2.restore();
    }
  }
}

/* v27(15) : 보너스 별이 정예 몸에서 튀어나오는 효과 — 몬스터 자리에서 별 자리로 금빛 파편이 날아간다 */
function bonusBurst(ex, ey, x, y, val, id) {
  const now = performance.now();
  S.outFx = S.outFx || [];
  const ax = typeof ex === 'number' ? ex : x, ay = typeof ey === 'number' ? ey : y;
  for (let i = 0; i < 22; i++) {
    S.outFx.push({
      x: ax + (Math.random() * 26 - 13), y: ay - 30 + (Math.random() * 26 - 13),
      vx: (x - ax) * 2.4 + (Math.random() * 90 - 45), vy: (y - ay) * 2.4 - 60 - Math.random() * 80,
      t0: now + i * 14, life: 480 + Math.random() * 260,
      c: i % 3 === 0 ? '255,246,200' : i % 3 === 1 ? '255,214,110' : '255,168,60'
    });
  }
  S.bonusPop = { id, x, y: y - 24, val: Math.max(1, Number(val) || 3), t0: now };
}
/* ── 바깥 별 ── */
function drawOutStar(st, now) {
  const k = Math.max(0.9, ZOOM) * 1.5;
  /* 보너스 별은 id 가 'b12' 같은 문자열 — 사인파에 쓰려면 숫자 씨앗으로 바꾼다 */
  const seed = typeof st.id === 'number' ? st.id : (parseInt(String(st.id).replace(/\D/g, ''), 10) || 1);
  const bonus = !!st.bonus;
  const bob = bonus ? 4 : 3;
  const px = sx(st.x), py = sy(st.y) + Math.sin(now / (bonus ? 480 : 620) + seed * 1.7) * bob * k;
  if (px < -40 || px > VW + 40 || py < -40 || py > VH + 40) return;
  /* 보너스 별은 사라지기 직전 3초 동안 깜박인다 */
  /* v28(21) : 깜박임 대신 별 아래에 남은 시간 게이지를 그린다 */
  let bonusLeft = 0, bonusLife = 0;
  if (bonus && st.until) {
    bonusLeft = Number(st.until) - Date.now();
    if (bonusLeft <= 0) return;
    bonusLife = Number(st.life) || (Number(S.field && S.field.eliteStarLife) || 15) * 1000;
    if (!(bonusLife > 0)) bonusLife = 15000;
  }
  const gold = !!st.gold || bonus;
  if (bonus) {
    /* 보통 별보다 더 크고 더 반짝인다 — 회전하는 십자 광선 */
    const tw2 = 0.6 + 0.4 * Math.sin(now / 170 + seed);
    g2.save();
    g2.translate(px, py);
    g2.rotate(now / 900 + seed);
    g2.strokeStyle = 'rgba(255,226,140,' + (0.55 * tw2).toFixed(3) + ')';
    g2.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      g2.beginPath();
      g2.moveTo(Math.cos(a) * 13 * k, Math.sin(a) * 13 * k);
      g2.lineTo(Math.cos(a) * 31 * k, Math.sin(a) * 31 * k);
      g2.stroke();
    }
    g2.restore();
  }
  const tw = 0.55 + 0.45 * Math.sin(now / 240 + seed);
  const glow = bonus ? 34 : (gold ? 26 : 20);
  const halo = g2.createRadialGradient(px, py, 1, px, py, glow * k);
  halo.addColorStop(0, gold ? 'rgba(255,214,110,' + (0.42 * tw).toFixed(3) + ')' : 'rgba(220,240,255,' + (0.34 * tw).toFixed(3) + ')');
  halo.addColorStop(0.5, gold ? 'rgba(255,190,70,.12)' : 'rgba(190,220,255,.10)');
  halo.addColorStop(1, 'rgba(255,200,90,0)');
  g2.fillStyle = halo;
  g2.beginPath(); g2.arc(px, py, glow * k, 0, 7); g2.fill();
  g2.save();
  g2.translate(px, py);
  g2.fillStyle = 'rgba(10,12,20,.24)';
  g2.beginPath(); g2.ellipse(0, 6 * k, 6.5 * k, 2.2 * k, 0, 0, 7); g2.fill();
  const R = (bonus ? 13 : (gold ? 8.6 : 7)) * k;
  g2.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 8;
    const rr = i % 2 ? R * 0.42 : R;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) g2.moveTo(x, y); else g2.lineTo(x, y);
  }
  g2.closePath();
  const gd = g2.createLinearGradient(-R, -R, R, R);
  if (gold) { gd.addColorStop(0, '#fff6cf'); gd.addColorStop(0.5, '#ffd35a'); gd.addColorStop(1, '#e0961c'); }
  else { gd.addColorStop(0, '#f4fbff'); gd.addColorStop(0.5, '#cfe8ff'); gd.addColorStop(1, '#8fc0ea'); }
  g2.fillStyle = gd;
  g2.fill();
  g2.strokeStyle = gold ? 'rgba(140,80,10,.5)' : 'rgba(70,110,150,.45)';
  g2.lineWidth = 0.8;
  g2.stroke();
  g2.fillStyle = 'rgba(255,255,255,.9)';
  g2.beginPath(); g2.arc(-2 * k, -2.4 * k, 1.5 * k, 0, 7); g2.fill();
  g2.restore();
  if (gold) {
    const num = Math.max(1, Number(st.val) || 3);
    g2.fillStyle = bonus ? 'rgba(255,248,214,.98)' : 'rgba(255,236,170,.9)';
    g2.font = '900 ' + ((bonus ? 11 : 9) * k).toFixed(1) + 'px "Apple SD Gothic Neo",sans-serif';
    g2.textAlign = 'center';
    g2.fillText('+' + num, px, py - (bonus ? 20 : 12) * k);
  }
  /* v28(21) : 보너스 별 소멸 게이지 — 별 아래에 배경 트랙 + 남은 시간만큼 차는 금빛 막대 */
  if (bonus && bonusLife > 0) {
    const p = clamp(bonusLeft / bonusLife, 0, 1);
    const bw = 30 * k, bh = 4.4 * k;
    const bx = px - bw / 2, byy = py + 15.5 * k;
    g2.save();
    g2.fillStyle = 'rgba(22,13,4,.66)';
    roundRect(bx, byy, bw, bh, bh / 2);
    g2.fill();
    if (p > 0.015) {
      const fw = Math.max(bh, bw * p);
      const gp = g2.createLinearGradient(bx, 0, bx + bw, 0);
      gp.addColorStop(0, p <= 0.3 ? '#ff9a4a' : '#fff0bc');
      gp.addColorStop(1, p <= 0.3 ? '#ff5424' : '#ffc63e');
      g2.fillStyle = gp;
      roundRect(bx + 0.7, byy + 0.7, Math.max(0, fw - 1.4), bh - 1.4, Math.min((bh - 1.4) / 2, Math.max(0, fw - 1.4) / 2));
      g2.fill();
    }
    g2.strokeStyle = 'rgba(255,214,120,.55)';
    g2.lineWidth = 1;
    roundRect(bx, byy, bw, bh, bh / 2);
    g2.stroke();
    g2.restore();
  }
}

/* ── 요괴 (순찰 + 추격) : 메모리에서만 움직인다 ──
   · 모두 바닥을 걸어 다니는 지상 몬스터 (공중으로 뜨지 않는다)
   · 벽·물·난간을 만나면 멈추지 않고 비켜서 돌아간다
   · 입구 앞 안전 구역(결계)에는 절대 들어오지 않는다 */
/* ── 바깥 필드 4대 권역 (서쪽 강변 · 중앙 다리 · 동쪽 상점가 · 남쪽 거리) ──
   요괴는 각자 자기 권역만 순찰하고, 이용자를 발견했을 때만 권역을 넘어 쫓아온다.
   경계는 OMAP.solids·OUTWORLD 를 보고 걷는 땅이 넉넉한 곳으로 맞췄다. */
const YOKAI_ZONES = [
  { x0: 80,   x1: 860,  y0: 760,  y1: 1120 },   /* 0 서쪽 강변 */
  { x0: 880,  x1: 1440, y0: 470,  y1: 1010 },   /* 1 중앙 다리·다리 앞 (안전 구역 제외) */
  { x0: 1460, x1: 2240, y0: 740,  y1: 1100 },   /* 2 동쪽 상점가 */
  { x0: 300,  x1: 2000, y0: 1020, y1: 1180 }    /* 3 남쪽 하단 거리 */
];
/* 권역마다 실제로 걸을 수 있는 좌표 목록 (처음 한 번만 계산) */
function yokaiZoneSpots(zi) {
  const z = YOKAI_ZONES[((zi % YOKAI_ZONES.length) + YOKAI_ZONES.length) % YOKAI_ZONES.length];
  if (z.spots) return z.spots;
  const arr = [];
  for (let x = z.x0; x <= z.x1; x += 32) {
    for (let y = z.y0; y <= z.y1; y += 32) {
      if (walkableR(x, y, 15) && !inSafeZone(x, y)) arr.push([x, y]);
    }
  }
  z.spots = arr;
  return arr;
}

function spawnYokai() {
  S.yokai = [];
  const used = new Set();
  /* 4개 권역에서 각각 무작위 걷기 가능 지점 1개씩 — 골고루 분산 배치
     (모두 퇴장했다 다시 들어오면 매번 새로 뽑는다) */
  for (let i = 0; i < 4; i++) {
    const spots = yokaiZoneSpots(i);
    let p = null;
    for (let k = 0; k < 40 && spots.length; k++) {
      const c = spots[Math.floor(Math.random() * spots.length)];
      const key = c[0] + ':' + c[1];
      if (used.has(key)) continue;
      used.add(key); p = c; break;
    }
    if (!p && spots.length) p = spots[Math.floor(Math.random() * spots.length)];
    if (!p) p = [OUT_SPAWN.x, OUT_SPAWN.y + 90];
    S.yokai.push({ x: p[0], y: p[1], rx: p[0], ry: p[1], tx: p[0], ty: p[1], zoneIdx: i,
      dir: 'down', walking: false, chase: false, next: 0, alert: 0, seed: i + 1,
      step: Math.random() * 6, stuck: 0, side: i % 2 ? 1 : -1 });
  }
}
const YOKAI_DETECT = 520;    /* 요괴가 [!] 를 띄우고 추격을 시작하는 거리 */
const YOKAI_LOSE = 700;      /* 추격을 포기하는 거리 (520 + 180) */
const YOKAI_GAP = 90;        /* 요괴끼리 서로 유지하는 간격 */
function yokaiSpot(){ return OUT_SPAWN; }
function yokaiPickTarget(y, now) {
  const spots = yokaiZoneSpots(y.zoneIdx);
  /* 1) 자기 권역 안에서 충분히 떨어진 곳 — 최대 80번 시도 */
  for (let i = 0; i < 80 && spots.length; i++) {
    const c = spots[Math.floor(Math.random() * spots.length)];
    if (Math.hypot(c[0] - y.x, c[1] - y.y) < 55) continue;
    y.tx = c[0]; y.ty = c[1];
    y.next = now + 2800 + Math.random() * 3400;
    return;
  }
  /* 2) 가까운 곳이라도 자기 권역 안이면 좋다 */
  if (spots.length) {
    const c = spots[Math.floor(Math.random() * spots.length)];
    y.tx = c[0]; y.ty = c[1];
    y.next = now + 2400 + Math.random() * 2000;
    return;
  }
  /* 3) 그래도 없으면 모든 권역에서 걸을 수 있는 좌표로 */
  for (let z = 0; z < YOKAI_ZONES.length; z++) {
    const s2 = yokaiZoneSpots(z);
    if (!s2.length) continue;
    const c = s2[Math.floor(Math.random() * s2.length)];
    y.tx = c[0]; y.ty = c[1];
    y.next = now + 2000;
    return;
  }
  y.tx = y.x; y.ty = y.y;
  y.next = now + 900;
}
/* ── v16 : 몬스터는 서버가 계산한다 — 화면은 받은 위치로 부드럽게 이어 그리고,
   닿았는지만 이 화면에서 확인해 서버에 알린다 (모든 화면이 같은 자리를 본다). ── */
function updateYokai(dt, now) {
  if (!S.me) return;
  const all = (S.yokai || []).concat(S.elite || [], S.lanterns || []);
  const tnow = performance.now();
  for (const y of all) {
    const isLantern = y.kind === 'lantern';
    /* v20 : 0.8초 동기화 사이를 '다듬은 속도'로 이어 그려 60fps 로 매끄럽게 흐르게 한다.
       - 외삽은 직전 동기화 간격(dt0)에 약간의 여유를 더한 만큼까지 이어, 다음 위치가
         오기 전에 멈췄다 다시 출발하는 끊김을 없앤다 (최대 1.25초).
       - 추적 시정수 0.18s + 한 프레임 이동 한계로 0.8초마다 움찔대던 끊김을 없앤다 */
    const extrapMax = Math.min(1.25, Math.max(0.45, ((y.dt0 || 800) / 1000) + 0.25));
    const age = Math.min(extrapMax, Math.max(0, (tnow - (y.st0 || tnow)) / 1000));
    const vx = y.vx || 0, vy = y.vy || 0;
    const ex = y.x + vx * age, ey = y.y + vy * age;
    /* 2차 수정: 목표점(ex)을 직접 쫓지 않는다. 새 스냅샷마다 목표점이 리셋되며
       방향 전환 순간 화면 속도가 튀던 문제 대신, 화면 좌표 기준 표시 속도(dvx/dvy)를
       스냅샷 사이로 이어 붙이고 원하는 속도로 서서히 돌린다.
       원하는 속도 = 서버 속도 + 오차 보정(상한 있음). 그래서 위치는 서버를 따라가되
       방향 전환이 곡선으로 부드럽게 이어진다. */
    const errX = ex - y.rx, errY = ey - y.ry, err = Math.hypot(errX, errY);
    if (err > 300) {
      /* 재배치처럼 아주 멀리 옮긴 경우만 즉시 맞춘다 */
      y.rx = ex; y.ry = ey; y.dvx = vx; y.dvy = vy;
    } else {
      let wantX = vx + errX / 0.55, wantY = vy + errY / 0.55;
      const wantSp = Math.hypot(wantX, wantY), wantCap = 200;
      if (wantSp > wantCap) { wantX = wantX / wantSp * wantCap; wantY = wantY / wantSp * wantCap; }
      const kv = 1 - Math.exp(-dt / 0.32);
      y.dvx = (y.dvx || 0) + (wantX - (y.dvx || 0)) * kv;
      y.dvy = (y.dvy || 0) + (wantY - (y.dvy || 0)) * kv;
      y.rx += y.dvx * dt;
      y.ry += y.dvy * dt;
      /* 멈춘 요괴는 오차가 작아지면 정확히 세운다 (미세 떨림 방지) */
      if (!y.w && Math.hypot(vx, vy) < 1 && err < 1.5) { y.rx = ex; y.ry = ey; y.dvx = 0; y.dvy = 0; }
    }
    y.walking = !!y.w;
    if (y.walking) y.step += dt * 5.5;
    /* v20 : 경고 원이 꽉 찬 뒤 0으로 돌아갔는데 strike 이벤트가 안 잡히면 화면에서라도 천둥을 울린다 */
    /* v24(1) : 이 몬스터의 elite_strike 이벤트가 이미 잡혔으면(strikeEvT) 대체 낙뢰를 그리지 않는다 — 번개가 두 개 떨어지던 원인.
       정말 이벤트가 유실된 경우에만 대상 캐릭터 자리 한 곳에 그린다. */
    const chNow = (y.kind === 'elite' || y.kind === 'boss') ? (y.ch || 0) : 0;
    if (y._chPrev >= 0.85 && chNow < 0.10) {
      const t0 = performance.now();
      const evSeen = t0 - (y.strikeEvT || 0) < 1500;
      if (!evSeen) {
        let tx = null, ty = null;
        if (S.me && y.strikeEvNick === S.me.nick) { tx = S.me.rx; ty = S.me.ry; }
        else if (y.tg) { const p = S.players && S.players.get(y.tg); if (p) { tx = p.rx; ty = p.ry; } }
        if (tx != null) {
          S.strikeFx = S.strikeFx || [];
          const already = S.strikeFx.some((f) => t0 - f.t0 < 700 && Math.hypot(f.x - tx, f.y - ty) < 60);
          if (!already) {
            S.strikeFx.push({ x: tx, y: ty, t0, seed: Math.random() * 6.28, id: y.id || '' });
            while (S.strikeFx.length > 6) S.strikeFx.shift();
          }
          if (S.scene === 'out') SFX.thunder();
          if (S.me && y.tg === S.me.nick) { S.shakeT0 = t0; S.shakeDur = 420; S.shakeAmp = 12; }
        }
      }
    }
    y._chPrev = chNow;
    /* 나를 발견했을 때 [!] + 소리 (서버가 알린 감지 시각 · 이 화면 시계로 옮겨 둔 값) */
    if (y.chase && y.alert && now < y.alert) {
      if (!y.alerted) { y.alerted = true; SFX.warn(); }
    } else if (y.alerted && (!y.alert || now > y.alert + 400)) y.alerted = false;
    /* 닿으면 별이 깎인다 (하쿠는 예외 · 안전 구역 안에서는 안전 · 투명 중에는 안 닿는다) */
    const safe = inSafeZone(S.me.x, S.me.y);
    const invisible = S.invisUntil && performance.now() < S.invisUntil;
    /* v21 : 화면에 그려진 자리(rx/ry)로 판정한다 — 몸이 닿았을 때는 그대로 별이 깎인다 */
    const dxm = S.me.x - y.rx, dym = S.me.y - y.ry;
    const dm = Math.hypot(dxm, dym);
    /* 4) 몬스터(그림자) 피격 판정 — v24(4) : 몸 겹침 방지 간격(56~64px)보다 여유 있게 72px.
       밀착하지 못해 닿지 못하고 데미지를 주지 못하던 문제를 해결한다.
       v44 : 초롱 귀신은 접촉 피해 없이 불씨 탄환으로만 공격한다. */
    if (!isLantern && S.role !== 'haku' && !invisible && now > S.outInv && !safe && dm < 72) outHit(y);
    /* v22 : 몸이 겹치지 않게 밀어낸다 (밀어내기는 판정 다음이라 맞을 때는 맞는다 · 피격 72px → 밀어내기 64px) */
    if (!isLantern && dm < 64 && dm > 0.01) {
      const ux = dxm / dm, uy = dym / dm;
      y.rx = S.me.x - ux * 64;
      y.ry = S.me.y - uy * 64;
    }
  }
  /* v20 : 필드 달구도 서버 좌표로 부드럽게 이어 그린다 (순간이동 없이 일정 속도로 따라붙는다) */
  const fdog = S.fieldDog;
  if (fdog) {
    const dd = Math.hypot(fdog.ax - fdog.rx, fdog.ay - fdog.ry);
    if (dd > 0.4) {
      const mv = Math.min(dd, 400 * dt);
      fdog.rx += (fdog.ax - fdog.rx) / dd * mv;
      fdog.ry += (fdog.ay - fdog.ry) / dd * mv;
      fdog.walking = true;
    }
  }
  /* v26(4) : 벼락 도깨비에게 실제로 '내가' 탐지됐을 때만 경고창을 띄운다 */
  let watcher = null;
  for (const e of (S.elite || [])) {
    if (S.me && e.tg && e.tg === S.me.nick) { watcher = e; break; }
  }
  const near = !!watcher;
  if (!!near !== !!S.bossNear) {
    S.bossNear = near ? 1 : 0;
    const el = $('#bossWarn');
    if (el) el.classList.toggle('hidden', !near);
  }
  /* 경고창 안 가로형 탐지 게이지 — 낙뢰가 차오르는 만큼 채운다 */
  if (watcher) {
    const bar = document.querySelector('#bossWarn .bwGauge b');
    if (bar) bar.style.width = Math.round(yokaiCharge(watcher, performance.now()) * 100) + '%';
  }
}

/* v18 : '#rrggbb' + 알파 → rgba() 문자열 */
function hexA(hex, a) {
  const h = /^#[0-9a-fA-F]{6}$/.test(String(hex || '')) ? String(hex) : '#c6ccda';
  const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
/* v45 : 탐지범위 표시 조건 한 곳 — 전체(detectRingOn) + 종류별(detectRingKinds) + 개별(monShow/bossShow).
   그리기(drawYokai · drawDokkaebi · drawLanternGhost)와 설정 저장이 같은 규칙을 쓴다. */
function detectRingVisible(kind) {
  const FR = S.field || {};
  const R = S.yokaiRules || {};
  const ringOn = FR.detectRingOn === undefined ? true : !!Number(FR.detectRingOn);
  if (!ringOn) return false;
  const km = (FR.detectRingKinds && typeof FR.detectRingKinds === 'object') ? FR.detectRingKinds : null;
  const kindOn = !km || km[kind] === undefined ? true : !!Number(km[kind]);
  if (!kindOn) return false;
  if (kind === 'shadow') {
    const v = FR.monShow !== undefined ? FR.monShow : R.monShow;
    return v === undefined ? true : !!Number(v);
  }
  if (kind === 'elite') {
    const v = FR.bossShow !== undefined ? FR.bossShow : R.bossShow;
    return v === undefined ? true : !!Number(v);
  }
  return true;
}
/* v19 : 정예 경고 원의 차오름 — 서버가 알려 준 속도(2초에 꽉)로 이어서 계산 */
function yokaiCharge(y, now) {
  const base = clamp(y.ch || 0, 0, 1);
  if (base <= 0.001) return 0;
  if (base >= 0.999) return 1;
  const age = Math.max(0, performance.now() - (y.chAt || performance.now())) / 1000;
  const rate = Number(y.chv) >= 0 ? Number(y.chv) : 0.5;
  return clamp(base + rate * age, 0, 1);
}
function drawYokai(y, now) {
  /* v44 : 🏮 붉은 초롱 귀신은 전용 외형(떠다니는 붉은 종이초롱 + 외눈 + 부적)으로 그린다 */
  if (y.kind === 'lantern') { drawLanternGhost(y, now); return; }
  /* v44 : ⚡ 벼락 도깨비(정예·보스)는 진짜 도깨비 형상으로 그린다 (그림자 망토 폐기) */
  if (y.kind === 'elite' || y.kind === 'boss') { drawDokkaebi(y, now); return; }
  const px = sx(y.rx), py = sy(y.ry);
  /* v17 : 일반 = 그림자 요괴(회색) · 정예 = ⚡ 벼락 도깨비(파란 이름표) */
  const elite = y.kind === 'elite' || y.kind === 'boss';
  if (px < -260 || px > VW + 260 || py < -360 || py > VH + 260) return;
  const K = Math.max(0.85, ZOOM);
  const R = S.yokaiRules || {};
  const FR = S.field || {};
  /* v18 : 하쿠가 정한 크기 배율(%) */
  /* v47 : 크기 배율 상한 해제 */
  const scale = Math.max(0.01, (elite ? (Number(FR.bossScale) || 100) : (Number(FR.monScale) || 100)) / 100);
  const H = (elite ? 208 : 118) * K * scale;        /* 정예는 덩치가 크다 */
  /* 탐지 범위(점선 원) — v19 : 서버 판정과 1:1 로 맞춘다.
     서버는 요괴 발바닥 (x, y) 기준 '정원'으로 판정하므로, 화면도 발밑에 정원으로 그린다.
     (예전엔 위로 띄우고 0.62 로 납작하게 그려 보이는 원 밖에서도 잡혔다) */
  /* v24(7) : 몬스터 탐지 테두리(원/타원) 표시 ON/OFF — 하쿠가 [🌉 필드] 에서 켜고 끈다 */
  /* v25(1) : MONSTER_KINDS 종류별 ON/OFF(그림자 요괴 / 벼락 도깨비)도 함께 본다 */
  /* v45 : 탐지범위 표시 조건 한 곳 — 전체(detectRingOn) + 종류별(detectRingKinds) + 개별(monShow/bossShow).
     drawYokai · drawDokkaebi · drawLanternGhost 와 설정 저장(collectFieldRules)이 같은 규칙을 쓴다. */
  const showDetect = detectRingVisible(elite ? 'elite' : 'shadow');
  const nearMe = S.me ? Math.hypot(S.me.x - y.x, S.me.y - y.y) < 1100 : false;
  /* v26(8) : 바닥 탐지 원의 입체감 — 뒤쪽(위) 반원은 몸 뒤, 앞쪽(아래) 반원은 몸 앞에 그린다 */
  let ring = null;
  if (showDetect && S.scene === 'out' && (elite || nearMe)) {
    /* v20 : 가로 × 세로 타원 + 중심 오프셋 — 서버 판정 ((dx/rx)^2 + (dy/ry)^2 < 1) 과 똑같은 도형 */
    const rxW = (elite ? (R.bossDetectRx || R.bossDetect || 560) : (R.monDetectRx || R.monDetect || 520));
    const ryW = (elite ? (R.bossDetectRy || R.bossDetect || 560) : (R.monDetectRy || R.monDetect || 520));
    const offX = (elite ? (R.bossDetectOffX || 0) : (R.monDetectOffX || 0));
    const offY = (elite ? (R.bossDetectOffY || 0) : (R.monDetectOffY || 0));
    const ex = px + offX * ZOOM, ey = py + offY * ZOOM;
    const rx = Math.max(4, rxW * ZOOM), ry = Math.max(4, ryW * ZOOM);
    const edge = elite ? (FR.bossEdge || '#60a0ff') : (FR.monEdge || '#c6ccda');
    const fill = elite ? (FR.bossFill || '#6a7cff') : (FR.monFill || '#8fa0bd');
    g2.save();
    /* 내부 : 타원 모양 그대로 옅게 깐다 (원근 왜곡 없이 같은 타원) */
    g2.save();
    g2.translate(ex, ey);
    g2.scale(1, ry / rx);
    const grd = g2.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
    grd.addColorStop(0, hexA(fill, y.chase ? 0.16 : 0.10));
    grd.addColorStop(1, hexA(fill, 0.02));
    g2.fillStyle = grd;
    g2.beginPath(); g2.arc(0, 0, rx, 0, 7); g2.fill();
    g2.restore();
    g2.setLineDash([7, 9]);
    g2.lineDashOffset = -(now / 90) % 16;
    const ringColor = y.tg && S.me && y.tg === S.me.nick
      ? (elite ? 'rgba(255,86,54,.72)' : 'rgba(255,120,96,.62)')
      : (y.chase ? (elite ? 'rgba(255,86,54,.55)' : 'rgba(255,120,96,.46)') : hexA(edge, elite ? 0.46 : 0.34));
    const ringW = elite ? 2 : 1.2;
    /* 뒤쪽(위) 반원만 지금 그린다 — 몸을 그린 뒤 앞쪽(아래) 반원을 덮어 그려 몸이 원 안에 서 있는 느낌 */
    g2.strokeStyle = ringColor;
    g2.lineWidth = ringW;
    g2.beginPath(); g2.ellipse(ex, ey, rx, ry, 0, Math.PI, Math.PI * 2); g2.stroke();
    g2.restore();
    ring = { ex, ey, rx, ry, color: ringColor, w: ringW };
  }
  /* 정예 : 내 발밑에 붉은 경고 원이 2초 동안 스르륵 차오른다 */
  if (elite && (y.ch || 0) > 0.005) drawEliteCharge(y, now);
  const walkingNow = !!(y.walking || y.w);
  const bob = walkingNow ? Math.abs(Math.sin(y.step * 0.9)) * 2.2 : Math.sin(now / 1100) * 1.4;
  const ph = walkingNow ? y.step * 1.4 : now / 620;
  g2.save();
  /* 바닥 접지 그림자 */
  g2.fillStyle = 'rgba(4,5,10,.40)';
  g2.beginPath(); g2.ellipse(px, py - 1, H * 0.30, H * 0.058, 0, 0, 7); g2.fill();
  g2.translate(px, py - bob);

  const hemW = H * 0.245, topW = H * 0.128;
  const halfW = (t) => (topW + (hemW - topW) * Math.pow(t, 0.82)) * (1 + Math.sin(ph * 1.5 + t * 4.0 + y.seed) * 0.05);

  /* ── 아래로 일렁이며 흩어지는 어둠 자락 (연기 갈래) ── */
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const x0 = (t - 0.5) * H * 0.40;
    const wig = Math.sin(ph * 1.1 + i * 1.7 + y.seed) * H * 0.045;
    const tail = H * (0.02 + 0.05 * Math.abs(Math.sin(ph * 0.8 + i)));
    g2.beginPath();
    g2.moveTo(x0 * 0.45, -H * 0.44);
    g2.quadraticCurveTo(x0 + wig, -H * 0.20, x0 * 1.3 + wig * 1.5, -tail);
    g2.quadraticCurveTo(x0 * 1.0 - wig, -H * 0.10, x0 * 0.40, -H * 0.38);
    g2.closePath();
    const gr = g2.createLinearGradient(0, -H * 0.45, 0, 0);
    gr.addColorStop(0, 'rgba(20,20,32,.42)');
    gr.addColorStop(1, 'rgba(4,4,9,.06)');
    g2.fillStyle = gr;
    g2.fill();
  }

  /* ── 몸통 : 위는 둥글고 아래로 흐르는 어둠 덩어리 (가장자리가 물결처럼 일렁인다) ── */
  const bodyGrad = g2.createLinearGradient(0, -H, 0, 0);
  bodyGrad.addColorStop(0, 'rgba(30,30,46,.97)');
  bodyGrad.addColorStop(0.38, 'rgba(14,14,24,.975)');
  bodyGrad.addColorStop(0.78, 'rgba(6,6,12,.85)');
  bodyGrad.addColorStop(1, 'rgba(3,3,7,.30)');
  g2.save();
  g2.shadowColor = 'rgba(70,70,130,.45)';
  g2.shadowBlur = 14 * K;
  g2.fillStyle = bodyGrad;
  g2.beginPath();
  /* 왼쪽 실루엣 : 위 → 아래 */
  const STEP = 10;
  for (let i = 0; i <= STEP; i++) {
    const t = i / STEP;
    const yy = -H * 0.76 + t * H * 0.76;
    const w = halfW(t);
    if (i === 0) g2.moveTo(-w, yy);
    else g2.lineTo(-w + Math.sin(ph * 1.3 + t * 5.5) * H * 0.008, yy);
  }
  /* 바닥 : 물결 치며 흐르는 자락 */
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const x = -hemW * 0.9 + t * hemW * 1.8;
    const yy = -H * 0.012 + Math.sin(ph * 2.0 + t * 6.0) * H * 0.020;
    g2.lineTo(x, yy);
  }
  /* 오른쪽 실루엣 : 아래 → 위 */
  for (let i = STEP; i >= 0; i--) {
    const t = i / STEP;
    const yy = -H * 0.76 + t * H * 0.76;
    const w = halfW(t);
    g2.lineTo(w + Math.sin(ph * 1.3 + t * 5.5 + 1.6) * H * 0.008, yy);
  }
  /* 머리 돔 */
  g2.quadraticCurveTo(topW * 0.92, -H * 0.95, 0, -H * 0.97);
  g2.quadraticCurveTo(-topW * 0.92, -H * 0.95, -topW, -H * 0.76);
  g2.closePath();
  g2.fill();
  g2.restore();

  /* 안쪽 어둠 결 : 아래로 흐르는 옅은 검은 줄기 */
  g2.save();
  g2.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.5) / 4;
    const x0 = (t - 0.5) * hemW * 1.1;
    g2.beginPath();
    g2.moveTo(x0 * 0.3, -H * 0.70);
    g2.quadraticCurveTo(x0 + Math.sin(ph + i) * H * 0.03, -H * 0.34, x0 * 1.3, -H * 0.05);
    g2.strokeStyle = 'rgba(0,0,0,.55)';
    g2.lineWidth = Math.max(1, H * 0.030);
    g2.stroke();
  }
  /* 위쪽 푸른 기운 : 몸 실루엣 안쪽에만 (사각 배경이 보이지 않게 source-atop) */
  const rim = g2.createLinearGradient(0, -H * 0.98, 0, -H * 0.55);
  rim.addColorStop(0, 'rgba(130,140,210,.26)');
  rim.addColorStop(1, 'rgba(130,140,210,0)');
  g2.fillStyle = rim;
  g2.beginPath();
  g2.moveTo(-halfW(0.05), -H * 0.82);
  g2.quadraticCurveTo(-topW * 1.02, -H * 0.95, 0, -H * 0.97);
  g2.quadraticCurveTo(topW * 1.02, -H * 0.95, halfW(0.05), -H * 0.82);
  g2.lineTo(halfW(0.5), -H * 0.5);
  g2.lineTo(-halfW(0.5), -H * 0.5);
  g2.closePath();
  g2.fill();
  g2.restore();

  /* ── 눈 ── 평상시 : 붉은·금빛 두 점 / v19 : 나를 발견해 쫓을 때 : 사나운 붉은 눈 ── */
  const eyeY = -H * 0.63;
  const chasing = !!y.chase;
  const bl = chasing ? 1 : ((Math.sin(now / 900 + y.seed * 2.1) > 0.972) ? 0.22 : 1);   /* 가끔 깜빡 */
  const sd = Number(y.seed) || 1;
  const ep = chasing ? (0.72 + 0.28 * Math.sin(now / 120 + sd * 1.7)) : 0;
  for (const sgn of [-1, 1]) {
    const ex = sgn * H * (chasing ? 0.064 : 0.058);
    if (chasing) {
      /* 1) 강렬한 붉은 글로우 (가장자리까지 번짐) */
      g2.save();
      g2.globalCompositeOperation = 'lighter';
      const halo = g2.createRadialGradient(ex, eyeY, 1, ex, eyeY, H * 0.17);
      halo.addColorStop(0, 'rgba(255,96,54,' + (0.88 * ep).toFixed(3) + ')');
      halo.addColorStop(0.34, 'rgba(255,40,18,' + (0.46 * ep).toFixed(3) + ')');
      halo.addColorStop(1, 'rgba(255,28,8,0)');
      g2.fillStyle = halo;
      g2.beginPath(); g2.arc(ex, eyeY, H * 0.17, 0, 7); g2.fill();
      g2.restore();
      /* 2) 사나운 눈매 : 안쪽이 처진 붉은 눈 */
      g2.save();
      g2.translate(ex, eyeY);
      g2.rotate(-sgn * 0.34);
      const ew = H * 0.052, eh = H * (0.020 + 0.006 * ep);
      g2.fillStyle = 'rgba(255,34,14,.98)';
      g2.beginPath(); g2.ellipse(0, 0, ew, eh, 0, 0, 7); g2.fill();
      /* 눈꼬리 불꽃 */
      g2.fillStyle = 'rgba(255,120,60,.85)';
      g2.beginPath(); g2.ellipse(sgn * ew * 0.55, -eh * 0.25, ew * 0.34, eh * 0.7, 0, 0, 7); g2.fill();
      /* 흰 불빚 눈동자 */
      g2.fillStyle = 'rgba(255,246,236,.98)';
      g2.beginPath(); g2.arc(-sgn * ew * 0.18, -eh * 0.12, Math.max(0.9, H * 0.0075), 0, 7); g2.fill();
      g2.restore();
      /* 3) 사나운 눈썹 : 바깥은 높고 안쪽은 낮은 붉은 선 */
      g2.save();
      g2.strokeStyle = 'rgba(255,64,34,' + (0.62 + 0.38 * ep).toFixed(3) + ')';
      g2.lineWidth = Math.max(1.6, H * 0.0165);
      g2.lineCap = 'round';
      g2.shadowColor = 'rgba(255,36,10,.95)';
      g2.shadowBlur = H * 0.06;
      g2.beginPath();
      g2.moveTo(ex + sgn * H * 0.046, eyeY - H * 0.058);
      g2.lineTo(ex - sgn * H * 0.030, eyeY - H * 0.030);
      g2.stroke();
      g2.restore();
      continue;
    }
    const halo = g2.createRadialGradient(ex, eyeY, 0.5, ex, eyeY, H * 0.085);
    halo.addColorStop(0, 'rgba(255,214,120,' + (0.55 * bl).toFixed(3) + ')');
    halo.addColorStop(0.45, 'rgba(255,120,60,' + (0.30 * bl).toFixed(3) + ')');
    halo.addColorStop(1, 'rgba(255,90,40,0)');
    g2.fillStyle = halo;
    g2.beginPath(); g2.arc(ex, eyeY, H * 0.085, 0, 7); g2.fill();
    /* 금빛 테두리 */
    g2.fillStyle = 'rgba(255,206,110,' + (0.92 * bl).toFixed(3) + ')';
    g2.beginPath(); g2.ellipse(ex, eyeY, H * 0.028, H * (0.030 * bl + 0.004), 0, 0, 7); g2.fill();
    /* 붉은 눈동자 */
    g2.fillStyle = 'rgba(236,48,32,' + (0.98 * bl).toFixed(3) + ')';
    g2.beginPath(); g2.ellipse(ex, eyeY, H * 0.018, H * (0.021 * bl + 0.003), 0, 0, 7); g2.fill();
    /* 눈동자 중심의 밝은 점 */
    g2.fillStyle = 'rgba(255,240,200,' + (0.95 * bl).toFixed(3) + ')';
    g2.beginPath(); g2.arc(ex - H * 0.004, eyeY - H * 0.006, H * 0.006, 0, 7); g2.fill();
  }

  /* ── 정예 ⚡ 벼락 도깨비 : 방망이 없이 붉은 기운이 일렁이는 거대 실루엣 ── */
  if (elite) {
    const charge = y.ch || 0;
    g2.save();
    g2.globalCompositeOperation = 'lighter';
    const ag = g2.createRadialGradient(0, -H * 0.45, H * 0.16, 0, -H * 0.45, H * (0.95 + charge * 0.22));
    ag.addColorStop(0, 'rgba(255,78,36,' + (0.17 + 0.12 * charge).toFixed(3) + ')');
    ag.addColorStop(0.55, 'rgba(226,52,24,' + (0.07 + 0.06 * charge).toFixed(3) + ')');
    ag.addColorStop(1, 'rgba(255,60,20,0)');
    g2.fillStyle = ag;
    g2.beginPath(); g2.arc(0, -H * 0.45, H * (0.95 + charge * 0.22), 0, 7); g2.fill();
    /* 몸 둘레를 감아 도는 번개 실 */
    for (let i = 0; i < 3; i++) {
      const a0 = now / (420 + i * 130) + i * 2.1 + y.seed;
      const r0 = H * (0.30 + 0.04 * i);
      g2.strokeStyle = 'rgba(150,206,255,' + (0.20 + 0.34 * charge).toFixed(3) + ')';
      g2.lineWidth = Math.max(1, 1.3 * K);
      g2.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = a0 + k * 0.34;
        const rr = r0 * (1 + Math.sin(a * 3.1 + now / 220) * 0.12);
        const xx = Math.cos(a) * rr, yy = -H * 0.5 + Math.sin(a) * rr * 0.8;
        if (k === 0) g2.moveTo(xx, yy); else g2.lineTo(xx, yy);
      }
      g2.stroke();
    }
    g2.restore();
  }

  /* 둘레에 흩날리는 어둠 가루 */
  for (let i = 0; i < 5; i++) {
    const a = now / 900 + i * 1.9 + y.seed;
    const rr = H * (0.24 + 0.10 * Math.sin(a * 0.7));
    const mx = Math.cos(a) * rr, my = -H * 0.45 + Math.sin(a * 1.3) * H * 0.28;
    g2.fillStyle = 'rgba(24,24,40,' + (0.35 + 0.25 * Math.sin(a * 2)).toFixed(3) + ')';
    g2.beginPath(); g2.arc(mx, my, H * 0.018, 0, 7); g2.fill();
  }

  g2.restore();
  /* ── [!] : 나를 발견했다 — 붉은 충격파 링 + 초대형 빨간 느낌표 ── */
  if (y.alert && now < y.alert) {
    const left = Math.max(0, y.alert - now);
    const age = 1700 - left;
    const a = clamp(left / 420, 0, 1);                       /* 끝물엔 옅어진다 */
    const pop = age < 200 ? 0.35 + 0.65 * (age / 200) : 1;   /* 팡 튀어오르는 바운스 */
    const wob = 1 + Math.sin(Math.min(1, age / 320) * Math.PI) * 0.42 * Math.exp(-age / 620);
    const sc = pop * wob;
    const bx = px;
    const by = py - H - 26 - bob - Math.sin(now / 150) * 3;
    const fs = 56 * K * sc;
    g2.save();
    g2.globalAlpha = 0.5 + 0.5 * a;
    /* 붉은 발광 충격파 링 */
    const ringT = Math.min(1, age / 560);
    if (ringT < 1) {
      const rr = (26 + 78 * ringT) * K;
      g2.strokeStyle = 'rgba(255,58,32,' + (0.85 * (1 - ringT)).toFixed(3) + ')';
      g2.lineWidth = Math.max(2, (7 - 4 * ringT) * K);
      g2.beginPath(); g2.arc(px, py - H * 0.52 - bob, rr, 0, 7); g2.stroke();
      g2.strokeStyle = 'rgba(255,186,120,' + (0.5 * (1 - ringT)).toFixed(3) + ')';
      g2.lineWidth = Math.max(1, 2.2 * K);
      g2.beginPath(); g2.arc(px, py - H * 0.52 - bob, rr * 0.66, 0, 7); g2.stroke();
    }
    /* 짙은 테두리 + 강한 붉은 글로우의 초대형 볼드 ! */
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.lineJoin = 'round';
    g2.font = '900 ' + fs.toFixed(1) + 'px "Arial Black","Noto Sans KR",sans-serif';
    g2.shadowColor = 'rgba(255,26,8,.95)';
    g2.shadowBlur = 26 * K;
    g2.lineWidth = Math.max(3.2, 7 * K);
    g2.strokeStyle = 'rgba(52,4,0,.95)';
    g2.strokeText('!', bx, by);
    g2.shadowBlur = 0;
    g2.fillStyle = '#ff2a10';
    g2.fillText('!', bx, by);
    g2.restore();
  }
  /* v26(8) : 원의 앞쪽(아래) 반원은 몸 위에 그린다 — 바닥 원 안에 서 있는 입체감 */
  if (ring) {
    g2.save();
    g2.setLineDash([7, 9]);
    g2.lineDashOffset = -(now / 90) % 16;
    g2.strokeStyle = ring.color;
    g2.lineWidth = ring.w;
    g2.beginPath(); g2.ellipse(ring.ex, ring.ey, ring.rx, ring.ry, 0, 0, Math.PI); g2.stroke();
    g2.restore();
  }
  /* 이름표 : 일반 '그림자 요괴'(회색) · 정예 '⚡ 벼락 도깨비'(파란색) */
  if (!S.photoMode) {
    const label = elite ? '⚡ 벼락 도깨비' : '그림자 요괴';
    tag(px, py - H - 12 * K, label, elite ? '#7db8ff' : '#c6cad6');
  }
  /* v20 : 달구에게 짖혀 겁먹은 요괴 — 머리 위에 💦 */
  if ((y.f || 0) > 0) {
    g2.save();
    const bob2 = Math.sin(now / 180) * 2.2;
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.font = '900 ' + (17 * K).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g2.shadowColor = 'rgba(0,0,0,.7)';
    g2.shadowBlur = 6;
    g2.fillText('💦', px + H * 0.30, py - H - 26 * K + bob2);
    g2.restore();
  }
}

/* ── v44 : ⚡ 벼락 도깨비 — 검은 연기 망토 대신 진짜 도깨비 형상 ──
   · 굵고 뾰족한 쌍뿔 · 붉은빛 피부의 험상궂지만 귀여운 도깨비 얼굴(황금빛 눈·하얀 송곳니)
   · 호피무늬 허리띠와 어깨 갑옷 · 한 손에 든 굵은 도깨비 방망이(금속 징)
   · 몸 주변에 파지직거리는 청백색 전기 스파크 오라 */
function drawDokkaebi(y, now) {
  const px = sx(y.rx), py = sy(y.ry);
  if (px < -280 || px > VW + 280 || py < -380 || py > VH + 280) return;
  const K = Math.max(0.85, ZOOM);
  const R = S.yokaiRules || {};
  const FR = S.field || {};
  /* v47 : 크기 배율 상한 해제 */
  const scale = Math.max(0.01, (Number(FR.bossScale) || Number(R.bossScale) || 100) / 100);
  const H = 208 * K * scale;
  /* 탐지 원 (기존 정예와 동일하게 서버 타원과 1:1) */
  const showDetect = detectRingVisible('elite');
  let ring = null;
  if (showDetect && S.scene === 'out') {
    const rxW = (R.bossDetectRx || R.bossDetect || 560);
    const ryW = (R.bossDetectRy || R.bossDetect || 560);
    const offX = (R.bossDetectOffX || 0), offY = (R.bossDetectOffY || 0);
    const ex = px + offX * ZOOM, ey = py + offY * ZOOM;
    const rx = Math.max(4, rxW * ZOOM), ry = Math.max(4, ryW * ZOOM);
    const edge = FR.bossEdge || '#60a0ff', fill = FR.bossFill || '#6a7cff';
    g2.save();
    g2.save();
    g2.translate(ex, ey);
    g2.scale(1, ry / rx);
    const grd = g2.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
    grd.addColorStop(0, hexA(fill, y.chase ? 0.16 : 0.10));
    grd.addColorStop(1, hexA(fill, 0.02));
    g2.fillStyle = grd;
    g2.beginPath(); g2.arc(0, 0, rx, 0, 7); g2.fill();
    g2.restore();
    g2.setLineDash([7, 9]);
    g2.lineDashOffset = -(now / 90) % 16;
    const ringColor = y.tg && S.me && y.tg === S.me.nick
      ? 'rgba(255,86,54,.72)'
      : (y.chase ? 'rgba(255,86,54,.55)' : hexA(edge, 0.46));
    g2.strokeStyle = ringColor;
    g2.lineWidth = 2;
    g2.beginPath(); g2.ellipse(ex, ey, rx, ry, 0, Math.PI, Math.PI * 2); g2.stroke();
    g2.restore();
    ring = { ex, ey, rx, ry, color: ringColor, w: 2 };
  }
  if ((y.ch || 0) > 0.005) drawEliteCharge(y, now);
  const charging = (y.ch || 0) > 0.05;
  const charge = y.ch || 0;
  const chasing = !!y.chase;
  const walkingNow = !!(y.walking || y.w);
  const bob = walkingNow ? Math.abs(Math.sin(y.step * 0.9)) * 3.2 : Math.sin(now / 900) * 1.6;
  const sd = Number(y.seed) || 1;
  const cy = py - bob;
  const legSwing = walkingNow ? Math.sin(y.step * 1.2) : 0;
  const TOP = H * 1.19;

  g2.save();
  /* 바닥 그림자 */
  g2.fillStyle = 'rgba(4,5,10,.42)';
  g2.beginPath(); g2.ellipse(px, py - 1, H * 0.27, H * 0.055, 0, 0, 7); g2.fill();

  /* ── 전기 스파크 오라 (몸 뒤쪽) : 파지직거리는 청백색 아크 ── */
  g2.save();
  g2.globalCompositeOperation = 'lighter';
  {
    const au = 0.55 + 0.45 * charge + (chasing ? 0.15 : 0);
    const ag = g2.createRadialGradient(px, cy - H * 0.42, H * 0.10, px, cy - H * 0.42, H * 0.66);
    ag.addColorStop(0, 'rgba(120,210,255,' + (0.20 * au).toFixed(3) + ')');
    ag.addColorStop(0.55, 'rgba(70,160,255,' + (0.10 * au).toFixed(3) + ')');
    ag.addColorStop(1, 'rgba(40,120,255,0)');
    g2.fillStyle = ag;
    g2.beginPath(); g2.arc(px, cy - H * 0.42, H * 0.66, 0, 7); g2.fill();
    const arcN = 4;
    for (let i = 0; i < arcN; i++) {
      const a0 = now / (330 + i * 70) + i * 1.7 + sd * 1.3;
      const baseR = H * (0.30 + 0.05 * i);
      const segs = 7 + (i % 2) * 2;
      const pts = [];
      for (let k = 0; k <= segs; k++) {
        const a = a0 + k * (0.55 + i * 0.04);
        const jitter = Math.sin(k * 12.9 + i * 3.3 + Math.floor(now / 90) * 1.7 + sd) * 0.5 + 0.5;
        const rr = baseR * (0.92 + 0.34 * jitter);
        pts.push([px + Math.cos(a) * rr, cy - H * 0.50 + Math.sin(a) * rr * 0.92]);
      }
      for (let pass = 0; pass < 2; pass++) {
        g2.strokeStyle = pass ? 'rgba(236,250,255,' + ((0.55 + 0.35 * charge) * au).toFixed(3) + ')' : 'rgba(90,190,255,' + ((0.42 + 0.28 * charge) * au).toFixed(3) + ')';
        g2.lineWidth = Math.max(1, (pass ? 1.3 : 3.2) * K * scale);
        g2.lineJoin = 'round'; g2.lineCap = 'round';
        g2.beginPath();
        for (let k = 0; k < pts.length; k++) { if (k === 0) g2.moveTo(pts[k][0], pts[k][1]); else g2.lineTo(pts[k][0], pts[k][1]); }
        g2.stroke();
      }
      const tip = pts[pts.length - 1];
      g2.fillStyle = 'rgba(230,250,255,' + (0.65 * au).toFixed(3) + ')';
      g2.beginPath(); g2.arc(tip[0], tip[1], Math.max(1, 2.2 * K), 0, 7); g2.fill();
    }
  }
  g2.restore();

  g2.translate(px, cy);

  /* ── 다리·발 ── */
  for (const sgn of [-1, 1]) {
    const lx = sgn * H * 0.105;
    const lift = walkingNow ? Math.max(0, legSwing * sgn) * H * 0.035 : 0;
    g2.fillStyle = '#5b120e';
    roundRect(lx - H * 0.055, -H * 0.24 - lift, H * 0.11, H * 0.22, H * 0.035); g2.fill();
    g2.fillStyle = '#8a1c14';
    roundRect(lx - H * 0.055, -H * 0.24 - lift, H * 0.11, H * 0.09, H * 0.035); g2.fill();
    /* 발톱 */
    g2.fillStyle = '#f2e2c2';
    for (let k = -1; k <= 1; k++) {
      g2.beginPath();
      g2.moveTo(lx + k * H * 0.028 - H * 0.012, -lift - H * 0.03);
      g2.lineTo(lx + k * H * 0.028 + H * 0.012, -lift - H * 0.03);
      g2.lineTo(lx + k * H * 0.028, -lift - H * 0.005);
      g2.closePath(); g2.fill();
    }
  }

  /* ── 굵은 도깨비 방망이 (한 손에) ── */
  const clubSwing = charging ? Math.sin(now / 90) * 0.10 : (chasing ? Math.sin(now / 220) * 0.08 : Math.sin(now / 900 + sd) * 0.03);
  g2.save();
  g2.translate(H * 0.21, -H * 0.34);
  g2.rotate(-0.55 + clubSwing);
  {
    const cLen = H * 0.62, cW = H * 0.105;
    const wood = g2.createLinearGradient(-cW / 2, 0, cW / 2, 0);
    wood.addColorStop(0, '#5a3418'); wood.addColorStop(0.45, '#a66a30'); wood.addColorStop(0.72, '#d29a56'); wood.addColorStop(1, '#5a3418');
    g2.fillStyle = wood;
    g2.beginPath();
    g2.moveTo(-cW * 0.34, H * 0.16);
    g2.lineTo(-cW * 0.50, -cLen * 0.62);
    g2.quadraticCurveTo(-cW * 0.62, -cLen, 0, -cLen);
    g2.quadraticCurveTo(cW * 0.62, -cLen, cW * 0.50, -cLen * 0.62);
    g2.lineTo(cW * 0.34, H * 0.16);
    g2.closePath(); g2.fill();
    g2.strokeStyle = 'rgba(46,24,10,.85)'; g2.lineWidth = Math.max(1, 1.5 * K * scale); g2.stroke();
    /* 나무 결 */
    g2.strokeStyle = 'rgba(60,32,12,.35)'; g2.lineWidth = Math.max(1, 1.1 * K);
    g2.beginPath(); g2.moveTo(-cW * 0.16, -cLen * 0.15); g2.lineTo(-cW * 0.20, -cLen * 0.86); g2.stroke();
    g2.beginPath(); g2.moveTo(cW * 0.10, -cLen * 0.25); g2.lineTo(cW * 0.14, -cLen * 0.80); g2.stroke();
    /* 금속 징(박힌 쇠못) — 방망이 머리에 촘촘히 */
    const studs = [[-0.62, -0.72], [0.62, -0.72], [-0.66, -0.55], [0.66, -0.55], [0, -0.90], [-0.40, -0.86], [0.40, -0.86], [-0.28, -0.60], [0.28, -0.60]];
    for (const [ux, uy] of studs) {
      const sxk = ux * cW * 0.72, syk = uy * cLen;
      const sg = g2.createRadialGradient(sxk - 1.5, syk - 1.5, 0.5, sxk, syk, 4.5 * K * scale);
      sg.addColorStop(0, '#f4f8ff'); sg.addColorStop(0.45, '#9aa8be'); sg.addColorStop(1, '#3a4658');
      g2.fillStyle = sg;
      g2.beginPath(); g2.arc(sxk, syk, Math.max(2, 4.2 * K * scale), 0, 7); g2.fill();
    }
    /* 방망이 머리 위 전기 잔챙이 */
    g2.save();
    g2.globalCompositeOperation = 'lighter';
    g2.strokeStyle = 'rgba(190,235,255,' + (0.45 + 0.4 * charge).toFixed(3) + ')';
    g2.lineWidth = Math.max(1, 1.8 * K * scale);
    g2.beginPath();
    g2.moveTo(-cW * 0.5, -cLen * 0.7); g2.lineTo(-cW * 0.2, -cLen * 1.04); g2.lineTo(cW * 0.05, -cLen * 0.86); g2.lineTo(cW * 0.42, -cLen * 1.10);
    g2.stroke();
    g2.restore();
    /* 손잡이를 쥔 손 (붉은 주먹) */
    g2.fillStyle = '#b3271b';
    g2.beginPath(); g2.arc(0, H * 0.11, cW * 0.72, 0, 7); g2.fill();
    g2.strokeStyle = 'rgba(70,10,6,.8)'; g2.lineWidth = Math.max(1, 1.3 * K); g2.stroke();
    g2.strokeStyle = 'rgba(70,10,6,.55)';
    g2.beginPath(); g2.moveTo(-cW * 0.5, H * 0.09); g2.lineTo(cW * 0.5, H * 0.09); g2.stroke();
    g2.beginPath(); g2.moveTo(-cW * 0.5, H * 0.13); g2.lineTo(cW * 0.5, H * 0.13); g2.stroke();
  }
  g2.restore();

  /* ── 몸통 (붉은 피부 · 어깨 갑옷 · 호피무늬 허리띠) ── */
  const bw = H * 0.46, bh = H * 0.40;
  const bodyTop = -H * 0.60;
  /* 왼팔(반대쪽 주먹) */
  g2.fillStyle = '#96201a';
  g2.save();
  g2.translate(-bw * 0.52, bodyTop + bh * 0.42);
  g2.rotate(0.35 + (chasing ? Math.sin(now / 240) * 0.12 : 0));
  roundRect(-H * 0.055, 0, H * 0.11, H * 0.27, H * 0.045); g2.fill();
  g2.fillStyle = '#b3271b';
  g2.beginPath(); g2.arc(0, H * 0.27, H * 0.062, 0, 7); g2.fill();
  g2.restore();
  /* 몸통 피부 */
  const skin = g2.createLinearGradient(0, bodyTop, 0, bodyTop + bh);
  skin.addColorStop(0, '#d6402c');
  skin.addColorStop(0.5, '#b3271b');
  skin.addColorStop(1, '#6f1410');
  g2.fillStyle = skin;
  g2.beginPath();
  g2.moveTo(-bw * 0.42, bodyTop);
  g2.quadraticCurveTo(-bw * 0.58, bodyTop + bh * 0.55, -bw * 0.34, bodyTop + bh);
  g2.lineTo(bw * 0.34, bodyTop + bh);
  g2.quadraticCurveTo(bw * 0.58, bodyTop + bh * 0.55, bw * 0.42, bodyTop);
  g2.closePath(); g2.fill();
  /* 배 근육 음영 */
  g2.strokeStyle = 'rgba(70,10,6,.35)'; g2.lineWidth = Math.max(1, 1.6 * K * scale); g2.lineCap = 'round';
  g2.beginPath(); g2.moveTo(0, bodyTop + bh * 0.30); g2.lineTo(0, bodyTop + bh * 0.62); g2.stroke();
  g2.beginPath(); g2.arc(-bw * 0.16, bodyTop + bh * 0.52, bw * 0.11, 0.2, Math.PI - 0.2); g2.stroke();
  g2.beginPath(); g2.arc(bw * 0.16, bodyTop + bh * 0.52, bw * 0.11, 0.2, Math.PI - 0.2); g2.stroke();
  /* 호피무늬 허리띠 — 주황·검정 줄무늬 */
  {
    const by0 = bodyTop + bh * 0.70, bH = H * 0.085;
    g2.save();
    g2.beginPath(); roundRect(-bw * 0.46, by0, bw * 0.92, bH, bH * 0.28); g2.clip();
    const tg = g2.createLinearGradient(0, by0, 0, by0 + bH);
    tg.addColorStop(0, '#ffc04a'); tg.addColorStop(1, '#e07f1e');
    g2.fillStyle = tg; g2.fillRect(-bw * 0.46, by0, bw * 0.92, bH);
    g2.strokeStyle = 'rgba(24,12,6,.92)'; g2.lineWidth = Math.max(1.5, 2.6 * K * scale);
    for (let i = 0; i < 7; i++) {
      const xx = -bw * 0.42 + (i / 6) * bw * 0.84;
      g2.beginPath(); g2.moveTo(xx, by0 + bH * 0.05); g2.quadraticCurveTo(xx + bH * 0.22, by0 + bH * 0.5, xx - bH * 0.10, by0 + bH * 0.95); g2.stroke();
    }
    g2.restore();
    g2.strokeStyle = 'rgba(60,30,8,.85)'; g2.lineWidth = Math.max(1, 1.4 * K * scale);
    roundRect(-bw * 0.46, by0, bw * 0.92, bH, bH * 0.28); g2.stroke();
    g2.fillStyle = '#ffd76a'; g2.beginPath(); g2.arc(0, by0 + bH * 0.5, bH * 0.34, 0, 7); g2.fill();
    g2.strokeStyle = 'rgba(60,30,8,.85)'; g2.lineWidth = Math.max(1, 1.2 * K); g2.stroke();
  }
  /* 호피무늬 어깨 갑옷(숄) — 왼쪽 어깨에 두껍게 걸침 */
  {
    g2.save();
    g2.beginPath();
    g2.moveTo(-bw * 0.15, bodyTop - H * 0.01);
    g2.quadraticCurveTo(-bw * 0.66, bodyTop + H * 0.02, -bw * 0.60, bodyTop + bh * 0.42);
    g2.lineTo(-bw * 0.26, bodyTop + bh * 0.30);
    g2.quadraticCurveTo(-bw * 0.22, bodyTop + bh * 0.10, -bw * 0.15, bodyTop - H * 0.01);
    g2.closePath(); g2.clip();
    const sg2 = g2.createLinearGradient(-bw * 0.6, bodyTop, -bw * 0.15, bodyTop + bh * 0.4);
    sg2.addColorStop(0, '#ffc850'); sg2.addColorStop(0.6, '#e58a22'); sg2.addColorStop(1, '#a85a12');
    g2.fillStyle = sg2; g2.fillRect(-bw * 0.7, bodyTop - H * 0.03, bw * 0.7, bh * 0.5);
    g2.strokeStyle = 'rgba(24,12,6,.9)'; g2.lineWidth = Math.max(1.6, 3 * K * scale);
    for (let i = 0; i < 6; i++) {
      const xx = -bw * 0.56 + (i / 5) * bw * 0.34;
      g2.beginPath(); g2.moveTo(xx, bodyTop); g2.quadraticCurveTo(xx + H * 0.035, bodyTop + bh * 0.18, xx - H * 0.01, bodyTop + bh * 0.42); g2.stroke();
    }
    g2.restore();
    g2.strokeStyle = 'rgba(60,30,8,.85)'; g2.lineWidth = Math.max(1, 1.6 * K * scale);
    g2.beginPath();
    g2.moveTo(-bw * 0.15, bodyTop - H * 0.01);
    g2.quadraticCurveTo(-bw * 0.66, bodyTop + H * 0.02, -bw * 0.60, bodyTop + bh * 0.42);
    g2.lineTo(-bw * 0.26, bodyTop + bh * 0.30);
    g2.stroke();
    g2.fillStyle = '#cfd8e6'; g2.beginPath(); g2.arc(-bw * 0.50, bodyTop + bh * 0.14, H * 0.028, 0, 7); g2.fill();
    g2.strokeStyle = '#5a6577'; g2.lineWidth = Math.max(1, 1.2 * K); g2.stroke();
  }

  /* ── 머리 : 큰 도깨비 얼굴 ── */
  const headCy = -H * 0.74, headR = H * 0.235;
  /* 쌍뿔 — 굵고 뾰족하게 위로 구부러진다 */
  for (const sgn of [-1, 1]) {
    g2.save();
    g2.translate(sgn * headR * 0.62, headCy - headR * 0.66);
    g2.rotate(sgn * 0.34);
    const hornG = g2.createLinearGradient(0, 0, 0, -H * 0.30);
    hornG.addColorStop(0, '#e8dcc4'); hornG.addColorStop(0.35, '#b9a888'); hornG.addColorStop(0.7, '#5c4f3e'); hornG.addColorStop(1, '#221a14');
    g2.fillStyle = hornG;
    g2.beginPath();
    g2.moveTo(-H * 0.052, 0);
    g2.quadraticCurveTo(-H * 0.075, -H * 0.15, -H * 0.006, -H * 0.29);
    g2.quadraticCurveTo(H * 0.02, -H * 0.16, H * 0.048, 0);
    g2.closePath(); g2.fill();
    g2.strokeStyle = 'rgba(30,22,14,.8)'; g2.lineWidth = Math.max(1, 1.5 * K * scale); g2.stroke();
    g2.strokeStyle = 'rgba(60,44,28,.5)'; g2.lineWidth = Math.max(1, 1.2 * K);
    g2.beginPath(); g2.moveTo(-H * 0.042, -H * 0.045); g2.quadraticCurveTo(0, -H * 0.03, H * 0.04, -H * 0.05); g2.stroke();
    g2.restore();
  }
  /* 머리 뒤 갈기(어두운 털) */
  g2.fillStyle = '#2a1410';
  g2.beginPath();
  g2.ellipse(0, headCy - headR * 0.22, headR * 1.04, headR * 0.82, 0, Math.PI, Math.PI * 2);
  g2.fill();
  for (let i = -2; i <= 2; i++) {
    g2.beginPath();
    g2.moveTo(i * headR * 0.34 - headR * 0.16, headCy - headR * 0.85);
    g2.lineTo(i * headR * 0.34 + (i % 2 ? 0.12 : -0.06) * headR, headCy - headR * 1.22);
    g2.lineTo(i * headR * 0.34 + headR * 0.18, headCy - headR * 0.82);
    g2.closePath(); g2.fill();
  }
  /* 얼굴 피부 (붉은빛 · 진청빛 그늘) */
  const faceG = g2.createRadialGradient(-headR * 0.2, headCy - headR * 0.25, headR * 0.1, 0, headCy, headR * 1.05);
  faceG.addColorStop(0, '#e25036');
  faceG.addColorStop(0.55, '#b92b1f');
  faceG.addColorStop(1, '#5e100f');
  g2.fillStyle = faceG;
  g2.beginPath(); g2.ellipse(0, headCy, headR * 0.98, headR * 0.90, 0, 0, 7); g2.fill();
  g2.strokeStyle = 'rgba(50,8,8,.85)'; g2.lineWidth = Math.max(1.2, 2 * K * scale); g2.stroke();
  /* 볼 그늘 : 진청빛 */
  g2.fillStyle = 'rgba(40,40,110,.20)';
  g2.beginPath(); g2.ellipse(-headR * 0.52, headCy + headR * 0.20, headR * 0.28, headR * 0.38, 0.2, 0, 7); g2.fill();
  g2.beginPath(); g2.ellipse(headR * 0.52, headCy + headR * 0.20, headR * 0.28, headR * 0.38, -0.2, 0, 7); g2.fill();
  /* 귀 (뾰족한 도깨비 귀) */
  for (const sgn of [-1, 1]) {
    g2.fillStyle = '#c03322';
    g2.beginPath();
    g2.moveTo(sgn * headR * 0.88, headCy - headR * 0.12);
    g2.lineTo(sgn * headR * 1.26, headCy - headR * 0.34);
    g2.lineTo(sgn * headR * 0.84, headCy + headR * 0.26);
    g2.closePath(); g2.fill();
    g2.strokeStyle = 'rgba(50,8,8,.8)'; g2.lineWidth = Math.max(1, 1.5 * K * scale); g2.stroke();
  }
  /* 눈썹 : 굵고 사나운 황금빛 눈썹 */
  for (const sgn of [-1, 1]) {
    g2.save();
    g2.translate(sgn * headR * 0.36, headCy - headR * 0.22);
    g2.rotate(sgn * (0.30 + (chasing ? 0.12 : 0)));
    g2.fillStyle = '#f2c14a';
    roundRect(-headR * 0.30, -headR * 0.085, headR * 0.60, headR * 0.17, headR * 0.08); g2.fill();
    g2.strokeStyle = 'rgba(90,54,10,.8)'; g2.lineWidth = Math.max(1, 1.4 * K * scale); g2.stroke();
    g2.restore();
  }
  /* 눈 : 번쩍이는 황금/적안 */
  const blink = (!chasing && Math.sin(now / 900 + sd * 2.1) > 0.982) ? 0.15 : 1;
  for (const sgn of [-1, 1]) {
    const ex = sgn * headR * 0.36, ey = headCy - headR * 0.02;
    g2.save();
    g2.globalCompositeOperation = 'lighter';
    const halo = g2.createRadialGradient(ex, ey, 1, ex, ey, headR * 0.42);
    halo.addColorStop(0, 'rgba(255,214,90,' + (0.62 * blink).toFixed(3) + ')');
    halo.addColorStop(0.45, 'rgba(255,120,40,' + (0.30 * blink).toFixed(3) + ')');
    halo.addColorStop(1, 'rgba(255,80,20,0)');
    g2.fillStyle = halo;
    g2.beginPath(); g2.arc(ex, ey, headR * 0.42, 0, 7); g2.fill();
    g2.restore();
    g2.fillStyle = 'rgba(255,244,214,' + (0.96 * (0.4 + 0.6 * blink)).toFixed(3) + ')';
    g2.beginPath(); g2.ellipse(ex, ey, headR * 0.22, headR * 0.17 * blink, sgn * -0.16, 0, 7); g2.fill();
    const irR = headR * 0.135;
    const irg = g2.createRadialGradient(ex - irR * 0.2, ey - irR * 0.25, 1, ex, ey, irR);
    if (chasing) { irg.addColorStop(0, '#ffd76a'); irg.addColorStop(0.45, '#ff3a1a'); irg.addColorStop(1, '#8a0e08'); }
    else { irg.addColorStop(0, '#fff0a8'); irg.addColorStop(0.5, '#ffb42a'); irg.addColorStop(1, '#a64a0c'); }
    g2.fillStyle = irg;
    g2.beginPath(); g2.arc(ex, ey, irR, 0, 7); g2.fill();
    g2.fillStyle = 'rgba(20,6,4,.96)';
    g2.beginPath(); g2.ellipse(ex, ey, irR * 0.26, irR * 0.78 * blink, 0, 0, 7); g2.fill();
    g2.fillStyle = 'rgba(255,252,240,.96)';
    g2.beginPath(); g2.arc(ex - irR * 0.32, ey - irR * 0.34, Math.max(1, headR * 0.035), 0, 7); g2.fill();
  }
  /* 코 (작고 납작한 도깨비 코) */
  g2.fillStyle = '#7a1410';
  g2.beginPath(); g2.ellipse(0, headCy + headR * 0.24, headR * 0.11, headR * 0.075, 0, 0, 7); g2.fill();
  g2.fillStyle = 'rgba(40,4,4,.7)';
  g2.beginPath(); g2.arc(-headR * 0.05, headCy + headR * 0.26, headR * 0.022, 0, 7); g2.fill();
  g2.beginPath(); g2.arc(headR * 0.05, headCy + headR * 0.26, headR * 0.022, 0, 7); g2.fill();
  /* 입 : 씩 웃는 검은 입 + 하얀 이빨 + 송곳니 */
  {
    const my = headCy + headR * 0.44;
    g2.fillStyle = '#2a0908';
    g2.beginPath();
    g2.moveTo(-headR * 0.46, my - headR * 0.05);
    g2.quadraticCurveTo(0, my + headR * 0.27, headR * 0.46, my - headR * 0.05);
    g2.quadraticCurveTo(0, my + headR * 0.05, -headR * 0.46, my - headR * 0.05);
    g2.closePath(); g2.fill();
    g2.strokeStyle = 'rgba(50,6,6,.9)'; g2.lineWidth = Math.max(1, 1.8 * K * scale); g2.stroke();
    for (const sgn of [-1, 1]) {
      const fx = sgn * headR * 0.24, fy = my + headR * 0.10;
      g2.fillStyle = '#fffbe8';
      g2.beginPath();
      g2.moveTo(fx - headR * 0.075, fy);
      g2.lineTo(fx + headR * 0.075, fy);
      g2.lineTo(fx, fy - headR * 0.22);
      g2.closePath(); g2.fill();
      g2.strokeStyle = 'rgba(120,90,40,.5)'; g2.lineWidth = Math.max(0.8, 1.1 * K); g2.stroke();
    }
    g2.fillStyle = 'rgba(255,250,230,.95)';
    roundRect(-headR * 0.20, my - headR * 0.02, headR * 0.40, headR * 0.085, headR * 0.03); g2.fill();
  }

  g2.restore();

  /* ── [!] 경고 : 붉은 느낌표 + 충격파 링 ── */
  if (y.alert && now < y.alert) {
    const left = Math.max(0, y.alert - now);
    const age = 1700 - left;
    const a = clamp(left / 420, 0, 1);
    const pop = age < 200 ? 0.35 + 0.65 * (age / 200) : 1;
    const wob = 1 + Math.sin(Math.min(1, age / 320) * Math.PI) * 0.42 * Math.exp(-age / 620);
    const sc = pop * wob;
    const bx = px, by = py - TOP - 22 - bob - Math.sin(now / 150) * 3;
    const fs = 56 * K * sc;
    g2.save();
    g2.globalAlpha = 0.5 + 0.5 * a;
    const ringT = Math.min(1, age / 560);
    if (ringT < 1) {
      const rr = (26 + 78 * ringT) * K;
      g2.strokeStyle = 'rgba(255,58,32,' + (0.85 * (1 - ringT)).toFixed(3) + ')';
      g2.lineWidth = Math.max(2, (7 - 4 * ringT) * K);
      g2.beginPath(); g2.arc(px, py - H * 0.52 - bob, rr, 0, 7); g2.stroke();
      g2.strokeStyle = 'rgba(255,186,120,' + (0.5 * (1 - ringT)).toFixed(3) + ')';
      g2.lineWidth = Math.max(1, 2.2 * K);
      g2.beginPath(); g2.arc(px, py - H * 0.52 - bob, rr * 0.66, 0, 7); g2.stroke();
    }
    g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineJoin = 'round';
    g2.font = '900 ' + fs.toFixed(1) + 'px "Arial Black","Noto Sans KR",sans-serif';
    g2.shadowColor = 'rgba(255,26,8,.95)'; g2.shadowBlur = 26 * K;
    g2.lineWidth = Math.max(3.2, 7 * K); g2.strokeStyle = 'rgba(52,4,0,.95)';
    g2.strokeText('!', bx, by);
    g2.shadowBlur = 0;
    g2.fillStyle = '#ff2a10';
    g2.fillText('!', bx, by);
    g2.restore();
  }
  if (ring) {
    g2.save();
    g2.setLineDash([7, 9]);
    g2.lineDashOffset = -(now / 90) % 16;
    g2.strokeStyle = ring.color;
    g2.lineWidth = ring.w;
    g2.beginPath(); g2.ellipse(ring.ex, ring.ey, ring.rx, ring.ry, 0, 0, Math.PI); g2.stroke();
    g2.restore();
  }
  if (!S.photoMode) tag(px, py - TOP - 8 * K, '⚡ 벼락 도깨비', '#7db8ff');
  if ((y.f || 0) > 0) {
    g2.save();
    const bob2 = Math.sin(now / 180) * 2.2;
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.font = '900 ' + (17 * K).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g2.shadowColor = 'rgba(0,0,0,.7)'; g2.shadowBlur = 6;
    g2.fillText('💦', px + H * 0.30, py - TOP - 24 * K + bob2);
    g2.restore();
  }
}

/* ── v44 : 🏮 붉은 초롱 귀신 — 둥둥 떠다니는 붉은 종이초롱 몸체 ──
   · 위아래 검은 나무 테두리 + 대나무 살 가로줄 + 은은한 주황빛 내부 발광
   · 가운데 커다란 외눈(눈동자가 추격 대상 방향을 봄)
   · 아래로 흔들리는 노란 부적 · 붉은 불꽃 꼬리 */
function drawLanternGhost(y, now) {
  const px = sx(y.rx), py = sy(y.ry);
  if (px < -260 || px > VW + 260 || py < -360 || py > VH + 260) return;
  const K = Math.max(0.85, ZOOM);
  const R = S.yokaiRules || {};
  const FR = S.field || {};
  /* v47 : 크기 배율 상한 해제 */
  const scale = Math.max(0.01, (Number(FR.lanternScale) || Number(R.lanternScale) || 100) / 100);
  const H = 138 * K * scale;
  /* 탐지 원 : 초롱 귀신 스위치(detectRingKinds.lantern) + 맨 위 전체 스위치(detectRingOn) */
  const ringVisible = detectRingVisible('lantern');
  const nearMe = S.me ? Math.hypot(S.me.x - y.x, S.me.y - y.y) < 1100 : false;
  let ring = null;
  if (ringVisible && S.scene === 'out' && nearMe) {
    const rxW = Number(FR.lanternDetectRx) || Number(R.lanternDetectRx) || 440;
    const ryW = Number(FR.lanternDetectRy) || Number(R.lanternDetectRy) || Math.round(rxW * 0.6);
    const rx = Math.max(4, rxW * ZOOM), ry = Math.max(4, ryW * ZOOM);
    g2.save();
    g2.save();
    g2.translate(px, py);
    g2.scale(1, ry / rx);
    const grd = g2.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
    grd.addColorStop(0, hexA('#ff7a45', y.chase ? 0.14 : 0.08));
    grd.addColorStop(1, hexA('#ff5a36', 0.015));
    g2.fillStyle = grd;
    g2.beginPath(); g2.arc(0, 0, rx, 0, 7); g2.fill();
    g2.restore();
    g2.setLineDash([7, 9]);
    g2.lineDashOffset = -(now / 90) % 16;
    const ringColor = y.tg && S.me && y.tg === S.me.nick
      ? 'rgba(255,86,54,.72)'
      : (y.chase ? 'rgba(255,120,70,.52)' : 'rgba(255,154,106,.38)');
    g2.strokeStyle = ringColor;
    g2.lineWidth = 1.3;
    g2.beginPath(); g2.ellipse(px, py, rx, ry, 0, Math.PI, Math.PI * 2); g2.stroke();
    g2.restore();
    ring = { ex: px, ey: py, rx, ry, color: ringColor, w: 1.3 };
  }
  const bob = Math.sin(now / 880 + (y.seed || 1)) * 7 * K * scale;
  const sway = Math.sin(now / 760 + (y.seed || 1) * 1.7) * 0.07;
  const cyW = py - H * 0.58 - bob;      /* 초롱 몸 중심 */
  const bw = H * 0.46, bh = H * 0.62;   /* 몸통 가로·세로 */
  const chasing = !!y.chase;
  g2.save();
  /* 바닥 접지 그림자 (떠 있는 느낌으로 작고 옅게) */
  g2.fillStyle = 'rgba(4,5,10,.30)';
  g2.beginPath(); g2.ellipse(px, py - 1, H * 0.22, H * 0.045, 0, 0, 7); g2.fill();
  /* ── 아래로 흔들리는 붉은 불꽃 꼬리 ── */
  {
    const baseY = cyW + bh * 0.46;
    g2.save();
    g2.globalCompositeOperation = 'lighter';
    const fg = g2.createRadialGradient(px, baseY + H * 0.10, 1, px, baseY + H * 0.10, H * 0.30);
    fg.addColorStop(0, 'rgba(255,150,60,.45)');
    fg.addColorStop(1, 'rgba(255,60,20,0)');
    g2.fillStyle = fg;
    g2.beginPath(); g2.arc(px, baseY + H * 0.10, H * 0.30, 0, 7); g2.fill();
    g2.restore();
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * bw * 0.20;
      const fl = (0.16 + 0.07 * Math.sin(now / 130 + i * 2.1 + (y.seed || 1))) * H;
      const wig = Math.sin(now / 110 + i * 1.9 + (y.seed || 1)) * H * 0.035;
      const tx = px + off * 0.5 + wig, ty = baseY + fl;
      const gr = g2.createLinearGradient(px, baseY, px, ty);
      gr.addColorStop(0, 'rgba(255,120,40,.95)');
      gr.addColorStop(0.55, 'rgba(240,60,22,.72)');
      gr.addColorStop(1, 'rgba(170,24,8,0)');
      g2.fillStyle = gr;
      g2.beginPath();
      g2.moveTo(px + off - bw * 0.09, baseY);
      g2.quadraticCurveTo(px + off + wig * 0.6, baseY + fl * 0.55, tx, ty);
      g2.quadraticCurveTo(px + off + wig * 0.4 + bw * 0.05, baseY + fl * 0.45, px + off + bw * 0.09, baseY);
      g2.closePath(); g2.fill();
    }
  }
  /* ── 아래로 흔들리는 노란 부적 ── */
  {
    const tx0 = px + bw * 0.22, ty0 = cyW + bh * 0.50;
    const tw = bw * 0.20, th = H * 0.28;
    g2.save();
    g2.translate(tx0, ty0);
    g2.rotate(sway + 0.08);
    g2.fillStyle = 'rgba(0,0,0,.25)';
    roundRect(-tw * 0.5 + 1.5, 2, tw, th, 2); g2.fill();
    const pg = g2.createLinearGradient(0, 0, 0, th);
    pg.addColorStop(0, '#ffe07a'); pg.addColorStop(1, '#e8b23c');
    g2.fillStyle = pg;
    roundRect(-tw * 0.5, 0, tw, th, 2); g2.fill();
    g2.strokeStyle = 'rgba(120,70,10,.65)'; g2.lineWidth = Math.max(0.8, 1 * K);
    roundRect(-tw * 0.5, 0, tw, th, 2); g2.stroke();
    /* 부적 붉은 글씨 느낌 획 */
    g2.strokeStyle = 'rgba(206,32,20,.9)';
    g2.lineWidth = Math.max(1, 1.6 * K * scale);
    g2.lineCap = 'round';
    const sx0 = tw * 0.20;
    g2.beginPath(); g2.moveTo(-sx0, th * 0.20); g2.lineTo(sx0, th * 0.20); g2.stroke();
    g2.beginPath(); g2.moveTo(0, th * 0.15); g2.lineTo(0, th * 0.48); g2.stroke();
    g2.beginPath(); g2.moveTo(-sx0 * 0.8, th * 0.42); g2.lineTo(sx0 * 0.8, th * 0.42); g2.stroke();
    g2.beginPath(); g2.moveTo(-sx0, th * 0.66); g2.quadraticCurveTo(0, th * 0.84, sx0, th * 0.66); g2.stroke();
    g2.restore();
  }
  /* ── 몸통 : 붉은 종이초롱 — 안에서 주황빛이 은은하게 발광 ── */
  const bodyPath = () => {
    g2.beginPath();
    g2.moveTo(px - bw * 0.36, cyW - bh * 0.5);
    g2.bezierCurveTo(px - bw * 0.62, cyW - bh * 0.30, px - bw * 0.62, cyW + bh * 0.30, px - bw * 0.36, cyW + bh * 0.5);
    g2.lineTo(px + bw * 0.36, cyW + bh * 0.5);
    g2.bezierCurveTo(px + bw * 0.62, cyW + bh * 0.30, px + bw * 0.62, cyW - bh * 0.30, px + bw * 0.36, cyW - bh * 0.5);
    g2.closePath();
  };
  /* 바깥 은은한 붉은 발광 */
  g2.save();
  g2.globalCompositeOperation = 'lighter';
  const halo = g2.createRadialGradient(px, cyW, bw * 0.10, px, cyW, bw * 1.15);
  halo.addColorStop(0, 'rgba(255,140,60,' + (chasing ? 0.34 : 0.24) + ')');
  halo.addColorStop(0.55, 'rgba(255,70,26,' + (chasing ? 0.16 : 0.10) + ')');
  halo.addColorStop(1, 'rgba(200,30,10,0)');
  g2.fillStyle = halo;
  g2.beginPath(); g2.arc(px, cyW, bw * 1.15, 0, 7); g2.fill();
  g2.restore();
  /* 종이 몸통 그라데이션 */
  g2.save();
  g2.shadowColor = 'rgba(255,90,30,.55)';
  g2.shadowBlur = 16 * K;
  const bg = g2.createRadialGradient(px, cyW + bh * 0.05, bw * 0.05, px, cyW, bw * 0.66);
  bg.addColorStop(0, chasing ? '#ffe09a' : '#ffd27a');
  bg.addColorStop(0.30, '#ff8a3a');
  bg.addColorStop(0.62, '#d63a18');
  bg.addColorStop(0.86, '#9a1c10');
  bg.addColorStop(1, '#6c100b');
  bodyPath(); g2.fillStyle = bg; g2.fill();
  g2.restore();
  /* 대나무 살 가로줄 — 몸통 안쪽만 (clip) */
  g2.save();
  bodyPath(); g2.clip();
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    const yy = cyW - bh * 0.5 + bh * t;
    g2.strokeStyle = 'rgba(70,12,6,' + (0.36 + 0.08 * (i % 2)) + ')';
    g2.lineWidth = Math.max(1, 1.5 * K * scale);
    g2.beginPath();
    g2.moveTo(px - bw * 0.62, yy);
    g2.quadraticCurveTo(px, yy + bh * 0.085, px + bw * 0.62, yy);
    g2.stroke();
  }
  /* 세로 살 가운데 한 줄은 은은하게 */
  g2.strokeStyle = 'rgba(70,12,6,.20)';
  g2.lineWidth = Math.max(1, 1.2 * K * scale);
  g2.beginPath(); g2.moveTo(px, cyW - bh * 0.5); g2.lineTo(px, cyW + bh * 0.5); g2.stroke();
  /* 내부 불빛 반사 */
  const ig = g2.createRadialGradient(px, cyW + bh * 0.10, 2, px, cyW + bh * 0.10, bw * 0.52);
  ig.addColorStop(0, 'rgba(255,236,170,' + (chasing ? 0.42 : 0.30) + ')');
  ig.addColorStop(1, 'rgba(255,160,70,0)');
  g2.fillStyle = ig;
  g2.fillRect(px - bw, cyW - bh * 0.6, bw * 2, bh * 1.2);
  g2.restore();
  /* ── 위·아래 검은 나무 테두리 ── */
  const capW = bw * 0.66, capH = bh * 0.11;
  for (const sgn of [-1, 1]) {
    const cyCap = cyW + sgn * (bh * 0.5 - capH * 0.15);
    const cg = g2.createLinearGradient(0, cyCap - capH / 2, 0, cyCap + capH / 2);
    cg.addColorStop(0, '#3a2a22'); cg.addColorStop(0.5, '#17100d'); cg.addColorStop(1, '#090605');
    g2.fillStyle = cg;
    roundRect(px - capW / 2, cyCap - capH / 2, capW, capH, capH * 0.32); g2.fill();
    g2.strokeStyle = 'rgba(150,110,80,.35)'; g2.lineWidth = Math.max(0.8, 1 * K);
    roundRect(px - capW / 2, cyCap - capH / 2, capW, capH, capH * 0.32); g2.stroke();
  }
  /* 위 고리(줄) */
  g2.strokeStyle = 'rgba(30,20,16,.9)';
  g2.lineWidth = Math.max(1.2, 2 * K * scale);
  g2.beginPath();
  g2.arc(px, cyW - bh * 0.5 - capH * 0.65, H * 0.055, Math.PI * 0.15, Math.PI * 0.85, true);
  g2.stroke();
  /* ── 가운데 커다란 외눈 — 눈동자가 추격 대상 방향을 본다 ── */
  {
    const eyeR = bw * 0.30;
    const ex = px, ey = cyW - bh * 0.04;
    g2.save();
    g2.shadowColor = 'rgba(255,220,150,.8)';
    g2.shadowBlur = 10 * K;
    const eg = g2.createRadialGradient(ex, ey, eyeR * 0.15, ex, ey, eyeR);
    eg.addColorStop(0, '#fff8e4'); eg.addColorStop(0.72, '#ffe7b0'); eg.addColorStop(1, '#f0a860');
    g2.fillStyle = eg;
    g2.beginPath(); g2.ellipse(ex, ey, eyeR, eyeR * 0.94, 0, 0, 7); g2.fill();
    g2.restore();
    g2.strokeStyle = 'rgba(90,20,10,.85)';
    g2.lineWidth = Math.max(1.2, 2 * K * scale);
    g2.beginPath(); g2.ellipse(ex, ey, eyeR, eyeR * 0.94, 0, 0, 7); g2.stroke();
    /* 시선 : 추격 대상(플레이어) 방향으로 눈동자를 옮긴다 */
    let lookX = Math.sin(now / 900 + (y.seed || 1)) * 0.35, lookY = Math.cos(now / 1100 + (y.seed || 1)) * 0.18;
    if (chasing) {
      let tx = null, ty = null;
      if (S.me && y.tg === S.me.nick) { tx = S.me.x; ty = S.me.y; }
      else if (y.tg && S.players && S.players.get(y.tg)) { const p = S.players.get(y.tg); tx = p.x; ty = p.y; }
      if (tx != null && ty != null) {
        const ddx = tx - y.x, ddy = ty - y.y, dd = Math.hypot(ddx, ddy) || 1;
        lookX = ddx / dd; lookY = (ddy / dd) * 0.8;
      }
    }
    const maxOff = eyeR * 0.36;
    const pxo = ex + lookX * maxOff, pyo = ey + lookY * maxOff * 0.8;
    /* 홍채 */
    const irisR = eyeR * 0.48;
    const igr = g2.createRadialGradient(pxo, pyo, irisR * 0.1, pxo, pyo, irisR);
    igr.addColorStop(0, chasing ? '#ff2a14' : '#e8502a');
    igr.addColorStop(0.6, chasing ? '#a80e08' : '#9a2214');
    igr.addColorStop(1, '#3c0806');
    g2.fillStyle = igr;
    g2.beginPath(); g2.arc(pxo, pyo, irisR, 0, 7); g2.fill();
    /* 동공 */
    g2.fillStyle = 'rgba(14,4,3,.96)';
    g2.beginPath(); g2.ellipse(pxo, pyo, irisR * 0.44, irisR * (chasing ? 0.62 : 0.5), 0, 0, 7); g2.fill();
    /* 반짝임 */
    g2.fillStyle = 'rgba(255,250,236,.95)';
    g2.beginPath(); g2.arc(pxo - irisR * 0.30, pyo - irisR * 0.32, Math.max(1.2, eyeR * 0.095), 0, 7); g2.fill();
    /* 추격 중 사나운 눈매 */
    if (chasing) {
      g2.strokeStyle = 'rgba(70,10,6,.92)';
      g2.lineWidth = Math.max(1.6, 2.6 * K * scale);
      g2.lineCap = 'round';
      g2.beginPath(); g2.moveTo(ex - eyeR * 0.95, ey - eyeR * 0.72); g2.lineTo(ex - eyeR * 0.15, ey - eyeR * 0.95); g2.stroke();
      g2.beginPath(); g2.moveTo(ex + eyeR * 0.95, ey - eyeR * 0.72); g2.lineTo(ex + eyeR * 0.15, ey - eyeR * 0.95); g2.stroke();
    }
    /* 가끔 깜빡임 (추격 중이 아닐 때) */
    if (!chasing && Math.sin(now / 900 + (y.seed || 1) * 2.3) > 0.985) {
      g2.fillStyle = 'rgba(120,24,12,.9)';
      g2.beginPath(); g2.ellipse(ex, ey, eyeR * 1.02, eyeR * 0.94, 0, 0, 7); g2.fill();
    }
  }
  /* 몸 주변에 일렁이는 작은 불티 */
  for (let i = 0; i < 4; i++) {
    const a = now / 700 + i * 1.7 + (y.seed || 1);
    const rr = bw * (0.62 + 0.10 * Math.sin(a * 0.8));
    const fx = px + Math.cos(a) * rr, fy = cyW + Math.sin(a * 1.3) * bh * 0.5;
    g2.fillStyle = 'rgba(255,' + (150 + i * 20) + ',70,' + (0.35 + 0.3 * Math.sin(a * 2)).toFixed(3) + ')';
    g2.beginPath(); g2.arc(fx, fy, H * 0.014, 0, 7); g2.fill();
  }
  g2.restore();
  /* ── [!] : 나를 발견했다 ── */
  if (y.alert && now < y.alert) {
    const left = Math.max(0, y.alert - now);
    const age = 1700 - left;
    const a = clamp(left / 420, 0, 1);
    const pop = age < 200 ? 0.35 + 0.65 * (age / 200) : 1;
    const wob = 1 + Math.sin(Math.min(1, age / 320) * Math.PI) * 0.42 * Math.exp(-age / 620);
    const sc = pop * wob;
    const bx = px, by = py - H - 20 - bob - Math.sin(now / 150) * 3;
    const fs = 52 * K * sc;
    g2.save();
    g2.globalAlpha = 0.5 + 0.5 * a;
    const ringT = Math.min(1, age / 560);
    if (ringT < 1) {
      const rr = (24 + 72 * ringT) * K;
      g2.strokeStyle = 'rgba(255,96,48,' + (0.85 * (1 - ringT)).toFixed(3) + ')';
      g2.lineWidth = Math.max(2, (6.5 - 3.8 * ringT) * K);
      g2.beginPath(); g2.arc(px, py - H * 0.52 - bob, rr, 0, 7); g2.stroke();
    }
    g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.lineJoin = 'round';
    g2.font = '900 ' + fs.toFixed(1) + 'px "Arial Black","Noto Sans KR",sans-serif';
    g2.shadowColor = 'rgba(255,70,20,.95)';
    g2.shadowBlur = 24 * K;
    g2.lineWidth = Math.max(3.2, 6.5 * K);
    g2.strokeStyle = 'rgba(52,8,0,.95)';
    g2.strokeText('!', bx, by);
    g2.shadowBlur = 0;
    g2.fillStyle = '#ff4a18';
    g2.fillText('!', bx, by);
    g2.restore();
  }
  /* 탐지 원 앞쪽(아래) 반원 */
  if (ring) {
    g2.save();
    g2.setLineDash([7, 9]);
    g2.lineDashOffset = -(now / 90) % 16;
    g2.strokeStyle = ring.color;
    g2.lineWidth = ring.w;
    g2.beginPath(); g2.ellipse(ring.ex, ring.ey, ring.rx, ring.ry, 0, 0, Math.PI); g2.stroke();
    g2.restore();
  }
  if (!S.photoMode) tag(px, py - H - 8 * K, '🏮 붉은 초롱 귀신', '#ff9a6a');
  /* 달구에게 짖혀 겁먹은 초롱 — 머리 위에 💦 */
  if ((y.f || 0) > 0) {
    g2.save();
    const bob2 = Math.sin(now / 180) * 2.2;
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.font = '900 ' + (17 * K).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g2.shadowColor = 'rgba(0,0,0,.7)';
    g2.shadowBlur = 6;
    g2.fillText('💦', px + H * 0.30, py - H - 24 * K + bob2);
    g2.restore();
  }
}

/* ── v44 : 초롱 귀신의 불씨 탄환 — 주황빛 불뿜이 + 꼬리가 실시간으로 날아간다 ── */
function drawLanternShots(now) {
  const shots = S.lanternShots || [];
  if (!shots.length) return;
  const K = Math.max(0.85, ZOOM);
  for (const sh of shots) {
    const age = Math.max(0, (now - (sh.recvT || now)) / 1000);
    const x = sh.x + sh.vx * age, y = sh.y + sh.vy * age;
    const px = sx(x), py = sy(y);
    if (px < -70 || px > VW + 70 || py < -70 || py > VH + 70) continue;
    const ang = Math.atan2(sh.vy, sh.vx);
    const flick = 0.85 + 0.15 * Math.sin(now / 45 + x * 0.05);
    g2.save();
    g2.translate(px, py);
    g2.rotate(ang);
    g2.globalCompositeOperation = 'lighter';
    /* 바깥 발광 */
    const gr = g2.createRadialGradient(0, 0, 1, 0, 0, 26 * K);
    gr.addColorStop(0, 'rgba(255,214,120,.85)');
    gr.addColorStop(0.35, 'rgba(255,110,40,.55)');
    gr.addColorStop(1, 'rgba(255,50,10,0)');
    g2.fillStyle = gr;
    g2.beginPath(); g2.arc(0, 0, 26 * K, 0, 7); g2.fill();
    /* 꼬리 불꽃 세 갈래 (−x 방향으로 꼬리) */
    for (let i = 0; i < 3; i++) {
      const len = (26 + i * 9) * K * flick;
      const wob = Math.sin(now / 60 + i * 1.7 + x * 0.03) * 4 * K;
      g2.fillStyle = i === 0 ? 'rgba(255,236,170,.85)' : i === 1 ? 'rgba(255,120,40,.6)' : 'rgba(200,40,14,.4)';
      g2.beginPath();
      g2.moveTo(-4 * K, -6 * K + i * 0.5);
      g2.quadraticCurveTo(-len * 0.55, wob, -len, wob * 0.4);
      g2.quadraticCurveTo(-len * 0.5, -wob, -4 * K, 6 * K);
      g2.closePath(); g2.fill();
    }
    /* 불씨 핵 */
    g2.fillStyle = 'rgba(255,150,60,.9)';
    g2.beginPath(); g2.arc(-1 * K, 0, 8.5 * K, 0, 7); g2.fill();
    g2.fillStyle = 'rgba(255,246,220,.98)';
    g2.beginPath(); g2.arc(0, 0, 5 * K, 0, 7); g2.fill();
    g2.restore();
  }
}

/* ── 👻 투명 지속 카운터 : v19 : 화면 상단이 아니라 하단 '안전·위험 구역' 배지 바로 위 ── */
function hudSkillBadgeY(hh) {
  /* 배지는 화면 아래 가운데(bottom 8px, 높이 ~38px) — 그 바로 위부터 쌍으로 쌓는다 */
  return Math.max(70, VH - 54 - hh / 2);
}
function drawInvisCounter(now) {
  if (S.scene !== 'out' || !S.invisUntil) return;
  const left = S.invisUntil - performance.now();
  if (left <= 0) return;
  const sec = Math.max(1, Math.ceil(left / 1000));
  const p = clamp(left / 5000, 0, 1);
  const K = Math.max(0.9, Math.min(1.3, VW / 430));
  const w = 172 * K, hh = 64 * K;
  const cx = VW / 2, cy = hudSkillBadgeY(hh);
  g2.save();
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  g2.fillStyle = 'rgba(8,20,26,.66)';
  roundRect(cx - w / 2, cy - hh / 2, w, hh, 16 * K); g2.fill();
  g2.strokeStyle = 'rgba(140,240,255,.58)';
  g2.lineWidth = 1.6;
  roundRect(cx - w / 2, cy - hh / 2, w, hh, 16 * K); g2.stroke();
  g2.shadowColor = 'rgba(110,235,255,.9)';
  g2.shadowBlur = 16 * K;
  g2.fillStyle = '#dcffff';
  g2.font = '900 ' + (28 * K).toFixed(1) + 'px "Arial Black","Noto Sans KR",sans-serif';
  g2.fillText('👻 ' + sec + '초', cx, cy - 7 * K);
  g2.shadowBlur = 0;
  const bw = w - 26 * K, bx = cx - bw / 2, by = cy + 19 * K;
  g2.fillStyle = 'rgba(255,255,255,.16)';
  roundRect(bx, by, bw, 5 * K, 3 * K); g2.fill();
  g2.fillStyle = 'rgba(120,236,255,.92)';
  roundRect(bx, by, Math.max(2, bw * p), 5 * K, 3 * K); g2.fill();
  g2.restore();
}

/* ═══════════ v18 : 안전지대 방향 화살표(나침반) · 별 콤보 · 질풍 ═══════════ */

/* 안전지대가 화면 밖이면 가장자리에 황금 화살표 + 거리 */
function drawSafeArrow(now) {
  if (S.scene !== 'out' || !S.me || !OMAP.safe) return;
  const SZ = OMAP.safe;
  const cx = sx(SZ.cx), cy = sy(SZ.cy);
  /* 결계 타원의 일부라도 화면에 걸치면 굳이 화살표를 띄우지 않는다 */
  const rrx = (SZ.rx || SZ.r) * ZOOM, rry = (SZ.ry || SZ.r) * ZOOM;
  if (cx + rrx > 0 && cx - rrx < VW && cy + rry > 0 && cy - rry < VH) return;
  const dx0 = cx - VW / 2, dy0 = cy - VH / 2;
  const d = Math.hypot(dx0, dy0) || 1;
  const ux = dx0 / d, uy = dy0 / d;
  const hw = VW / 2 - 62, hh = VH / 2 - 110;
  const t = Math.min(Math.abs(hw / (ux || 1e-6)), Math.abs(hh / (uy || 1e-6)));
  /* 오른쪽은 스킬 버튼(폭 60+여백) 자리를 비워 둔다 */
  const ax = clamp(VW / 2 + ux * t, 46, VW - 110);
  const ay = clamp(VH / 2 + uy * t, 84, VH - 132);
  const dist = Math.hypot(SZ.cx - S.me.x, SZ.cy - S.me.y);
  const m = Math.max(1, Math.round(dist / 10));
  const K = Math.max(0.85, Math.min(1.25, VW / 430));
  const pulse = 0.72 + 0.28 * Math.sin(now / 320);
  g2.save();
  g2.translate(ax, ay);
  /* 둥근 판 */
  g2.fillStyle = 'rgba(26,16,6,.72)';
  g2.strokeStyle = 'rgba(255,214,130,' + (0.55 + 0.3 * pulse).toFixed(2) + ')';
  g2.lineWidth = 1.8 * K;
  g2.shadowColor = 'rgba(255,198,96,.85)';
  g2.shadowBlur = 14 * K;
  g2.beginPath(); g2.arc(0, 0, 20 * K, 0, 7); g2.fill(); g2.stroke();
  g2.shadowBlur = 0;
  /* 방향 화살표 */
  g2.rotate(Math.atan2(uy, ux));
  g2.fillStyle = 'rgba(255,228,150,' + pulse.toFixed(2) + ')';
  g2.beginPath();
  g2.moveTo(13 * K, 0);
  g2.lineTo(1 * K, -8.5 * K);
  g2.lineTo(4 * K, 0);
  g2.lineTo(1 * K, 8.5 * K);
  g2.closePath();
  g2.fill();
  g2.restore();
  /* 글자 : 안전지대 · 거리 */
  g2.save();
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  g2.font = '900 ' + (11 * K).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
  const ty = ay + 32 * K;
  g2.fillStyle = 'rgba(8,10,16,.66)';
  const tw = 62 * K, th = 17 * K;
  roundRect(ax - tw / 2, ty - th / 2, tw, th, 8 * K); g2.fill();
  g2.fillStyle = 'rgba(255,238,186,.96)';
  g2.fillText('🛡 ' + m + 'm', ax, ty + 0.5);
  g2.restore();
}

/* 별 연속 획득 : 4.5초 안에 이어 먹으면 단수가 올라간다 */
let comboN = 0, comboAt = 0;
function bumpCombo() {
  const now = performance.now();
  if (now - comboAt <= 4500) comboN += 1; else comboN = 1;
  comboAt = now;
  if (comboN >= 2) {
    S.comboPop = { n: comboN, t0: now };
    SFX.combo(comboN);
  }
}
function drawComboPop(now) {
  const c = S.comboPop;
  if (!c) return;
  const t = (now - c.t0) / 1150;
  if (t >= 1 || !S.me) { S.comboPop = null; return; }
  const K = Math.max(0.85, Math.min(1.3, VW / 430));
  const px = sx(S.me.rx), py = sy(S.me.ry) - 150 * K;   /* 머리 위 (화면 기준 높이) */
  const rise = 40 * t * K;
  const sc = t < 0.18 ? 0.6 + t / 0.18 * 0.55 : 1.15 - (t - 0.18) * 0.12;
  g2.save();
  g2.globalAlpha = t < 0.75 ? 1 : (1 - (t - 0.75) / 0.25);
  g2.translate(px, py - rise);
  g2.scale(sc, sc);
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  g2.font = '900 ' + (24 * K).toFixed(1) + 'px "Arial Black","Noto Sans KR",sans-serif';
  g2.shadowColor = 'rgba(255,214,96,.95)';
  g2.shadowBlur = 18;
  g2.lineWidth = 4 * K;
  g2.strokeStyle = 'rgba(46,20,4,.85)';
  g2.strokeText('✨ ' + c.n + '연속!', 0, 0);
  g2.fillStyle = '#fff6d2';
  g2.fillText('✨ ' + c.n + '연속!', 0, 0);
  g2.shadowBlur = 0;
  g2.font = '900 ' + (10.5 * K).toFixed(1) + 'px "Noto Sans KR",sans-serif';
  g2.lineWidth = 3 * K;
  g2.strokeStyle = 'rgba(46,20,4,.8)';
  g2.strokeText(c.n >= 5 ? '손이 엄청 빠르다!' : '좋아, 이대로!', 0, 19 * K);
  g2.fillStyle = 'rgba(255,238,186,.98)';
  g2.fillText(c.n >= 5 ? '손이 엄청 빠르다!' : '좋아, 이대로!', 0, 19 * K);
  g2.restore();
  /* 반짝이 */
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + now / 420;
    const dd = (18 + 54 * t) * K;
    const xx = px + Math.cos(a) * dd, yy = py - rise + Math.sin(a) * dd * 0.7;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(now / 190 + i));
    g2.fillStyle = 'rgba(255,244,196,' + (tw * (1 - t)).toFixed(2) + ')';
    g2.beginPath(); g2.arc(xx, yy, 2.2 * K * tw, 0, 7); g2.fill();
  }
}

/* 💨 질풍 : 발밑 바람 소용돌이 + 잔상 */
function drawGaleFx(now) {
  if (S.scene !== 'out' || !S.me) return;
  if (!S.galeUntil || performance.now() >= S.galeUntil) return;
  const left = S.galeUntil - performance.now();
  const px = sx(S.me.rx), py = sy(S.me.ry);
  const K = Math.max(0.85, ZOOM);
  g2.save();
  g2.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const ph = ((now / 260) + i * 0.33) % 1;
    const rr = (16 + 26 * ph) * K;
    const a = (0.34 * (1 - ph)).toFixed(3);
    g2.strokeStyle = 'rgba(186,240,255,' + a + ')';
    g2.lineWidth = 2.2 * K * (1 - ph * 0.6);
    g2.beginPath(); g2.ellipse(px, py - 4 * K, rr, rr * 0.42, 0, 0, 7); g2.stroke();
  }
  /* 뒤로 흐르는 바람줄 */
  const back = S.me.dir === 'left' ? 1 : S.me.dir === 'right' ? -1 : 0;
  for (let i = 0; i < 6; i++) {
    const ph = ((now / 420) + i * 0.17) % 1;
    const yy = py - (8 + i * 7) * K;
    const xx = px + back * (18 + 52 * ph) * K + Math.sin(now / 200 + i) * 4 * K;
    g2.strokeStyle = 'rgba(214,250,255,' + (0.26 * (1 - ph)).toFixed(3) + ')';
    g2.lineWidth = 1.6 * K;
    g2.beginPath();
    g2.moveTo(xx, yy);
    g2.lineTo(xx + back * 16 * K, yy);
    g2.stroke();
  }
  g2.restore();
}
/* 💨 질풍 지속 카운터 (투명 카운터와 같은 자리·같은 모양) */
function drawGaleCounter(now) {
  if (S.scene !== 'out' || !S.galeUntil) return;
  const left = S.galeUntil - performance.now();
  if (left <= 0) return;
  const sec = Math.max(1, Math.ceil(left / 1000));
  const galeMs = Number(S.galeMs) || ((Number(S.field && S.field.galeSec) || 5) * 1000);
  const p = clamp(left / galeMs, 0, 1);
  const K = Math.max(0.9, Math.min(1.3, VW / 430));
  const invisOn = !!(S.invisUntil && performance.now() < S.invisUntil);
  const w = 172 * K, hh = 64 * K;
  const cx = VW / 2;
  /* v19 : 투명 카운터가 떠 있으면 그 위에 쌓는다 (둘 다 하단 배지 바로 위) */
  const cy = invisOn ? hudSkillBadgeY(hh) - hh - 8 : hudSkillBadgeY(hh);
  g2.save();
  g2.textAlign = 'center';
  g2.textBaseline = 'middle';
  g2.fillStyle = 'rgba(8,22,30,.66)';
  roundRect(cx - w / 2, cy - hh / 2, w, hh, 16 * K); g2.fill();
  g2.strokeStyle = 'rgba(150,240,215,.58)';
  g2.lineWidth = 1.6;
  roundRect(cx - w / 2, cy - hh / 2, w, hh, 16 * K); g2.stroke();
  g2.shadowColor = 'rgba(130,255,220,.9)';
  g2.shadowBlur = 16 * K;
  g2.fillStyle = '#e6fff6';
  g2.font = '900 ' + (28 * K).toFixed(1) + 'px "Arial Black","Noto Sans KR",sans-serif';
  g2.fillText('💨 ' + sec + '초', cx, cy - 14 * K);
  g2.shadowBlur = 0;
  g2.font = '900 ' + (10 * K).toFixed(1) + 'px "Noto Sans KR",sans-serif';
  g2.fillStyle = 'rgba(206,255,240,.9)';
  g2.fillText('이동 속도 ' + (Number(S.field && S.field.galeSpeed) || 1.8) + '배', cx, cy + 6 * K);
  const bw = w - 26 * K, bx = cx - bw / 2, by = cy + 19 * K;
  g2.fillStyle = 'rgba(255,255,255,.16)';
  roundRect(bx, by, bw, 5 * K, 3 * K); g2.fill();
  g2.fillStyle = 'rgba(130,255,220,.92)';
  roundRect(bx, by, Math.max(2, bw * p), 5 * K, 3 * K); g2.fill();
  g2.restore();
}

/* ── 정예 ⚡ 벼락 도깨비 : 대상 발밑에 붉은 경고 원이 2초 동안 꽉 차오른다 ──
   v19 : 기준 원 + 안쪽부터 차오르는 바닥 원 + 진행률 링(호) + 12눈금/퍼센트로
   "0% → 100%" 가 한눈에 보이게. 2초 직전(85%↑)에는 붉게 이글거린다. */
function drawEliteCharge(y, now) {
  let tx = null, ty = null;
  if (S.me && y.tg === S.me.nick) { tx = S.me.rx; ty = S.me.ry; }
  else {
    const p = S.players && S.players.get(y.tg);
    if (p) { tx = p.rx; ty = p.ry; }
  }
  if (tx == null) return;
  const cx = sx(tx), cy = sy(ty);
  const K = Math.max(0.85, ZOOM);
  const ch = yokaiCharge(y, now);
  const R0 = 52 * K, RY = R0 * 0.46;          /* 바닥 원근감(세로 0.46) */
  const hot = clamp((ch - 0.82) / 0.18, 0, 1); /* 2초 직전 강조 */
  g2.save();
  /* 1) 기준 원 : 바늘 없는 외곽 점선 유리 */
  g2.setLineDash([6, 7]);
  g2.lineDashOffset = -(now / 70) % 26;
  g2.strokeStyle = 'rgba(255,150,120,' + (0.5 + 0.3 * hot).toFixed(3) + ')';
  g2.lineWidth = 1.6 * K;
  g2.beginPath(); g2.ellipse(cx, cy, R0, RY, 0, 0, 7); g2.stroke();
  g2.setLineDash([]);
  /* 2) 바닥 전체 빚 : 차오를수록 붉게 짙어진다 */
  const gr = g2.createRadialGradient(cx, cy, 0, cx, cy, R0);
  gr.addColorStop(0, 'rgba(255,86,44,' + (0.16 + 0.30 * ch).toFixed(3) + ')');
  gr.addColorStop(0.7, 'rgba(255,52,22,' + (0.10 + 0.22 * ch).toFixed(3) + ')');
  gr.addColorStop(1, 'rgba(255,36,12,0)');
  g2.fillStyle = gr;
  g2.beginPath(); g2.ellipse(cx, cy, R0 * 0.94, RY * 0.94, 0, 0, 7); g2.fill();
  /* 3) 안쪽부터 바깥으로 차오르는 원 (반지름이 커진다) */
  const fr = Math.pow(ch, 0.72);
  if (fr > 0.01) {
    const fg = g2.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, R0 * fr));
    fg.addColorStop(0, 'rgba(255,120,70,' + (0.30 + 0.34 * ch).toFixed(3) + ')');
    fg.addColorStop(0.65, 'rgba(255,70,34,' + (0.22 + 0.26 * ch).toFixed(3) + ')');
    fg.addColorStop(1, 'rgba(255,44,18,' + (0.10 + 0.18 * ch).toFixed(3) + ')');
    g2.fillStyle = fg;
    g2.beginPath(); g2.ellipse(cx, cy, R0 * fr, RY * fr, 0, 0, 7); g2.fill();
    g2.strokeStyle = 'rgba(255,196,150,' + (0.35 + 0.45 * ch).toFixed(3) + ')';
    g2.lineWidth = 1.4 * K;
    g2.beginPath(); g2.ellipse(cx, cy, R0 * fr, RY * fr, 0, 0, 7); g2.stroke();
  }
  /* 4) 진행률 링 : 12시 방향에서 시계 방향으로 두꺼운 호가 차오른다 */
  g2.save();
  g2.translate(cx, cy);
  g2.scale(1, 0.46);                        /* 바닥 원근감에 맞춘 원 */
  const a0 = -Math.PI / 2;
  const a1 = a0 + Math.PI * 2 * Math.max(0.001, ch);
  g2.lineCap = 'butt';
  /* 바탕 링 */
  g2.strokeStyle = 'rgba(255,120,90,.20)';
  g2.lineWidth = 5.2 * K;
  g2.beginPath(); g2.arc(0, 0, R0 * 0.995, 0, Math.PI * 2); g2.stroke();
  /* 차오르는 호 */
  g2.strokeStyle = 'rgba(255,66,30,.92)';
  g2.lineWidth = (6.2 + 1.6 * hot) * K;
  g2.beginPath(); g2.arc(0, 0, R0 * 0.995, a0, a1); g2.stroke();
  g2.strokeStyle = 'rgba(255,214,168,' + (0.55 + 0.4 * hot).toFixed(3) + ')';
  g2.lineWidth = 1.8 * K;
  g2.beginPath(); g2.arc(0, 0, R0 * 0.88, a0, a1); g2.stroke();
  /* 머리(현재 진행 지점) 불빚 */
  if (ch > 0.02 && ch < 0.995) {
    const hx = Math.cos(a1) * R0 * 0.995, hy = Math.sin(a1) * R0 * 0.995;
    g2.fillStyle = 'rgba(255,236,210,.95)';
    g2.beginPath(); g2.arc(hx, hy, (2.6 + 1.8 * hot) * K, 0, 7); g2.fill();
  }
  /* 12눈금 */
  g2.lineWidth = 1.6 * K;
  for (let i = 0; i < 12; i++) {
    const a = a0 + (i / 12) * Math.PI * 2;
    const on = (i / 12) <= ch + 0.0001;
    g2.strokeStyle = on ? 'rgba(255,226,190,.85)' : 'rgba(255,150,120,.32)';
    g2.beginPath();
    g2.moveTo(Math.cos(a) * R0 * 1.02, Math.sin(a) * R0 * 1.02);
    g2.lineTo(Math.cos(a) * R0 * 1.14, Math.sin(a) * R0 * 1.14);
    g2.stroke();
  }
  g2.restore();
  /* 5) 2초 직전 : 테두리가 이글거리고 바깥 파장 링 */
  if (hot > 0) {
    const wob = 0.6 + 0.4 * Math.sin(now / 60);
    g2.strokeStyle = 'rgba(255,196,166,' + (hot * 0.85).toFixed(3) + ')';
    g2.lineWidth = (2.2 + 2.6 * hot) * K;
    g2.shadowColor = 'rgba(255,60,24,.95)';
    g2.shadowBlur = 18 * K * hot;
    g2.beginPath(); g2.ellipse(cx, cy, R0 * (1 + 0.035 * wob), RY * (1 + 0.035 * wob), 0, 0, 7); g2.stroke();
    g2.shadowBlur = 0;
    const ring = 1 + (0.22 * ((now / 520) % 1));
    g2.globalAlpha = hot * (1 - ((now / 520) % 1));
    g2.strokeStyle = 'rgba(255,80,40,.9)';
    g2.lineWidth = 2 * K;
    g2.beginPath(); g2.ellipse(cx, cy, R0 * ring, RY * ring, 0, 0, 7); g2.stroke();
    g2.globalAlpha = 1;
  }
  /* 6) 퍼센트 : 발밑 오른쪽에 작게 (0% → 100%) */
  g2.textAlign = 'left';
  g2.textBaseline = 'middle';
  g2.font = '900 ' + (12 * K).toFixed(1) + 'px "Arial Black","Noto Sans KR",sans-serif';
  const pct = Math.round(ch * 100) + '%';
  const tx0 = cx + R0 * 1.06, ty0 = cy - RY * 0.1;
  g2.fillStyle = 'rgba(10,4,2,.62)';
  roundRect(tx0 - 3 * K, ty0 - 9 * K, (26 + 3 * String(pct).length) * K, 18 * K, 7 * K);
  g2.fill();
  g2.fillStyle = hot > 0 ? 'rgba(255,232,214,.98)' : 'rgba(255,206,180,.95)';
  g2.fillText(pct, tx0 + 3 * K, ty0 + 0.5 * K);
  g2.restore();
}

/* ── 정예의 낙뢰 : 하늘에서 붉은 번개 + 지면 충격파 + 감전 스파크 ── */
function drawStrikeFx(now) {
  if (!S.strikeFx || !S.strikeFx.length) return;
  const keep = [];
  for (const st of S.strikeFx) {
    const t = (now - st.t0) / 620;
    if (t >= 1) continue;
    keep.push(st);
    const K = Math.max(0.85, ZOOM);
    const cx = sx(st.x), cy = sy(st.y);
    g2.save();
    /* 하늘에서 내려오는 붉은 번개 줄기 */
    if (t < 0.42) {
      const a = 1 - t / 0.42;
      g2.globalCompositeOperation = 'lighter';
      for (let pass = 0; pass < 2; pass++) {
        g2.strokeStyle = pass ? 'rgba(255,236,214,' + (0.92 * a).toFixed(3) + ')' : 'rgba(255,70,40,' + (0.75 * a).toFixed(3) + ')';
        g2.lineWidth = (pass ? 2.6 : 8) * K;
        g2.lineJoin = 'round';
        g2.beginPath();
        let ly = -40;
        g2.moveTo(cx + Math.sin(st.seed) * 24, ly);
        for (let i = 1; i <= 7; i++) {
          ly = (cy - 10) * (i / 7) - 30 * (1 - i / 7);
          const jitter = (i === 7 ? 0 : Math.sin(st.seed * 3.1 + i * 2.3) * 26 - 13);
          g2.lineTo(cx + jitter * (1 - i / 9), cy - (cy + 40) * (1 - i / 7));
        }
        g2.stroke();
      }
    }
    /* 지면 충격파 고리 */
    const rr = (16 + 120 * t) * K;
    g2.strokeStyle = 'rgba(255,88,52,' + (0.85 * (1 - t)).toFixed(3) + ')';
    g2.lineWidth = Math.max(1, (5 - 3.4 * t) * K);
    g2.beginPath(); g2.ellipse(cx, cy, rr, rr * 0.42, 0, 0, 7); g2.stroke();
    g2.strokeStyle = 'rgba(255,214,170,' + (0.55 * (1 - t)).toFixed(3) + ')';
    g2.lineWidth = Math.max(1, 1.6 * K);
    g2.beginPath(); g2.ellipse(cx, cy, rr * 0.62, rr * 0.26, 0, 0, 7); g2.stroke();
    /* 감전 스파크 */
    g2.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const a0 = st.seed + i * 0.63;
      const d = rr * (0.35 + 0.5 * Math.abs(Math.sin(a0 * 2.7)));
      const x1 = cx + Math.cos(a0) * d, y1 = cy + Math.sin(a0) * d * 0.45;
      g2.strokeStyle = 'rgba(180,230,255,' + (0.8 * (1 - t)).toFixed(3) + ')';
      g2.lineWidth = Math.max(1, 1.4 * K);
      g2.beginPath();
      g2.moveTo(cx + Math.cos(a0) * rr * 0.2, cy + Math.sin(a0) * rr * 0.1);
      g2.lineTo(x1, y1);
      g2.stroke();
    }
    g2.restore();
  }
  S.strikeFx = keep;
}

function outHit(y) {
  const now = performance.now();
  /* 1.5초 무적(깜빡임) · 화면 붉은 섬광 */
  S.outInv = now + 1500;
  S.outFlash = now;
  S.outHits = Math.min(99, S.outHits + 1);
  paintOutHud();
  send({ t: 'out_hit', hits: S.outHits, kind: (y && y.kind === 'boss') ? 'boss' : 'mon' });
  SFX.pop();
  if (S.me) {
    const dx = S.me.x - (y ? y.x : S.me.x), dy = S.me.y - (y ? y.y : S.me.y);
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    /* 충돌 지점에 쨍! 파편 + 크게 튀는 -1 ⭐ */
    S.outFx = S.outFx || [];
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 90 + Math.random() * 190;
      S.outFx.push({ x: S.me.rx, y: S.me.ry - 60, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t0: now, life: 380 + Math.random() * 260,
        c: i % 3 === 0 ? '255,196,96' : i % 3 === 1 ? '255,92,60' : '255,244,220' });
    }
    const dmg = Math.max(1, (y && y.kind === 'boss') ? ((S.field && S.field.bossStar) || 2) : ((S.field && S.field.monStar) || 1));
    S.outPop = { txt: '-' + dmg + ' ⭐', t0: now, x: S.me.rx, y: S.me.ry - 150 };
    /* 2) 서로 넉백 : 순간이동 대신 0.28초 감속(ease-out) 슬라이드로
          플레이어 75px · 요괴 55px 가 서로 반대 방향으로 미끄러진다.
          이동은 updateKnock() 이 프레임마다 조금씩 옮기며 벽·강물·안전구역을 검사한다. */
    S.outKnock = {
      t0: now, dur: 280,
      ux, uy,
      pDist: 75, yDist: 55,
      pDone: 0, yDone: 0,
      y: y || null, pBlocked: false, yBlocked: false
    };
    /* 충돌 직후 0.2초는 조이스틱 입력을 받지 않는다 (넉백이 조작에 묻히지 않게) */
    S.outLock = now + 200;
    /* 가벼운 화면 흔들림 */
    S.shakeT0 = now; S.shakeDur = 320; S.shakeAmp = 7;
    S.target = null;
    if (y) {
      /* 넉백이 도는 동안 요괴는 제자리에서 밀려나기만 한다 (바로 다시 달려들지 않는다) */
      y.chase = false;
      y.tx = y.x; y.ty = y.y;
      y.next = now + 1400 + 280;
      y.walking = false;
      y.step = 0;
    }
  }
  toast('💥 ' + ((y && (y.kind === 'boss' || y.kind === 'elite')) ? '⚡ 벼락 도깨비에게 닿았어!' : '그림자 요괴에게 닿았어!') + ' 별을 잃었어요');
}

/* ── 넉백 슬라이드 ──
   충돌 순간순간이 아니라 0.28초 동안 ease-out 으로 부드럽게 미끄러진다.
   한 번에 조금씩(5px 이하) 옮기며 매 스텝 벽·강물·안전구역을 검사해 뚫고 나가지 않는다. */
function slideBy(ent, ux, uy, dist, ok) {
  let moved = 0;
  while (dist - moved > 0.0001) {
    const st = Math.min(5, dist - moved);
    const nx = ent.x + ux * st, ny = ent.y + uy * st;
    if (!ok(nx, ny)) break;
    ent.x = nx; ent.y = ny;
    moved += st;
  }
  return moved;
}
function updateKnock(now) {
  const K = S.outKnock;
  if (!K) return;
  const p = clamp((now - K.t0) / K.dur, 0, 1);
  /* ease-out : 처음엔 빠르게 튕겨 나가고 끝으로 갈수록 미끄러지며 멈춘다 */
  const ease = 1 - Math.pow(1 - p, 3);
  if (S.me && !K.pBlocked) {
    const want = K.pDist * ease - K.pDone;
    const got = slideBy(S.me, K.ux, K.uy, want, (x, y) => walkable(x, y));
    K.pDone += got;
    if (got < want - 0.001) K.pBlocked = true;   /* 벽·물·지도 끝 */
    S.me.walking = p < 1;
  }
  const y = K.y;
  if (y && !K.yBlocked) {
    const want = K.yDist * ease - K.yDone;
    const got = slideBy(y, -K.ux, -K.uy, want, (x, yy) => walkableR(x, yy, 15) && !inSafeZone(x, yy));
    K.yDone += got;
    if (got < want - 0.001) K.yBlocked = true;
    y.tx = y.x; y.ty = y.y;
  }
  if (p >= 1 || (K.pBlocked && (!y || K.yBlocked))) S.outKnock = null;
}

/* ── 하쿠에게 말 걸기 ── */
function hakuHit(wx, wy) {
  if (!S.me) return null;
  const cands = [];
  const hk = S.players.get('하쿠');
  if (hk) cands.push(hk);
  const hb = S.bots.get('haku');
  if (hb) cands.push(hb);
  for (const c of cands) {
    if (wx > c.rx - 48 && wx < c.rx + 48 && wy > c.ry - 196 && wy < c.ry + 18) return c;
  }
  return null;
}
const HAKU_NIGHT = ['밤이 깊었어. 창밖 기차 소리가 들리지?', '이 시간엔 다실이 제일 조용해.', '늦게까지 깨어 있으면 요괴가 좋아한단다.']; const HAKU_DAY = ['오늘은 바깥이 밝구나. 별을 모으기 좋은 날이야.', '차 한 잔 하고 갈래?', '심심하면 나한테 말을 걸어.']; const HAKU_DUSK = ['해가 지고 있어. 노을이 예쁘지?', '저녁에는 기차가 자주 지나가.']; const HAKU_TIPS = ['별이 5개만 모으면 바깥으로 나갈 수 있어.', '밤 거리 위 황금 별은 3개씩 줘. 대신 요괴가 많아.', '별 30개를 모으면 비밀 가구가 열려.', '이름을 잊으면 돌아갈 길도 잊는단다.']; const HAKU_RAIN = ['비가 오네. 창밖 바다가 더 깊어 보여.', '비 오는 날엔 요괴도 조용해.']; const HAKU_SNOW = ['눈이 와! 다실이 따뜻해 보이지?'];
function hakuSay(txt, ms) {
  const t = txt || '';
  const ent = S.players.get('하쿠') || S.bots.get('haku');
  if (ent) ent.bubble = { txt: t, until: performance.now() + (ms || 4600) };
  else toast(t);
}
function talkHaku() {
  const h = new Date().getHours();
  let line;
  if (SKY.wx === 'rain') line = HAKU_RAIN[Math.floor(Math.random() * HAKU_RAIN.length)];
  else if (SKY.wx === 'snow') line = HAKU_SNOW[0];
  else if (h >= 22 || h < 6) line = HAKU_NIGHT[Math.floor(Math.random() * HAKU_NIGHT.length)];
  else if (h >= 17) line = HAKU_DUSK[Math.floor(Math.random() * HAKU_DUSK.length)];
  else line = HAKU_DAY[Math.floor(Math.random() * HAKU_DAY.length)];
  if ((S.myStars || 0) < 10) line += ' ' + HAKU_TIPS[0];
  else if (Math.random() < 0.55) line += ' ' + HAKU_TIPS[Math.floor(Math.random() * HAKU_TIPS.length)];
  hakuSay(line, 5600);
}

/* ── 오프닝 튜토리얼 ── */
const TUT_SOMI = [
  { say: '.....?', rep: ['응?'] },
  { say: '넌... 누구지? 여기에 어떻게 들어왔어?', rep: [{ txt: '난.. 아빠가 채팅방을 만들어줘서 들어왔어..' }, { txt: '미안. 나갈게 ㅠㅠ', act: 'leave' }] },
  { say: '뭐? 아빠가 널 이곳으로 보냈다고? 넌 누구지?', rep: ['난.. 이솜이야. 초등학교 다녀.'] },
  { say: '네가 어떻게 이곳에 왔는지는 모르겠지만...', rep: ['응..'] },
  { say: '이곳은 인간이 올 수 있는 곳이 아니야.', rep: ['헉.. 진짜..?'] },
  { say: '나는 하쿠라고 해. 두려워하지 마. 나는 네 편이야.', rep: ['고마워ㅠ'] },
  { say: '중요한 걸 말해 줄게. 잘 기억해.', rep: ['뭔데?'] },
  { say: '너의 이름을 절대 잃어버리면 안 돼.', rep: ['응. 알았어!'] },
  { say: '이름을 빼앗기면 돌아가는 길을 찾을 수 없어.', rep: ['응. 알았어!'] },
  { say: '네가 누구인지 잊지 마.', rep: ['응!'] }
];
const TUT_GEN = [
  { say: '.....?', rep: ['응?'] },
  { say: '넌... 누구지? 여기에 어떻게 들어왔어?', rep: [{ txt: '난.. 솜이한테 초대를 받았어...' }, { txt: '미안. 나갈게 ㅠㅠ', act: 'leave' }] },
  { say: '초대를 받았다고? 솜이와는 어떤 사이야?', input: true },
  { say: (rel) => '아하, 솜이의 ' + rel + ' 사이구나.', rep: ['응..'] },
  { say: '혹시.. 우리 서로 본 적이 있나?', rep: ['아니. 처음보는데..'] },
  { say: '한 번 만난 인연은 잊혀지는 것이 아니라, 잊고 있을 뿐이야.', rep: ['응..'] },
  { say: '난, 솜이를 지키고 있는 하쿠라고 해.', rep: ['응. 안녕.'] },
  { say: '그런데, 이곳은 인간이 올 수 있는 곳이 아니야.', rep: ['헉.. 진짜..?'] },
  { say: '두려워하지 마. 나는 네 편이야.', rep: ['고마워ㅠ'] },
  { say: '중요한 걸 말해 줄게. 잘 기억해.', rep: ['뭔데?'] },
  { say: '너의 이름을 절대 잃어버리면 안 돼.', rep: ['응. 알았어!'] },
  { say: '이름을 빼앗기면 돌아가는 길을 찾을 수 없어.', rep: ['응. 알았어!'] },
  { say: '네가 누구인지 잊지 마.', rep: ['응!'] }
];
function tutList() { return S.tutKind === 'somi' ? TUT_SOMI : TUT_GEN; }
function hasJong(s) {
  const t = String(s || '').trim();
  if (!t) return false;
  const c = t.charCodeAt(t.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return false;
  return (c - 0xac00) % 28 !== 0;
}
function maybeTutorial() {
  if (S.role === 'haku' || S.role === 'ai') return;
  tutStart(S.role === 'somi' ? 'somi' : 'gen', {});
}
function tutStart(kind, opts) {
  const el = $('#tut');
  if (!el) return;
  S.tutKind = kind;
  S.tutStep = 0;
  S.tutPreview = !!(opts && opts.preview);
  $('#tutArt').style.backgroundImage = 'url("' + (typeof SOMI_HAKU_FACE === 'string' ? SOMI_HAKU_FACE : '') + '")';
  $('#tutArt').classList.remove('on');
  $('#tutSay').textContent = '';
  $('#tutReplies').innerHTML = '';
  $('#tutReplies').classList.remove('on');
  $('#tutSkip').classList.toggle('hidden', !S.tutPreview);
  el.classList.remove('hidden');
  void el.offsetWidth;
  setTimeout(() => $('#tutArt').classList.add('on'), 60);
  setTimeout(() => tutSayScene(0, 1000), 1600);
}
function tutSayScene(i, delay) {
  const list = tutList();
  const sc = list[i];
  if (!sc) { tutFinish(); return; }
  S.tutStep = i;
  const box = $('#tutReplies');
  box.classList.remove('on');
  box.innerHTML = '';
  $('#tutSay').textContent = typeof sc.say === 'function' ? sc.say(S.tutRel || '친구') : sc.say;
  setTimeout(() => { if (S.tutStep === i) tutRenderReplies(sc); }, Math.max(0, delay || 1000));
}
function tutRenderReplies(sc) {
  const box = $('#tutReplies');
  if (!box) return;
  box.innerHTML = '';
  if (sc.input) {
    const row = document.createElement('div');
    row.className = 'tutInputRow';
    const pre = document.createElement('span');
    pre.textContent = '응.. 나는 솜이의';
    const inp = document.createElement('input');
    inp.maxLength = 12;
    inp.placeholder = '친구, 할머니, 이모 등 입력';
    inp.value = S.tutRel || '';
    const suf = document.createElement('span');
    suf.className = 'tutSuf';
    suf.style.marginLeft = '-2px';
    const upd = () => { suf.textContent = (hasJong(inp.value) ? '이야.' : '야.'); };
    inp.addEventListener('input', () => { upd(); err.textContent = ''; });
    upd();
    const err = document.createElement('div');
    err.className = 'tutErr';
    const go = document.createElement('button');
    go.className = 'tutGo';
    go.textContent = '이렇게 말할게';
    go.addEventListener('click', () => {
      const v = inp.value.trim();
      if (!v) { err.textContent = '솜이와의 관계를 적어 주세요.'; inp.focus(); return; }
      S.tutRel = v;
      tutAdvance();
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
    const say = document.createElement('span');
    say.style.cssText = 'display:inline-flex;align-items:center;gap:0;flex:1;min-width:140px';
    say.appendChild(inp);
    say.appendChild(suf);
    row.appendChild(pre); row.appendChild(say);
    row.appendChild(err); row.appendChild(go);
    box.appendChild(row);
    setTimeout(() => { try { inp.focus(); } catch (e) {} }, 60);
  } else {
    (sc.rep || ['응?']).forEach((r) => {
      const rep = typeof r === 'string' ? { txt: r } : r;
      const b = document.createElement('button');
      b.textContent = rep.txt;
      b.addEventListener('click', () => {
        if (rep.act === 'leave') { tutQuit(); return; }
        tutAdvance();
      });
      box.appendChild(b);
    });
  }
  requestAnimationFrame(() => box.classList.add('on'));
}
function tutAdvance() {
  const list = tutList();
  if (S.tutStep >= list.length - 1) tutFinish();
  else tutSayScene(S.tutStep + 1, 1000);
}
function tutFinish() {
  const el = $('#tut');
  if (!el || el.classList.contains('hidden')) return;
  el.classList.add('hidden');
  $('#tutArt').classList.remove('on');
  if (S.tutPreview) {
    S.tutPreview = false;
    toast('미리보기를 마쳤어요');
    return;
  }
  S.tut = 1;
  send({ t: 'tut_done', rel: S.tutRel || '' });
  toast('이제 다실로 들어왔어요 🏮');
}
function tutQuit() {
  if (S.tutPreview) { tutFinish(); return; }
  const el = $('#tut');
  if (el) el.classList.add('hidden');
  S.logout = true;
  S.joined = false;
  try { send({ t: 'bye' }); } catch (e) {}
  try { S.ws && S.ws.close(); } catch (e) {}
  try { localStorage.removeItem('somi.profile'); } catch (e) {}
  setTimeout(() => location.reload(), 260);
}
$('#tutSkip').addEventListener('click', () => { if (S.tutPreview) tutFinish(); });

/* ── 하쿠 관리 : 오프닝 제어 ── */
function renderTutAdmin() {
  const box = $('#tutUserList');
  if (!box) return;
  box.innerHTML = '';
  const list = (S.adminUsers || []).filter((u) => u.role !== 'haku');
  if (!list.length) {
    const p = document.createElement('p');
    p.className = 'modalSub';
    p.textContent = '아직 이용자가 없어요.';
    box.appendChild(p);
    return;
  }
  list.forEach((u) => {
    const d = document.createElement('div');
    d.className = 'li';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = (u.role === 'somi' ? '👑 ' : '') + u.nick;
    const st = document.createElement('span');
    st.className = 'zz';
    st.textContent = (u.tut ? '오프닝 봤음' : '오프닝 전') + (u.rel ? ' · 솜이의 ' + u.rel : '');
    const b = document.createElement('button');
    b.textContent = '초기화';
    b.addEventListener('click', () => {
      send({ t: 'tut_reset', nick: u.nick });
      $('#tutMsg').textContent = u.nick + '의 오프닝을 처음부터 다시 볼 수 있게 했어요';
    });
    d.appendChild(nm); d.appendChild(st); d.appendChild(b);
    box.appendChild(d);
  });
}
$('#tutPrevSomi').addEventListener('click', () => { $('#admin').classList.add('hidden'); tutStart('somi', { preview: true }); });
$('#tutPrevGen').addEventListener('click', () => { $('#admin').classList.add('hidden'); tutStart('gen', { preview: true }); });
$('#somiReset').addEventListener('click', () => {
  const somi = (S.adminUsers || []).find((u) => u.role === 'somi');
  if (!somi) { $('#tutMsg').textContent = '지금은 주인공 계정이 없어요. [캐릭터 생성]에서 처음부터 시작할 수 있어요.'; return; }
  askConfirm('👑 ' + somi.nick + ' 계정을 삭제할까요?', '주인공의 계정과 캐릭터가 지워지고, 다음에 [캐릭터 생성]에서 [주인공 이솜이 맞나요?] 첫 질문부터 다시 시작해요. 되돌릴 수 없어요.', () => send({ t: 'admin_user_del', nick: somi.nick, resetSomi: 1 }));
});

/* ── 가상 조이스틱 ── */
(function joystick() {
  const el = $('#joy');
  const knob = $('#joyKnob');
  if (!el || !knob) return;
  const setKnob = (dx, dy) => { knob.style.transform = 'translate(-50%,-50%) translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)'; };
  const move = (e) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const R = r.width * 0.34;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    setKnob(dx, dy);
    S.joy.x = dx / R;
    S.joy.y = dy / R;
    S.joy.on = d > R * 0.18;
    if (S.joy.on) S.target = null;
  };
  const reset = () => { S.joyId = null; S.joy.x = 0; S.joy.y = 0; S.joy.on = false; setKnob(0, 0); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); S.joyId = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch (err) {} BGM.unlock(); move(e); });
  el.addEventListener('pointermove', (e) => { if (S.joyId !== e.pointerId) return; move(e); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => el.addEventListener(ev, (e) => { if (S.joyId === e.pointerId || ev !== 'pointermove') reset(); }));
  window.addEventListener('blur', reset);
})();

/* ── 기념사진 찰칵 ── */
function takePhoto() {
  if (!S.me) return;
  const hides = ['#top', '#countsBar', '#chatPanel', '#joy', '#outBar', '#toast', '#bubbles', '#boardTag', '#trainMsg', '#aiVisitBox'];
  const state = [];
  hides.forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    state.push([el, el.classList.contains('hidden')]);
    el.classList.add('hidden');
  });
  setTimeout(() => {
    resize();
    S.photoMode = true;
    draw(performance.now());
    let url = '';
    try { url = canvas.toDataURL('image/png'); } catch (e) { url = ''; }
    S.photoMode = false;
    draw(performance.now());
    state.forEach(([el, wasHidden]) => { if (!wasHidden) el.classList.remove('hidden'); });
    resize();
    if (!url) { toast('사진을 만들지 못했어요'); return; }
    S.photoData = url;
    $('#photoImg').src = url;
    $('#photoMsg').textContent = '방과 캐릭터만 담았어요';
    $('#photo').classList.remove('hidden');
  }, 90);
}
$('#btnPhoto').addEventListener('click', takePhoto);
$('#photoClose').addEventListener('click', () => $('#photo').classList.add('hidden'));
$('#photoSave').addEventListener('click', () => {
  if (!S.photoData) return;
  try {
    const a = document.createElement('a');
    a.href = S.photoData;
    a.download = 'somi-' + new Date().toISOString().slice(0, 10) + '.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    $('#photoMsg').textContent = '저장했어요. 사진첩을 확인해 주세요 (안 되면 길게 눌러 저장)';
  } catch (e) {
    $('#photoMsg').textContent = '이 화면에서는 길게 눌러 저장해 주세요';
  }
});


/* ═══════════════════════════════════════════════════════════════
   v16 : 보스 방망이 연출 · 기차 10초 예고 · 소환 캐릭터 상호작용 ·
         방석 앉기 · 필드스킬 상점 · AI 초대 카운트다운 · 필드 설정
   ═══════════════════════════════════════════════════════════════ */

/* ── 중간 보스 방망이 휘두르기 : 보스 → 나(또는 대상) 로 그려지는 호 ── */
function drawBossSwing(now) {
  if (!S.bossSwing || !S.bossSwing.length) return;
  const keep = [];
  for (const sw of S.bossSwing) {
    const t = (now - sw.t0) / 620;
    if (t >= 1) continue;
    keep.push(sw);
    const bx = sx(sw.x), by = sy(sw.y) - 70 * ZOOM;
    const tx = sx(sw.tx), ty = sy(sw.ty) - 30 * ZOOM;
    g2.save();
    g2.globalAlpha = 1 - t;
    g2.strokeStyle = 'rgba(255,160,90,.92)';
    g2.lineWidth = (8 - 5 * t) * Math.max(0.9, ZOOM);
    g2.lineCap = 'round';
    g2.beginPath();
    g2.moveTo(bx, by);
    g2.quadraticCurveTo((bx + tx) / 2, Math.min(by, ty) - 60 * ZOOM, tx, ty);
    g2.stroke();
    g2.strokeStyle = 'rgba(255,244,200,.75)';
    g2.lineWidth = 2.4 * Math.max(0.9, ZOOM);
    g2.stroke();
    /* 맞은 자리 충격 링 */
    const rr = (10 + 70 * t) * Math.max(0.9, ZOOM);
    g2.strokeStyle = 'rgba(255,120,60,' + (0.8 * (1 - t)).toFixed(3) + ')';
    g2.lineWidth = 3 * (1 - t) + 1;
    g2.beginPath(); g2.ellipse(tx, ty, rr, rr * 0.55, 0, 0, 7); g2.stroke();
    g2.restore();
  }
  S.bossSwing = keep;
}

/* ── 기차 10초 전 공개 예고 ── */
let trainSoonTimer = 0;
function showTrainSoon() {
  const el = $('#trainMsg');
  if (!el || S.scene !== 'in') return;
  el.innerHTML = '🚂 기차가 곧 지나가요!<span>10초 뒤에 창밖으로 지나가요 — 창가에서 기다려요 ⭐</span>';
  el.classList.add('hidden');
  void el.offsetWidth;
  el.classList.remove('hidden');
  clearTimeout(trainSoonTimer);
  trainSoonTimer = setTimeout(() => el.classList.add('hidden'), 8200);
}

/* ── 소환 캐릭터 가까이서 터치 → 원형 버튼 메뉴 ── */
function botAt(x, y) {
  let best = null, bestD = 1e9;
  for (const b of S.bots.values()) {
    if (!b || b.sleeping) continue;
    if (b.controlled) continue;
    /* v27(16) : 달구는 몸집이 작아 정확히 눌리기 어렵다 — 손가락이 조금 빗나가도 달구로 잡히게 넓게 본다.
       (바로 옆 바닥을 눌렀을 때 '그 자리에는 옮길 수 없어요' 토스트가 먼저 뜨던 문제) */
    const dog = (b.char || b.art) === 'dalgu';
    const hw = dog ? 64 : 46, top = dog ? 158 : 150, bottom = dog ? 44 : 22;
    if (x > b.rx - hw && x < b.rx + hw && y > b.ry - top && y < b.ry + bottom) {
      const d = dist(x, y, b.rx, b.ry - (dog ? 24 : 40));
      if (d < bestD) { bestD = d; best = b; }
    }
  }
  return best;
}
/* v27(16) : 마지막으로 누른 자리 둘레의 달구 — 바닥 이동 실패(no_floor)를 달구 터치로 되돌린다 */
function dogAtTap(r) {
  const t = S.lastTap;
  if (!t || Date.now() - t.t > 5000) return null;
  let best = null, bd = Math.max(24, r || 84);
  bd = bd * bd;
  for (const b of S.bots.values()) {
    if (!b || b.sleeping || b.controlled) continue;
    if ((b.char || b.art) !== 'dalgu') continue;
    const dx = b.rx - t.x, dy = (b.ry - 20) - t.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = b; }
  }
  return best;
}
function botActions(b) {
  const art = b.char || b.art;
  if (art === 'dalgu') {
    const d = S.dog[b.id];
    const walking = !!(d && d.walk && d.walkUntil > Date.now());
    /* v26(9) : 달구 레벨업 — 최대 lv.10 */
    const up = { icon: '⬆️', label: '레벨업', act: 'levelup' };
    return walking
      ? [{ icon: '🔓', label: '목줄 해제', act: 'off' }, { icon: '🍚', label: '밥', act: 'feed', food: '밥' }, up]
      : [{ icon: '🐕', label: '산책', act: 'walk' }, { icon: '🍚', label: '밥', act: 'feed', food: '밥' }, up];
  }
  /* v36 : 코코 — 작은 벌레·꿀물을 준다 (주면 풀잎 위로 올라가 먹는다) */
  if (art === 'koko') {
    return [
      { icon: '🦗', label: '벌레', act: 'feed', food: '벌레' },
      { icon: '🍯', label: '꿀물', act: 'feed', food: '꿀물' }
    ];
  }
  if (art === 'noface') return [{ icon: '⭐', label: '별 뿌리기', act: 'star' }];
  return [];
}
/* v26(9) : 달구 레벨업 확인 카드 — 현재 수치 >> 레벨업 후 수치를 보여 주고 별을 쓴다
   v42 : 관리자(하쿠)는 별이 0개여도 무료로 레벨업 — 별 부족 안내 없이 [레벨업] 버튼이 바로 동작 */
function isAdminMe() {
  return S.role === 'haku' || S.role === 'admin'
    || (S.me && (S.me.role === 'haku' || S.me.role === 'admin' || S.me.nick === '하쿠'));
}
function showDogLevel(b) {
  const lv = dogLvOf(b);
  if (lv >= 10) { toast('🐕 달구는 이미 최고 레벨(lv.10)이에요'); return; }
  const cfg = dogLvCfg();
  const cost = Math.max(1, Math.min(99, Number(cfg.cost[lv - 1]) || 3));
  const curSp = Number(cfg.speed[lv - 1]) || 175, nextSp = Number(cfg.speed[lv]) || curSp;
  const curRg = Number(cfg.range[lv - 1]) || 140, nextRg = Number(cfg.range[lv]) || curRg;
  const admin = isAdminMe();
  const have = Number(S.myStars || 0);
  const lack = admin ? 0 : Math.max(0, cost - have);
  const row = (ic, name, a, b2, unit) =>
    '<div class="cfLvRow"><span>' + ic + ' ' + name + '</span><b>' + a + '</b><u>→</u><b class="nx">' + b2 + '</b>' +
    '<em>' + unit + ' <i>+' + (b2 - a) + '</i></em></div>';
  const html =
    '<div class="cfLv">' +
      row('🏃', '이동 속도', curSp, nextSp, 'px/s') +
      row('🦮', '목줄·탐지', curRg, nextRg, 'px') +
      '<div class="cfLvCost">필요한 별 <b>' + (admin ? '무료 (관리자)' : '⭐' + cost + '개') + '</b><span>' + (admin ? '별 차감 없음' : '지금 <b>' + have + '개</b>') + '</span></div>' +
      (lack > 0 ? '<div class="cfLvLack">별이 ' + lack + '개 부족해요</div>' : '') +
      '<div class="cfLvTip">레벨이 오르면 달구가 더 빨리 따라오고, 요괴를 더 멀리서 찾아요.</div>' +
    '</div>';
  askConfirm(
    '🐕 달구 레벨업  lv.' + lv + ' → lv.' + (lv + 1),
    '',
    () => send({ t: 'dog_levelup' }),
    { yes: '레벨업', no: '취소', warm: true, bodyHtml: html }
  );
}
function closeBotMenu() {
  const el = $('#botMenu');
  if (el) { el.innerHTML = ''; el.style.pointerEvents = 'none'; }
  S.botMenu = null;
}
/* ═══════════ v36 : 가까이 다가가면 머리 위에 뜨는 밥·먹이 버튼 ═══════════
   달구는 [밥][간식], 코코는 [먹이][꿀물]. 집어 누르면 서버로 먹이를 보낸다. */
const PET_LOVE_UNIT = 30;      /* 서버 PET_LOVE_UNIT 과 같은 값 — 30 경험치마다 한 단계 */
function petLoveLv(love) {
  return Math.max(1, Math.min(10, 1 + Math.floor(Math.max(0, Number(love) || 0) / PET_LOVE_UNIT)));
}
function petNear() {
  if (!S.me || S.scene !== 'in' || S.edit || S.photoMode || S.botMenu || S.sleepSel) return null;
  const tEl = $('#tut');
  if (tEl && !tEl.classList.contains('hidden')) return null;
  let best = null, bd = 1e9;
  for (const b of S.bots.values()) {
    if (!b || b.sleeping || b.controlled) continue;
    const art = b.char || b.art;
    if (art !== 'dalgu' && art !== 'koko') continue;
    const d = dist(S.me.rx, S.me.ry, b.rx, b.ry);
    if (d > (art === 'dalgu' ? 130 : 100)) continue;
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function paintPetChip() {
  const el = $('#petChip');
  if (!el) return;
  if (performance.now() < (S.petChipHold || 0)) { el.classList.add('hidden'); return; }
  const b = petNear();
  if (!b) { el.classList.add('hidden'); el.innerHTML = ''; S.petChipId = ''; return; }
  const art = b.char || b.art;
  const sig = art + ':' + b.id;
  if (sig !== S.petChipId) {
    S.petChipId = sig;
    const acts = art === 'koko'
      ? [{ icon: '🦗', label: '먹이', act: 'feed', food: '벌레' }, { icon: '🍯', label: '꿀물', act: 'feed', food: '꿀물' }]
      : [{ icon: '🍚', label: '밥', act: 'feed', food: '밥' }, { icon: '🦴', label: '간식', act: 'feed', food: '간식' }];
    el.innerHTML = '';
    acts.forEach((a) => {
      const btn = document.createElement('button');
      btn.innerHTML = '<i>' + a.icon + '</i>' + a.label;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        send({ t: 'bot_act', id: b.id, act: a.act, food: a.food || '' });
        /* 누른 뒤 2.5초는 다시 띄우지 않는다 (연타로 여러 번 보내지 않게) */
        S.petChipHold = performance.now() + 2500;
        el.classList.add('hidden');
      });
      el.appendChild(btn);
    });
  }
  el.classList.remove('hidden');
  const x = sx(b.rx);
  const y = (b._tagY == null ? sy(b.ry) - 44 : b._tagY - 18);
  /* 화면 밖으로 나간 아이의 버튼이 가장자리에 붙어 떠 있지 않게 */
  if (x < -30 || x > VW + 30 || y < -10 || y > VH + 40) { el.classList.add('hidden'); return; }
  el.style.left = Math.round(x) + 'px';
  el.style.top = Math.round(y) + 'px';
}
function openBotMenu(b, acts, cx, cy) {
  const el = $('#botMenu');
  if (!el) return;
  el.innerHTML = '';
  el.style.pointerEvents = 'none';
  S.botMenu = { id: b.id };
  const n = acts.length;
  /* v28(18) : 버튼(지름 58px)끼리 겹치지 않게 반지름(74→96)과 각도 간격(0.52→0.74rad)을 넓히고,
     부채가 화면 밖으로 잘리지 않도록 기준점을 화면 안쪽으로 당긴다 */
  const RAD = 96, GAP_ANG = 0.74;
  const spread = n <= 1 ? 0 : Math.abs((n - 1) / 2 * GAP_ANG);
  const halfW = Math.round(Math.cos(Math.PI / 2 - spread) * RAD) + 34;
  const halfH = RAD + 60;
  const ax = clamp(cx, halfW, Math.max(halfW, VW - halfW));
  const ay = clamp(cy, halfH, Math.max(halfH, VH - 40));
  acts.forEach((a, i) => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;left:' + ax + 'px;top:' + ay + 'px;width:0;height:0;pointer-events:auto';
    const btn = document.createElement('button');
    btn.className = 'bm';
    /* 여러 개면 위쪽으로 부채 모양으로 펼친다 (v26 : 달구는 3개까지) */
    const ang = -Math.PI / 2 + (n <= 1 ? 0 : (i - (n - 1) / 2) * GAP_ANG);
    btn.style.left = Math.round(Math.cos(ang) * RAD) + 'px';
    btn.style.top = Math.round(Math.sin(ang) * RAD) + 'px';
    btn.innerHTML = a.icon + '<span>' + a.label + '</span>';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (a.act === 'levelup') { closeBotMenu(); showDogLevel(b); return; }
      send({ t: 'bot_act', id: b.id, act: a.act, food: a.food || '' });
      closeBotMenu();
    });
    wrap.appendChild(btn);
    el.appendChild(wrap);
  });
  const x = document.createElement('div');
  x.style.cssText = 'position:absolute;left:' + ax + 'px;top:' + ay + 'px;width:0;height:0;pointer-events:auto';
  const xb = document.createElement('button');
  xb.className = 'bm';
  xb.style.cssText += 'width:34px;height:34px;margin:-17px 0 0 -17px;font-size:14px;border-color:#8a7a5a;background:rgba(30,18,8,.92)';
  xb.textContent = '✕';
  xb.addEventListener('click', (ev) => { ev.stopPropagation(); closeBotMenu(); });
  x.appendChild(xb);
  el.appendChild(x);
}

/* ── v20 : 활성 효과(버프) 전용 HUD ──
   산책 안내·은신(투명)·질풍·피격 보호를 오른쪽 위 한 곳에 '아이콘 + 이름 + 남은 시간 + 한 줄 설명' 으로 모은다.
   달구 목줄은 여기서 바로 [목줄 해제] 할 수 있다. */
function mmss(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
}
function buffRows() {
  const pn = performance.now(), dn = Date.now();
  const rows = [];
  /* 🐕 달구 목줄 (내가 쥔 목줄만) */
  let dog = null;
  for (const k of Object.keys(S.dog || {})) {
    const d = S.dog[k];
    if (!d || !d.walk || !(d.walkUntil > dn)) continue;
    if (S.me && d.nick && d.nick !== S.me.nick) continue;
    dog = { id: k, d };
    break;
  }
  /* v25(6) : 버프 HUD 는 아이콘 + 짧은 이름 + 핵심 수치만. 설명은 title(길게 눌러/마우스)로 뺐다. */
  if (dog) {
    rows.push({
      cls: 'dog', icon: '🐕', name: '달구', time: mmss(dog.d.walkUntil - dn),
      desc: S.scene === 'out' ? '달구 목줄 — 곁에서 따라오고 가까운 요괴를 짖어 쫓아요' : '달구 목줄 — 곁에서 따라와요',
      off: dog.id
    });
  }
  if (S.invisUntil && pn < S.invisUntil) {
    rows.push({ cls: 'invis', icon: '👻', name: '투명', time: Math.ceil((S.invisUntil - pn) / 1000) + '초', desc: '투명 — 요괴에게 들키지 않아요' });
  }
  if (S.galeUntil && pn < S.galeUntil) {
    rows.push({ cls: 'gale', icon: '💨', name: '축지법', time: Math.ceil((S.galeUntil - pn) / 1000) + '초', desc: '축지법 — 이동 속도가 빨라져요' });
  }
  if (S.scene === 'out' && S.outInv && pn < S.outInv) {
    rows.push({ cls: 'prot', icon: '🛡', name: '보호', time: Math.ceil((S.outInv - pn) / 1000) + '초', desc: '피격 보호 — 잠시 요괴에게 다치지 않아요' });
  }
  return rows;
}
function paintBuffHud(force) {
  const el = $('#buffHud');
  if (!el) return;
  const rows = buffRows();
  el.classList.toggle('out', S.scene === 'out');
  /* 줄 구성(종류·장면)이 그대로면 남은 시간 글자만 갈아 끼운다 — 1초마다 다시 그리며 깜빡이지 않게 */
  const shape = (S.scene || '') + '#' + rows.map((r) => r.cls + (r.off ? '*' : '')).join('|');
  if (!rows.length) {
    if (S._buffShape !== '') { el.classList.add('hidden'); el.innerHTML = ''; S._buffShape = ''; }
    return;
  }
  el.classList.remove('hidden');
  if (force || shape !== S._buffShape) {
    S._buffShape = shape;
    el.innerHTML = rows.map((r) =>
      '<div class="buff ' + r.cls + '" title="' + esc(r.desc || '') + '"><span class="bi">' + r.icon + '</span>' +
      '<span class="bn">' + r.name + '</span><b class="bt">' + r.time + '</b>' +
      (r.off ? '<button data-dogoff="' + r.off + '">해제</button>' : '') + '</div>').join('');
    el.querySelectorAll('[data-dogoff]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        send({ t: 'bot_act', id: b.dataset.dogoff, act: 'off' });
        toast('🐕 달구 목줄을 풀었어요');
      });
    });
    return;
  }
  const bs = el.querySelectorAll('.buff .bt');
  rows.forEach((r, i) => { if (bs[i] && bs[i].textContent !== r.time) bs[i].textContent = r.time; });
}
/* 옛 산책 타이머(#dogTimer)는 버프 HUD 로 합쳤다 */
function paintDogTimer() {
  const el = $('#dogTimer');
  if (el) el.classList.add('hidden');
  paintBuffHud(true);
}
/* v20.1 : 목줄 길이·처짐 — 그린 자리와 줄 끝을 같은 좌표로 맞추기 위한 도우미 */
/* v21 : 목줄 최대 길이는 하쿠가 [🌉 필드] 에서 정한 값(dogRange)을 쓴다 (기본 140px) */
function dogRange() {
  /* v26 : 레벨이 있으면 그 레벨의 목줄·탐지 범위를 쓴다 (서버 판정과 같은 값) · v42 : 공용 레벨 */
  const lv = dogSharedLv() || 1;
  const cfg = S.dogCfg;
  if (cfg && Array.isArray(cfg.range)) {
    const r = Number(cfg.range[lv - 1]);
    if (Number.isFinite(r) && r > 0) return Math.max(1, r);
  }
  const v = Number(S.field && S.field.dogRange);
  /* v47 : 상한 해제 — 최소 1px 안전선만 둔다 */
  return Math.max(1, Number.isFinite(v) && v > 0 ? v : 140);
}
/* v42 : 공용 달구 레벨 — 다실의 달구는 1마리 공용 펫이라 누가 보든 같은 레벨을 쓴다 */
function dogSharedLv() {
  const l = S.dogLv || {};
  if (Number(l.dalgu)) return Math.max(1, Math.min(10, Number(l.dalgu)));
  if (S.me && Number(l[S.me.nick])) return Math.max(1, Math.min(10, Number(l[S.me.nick])));
  return 0;
}
/* v26 : 달구 레벨 — 봇(달구)의 주인 레벨 (v42 : 공용 레벨 우선) */
function dogLvOf(b) {
  const sh = dogSharedLv();
  if (sh) return sh;
  const own = (b && b.owner) || '';
  const lv = own && S.dogLv ? S.dogLv[own] : 0;
  if (Number(lv)) return Math.max(1, Math.min(10, Number(lv)));
  /* 필드 달구처럼 주인 정보가 없는 그리기는 내 레벨을 쓴다 */
  const mine = (S.me && S.dogLv) ? S.dogLv[S.me.nick] : 0;
  return Math.max(1, Math.min(10, Number(mine) || 1));
}
function dogLvCfg() {
  const cfg = S.dogCfg || {};
  return {
    cost: Array.isArray(cfg.cost) ? cfg.cost : [2, 3, 4, 5, 6, 8, 10, 13, 16],
    speed: Array.isArray(cfg.speed) ? cfg.speed : [175, 185, 196, 208, 220, 233, 247, 262, 278, 295],
    range: Array.isArray(cfg.range) ? cfg.range : [140, 158, 176, 196, 218, 242, 268, 296, 326, 360]
  };
}
function paintDogBadge() { /* 배지는 캔버스에 바로 그리므로 DOM 갱신은 없다 */ }
/* v26 : 하쿠가 달구 레벨 수치를 바꿔 저장하면 화면 설정도 함께 맞춘다 */
function syncDogCfg() {
  const f = S.field || {};
  if (!Array.isArray(f.dogLvSpeed) && !Array.isArray(f.dogLvRange)) return;
  S.dogCfg = {
    cost: Array.isArray(f.dogLvCost) ? f.dogLvCost : (S.dogCfg && S.dogCfg.cost),
    speed: Array.isArray(f.dogLvSpeed) ? f.dogLvSpeed : (S.dogCfg && S.dogCfg.speed),
    range: Array.isArray(f.dogLvRange) ? f.dogLvRange : (S.dogCfg && S.dogCfg.range)
  };
}
function dogRingOn() {
  const f = S.field || {};
  return f.dogRingOn === undefined ? true : !!Number(f.dogRingOn);
}
function leashLive(d) { return !!(d && d.walk && d.walkUntil >= Date.now()); }
/* 달구를 주인 곁 dogRange 안으로 당긴다 (넘은 만큼만, 방향·걷는 모션도 함께) */
function pullToLeash(e, who) {
  if (!e || !who) return 0;
  const max = dogRange();
  const dx = e.rx - who.rx, dy = e.ry - who.ry;
  const dd = Math.hypot(dx, dy);
  if (!(dd > max)) return 0;
  const k = max / dd;
  const nx = who.rx + dx * k, ny = who.ry + dy * k;
  const moved = Math.hypot(nx - e.rx, ny - e.ry);
  e.rx = nx; e.ry = ny;
  /* 줄에 끌려오는 쪽(주인 쪽)을 바라본다 */
  const tx = -dx, ty = -dy;
  e.dir = Math.abs(tx) > Math.abs(ty) ? (tx < 0 ? 'left' : 'right') : (ty < 0 ? 'up' : 'down');
  e.walking = true;
  e.step = (e.step || 0) + moved;
  return moved;
}
/* 매 프레임 : 실내 봇 달구 · 필드 달구 모두 주인 곁 110px 를 넘지 않게 */
function leashStep(now) {
  const dn = Date.now();
  if (S.scene === 'in') {
    for (const b of S.bots.values()) {
      if (b.controlled) continue;
      if ((b.char || b.art) !== 'dalgu') continue;
      const d = S.dog[b.id];
      if (!leashLive(d)) continue;
      const who = (S.me && d.nick === S.me.nick) ? S.me : S.players.get(d.nick);
      /* 주인이 필드에 나가 있으면 방 안 달구는 기다린다 (필드 달구가 따로 따라간다) */
      if (!who || (who !== S.me && (who.zone || '') !== '')) continue;
      if (who.sleeping) continue;
      pullToLeash(b, who);
    }
  }
  const fd = S.fieldDog;
  if (fd && S.scene === 'out' && S.me) pullToLeash(fd, S.me);
}
/* 두 지점 거리에 따른 줄 처짐 — 가까우면 축 늘어지고 목줄 끝에 가까우면 팽팽해진다 */
function leashSag(now, dist, moving, zoom) {
  const mx = dogRange();
  const t = clamp((dist - mx * 0.4) / Math.max(20, mx * 0.6), 0, 1);
  const sag = (27 - 22 * t) * zoom;
  const rhythm = moving ? Math.sin(now / 110) : 0;
  return { sag, rhythm, wob: rhythm * 2.2 * zoom, side: rhythm * 1.6 * zoom };
}
/* v26(8) : 달구 목줄/탐지 원 — 뒤쪽 반원은 캐릭터 몸 뒤, 앞쪽 반원은 몸 앞에 그려 입체감을 준다 */
/* v31 : 달구가 필드에 함께 나와 있지 않으면 반원을 그리지 않는다 (미소환 시 바닥 반원 버그) */
function drawDogRing(now, part) {
  if (!S.fieldDog || !S.me || S.scene !== 'out') return;
  if (!dogRingOn()) return;
  const rg = dogRange();
  const cx = sx(S.me.rx), cy = sy(S.me.ry) - 6 * ZOOM;
  const rx = rg * ZOOM, ry = rg * 0.6 * ZOOM;
  const pulse = 0.5 + 0.5 * Math.sin(now / 900);
  g2.save();
  g2.strokeStyle = 'rgba(255,206,120,' + (0.22 + 0.14 * pulse).toFixed(3) + ')';
  g2.lineWidth = 1.4;
  g2.setLineDash([6, 7]);
  g2.lineDashOffset = -(now / 55) % 13;
  if (part === 'back') {
    g2.beginPath(); g2.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2); g2.stroke();
  } else {
    g2.strokeStyle = 'rgba(255,216,140,' + (0.26 + 0.16 * pulse).toFixed(3) + ')';
    g2.beginPath(); g2.ellipse(cx, cy, rx, ry, 0, 0, Math.PI); g2.stroke();
  }
  g2.restore();
}
/* v20 : 필드에 함께 나온 달구 — 사람과 목줄로 이어 그리고, 짖으면 '멍멍!' 말풍선 */
function drawFieldDog(now) {
  const fd = S.fieldDog;
  if (!fd || !S.me || S.scene !== 'out') return;
  /* v26(8) : 탐지 원의 앞쪽(아래) 반원 — 캐릭터 발 위로 덮어 그린다 */
  drawDogRing(now, 'front');
  /* v20.1 : 그린 자리(rx,ry)를 그대로 줄 끝으로 — 줄이 허공에 뜨지 않는다 */
  const dd = Math.hypot(fd.rx - S.me.rx, fd.ry - S.me.ry);
  const x1 = sx(fd.rx), y1 = sy(fd.ry) - 14 * ZOOM;
  const x2 = sx(S.me.rx), y2 = sy(S.me.ry) - 34 * ZOOM;
  const ls = leashSag(now, dd, !!(fd.walking || S.me.walking), ZOOM);
  g2.save();
  g2.strokeStyle = 'rgba(200,150,90,.95)';
  g2.lineWidth = Math.max(1.6, 2.2 * ZOOM);
  g2.setLineDash([5, 3]);
  g2.lineDashOffset = -(now / 40) % 8;
  g2.beginPath();
  g2.moveTo(x1, y1);
  g2.quadraticCurveTo((x1 + x2) / 2 + ls.side, Math.max(y1, y2) + ls.sag + ls.wob, x2, y2);
  g2.stroke();
  g2.restore();
  drawChar({ id: 'fielddog', char: 'dalgu', name: '달구', rx: fd.rx, ry: fd.ry, dir: fd.dir, walking: !!fd.walking, sleeping: false }, true, now);
  /* 멍멍! 말풍선 */
  const age = now - (fd.barkT || 0);
  if (age >= 0 && age < 1500) {
    const spr = SPR['dalgu'];
    const h = (spr && spr.h ? spr.h : 86) * ZOOM;
    const bx = sx(fd.rx), by = sy(fd.ry) - h - 16 * ZOOM;
    const a = age > 1150 ? 1 - (age - 1150) / 350 : 1;
    g2.save();
    g2.globalAlpha = Math.max(0, a);
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.font = '900 ' + (12 * Math.max(0.9, ZOOM)).toFixed(1) + 'px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    const bw = 62 * Math.max(0.9, ZOOM), bh = 22 * Math.max(0.9, ZOOM);
    g2.fillStyle = 'rgba(30,16,8,.88)';
    roundRect(bx - bw / 2, by - bh, bw, bh, 10 * Math.max(0.9, ZOOM)); g2.fill();
    g2.strokeStyle = 'rgba(255,220,160,.75)';
    g2.lineWidth = 1.2;
    roundRect(bx - bw / 2, by - bh, bw, bh, 10 * Math.max(0.9, ZOOM)); g2.stroke();
    g2.fillStyle = '#ffeccb';
    g2.fillText('멍멍!', bx, by - bh / 2);
    g2.restore();
  }
}

/* 달구 산책 목줄 : 달구와 사람을 잇는 줄 (v20.1 : 실제 그려진 달구 목 ↔ 주인 손을 그대로 잇는다) */
function drawDogLeash(now) {
  if (S.scene !== 'in' || !S.me) return;
  for (const b of S.bots.values()) {
    const art = b.char || b.art;
    if (art !== 'dalgu') continue;
    const d = S.dog[b.id];
    if (!leashLive(d)) continue;
    const who = (S.me && d.nick === S.me.nick) ? S.me : S.players.get(d.nick);
    if (!who) continue;
    if (who !== S.me && (who.zone || '') !== '') continue;
    /* v20.1 : 달구의 그린 자리(b.rx,b.ry)가 곧 줄 끝 — 당겨 두었으므로 110px 를 넘지 않는다 */
    const dd = Math.hypot(b.rx - who.rx, b.ry - who.ry);
    const x1 = sx(b.rx), y1 = sy(b.ry) - 18 * ZOOM;
    const x2 = sx(who.rx), y2 = sy(who.ry) - 34 * ZOOM;
    const ls = leashSag(now, dd, !!(b.walking || who.walking), ZOOM);
    g2.save();
    g2.strokeStyle = 'rgba(200,150,90,.95)';
    g2.lineWidth = 2.2;
    g2.setLineDash([5, 3]);
    g2.lineDashOffset = -(now / 40) % 8;
    g2.beginPath();
    g2.moveTo(x1, y1);
    g2.quadraticCurveTo((x1 + x2) / 2 + ls.side, Math.max(y1, y2) + ls.sag + ls.wob, x2, y2);
    g2.stroke();
    g2.setLineDash([]);
    g2.strokeStyle = 'rgba(60,34,16,.85)';
    g2.lineWidth = 3.4;
    g2.beginPath(); g2.arc(x1, y1, 3.2, 0, 7); g2.stroke();
    g2.restore();
  }
}

/* ── AI 초대 왼쪽 아래 카운트다운 ── */
function aiCountdownInfo() {
  const now = Date.now();
  const list = (S.aiInvites || []).filter((v) => v && !v.canceled && !v.used && v.at > now - 60000);
  if (!list.length) return null;
  list.sort((a, b) => a.at - b.at);
  return list[0];
}
function paintAiCount() {
  const el = $('#aiCount');
  if (!el) return;
  if (!S.joined || S.role === 'ai') { el.classList.add('hidden'); return; }
  const v = aiCountdownInfo();
  if (!v) { el.classList.add('hidden'); return; }
  const left = v.at - Date.now();
  const d = new Date(v.at);
  const hh = d.getHours();
  const ap = hh < 12 ? '오전' : '오후';
  const h12 = hh % 12 || 12;
  const atTxt = ap + ' ' + h12 + '시' + (d.getMinutes() ? ' ' + d.getMinutes() + '분' : '');
  const mm = Math.floor(Math.abs(left) / 60000);
  const ss = String(Math.floor((Math.abs(left) % 60000) / 1000)).padStart(2, '0');
  el.classList.remove('hidden');
  el.innerHTML = '<div class="who">[AI ' + esc(v.name || aiName(v.ai)) + ' 초대 ' + atTxt + ']</div>' +
    '<div class="left">남은시간 <b>' + (left < 0 ? '+' : '') + mm + ':' + ss + '</b></div>';
}
setInterval(() => {
  paintAiCount();
  if (!S.joined || !S.ws || S.ws.readyState !== 1) return;
  if (S.role === 'somi' || S.role === 'haku') {
    if (Date.now() - (S._aiListAt || 0) > 60000) { S._aiListAt = Date.now(); send({ t: 'ai_list' }); }
  }
}, 1000);

/* ── 방석 앉기 ── */
function seatMe(furn) {
  if (!S.me || S.role === 'ai') return;
  const fid = furn ? String(furn.id) : '';
  if (fid) {
    S.me.x = S.me.rx = furn.x;
    S.me.y = S.me.ry = furn.y - 2;
    S.target = null;
    S.me.walking = false;
  }
  send({ t: 'seat', furn: fid });
  send({ t: 'move', x: Math.round(S.me.x), y: Math.round(S.me.y), d: 'down', w: 0 });
  const isCushion = !!(furn && furn.type === 'cushion');
  toast(fid ? (isCushion ? '🪑 방석에 앉았어요 (움직이면 일어나요)' : '🎠 타고 있어요! 움직이면 내려와요') : '일어났어요');
}

/* ── 필드스킬 : 사용 · 상점 ── */
function useFieldSkill(id) {
  if (S.scene !== 'out' || !S.me) return;
  const have = (S.fieldSkills || {})[id] || 0;
  if (have <= 0) { openFieldShop(); toast('먼저 스킬부적 상점에서 이 스킬부적을 사 주세요'); return; }
  if (id === 'teleport') {
    /* v17 : 조이스틱에서 손을 뗀 직후 0.45초까지는 마지막 이동 방향으로 발동한다 */
    const buf = S.moveBuf || { dir: 'down', t: 0 };
    const sinceMove = performance.now() - (buf.t || 0);
    const buffered = sinceMove < 450;
    if (!S.me.walking && !buffered) { toast('⚡ 질풍은 움직이는 중에만 쓸 수 있어요'); return; }
    const dir = (S.me.walking ? S.me.dir : (buf.dir || S.me.dir)) || 'down';
    const v = dir === 'up' ? [0, -1] : dir === 'down' ? [0, 1] : dir === 'left' ? [-1, 0] : [1, 0];
    const far = 220;
    let best = { x: S.me.x, y: S.me.y };
    for (let st = 10; st <= far; st += 10) {
      const nx = S.me.x + v[0] * st, ny = S.me.y + v[1] * st;
      if (!walkable(nx, ny)) break;
      best = { x: nx, y: ny };
    }
    if (dist(best.x, best.y, S.me.x, S.me.y) < 26) { toast('앞이 막혀 있어요'); return; }
    send({ t: 'field_use', id, x: Math.round(best.x), y: Math.round(best.y) });
    return;
  }
  if (id === 'return') {
    if (S.retRise) return;
    /* v17 : 필드에서 빛기둥과 함께 하늘로 1초 동안 솟아오른 뒤 다실로 넘어간다 */
    S.retRise = { t0: performance.now(), dur: 1500 };   /* v18 : 하쿠와 함께 솟는 시간 */
    S.outFx = S.outFx || [];
    for (let i = 0; i < 26; i++) {
      S.outFx.push({ x: S.me.rx + (Math.random() * 70 - 35), y: S.me.ry - 10 - Math.random() * 90, vx: (Math.random() * 50 - 25), vy: -170 - Math.random() * 210, t0: performance.now() + i * 12, life: 820, c: '255,226,150' });
    }
    send({ t: 'field_use', id: 'return' });
    return;
  }
  if (id === 'invis') {
    if (S.yokaiSeen) { toast('👻 몬스터가 나를 보고 있어요 — 탐지를 피한 뒤에 쓸 수 있어요'); return; }
    if (S.invisUntil && performance.now() < S.invisUntil) { toast('👻 이미 투명 상태예요'); return; }
    send({ t: 'field_use', id: 'invis' });
  }
  if (id === 'gale') {
    if (S.galeUntil && performance.now() < S.galeUntil) { toast('💨 이미 축지법을 쓰고 있어요'); return; }
    send({ t: 'field_use', id: 'gale' });
  }
}
function openFieldShop() {
  renderFieldShop();
  $('#fieldShop').classList.remove('hidden');
  if (S.role === 'haku') send({ t: 'field_rules' });
}
function fieldSkillDefs() {
  /* v24(6) : 축지법 문구는 하쿠가 정한 지속 시간·이동 속도 배율을 따른다 */
  const gsec = Number(S.field && S.field.galeSec) || 5;
  const gspd = Number(S.field && S.field.galeSpeed) || 1.8;
  return [
    { id: 'teleport', icon: '⚡', name: '질풍',
      short: '움직이는 중에 바라보는 쪽으로 순식간에',
      desc: '조이스틱으로 움직이는 동안에만 쓸 수 있어요. 바라보는 방향으로 최대 220px를 순식간에 지나가고, 장애물 앞에서는 안전하게 멈춰요. 지나온 길에는 잠상이 남아요.' },
    { id: 'return', icon: '🏮', name: '귀환',
      short: '하쿠가 다실까지 데려다줘요',
      desc: '하쿠가 나타나 다실까지 안전하게 데려다 줍니다.' },
    { id: 'invis', icon: '👻', name: '투명',
      short: '5초 동안 요괴가 나를 못 봐요',
      desc: '5초 동안 몸이 투명해져 몬스터가 나를 탐지하지 못해요.' },
    { id: 'gale', icon: '💨', name: '축지법',
      short: gsec + '초 동안 이동 속도 ' + gspd + '배',
      desc: gsec + '초 동안 바람을 타고 이동 속도가 ' + gspd + '배가 돼요. 별을 모을 때, 요괴에게서 달아날 때 좋아요.' }
  ];
}
/* v18 : 하쿠가 꺼 둔(OFF) 스킬은 상점·필드 버튼에서 숨긴다 */
function fieldSkillShown(id) {
  const sk = (S.field && S.field.skills) || {};
  const o = sk[id];
  return !o || o.show === undefined ? true : !!o.show;
}
function renderFieldShop() {
  const box = $('#fieldShopList');
  if (!box) return;
  box.innerHTML = '';
  const R = (S.field && S.field.skills) || { teleport: { price: 1 }, return: { price: 1 }, invis: { price: 2 }, gale: { price: 2 } };
  const have = S.fieldSkills || {};
  /* v27(14) : [스킬부적] — 스킬마다 배지 + 이름 + 한 줄 설명 + `보유 N장`/`1장 구매`.
     · '1회 사용'·'남은 횟수' 같은 말은 쓰지 않는다 (부적은 장으로 센다)
     · 버튼 글자가 두 줄로 깨지거나 [닫기]가 잘리지 않게 한 줄 고정 폭으로 둔다 */
  fieldSkillDefs().filter((d) => fieldSkillShown(d.id)).forEach((d) => {
    const r = R[d.id] || { price: 0 };
    const own = Number(have[d.id]) || 0;
    const card = document.createElement('div');
    card.className = 'bSkill';
    const ic = document.createElement('i');
    ic.className = 'bIc';
    ic.textContent = d.icon;
    const tx = document.createElement('div');
    tx.className = 'bTxt';
    const nm = document.createElement('b');
    nm.textContent = d.name;
    const ds = document.createElement('small');
    ds.textContent = d.short || d.desc;
    tx.appendChild(nm); tx.appendChild(ds);
    const side = document.createElement('div');
    side.className = 'bSide';
    const ownEl = document.createElement('u');
    ownEl.className = own > 0 ? '' : 'zero';
    ownEl.textContent = '보유 ' + own + '장';
    const btn = document.createElement('button');
    btn.className = 'bBuy';
    btn.textContent = r.price > 0 ? ('⭐' + r.price + ' · 1장 구매') : '무료 · 1장';
    if (S.role !== 'haku' && r.price > (S.myStars || 0)) btn.disabled = true;
    btn.addEventListener('click', () => send({ t: 'field_buy', id: d.id }));
    side.appendChild(ownEl); side.appendChild(btn);
    card.appendChild(ic); card.appendChild(tx); card.appendChild(side);
    box.appendChild(card);
  });
  const msg = $('#fieldShopMsg');
  if (msg) msg.textContent = S.role === 'haku' ? '하쿠는 별 없이 스킬부적을 살 수 있어요' : ('내 별 ⭐' + (S.myStars || 0) + '개 · 스킬부적 1장으로 한 번 써요');
  paintOutGuideShop();
}
/* v25(4) : 필드 입장 팝업 안의 필드스킬 구매 카드 — 지금 팔고 있는 스킬·가격·보유 횟수를 한눈에 */
function paintOutGuideShop() {
  const box = $('#outGuideShop');
  if (!box) return;
  const defs = fieldSkillDefs().filter((d) => fieldSkillShown(d.id));
  const have = S.fieldSkills || {};
  const R = (S.field && S.field.skills) || {};
  const row = $('#outGuideShopSkills');
  if (row) {
    row.innerHTML = defs.map((d) => {
      const r = R[d.id] || { price: 0 };
      return '<span class="ogsChip"><i>' + d.icon + '</i><span>' + esc(d.name) + '</span><b>' +
        (r.price > 0 ? ('⭐' + r.price) : '무료') + '</b></span>';
    }).join('');
  }
  const owned = defs.reduce((n, d) => n + (Number(have[d.id]) || 0), 0);
  const oh = $('#outGuideShopHave');
  if (oh) oh.textContent = '보유 ' + owned + '장';
  const ms = $('#outGuideShopMy');
  if (ms) ms.textContent = '내 별 ⭐ ' + (S.myStars || 0) + '개';
}

/* ── 하쿠 [관리] → [🌉 필드] 설정 ── */
const FIELD_INPUTS = ['roomView', 'outView', 'safeRx', 'safeR', 'safeYokaiBuffer', 'starGap', 'monSpeed', 'monDetect',
  'monDetectRx', 'monDetectOffX', 'monDetectOffY',
  'bossDetectRx', 'bossDetectOffX', 'bossDetectOffY', 'bossChargeSec', 'monCount', 'monStar', 'monScale', 'bossSpeed', 'bossDetect', 'bossCount', 'bossStar', 'bossScale', 'trainMin', 'trainStar', 'charSpeed', 'starMax', 'starCap', 'starRespawn', 'fieldBgmVol', 'dogRange', 'dogWalkSec', 'dogCoolSec',
  /* v24 : 축지법 속도·시간 · 필드 입장 규칙 */
  'galeSpeed', 'galeSec', 'entryMinStars', 'entryDailyMax',
  /* v27 : 정예 보너스 별 — 주기·개수·사라지기까지 */
  'eliteStarSec', 'eliteStarN', 'eliteStarLife',
  /* v44 : 🏮 붉은 초롱 귀신 · v46 : 초롱 보너스 별 주기·개수·유지 시간 */
  'lanternCount', 'lanternSpeed', 'lanternScale', 'lanternDetectRx', 'lanternRange', 'lanternShotSpeed', 'lanternStar', 'lanternCoolSec',
  'lanternStarSec', 'lanternStarN', 'lanternStarLife'];
const FIELD_COLOR_INPUTS = ['monEdge', 'monFill', 'bossEdge', 'bossFill'];
/* v22 : 몬스터 종류 레지스트리 — 서버 MONSTER_KINDS 와 같은 목록. 여기 한 줄을 더하면
   [🐾 소환] 의 '짖을 몬스터' 체크박스가 자동으로 생기고 저장·판정도 그대로 따라온다. */
const MONSTER_KINDS = [
  { id: 'shadow', label: '그림자 요괴', icon: '👹' },
  { id: 'elite', label: '벼락 도깨비', icon: '⚡' },
  { id: 'lantern', label: '붉은 초롱 귀신', icon: '🏮' }
];
/* v22 : 세로는 가로 × 0.6 으로 자동 — 입력칸 옆 안내 */
const AUTO_RY = [['frSafeRx', 'frSafeRyAuto'], ['frMonDetectRx', 'frMonDetectRyAuto'], ['frBossDetectRx', 'frBossDetectRyAuto'], ['frLanternDetectRx', 'frLanternDetectRyAuto'], ['frDogRange', 'frDogRyAuto']];
const FIELD_MAP = {
  roomView: 'frRoomView', outView: 'frOutView', safeRx: 'frSafeRx', safeR: 'frSafeRx',
  safeYokaiBuffer: 'frSafeBuf', starGap: 'frStarGap',
  monDetectRx: 'frMonDetectRx', monDetectOffX: 'frMonDetectOffX', monDetectOffY: 'frMonDetectOffY',
  bossDetectRx: 'frBossDetectRx', bossDetectOffX: 'frBossDetectOffX', bossDetectOffY: 'frBossDetectOffY',
  bossChargeSec: 'frBossChargeSec',
  monSpeed: 'frMonSpeed', monDetect: 'frMonDetect', monCount: 'frMonCount', monStar: 'frMonStar', monShow: 'frMonShow', monScale: 'frMonScale',
  bossSpeed: 'frBossSpeed', bossDetect: 'frBossDetect', bossCount: 'frBossCount', bossStar: 'frBossStar', bossShow: 'frBossShow', bossScale: 'frBossScale',
  trainMin: 'frTrainMin', trainStar: 'frTrainStar', charSpeed: 'frCharSpeed', starMax: 'frStarMax', starCap: 'frStarCap', starRespawn: 'frStarRespawn',
  monEdge: 'frMonEdge', monFill: 'frMonFill', bossEdge: 'frBossEdge', bossFill: 'frBossFill', fieldBgmVol: 'frBgmVol',
  dogRange: 'frDogRange', dogWalkSec: 'frDogWalkSec', dogCoolSec: 'frDogCoolSec',
  galeSpeed: 'frGaleSpeed', galeSec: 'frGaleSec', entryMinStars: 'frEntryMinStars', entryDailyMax: 'frEntryDailyMax',
  eliteStarSec: 'frEliteStarSec', eliteStarN: 'frEliteStarN', eliteStarLife: 'frEliteStarLife',
  /* v44 : 🏮 붉은 초롱 귀신 · v46 : 초롱 보너스 별 주기·개수·유지 시간 */
  lanternCount: 'frLanternCount', lanternSpeed: 'frLanternSpeed', lanternScale: 'frLanternScale', lanternDetectRx: 'frLanternDetectRx',
  lanternRange: 'frLanternRange', lanternShotSpeed: 'frLanternShotSpeed', lanternStar: 'frLanternStar', lanternCoolSec: 'frLanternCoolSec',
  lanternStarSec: 'frLanternStarSec', lanternStarN: 'frLanternStarN', lanternStarLife: 'frLanternStarLife'
};
const FSKILL_ROWS = [['teleport', 'Teleport'], ['return', 'Return'], ['invis', 'Invis'], ['gale', 'Gale']];
const FIELD_DEF18 = { roomView: 860, outView: 1160, safeRx: 410, safeR: 410, safeYokaiBuffer: 60, starGap: 120, monScale: 100, bossScale: 100,
  monDetectRx: 520, monDetectOffX: 0, monDetectOffY: 0, bossDetectRx: 560, bossDetectOffX: 0, bossDetectOffY: 0, bossChargeSec: 2, fieldBgmVol: 35, dogRange: 140, dogWalkSec: 120, dogCoolSec: 60,
  galeSpeed: 1.8, galeSec: 5, entryMinStars: 5, entryDailyMax: 5,
  eliteStarSec: 20, eliteStarN: 3, eliteStarLife: 15,
  /* v44 : 🏮 붉은 초롱 귀신 · v46 : 초롱 보너스 별 주기·개수·유지 시간 */
  lanternCount: 2, lanternSpeed: 26, lanternScale: 100, lanternDetectRx: 440, lanternRange: 260, lanternShotSpeed: 240, lanternStar: 1, lanternCoolSec: 2,
  lanternStarSec: 25, lanternStarN: 2, lanternStarLife: 15 };
/* v22 : 세로 자동 안내 (가로 × 0.6) */
function autoRyHints() {
  AUTO_RY.forEach(([inId, outId]) => {
    const out = $('#' + outId), inp = $('#' + inId);
    if (!out) return;
    const n = Math.max(0, Math.floor(Number(inp ? inp.value : 0) || 0));
    out.textContent = '세로 자동 ' + Math.round(n * 0.6) + 'px';
  });
}
/* v22 : [🐾 소환] 달구 카드 — 짖을 몬스터 체크박스 (레지스트리 순서대로 자동 생성) */
function renderDogBarkKinds() {
  const box = $('#frDogKinds');
  if (!box) return;
  const cur = (S.field && S.field.dogBarkKinds) || {};
  if (box.querySelectorAll('input[data-bark]').length !== MONSTER_KINDS.length) {
    box.innerHTML = '';
    MONSTER_KINDS.forEach((k) => {
      const lb = document.createElement('label');
      lb.className = 'barkItem';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.dataset.bark = k.id;
      lb.appendChild(cb);
      lb.appendChild(document.createTextNode(' ' + (k.icon || '') + ' ' + k.label));
      box.appendChild(lb);
    });
  }
  box.querySelectorAll('input[data-bark]').forEach((cb) => {
    const v = cur[cb.dataset.bark];
    cb.checked = v === undefined ? true : !!Number(v);
  });
}
/* v45 : 몬스터 종류별 탐지범위 표시 — 각 몬스터 카드 안의 ON/OFF 스위치.
   그림자 요괴 = monShow + detectRingKinds.shadow · 벼락 도깨비 = bossShow + detectRingKinds.elite ·
   붉은 초롱 귀신 = detectRingKinds.lantern. 하나라도 꺼져 있으면 OFF 로 보여 준다. */
function renderDetectRingKinds() {
  const FR = S.field || {};
  const km = (FR.detectRingKinds && typeof FR.detectRingKinds === 'object') ? FR.detectRingKinds : {};
  const on = (v) => v === undefined ? true : !!Number(v);
  const m = $('#frMonShow');
  if (m) m.checked = on(FR.monShow) && on(km.shadow);
  const b = $('#frBossShow');
  if (b) b.checked = on(FR.bossShow) && on(km.elite);
  const l = $('#frLanternShow');
  if (l) l.checked = on(km.lantern);
}
function renderFieldAdmin() {
  const R = S.field;
  if (!R) { autoRyHints(); renderDogBarkKinds(); renderDetectRingKinds(); return; }
  FIELD_INPUTS.forEach((k) => {
    const el = $('#' + FIELD_MAP[k]);
    if (!el || document.activeElement === el) return;
    /* v19 : safeRx 가 없는 예전 설정은 safeR 하나를 가로에 쓴다 */
    let v = R[k];
    if (v === undefined && k === 'safeRx') v = R.safeR;
    /* v20 : 예전 단일 탐지 반지름만 있으면 가로에 그 값을 보여 준다 */
    if (v === undefined && k === 'monDetectRx') v = R.monDetect;
    if (v === undefined && k === 'bossDetectRx') v = R.bossDetect;
    el.value = String(v === undefined ? (FIELD_DEF18[k] === undefined ? 0 : FIELD_DEF18[k]) : v);
  });
  FIELD_COLOR_INPUTS.forEach((k) => {
    const el = $('#' + FIELD_MAP[k]);
    if (el && R[k]) el.value = R[k];
  });
  const so = $('#frStarOn');
  if (so) so.checked = !!R.starOn;
  /* v46 : 도깨비·초롱 귀신 보너스 별 뿌리기 ON/OFF 스위치 */
  const eso = $('#frEliteStarOn');
  if (eso) eso.checked = R.eliteStarOn === undefined ? true : !!Number(R.eliteStarOn);
  const lso = $('#frLanternStarOn');
  if (lso) lso.checked = R.lanternStarOn === undefined ? true : !!Number(R.lanternStarOn);
  const dro = $('#frDogRingOn');
  if (dro) dro.checked = R.dogRingOn === undefined ? true : !!R.dogRingOn;
  /* v24 : 탐지 테두리 표시 · 필드 입장 규칙 체크박스 */
  const drdo = $('#frDetectRingOn');
  if (drdo) drdo.checked = R.detectRingOn === undefined ? true : !!Number(R.detectRingOn);
  const euo = $('#frEntryUnlimited');
  if (euo) euo.checked = R.entryUnlimited === undefined ? true : !!Number(R.entryUnlimited);
  const zro = $('#frZeroRescue');
  if (zro) zro.checked = R.zeroRescue === undefined ? true : !!Number(R.zeroRescue);
  const gsk = $('#frGaleSpeed');
  if (gsk && document.activeElement !== gsk) gsk.value = String(R.galeSpeed === undefined ? 1.8 : R.galeSpeed);
  const gse = $('#frGaleSec');
  if (gse && document.activeElement !== gse) gse.value = String(R.galeSec === undefined ? 5 : R.galeSec);
  /* v26 : 달구 레벨별 필요 별·속도·범위 (쉼표 목록) */
  const lvFill = [['frDogLvCost', R.dogLvCost, [2, 3, 4, 5, 6, 8, 10, 13, 16]], ['frDogLvSpeed', R.dogLvSpeed, [175, 185, 196, 208, 220, 233, 247, 262, 278, 295]], ['frDogLvRange', R.dogLvRange, [140, 158, 176, 196, 218, 242, 268, 296, 326, 360]]];
  lvFill.forEach(([id, val, dflt]) => {
    const el = $('#' + id);
    if (!el || document.activeElement === el) return;
    el.value = (Array.isArray(val) && val.length ? val : dflt).join(',');
  });
  const sk = R.skills || {};
  FSKILL_ROWS.forEach(([id, cap]) => {
    const pi = $('#fsPrice' + cap), ci = $('#fsCount' + cap), si = $('#fsShow' + cap);
    const o = sk[id] || {};
    if (pi && document.activeElement !== pi) pi.value = String(o.price || 0);
    if (ci && document.activeElement !== ci) ci.value = String(o.count || 1);
    if (si) si.checked = o.show === undefined ? true : !!o.show;
  });
  const msg = $('#frMsg');
  if (msg && S.fieldStats) msg.textContent = '지금 일반 ' + S.fieldStats.mon + '마리 · 정예 ' + (S.fieldStats.elite || 0) + '마리 · 초롱 ' + (S.fieldStats.lantern || 0) + '마리 · 필드 별 ' + S.fieldStats.live + '개';
  autoRyHints();
  renderDogBarkKinds();
  renderDetectRingKinds();
  renderSummonCatalog();
  fieldBgmStatus();
}
function collectFieldRules() {
  const num = (id, d) => {
    const el = $('#' + id);
    const n = Math.floor(Number(el ? el.value : d));
    return Number.isFinite(n) ? n : d;
  };
  const sw = (id, d) => { const el = $('#' + id); return el ? (el.checked ? 1 : 0) : d; };
  const col = (id, d) => { const el = $('#' + id); return el && /^#[0-9a-fA-F]{6}$/.test(el.value) ? el.value : d; };
  const dec1 = (id, d) => {
    const el = $('#' + id);
    const n = Math.round(Number(el ? el.value : d) * 10) / 10;
    if (!Number.isFinite(n) || n <= 0) return d;
    /* v47 : 상한 해제 — 최소 0.1 만 보장한다 */
    return Math.max(0.1, n);
  };
  /* v26 : "2,3,4" 처럼 쉼표로 적은 배열 — 개수가 맞지 않으면 지금 값을 유지한다 */
  const listNum = (id, d) => {
    const el = $('#' + id);
    if (!el) return d;
    const parts = String(el.value || '').split(/[,\s]+/).filter((x) => x !== '');
    if (!parts.length) return d;
    const arr = parts.map((x) => Math.floor(Number(x)).valueOf());
    if (arr.some((n) => !Number.isFinite(n)) || arr.length !== d.length) return d;
    return arr;
  };
  return {
    roomView: num('frRoomView', 860), outView: num('frOutView', 1160),
    safeRx: num('frSafeRx', 410), starGap: num('frStarGap', 120),
    safeYokaiBuffer: num('frSafeBuf', 60),
    /* v22 : 세로는 보내지 않는다 — 서버가 가로 × 0.6 으로 계산한다 */
    monDetectRx: num('frMonDetectRx', 520),
    monDetectOffX: num('frMonDetectOffX', 0), monDetectOffY: num('frMonDetectOffY', 0),
    bossDetectRx: num('frBossDetectRx', 560),
    bossDetectOffX: num('frBossDetectOffX', 0), bossDetectOffY: num('frBossDetectOffY', 0),
    /* v20 : 낙뢰 시간은 소수점 1자리까지 */
    bossChargeSec: dec1('frBossChargeSec', 2),
    monSpeed: num('frMonSpeed', 42), monDetect: num('frMonDetect', 520), monCount: num('frMonCount', 6),
    monStar: num('frMonStar', 1), monShow: sw('frMonShow', 1), monScale: num('frMonScale', 100),
    bossSpeed: num('frBossSpeed', 30), bossDetect: num('frBossDetect', 560), bossCount: num('frBossCount', 2),
    bossStar: num('frBossStar', 2), bossShow: sw('frBossShow', 1), bossScale: num('frBossScale', 100),
    trainMin: num('frTrainMin', 5), trainStar: num('frTrainStar', 1), charSpeed: num('frCharSpeed', 78),
    starMax: num('frStarMax', 20), starCap: num('frStarCap', 20), starRespawn: num('frStarRespawn', 15),
    starOn: sw('frStarOn', 1),
    /* v21 : 필드 배경음 기본 볼륨(%) */
    fieldBgmVol: Math.max(0, num('frBgmVol', 35)),
    /* v21 : 달구 산책 — 목줄/탐지 반지름 · 지속 시간 · 테두리 (v22 : 쿨타임 · 짖을 몬스터) */
    dogRange: Math.max(1, num('frDogRange', 140)),
    dogWalkSec: Math.max(1, num('frDogWalkSec', 120)),
    dogCoolSec: Math.max(0, num('frDogCoolSec', 60)),
    dogRingOn: sw('frDogRingOn', 1),
    /* v26 : 달구 레벨별 필요 별·속도·범위 */
    dogLvCost: listNum('frDogLvCost', [2, 3, 4, 5, 6, 8, 10, 13, 16]),
    dogLvSpeed: listNum('frDogLvSpeed', [175, 185, 196, 208, 220, 233, 247, 262, 278, 295]),
    dogLvRange: listNum('frDogLvRange', [140, 158, 176, 196, 218, 242, 268, 296, 326, 360]),
    /* v24 : 축지법 속도(배)·시간(초) · 탐지 테두리 표시 · 필드 입장 규칙 */
    galeSpeed: (function () {
      const el = $('#frGaleSpeed');
      const n = Math.round(Number(el ? el.value : 1.8) * 10) / 10;
      return Number.isFinite(n) && n > 0 ? Math.max(0.1, n) : 1.8;
    })(),
    galeSec: Math.max(1, num('frGaleSec', 5)),
    detectRingOn: sw('frDetectRingOn', 1),
    /* v45 : 각 몬스터 카드의 탐지범위 표시 스위치 — 그림자=monShow+shadow, 정예=bossShow+elite, 초롱=lantern */
    detectRingKinds: {
      shadow: sw('frMonShow', 1),
      elite: sw('frBossShow', 1),
      lantern: sw('frLanternShow', 1)
    },
    entryMinStars: Math.max(0, num('frEntryMinStars', 5)),
    /* v27 : 정예 보너스 별 — 주기(초) · 한 알에 든 개수 · 사라지기까지(초) */
    /* v46 : eliteStarOn — 벼락 도깨비 보너스 별 뿌리기 ON/OFF */
    eliteStarOn: sw('frEliteStarOn', 1),
    eliteStarSec: Math.max(1, num('frEliteStarSec', 20)),
    eliteStarN: Math.max(1, num('frEliteStarN', 3)),
    eliteStarLife: Math.max(1, num('frEliteStarLife', 15)),
    /* v44 : 🏮 붉은 초롱 귀신 — 마릿수·이동 속도·크기·탐지 범위·사거리·탄환 속도·공격력·쿨타임 */
    lanternCount: Math.max(0, num('frLanternCount', 2)),
    lanternSpeed: Math.max(1, num('frLanternSpeed', 26)),
    lanternScale: Math.max(1, num('frLanternScale', 100)),
    lanternDetectRx: Math.max(1, num('frLanternDetectRx', 440)),
    lanternRange: Math.max(1, num('frLanternRange', 260)),
    lanternShotSpeed: Math.max(1, num('frLanternShotSpeed', 240)),
    lanternStar: Math.max(1, num('frLanternStar', 1)),
    lanternCoolSec: (function () {
      const el = $('#frLanternCoolSec');
      const n = Math.round(Number(el ? el.value : 2) * 10) / 10;
      return Number.isFinite(n) && n > 0 ? Math.max(0.1, n) : 2;
    })(),
    /* v46 : 🏮 초롱 귀신 보너스 별 — 뿌리기 ON/OFF · 생성 주기(초) · 별 1알 개수 · 유지 시간(초) */
    lanternStarOn: sw('frLanternStarOn', 1),
    lanternStarSec: Math.max(1, num('frLanternStarSec', 25)),
    lanternStarN: Math.max(1, num('frLanternStarN', 2)),
    lanternStarLife: Math.max(1, num('frLanternStarLife', 15)),
    entryUnlimited: sw('frEntryUnlimited', 1),
    entryDailyMax: Math.max(1, num('frEntryDailyMax', 5)),
    zeroRescue: sw('frZeroRescue', 1),
    dogBarkKinds: (function () {
      const o = {};
      MONSTER_KINDS.forEach((k) => {
        const cb = document.querySelector('#frDogKinds input[data-bark="' + k.id + '"]');
        o[k.id] = cb ? (cb.checked ? 1 : 0) : 1;
      });
      return o;
    })(),
    monEdge: col('frMonEdge', '#c6ccda'), monFill: col('frMonFill', '#8fa0bd'),
    bossEdge: col('frBossEdge', '#60a0ff'), bossFill: col('frBossFill', '#6a7cff'),
    skills: {
      /* v24(10) : 필드스킬은 무조건 1회 사용으로 고정 */
      teleport: { price: num('fsPriceTeleport', 1), count: 1, show: sw('fsShowTeleport', 1) },
      return: { price: num('fsPriceReturn', 1), count: 1, show: sw('fsShowReturn', 1) },
      invis: { price: num('fsPriceInvis', 2), count: 1, show: sw('fsShowInvis', 1) },
      gale: { price: num('fsPriceGale', 2), count: 1, show: sw('fsShowGale', 1) }
    }
  };
}
if ($('#frSaveAll')) $('#frSaveAll').addEventListener('click', () => fieldSave(collectFieldRules()));
['frSave1', 'frRoomSave', 'frDogSave'].forEach((id) => {
  const b = $('#' + id);
  if (b) b.addEventListener('click', () => fieldSave(collectFieldRules()));
});
/* v22 : 가로를 고치면 '세로 자동 ○○px' 안내가 바로 따라온다 */
AUTO_RY.forEach(([inId]) => {
  const inp = $('#' + inId);
  if (inp) inp.addEventListener('input', autoRyHints);
});
/* v22 : [🐾 소환] 소환물 목록 — 새 소환물은 이 배열에 한 줄만 더하면 카드가 자동으로 생긴다 */
const SUMMON_CATALOG = [
  { id: 'dalgu', icon: '🐶', name: '달구', desc: '목줄로 따라다니며 가까운 요괴에게 짖어 쫓아요', panel: '#summon-dalgu' },
  { id: 'gona', icon: '🌫️', name: '가오나시', desc: '터치하면 5분마다 별 1개를 뿌려요', panel: '' },
  { id: 'soot', icon: '🐾', name: '먼지 친구', desc: '다실을 부지런히 돌아다녀요', panel: '' },
  /* v26(11) : 아이들 취향 소환 캐릭터 5종 — 초대 창 캐릭터 카드에서 소환해요 */
  { id: 'hamzzi', icon: '🐹', name: '햄찌', desc: '불룩한 볼에 먹이를 모으는 햄스터예요', panel: '' },
  { id: 'tokki', icon: '🐰', name: '토끼', desc: '긴 귀를 갸웃거리며 따라다녀요', panel: '' },
  { id: 'nyangi', icon: '🐱', name: '냥이', desc: '회색 꼬리를 살랑이는 고양이예요', panel: '' },
  { id: 'ppiyak', icon: '🐤', name: '삐약이', desc: '노란 병아리가 뒤뚱뒤뚱 걸어요', panel: '' },
  { id: 'gongryong', icon: '🦕', name: '공룡이', desc: '등가시가 앙증맞은 아기 공룡이에요', panel: '' }
];
/* v26 : 달구 레벨 설명 한 줄 — 지금 레벨과 다음 레벨 수치 (v42 : 공용 레벨) */
function dogLvText() {
  const lv = dogSharedLv() || 1;
  if (lv >= 10) return 'lv.10 (최고) · 속도 ' + (dogLvCfg().speed[9] || 295) + 'px/s';
  const c = dogLvCfg();
  return 'lv.' + lv + ' → lv.' + (lv + 1) + ' · 속도 ' + (c.speed[lv - 1] || 175) + '→' + (c.speed[lv] || 185) + 'px/s · 범위 ' + (c.range[lv - 1] || 140) + '→' + (c.range[lv] || 158) + 'px · 별 ' + (c.cost[lv - 1] || 3) + '개';
}
function summonSummary(id) {
  const f = S.field || {};
  if (id === 'dalgu') {
    const rx = Number(f.dogRange) || 140;
    const on = MONSTER_KINDS.filter((k) => {
      const v = (f.dogBarkKinds || {})[k.id];
      return v === undefined ? true : !!Number(v);
    }).map((k) => k.label).join(', ') || '없음';
    return [
      ' 목줄·탐지 가로 ' + rx + 'px (세로 자동 ' + Math.round(rx * 0.6) + 'px)',
      ' 지속 ' + (Number(f.dogWalkSec) || 120) + '초 · 쿨타임 ' + (f.dogCoolSec === undefined ? 60 : f.dogCoolSec) + '초',
      ' 짖는 대상 ' + on,
      ' 레벨 ' + dogLvText()
    ];
  }
  return [];
}
function renderSummonCatalog() {
  const box = $('#summonCatalog');
  if (!box) return;
  box.innerHTML = '';
  SUMMON_CATALOG.forEach((s) => {
    const card = document.createElement('div');
    card.className = 'li';
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = s.icon + ' ' + s.name;
    const tm = document.createElement('span');
    tm.className = 'tm';
    tm.style.whiteSpace = 'pre-line';
    tm.style.textAlign = 'left';
    tm.style.flex = '1';
    tm.textContent = s.desc + (summonSummary(s.id).join(''));
    card.appendChild(nm);
    card.appendChild(tm);
    if (s.panel) {
      const go = document.createElement('button');
      go.textContent = '능력 세팅';
      go.addEventListener('click', () => {
        const p = $(s.panel);
        if (!p) return;
        p.classList.remove('fold');
        try { p.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      });
      card.appendChild(go);
    }
    box.appendChild(card);
  });
}
/* v22 : 다실 BGM 버튼 · 필드 🎵 [기본값으로 되돌리기] */
if ($('#roomBgmUp')) $('#roomBgmUp').addEventListener('click', () => $('#bgmFile').click());
if ($('#fieldVolReset')) $('#fieldVolReset').addEventListener('click', () => {
  S.fieldVolPct = null;
  try { localStorage.removeItem('somi.fieldVol'); } catch (e) {}
  paintFieldVol();
  if (S.scene === 'out' && BGM.audio) BGM.fadeTo(fieldVolGain(), 160);
  toast('🎵 필드 배경음을 기본값(' + Math.round(fieldBgmDefaultPct()) + '%)으로 되돌렸어요');
});
/* v18 : 필드 별 뿌리기 · 비우기 */
if ($('#frStarRain')) $('#frStarRain').addEventListener('click', () => {
  if (S.role !== 'haku') return;
  const el = $('#frRainN');
  /* v47 : 뿌릴 개수 상한 해제 — 최소 1개만 보장 */
  const n = Math.max(1, Math.floor(Number(el ? el.value : 10) || 10));
  send({ t: 'field_star_rain', n });
  if ($('#frStarMsg')) $('#frStarMsg').textContent = '별 ' + n + '개를 뿌리는 중……';
});
if ($('#frStarClear')) $('#frStarClear').addEventListener('click', () => {
  if (S.role !== 'haku') return;
  send({ t: 'field_star_clear' });
});
/* v18 : 필드 BGM 올리기 · 지우기 */
function fieldBgmStatus() {
  const el = $('#fieldBgmMsg');
  if (!el) return;
  el.textContent = S.fieldBgmVer
    ? '지금 필드 BGM 이 등록되어 있어요 — 밖에 나가면 이 음악이 나오고, 다실에서는 다실 BGM 이 나와요.'
    : '지금은 기본 필드 음악이 나요 — 올린 곡이 없으면 이 기본 음악이 흘러요. 올리면 그 곡으로 바뀌여요.';
  /* v21 : 기본 볼륨 입력칸도 현재 값으로 맞춘다 */
  const vol = $('#frBgmVol');
  if (vol && document.activeElement !== vol) vol.value = String(Math.round(fieldBgmDefaultPct()));
  fieldBgmStatusPaint();
}
/* v21 : 설정이 바뀌면 필드 볼륨 버튼과 소리 크기를 바로 다시 맞춘다 */
function fieldBgmStatusPaint() {
  try { paintFieldVol(); } catch (e) {}
  if (S.scene === 'out' && BGM.audio) BGM.fadeTo(fieldVolGain(), 160);
}
if ($('#fieldBgmUp')) $('#fieldBgmUp').addEventListener('click', () => $('#fieldBgmFile').click());
/* v21 : 카테고리 접기/펼치기 — 제목을 누르면 그 칸만 열린다 (v22 : 다실·필드·소환 탭 모두) */
(function initFieldAccordion() {
  const tabs = [...document.querySelectorAll('#admin [id^="atab-"]')].filter((el) => el.querySelector('h4.acc'));
  tabs.forEach((tab) => {
    const boxes = [...tab.querySelectorAll('.adminBox')].filter((b) => b.querySelector('h4.acc'));
    boxes.forEach((box, i) => {
      const h = box.querySelector('h4.acc');
      /* 처음에는 첫 칸만 펼쳐 두고 나머지는 접어 둔다 (긴 스크롤 없이 항목을 바로 찾게) */
      box.classList.toggle('fold', i !== 0);
      h.addEventListener('click', () => {
        box.classList.toggle('fold');
      });
    });
  });
})();
if ($('#fieldBgmFile')) $('#fieldBgmFile').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  if (S.role !== 'haku') return;
  const msg = $('#fieldBgmMsg');
  if (msg) msg.textContent = '필드 BGM 올리는 중…… 잠시만요';
  try {
    const buf = await f.arrayBuffer();
    const r = await fetch('/api/field-bgm', { method: 'POST', headers: { 'content-type': f.type || 'audio/mpeg' }, body: buf });
    const j = await r.json();
    if (j && j.ok) {
      S.fieldBgmVer = j.ver;
      if (msg) msg.textContent = '필드 BGM 을 올렸어요 (' + Math.round(j.size / 1024) + 'KB) · 밖에 나가면 바로 나와요';
      if (S.scene === 'out') BGM.applyZone();
    } else if (msg) msg.textContent = '필드 BGM 을 올리지 못했어요';
  } catch (err) { if (msg) msg.textContent = '필드 BGM 을 올리지 못했어요'; }
  e.target.value = '';
});
if ($('#fieldBgmDel')) $('#fieldBgmDel').addEventListener('click', async () => {
  if (S.role !== 'haku') return;
  const msg = $('#fieldBgmMsg');
  try {
    const r = await fetch('/api/field-bgm', { method: 'DELETE' });
    const j = await r.json();
    if (j && j.ok) {
      S.fieldBgmVer = 0;
      if (msg) msg.textContent = '필드 BGM 을 지웠어요 · 다시 기본 필드 음악이 나와요';
      BGM.applyZone();
    }
  } catch (err) {}
});
/* v19 : 스킬 버튼은 '한 번 터치'에 바로 발동한다.
   click 은 모바일에서 늦거나(두 번 눌러야 하는 경우) 조이스틱과 엇갈리므로 pointerdown 에서 바로 처리하고,
   뒤따라 오는 click 은 같은 터치로 보고 건너뛴다. */
document.querySelectorAll('.fskill').forEach((b) => {
  let lastTap = 0;
  const fire = (e) => {
    if (e) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }
    const t = performance.now();
    if (t - lastTap < 450) return;          /* pointerdown → click 중복 발동 막기 */
    lastTap = t;
    useFieldSkill(b.dataset.fs);
  };
  b.addEventListener('pointerdown', (e) => {
    try { b.setPointerCapture(e.pointerId); } catch (err) {}
    fire(e);
  }, { passive: false });
  b.addEventListener('click', (e) => { e.stopPropagation(); fire(null); });
  /* 길게 누르기·더블탭 확대가 터치를 가로채지 않게 */
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true });
});
if ($('#outShopBtn')) $('#outShopBtn').addEventListener('click', openFieldShop);
if ($('#fieldShopClose')) $('#fieldShopClose').addEventListener('click', () => $('#fieldShop').classList.add('hidden'));

/* ═══════════ v25(8) : 전 화면 오류제보 — 배경 캔버스 + 열린 HTML 팝업까지 한 장으로 캡처 ═══════════ */
let bugShotData = '';
function bugReportContext() {
  let nick = '';
  if (S.me && S.me.nick) nick = S.me.nick;
  else { try { const p = readProfile(); if (p && p.nick) nick = p.nick; } catch (e) {} }
  const openModals = [];
  document.querySelectorAll('.modal, .screen, #invite, #tut').forEach((el) => {
    if (!el.id || el.id === 'bugReport') return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return;
    if (el.classList.contains('hidden')) return;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    if (el.id === 'login' || el.id === 'create' || el.id === 'join' || el.id === 'claim') {
      if (!S.joined) openModals.push(el.id);
    } else openModals.push(el.id);
  });
  const base = !S.joined ? 'login' : (S.scene === 'out' ? 'field' : 'room');
  const uniq = openModals.filter((v, i, a) => a.indexOf(v) === i).slice(0, 8);
  return { userId: nick, nickname: nick || '익명', scene: base + (uniq.length ? ':' + uniq.join('+') : '') };
}
function capRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(Number(r) || 0, Math.min(w, h) / 2));
  ctx.beginPath();
  if (rr > 0.2) {
    ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath();
  } else ctx.rect(x, y, w, h);
}
function capColors(s) {
  const m = String(s || '').match(/rgba?\([^)]+\)/g);
  return m || [];
}
function capWrap(ctx, text, maxW) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach((para) => {
    if (!para) { out.push(''); return; }
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      if (line && ctx.measureText(test).width > maxW) { out.push(line); line = ch; }
      else line = test;
    }
    if (line) out.push(line);
  });
  return out;
}
function capText(ctx, text, rect, cs, clip) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  if (!raw) return;
  const fs = parseFloat(cs.fontSize) || 12;
  const lh0 = parseFloat(cs.lineHeight);
  const lh = Number.isFinite(lh0) && lh0 > 0 ? lh0 : fs * 1.32;
  const padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0, padT = parseFloat(cs.paddingTop) || 0;
  const maxW = Math.max(8, rect.width - padL - padR - 2);
  ctx.save();
  if (clip) { ctx.beginPath(); ctx.rect(rect.left, rect.top, rect.width, rect.height); ctx.clip(); }
  ctx.font = cs.font || ((cs.fontWeight || '400') + ' ' + fs + 'px ' + (cs.fontFamily || 'sans-serif'));
  ctx.fillStyle = cs.color || '#fff';
  const align = cs.textAlign || 'left';
  ctx.textBaseline = 'top';
  ctx.textAlign = align === 'center' ? 'center' : (align === 'right' || align === 'end' ? 'right' : 'left');
  const x = align === 'center' ? rect.left + rect.width / 2 : (align === 'right' || align === 'end' ? rect.right - padR : rect.left + padL);
  const lines = capWrap(ctx, raw, maxW);
  let y;
  if (String(cs.display || '').indexOf('flex') >= 0 && cs.alignItems === 'center') {
    y = rect.top + (rect.height - lines.length * lh) / 2;
  } else {
    y = rect.top + padT;
  }
  for (const ln of lines) { if (ln) ctx.fillText(ln, x, y); y += lh; }
  ctx.restore();
}
function capDrawElement(ctx, el, vw, vh, alpha) {
  if (!el || !el.tagName) return;
  const tag = el.tagName.toLowerCase();
  if (tag === 'script' || tag === 'style' || tag === 'link' || tag === 'meta' || tag === 'title' || tag === 'head' || tag === 'noscript' || tag === 'option' || tag === 'br') return;
  if (el.id === 'bugReportBtn' || el.id === 'bugReport') return;
  if (el.closest && el.closest('#bugReportBtn,#bugReport')) return;
  let cs;
  try { cs = getComputedStyle(el); } catch (e) { return; }
  if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return;
  const op = parseFloat(cs.opacity);
  const a = alpha * (Number.isFinite(op) ? op : 1);
  if (a <= 0.01) return;
  const rect = el.getBoundingClientRect();
  if (rect.width < 0.1 || rect.height < 0.1) return;
  if (rect.right < -4 || rect.bottom < -4 || rect.left > vw + 4 || rect.top > vh + 4) {
    /* 화면 밖 요소도 자식 중 일부가 들어올 수 있지만 fixed/overflow 대부분 밖이라 건너뛴다 */
  }
  const inView = !(rect.right < 0 || rect.bottom < 0 || rect.left > vw || rect.top > vh);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  const radius = parseFloat(cs.borderTopLeftRadius) || 0;
  if (inView && tag !== 'canvas' && tag !== 'img' && tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
    const bg = cs.backgroundColor;
    if (bg && bg !== 'transparent' && !/rgba\(0, 0, 0, 0\)/.test(bg)) {
      ctx.fillStyle = bg; capRoundRect(ctx, rect.left, rect.top, rect.width, rect.height, radius); ctx.fill();
    }
    if (cs.backgroundImage && cs.backgroundImage !== 'none' && !/^url\(/.test(cs.backgroundImage)) {
      const cols = capColors(cs.backgroundImage);
      if (cols.length) {
        try {
          const gr = ctx.createLinearGradient(rect.left, rect.top, rect.left, rect.bottom);
          gr.addColorStop(0, cols[0]); gr.addColorStop(1, cols[cols.length - 1]);
          ctx.fillStyle = gr; capRoundRect(ctx, rect.left, rect.top, rect.width, rect.height, radius); ctx.fill();
        } catch (e) {}
      }
    }
    const bw = Math.max(parseFloat(cs.borderTopWidth) || 0, parseFloat(cs.borderLeftWidth) || 0);
    if (bw > 0 && cs.borderTopStyle !== 'none' && cs.borderTopColor) {
      ctx.strokeStyle = cs.borderTopColor; ctx.lineWidth = bw;
      capRoundRect(ctx, rect.left + bw / 2, rect.top + bw / 2, rect.width - bw, rect.height - bw, Math.max(0, radius - bw / 2)); ctx.stroke();
    }
  }
  if (inView && tag === 'canvas') {
    try { if (el.width > 0 && el.height > 0) ctx.drawImage(el, rect.left, rect.top, rect.width, rect.height); } catch (e) {}
  } else if (inView && tag === 'img') {
    try { if (el.complete && el.naturalWidth > 0) ctx.drawImage(el, rect.left, rect.top, rect.width, rect.height); } catch (e) {}
  } else if (inView && tag === 'input') {
    const typ = (el.type || 'text').toLowerCase();
    if (typ !== 'checkbox' && typ !== 'radio' && typ !== 'range' && typ !== 'file' && typ !== 'hidden') {
      const bg = cs.backgroundColor; ctx.fillStyle = bg && bg !== 'transparent' ? bg : '#fffaf0';
      capRoundRect(ctx, rect.left, rect.top, rect.width, rect.height, radius); ctx.fill();
      if (parseFloat(cs.borderTopWidth) > 0) { ctx.strokeStyle = cs.borderTopColor || '#b89468'; ctx.lineWidth = parseFloat(cs.borderTopWidth) || 1; capRoundRect(ctx, rect.left, rect.top, rect.width, rect.height, radius); ctx.stroke(); }
      const txt = typ === 'password' ? '•'.repeat(String(el.value || '').length) : (el.value || el.placeholder || '');
      ctx.save(); ctx.beginPath(); ctx.rect(rect.left, rect.top, rect.width, rect.height); ctx.clip();
      ctx.font = cs.font || ('400 ' + (parseFloat(cs.fontSize) || 12) + 'px sans-serif');
      ctx.fillStyle = el.value ? (cs.color || '#2c1a10') : '#9b8a74'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(String(txt), rect.left + (parseFloat(cs.paddingLeft) || 6), rect.top + rect.height / 2);
      ctx.restore();
    } else if (inView && typ === 'checkbox') {
      const bg = cs.backgroundColor; ctx.fillStyle = bg && bg !== 'transparent' ? bg : '#c9b48c';
      capRoundRect(ctx, rect.left, rect.top, rect.width, rect.height, radius || 4); ctx.fill();
    }
  } else if (inView && tag === 'textarea') {
    const bg = cs.backgroundColor; ctx.fillStyle = bg && bg !== 'transparent' ? bg : '#fffaf0';
    capRoundRect(ctx, rect.left, rect.top, rect.width, rect.height, radius); ctx.fill();
    const txt = el.value || el.placeholder || '';
    ctx.save(); ctx.beginPath(); ctx.rect(rect.left, rect.top, rect.width, rect.height); ctx.clip();
    ctx.font = cs.font || ('400 ' + (parseFloat(cs.fontSize) || 12) + 'px sans-serif');
    ctx.fillStyle = el.value ? (cs.color || '#2c1a10') : '#9b8a74'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    const fs = parseFloat(cs.fontSize) || 12; const lh = fs * 1.45; let ty = rect.top + (parseFloat(cs.paddingTop) || 8);
    String(txt).split(/\r?\n/).forEach((ln) => { ctx.fillText(ln, rect.left + (parseFloat(cs.paddingLeft) || 8), ty); ty += lh; });
    ctx.restore();
  } else if (inView && tag === 'select') {
    const bg = cs.backgroundColor; ctx.fillStyle = bg && bg !== 'transparent' ? bg : '#fffaf0';
    capRoundRect(ctx, rect.left, rect.top, rect.width, rect.height, radius); ctx.fill();
    ctx.fillStyle = cs.color || '#2c1a10'; ctx.font = cs.font || '400 12px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const opt = el.options && el.options[el.selectedIndex]; if (opt) ctx.fillText(opt.text, rect.left + 6, rect.top + rect.height / 2);
  }
  if (inView && tag !== 'input' && tag !== 'textarea' && tag !== 'select' && tag !== 'canvas' && tag !== 'img') {
    const kids = el.children ? el.children.length : 0;
    if (!kids) {
      const txt = el.textContent || '';
      if (txt.trim()) capText(ctx, txt, rect, cs, true);
    } else {
      /* 바로 아래 텍스트 노드(예: <div>글 <b>값</b></div>)는 Range 좌표로 그린다 */
      for (const nd of el.childNodes) {
        if (nd.nodeType !== 3 || !nd.nodeValue || !nd.nodeValue.trim()) continue;
        try {
          const rg = document.createRange(); rg.selectNodeContents(nd);
          const rr = rg.getClientRects()[0] || rg.getBoundingClientRect();
          if (rr && rr.width > 0.5 && rr.height > 0.5) {
            ctx.save(); ctx.font = cs.font || ((cs.fontWeight || '400') + ' ' + (parseFloat(cs.fontSize) || 12) + 'px sans-serif');
            ctx.fillStyle = cs.color || '#fff'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
            ctx.fillText(nd.nodeValue.replace(/\s+/g, ' ').trim(), rr.left, rr.top + Math.max(0, (rr.height - (parseFloat(cs.fontSize) || 12) * 1.25) / 2));
            ctx.restore();
          }
        } catch (e) {}
      }
    }
  }
  const ov = (cs.overflow || '') + (cs.overflowX || '') + (cs.overflowY || '');
  const clipKids = /hidden|auto|scroll/.test(ov) && el.children && el.children.length;
  if (clipKids) { ctx.beginPath(); ctx.rect(rect.left, rect.top, rect.width, rect.height); ctx.clip(); }
  if (el.children && el.children.length) {
    for (const ch of el.children) capDrawElement(ctx, ch, vw, vh, a);
  }
  ctx.restore();
}
function captureBugScreen() {
  const vw = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 360);
  const vh = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 640);
  let scale = Math.min(2, 640 / vw);
  scale = Math.max(0.35, Math.min(2, scale));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(vw * scale)); cv.height = Math.max(1, Math.round(vh * scale));
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0d0907'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.save(); ctx.scale(scale, scale);
  try {
    capDrawElement(ctx, document.body, vw, vh, 1);
  } catch (e) {
    try { const gm = document.querySelector('#game'); if (gm) ctx.drawImage(gm, 0, 0, vw, vh); } catch (e2) {}
  }
  ctx.restore();
  let q = 0.72;
  let data = cv.toDataURL('image/jpeg', q);
  while (data.length > 1500000 && q > 0.45) { q -= 0.09; data = cv.toDataURL('image/jpeg', q); }
  if (data.length > 1900000) {
    const c2 = document.createElement('canvas');
    c2.width = Math.max(1, Math.round(cv.width * 0.78)); c2.height = Math.max(1, Math.round(cv.height * 0.78));
    c2.getContext('2d').drawImage(cv, 0, 0, c2.width, c2.height);
    data = c2.toDataURL('image/jpeg', 0.72);
  }
  return data;
}
function openBugReport() {
  bugShotData = '';
  try { bugShotData = captureBugScreen(); } catch (e) { bugShotData = ''; }
  const img = $('#bugShot'); if (img) img.src = bugShotData;
  const note = $('#bugNote'); if (note) note.value = '';
  const err = $('#bugErr'); if (err) err.textContent = '';
  const ctx = bugReportContext();
  const info = $('#bugCtx'); if (info) info.textContent = '👤 ' + ctx.nickname + ' · 🎬 ' + ctx.scene;
  const modal = $('#bugReport'); if (modal) modal.classList.remove('hidden');
  setTimeout(() => { try { if (note) note.focus(); } catch (e) {} }, 80);
}
async function sendBugReport() {
  const noteEl = $('#bugNote');
  const note = noteEl ? String(noteEl.value || '').trim() : '';
  const err = $('#bugErr');
  if (!note) { if (err) err.textContent = '어떤 문제가 있었는지 한 줄 적어 주세요.'; return; }
  if (!bugShotData) { bugShotData = captureBugScreen(); const img = $('#bugShot'); if (img) img.src = bugShotData; }
  const ctx = bugReportContext();
  const btn = $('#bugSend');
  if (btn) { btn.disabled = true; btn.textContent = '보내는 중…'; }
  try {
    const r = await fetch('/api/bug-report', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user_id: ctx.userId, nickname: ctx.nickname, scene: ctx.scene, note, screenshot_data: bugShotData })
    });
    const j = await r.json().catch(() => ({}));
    if (j && j.ok) {
      const modal = $('#bugReport'); if (modal) modal.classList.add('hidden');
      toast('📷 오류제보를 보냈어요 — 고마워요!');
    } else if (err) err.textContent = '보내지 못했어요' + (j && j.error ? ' (' + j.error + ')' : '') + '. 잠시 뒤 다시 시도해 주세요.';
  } catch (e) {
    if (err) err.textContent = '보내지 못했어요 — 연결을 확인해 주세요.';
  }
  if (btn) { btn.disabled = false; btn.textContent = '📨 제보 보내기'; }
}
if ($('#bugReportBtn')) $('#bugReportBtn').addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); openBugReport(); });
if ($('#bugSend')) $('#bugSend').addEventListener('click', sendBugReport);
if ($('#bugClose')) $('#bugClose').addEventListener('click', () => { const m = $('#bugReport'); if (m) m.classList.add('hidden'); });

/* ═══════════ 부팅 ═══════════ */
resize();
(function fitViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const fit = () => {
    document.documentElement.style.setProperty('--vvh', Math.round(vv.height) + 'px');
    /* 키보드가 올라온 상태(화면이 크게 줄었다)면 조이스틱·채팅을 함께 줄여 서로 겹치지 않게 한다 */
    const kb = (window.innerHeight - vv.height) > 140;
    const app = $('#app');
    if (app) app.classList.toggle('kbopen', kb);
    resize();
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
})();
/* 오디오 잠금 해제 : 첫 터치·키 입력 */
['pointerdown', 'touchstart', 'keydown'].forEach((ev) => {
  window.addEventListener(ev, () => BGM.unlock(), { once: true, passive: true });
});
drawLoginArt();
SKY.phase = phaseNow();
refreshWeather();
setInterval(refreshWeather, 18 * 60 * 1000);
requestAnimationFrame(loop);
(function boot() {
  /* AI 전용 10분 방문 링크 ?ai_visit=토큰 */
  try {
    const ai = new URL(location.href).searchParams.get('ai_visit');
    if (ai) { startAiVisit(ai.trim().toUpperCase()); return; }
  } catch (e) {}
  /* 초대 링크 ?invite=CODE → 코드 입력 없이 바로 캐릭터 생성 */
  try {
    const inv = new URL(location.href).searchParams.get('invite');
    if (inv) {
      S.pendingInvite = inv.trim().toUpperCase();
      openJoin();
      return;
    }
  } catch (e) {}
  let kickedBy = '';
  try { kickedBy = localStorage.getItem('somi.kicked') || ''; localStorage.removeItem('somi.kicked'); } catch (e) {}
  if (kickedBy) {
    $('#login').classList.remove('hidden');
    if (kickedBy.charAt(0) === '!') loginErr(kickedBy.slice(1));
    else loginErr('방에서 내보내졌어요' + (kickedBy !== '1' ? ' (' + kickedBy + ')' : '') + '. 다시 들어가려면 닉네임과 비밀번호를 넣어 주세요.');
  }
  const saved = readProfile();
  if (saved && !kickedBy) {
    $('#lNick').value = saved.nick;
    $('#lPw').value = saved.pw;
    S.pending = { nick: saved.nick, pw: saved.pw, invite: S.pending.invite || "" };
    connect(saved.nick, saved.pw);
  }
})();
})();
