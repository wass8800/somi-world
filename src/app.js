/* 이솜이 아지트 · 클라이언트 (v3) */
(function () {
'use strict';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

const WORLD = { W: 1160, H: 1260, FLOOR: 380, minX: 44, maxX: 1116, minY: 400, maxY: 1212 };
const MAP = buildMap(WORLD.W, WORLD.H, WORLD.FLOOR);

const BOTDESC = { chihiro: '포니테일 소녀', lin: '탕집 언니', noface: '가면 손님', soot: '작고 부지런한 친구' };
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
  pickSent: new Set(), train: null, trainNext: 0, falling: [], emo: new Map(),
  tab: 'rand', changeMode: false, adminStars: [], adminUsers: [], adminBots: [], adminInvites: []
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
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.floor(VW * dpr);
  canvas.height = Math.floor(VH * dpr);
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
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
      const push = Math.min(31 - d, 21 * dt + 0.15);
      const nx = me.x + (me.x - o.rx) / d * push;
      const ny = me.y + (me.y - o.ry) / d * push;
      if (walkable(nx, ny)) { me.x = nx; me.y = ny; }
    }
  }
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
    if (mode === 'register') send({ t: 'register', nick, pw, prof, claimSomi: claimSomi ? 1 : 0, invite: S.pending.invite || '' });
    else send({ t: 'login', nick, pw });
  };
  ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
  ws.onclose = () => {
    S.online = false;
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
      S.myStars = m.you.stars || 0;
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
      sys(m.you.nick + '님이 아지트에 들어왔어요');
      BGM.start();
      if (S.bgmVer) BGM.loadCustom(S.bgmVer);
      if (m.newUser) showShare();
      break;
    }
    case 'new': {
      S.meta = m.meta || S.meta;
      if (S.meta.needInvite && !S.pending.invite) {
        $('#inviteField').classList.remove('hidden');
        $('#login').classList.remove('hidden');
        $('#lErr').textContent = '처음 오셨군요! 이솜이에게 받은 기차 티켓 초대장 코드를 넣어 주세요.';
        $('#lInvite').focus();
        break;
      }
      if (!S.meta.somi) { $('#claim').classList.remove('hidden'); }
      else { showCreate(); }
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
        : m.code === 'dup' ? ((m.name || '그 캐릭터') + '는 이미 방에 있어요.')
        : m.code === 'kick_protect' ? '이솜과 하쿠는 내보내거나 지울 수 없어요.'
        : m.code === 'kick_none' ? '그 사람은 방에 없어요.'
        : m.code === 'note_perm' ? '본인이 쓴 메모만 지울 수 있어요.'
        : m.code === 'haku_fixed' ? '하쿠는 원래 하쿠 모습으로 고정되어 있어요.'
        : '닉네임과 4자리 비밀번호를 다시 확인해 주세요.';
      if (!$('#create').classList.contains('hidden')) createErr(msg);
      else if (!$('#login').classList.contains('hidden')) loginErr(msg);
      else toast(msg);
      break;
    }
    case 'join':
    case 'wake': {
      const p = m.p || m;
      addPlayer({ nick: p.nick, prof: p.prof, x: p.x, y: p.y, dir: 'down', sleeping: false, role: p.role });
      sys(p.nick + (m.t === 'wake' ? '님이 돌아왔어요' : '님이 들어왔어요'));
      updateCounts();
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
      if (S.chat.length > 240) S.chat.shift();
      appendChat(m.nick, m.txt, m.ts);
      const who = (S.me && S.me.nick === m.nick) ? S.me : S.players.get(m.nick);
      if (who) who.bubble = { txt: m.txt, until: performance.now() + 5200 };
      break;
    }
    case 'emote': {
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
      sys(m.nick + '님이 나갔어요');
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
      break;
    }
    case 'admin_invites': {
      S.adminInvites = m.list || [];
      renderAdminInvites();
      break;
    }
    case 'invite_revoked':
      toast(m.by + '님의 초대장 ' + m.code + '를 회수했어요');
      break;
    case 'stars_you':
      if (S.role !== 'haku' && typeof m.n === 'number') { S.myStars = m.n; paintStars(); }
      if (m.spent) toast('⭐ ' + m.spent + '개를 썼어요');
      break;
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
      BGM.loadCustom(m.v);
      break;
    case 'stars': {
      const keep = S.starMap;
      S.starMap = new Map();
      (m.list || []).forEach((s) => S.starMap.set(s.id, s));
      for (const id of [...S.pickSent]) if (!S.starMap.has(id)) S.pickSent.delete(id);
      break;
    }
    case 'star_taken': {
      S.starMap.delete(m.id);
      if (m.nick === (S.me && S.me.nick)) {
        S.myStars = m.total;
        paintStars();
        SFX.take();
      } else {
        toast('⭐ ' + m.nick + '님이 별사탕을 주웠어요');
      }
      break;
    }
    case 'star_gain':
      if (typeof m.total === 'number') S.myStars = m.total;
      else if (typeof m.n === 'number' && m.why !== 'pick') S.myStars = Math.max(0, S.myStars + m.n);
      paintStars();
      if (m.why === 'invite_revoke' || m.why === 'invite_expired') toast('초대장 별 ' + m.n + '개를 돌려받았어요');
      break;
    case 'train': {
      S.train = { id: m.id, wi: m.wi, t0: performance.now() - Math.max(0, Date.now() - m.t0), dur: m.dur || 12000, tapped: false };
      showTrainMsg();
      break;
    }
    case 'train_ok': {
      if (typeof m.total === 'number') S.myStars = m.total;
      paintStars();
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
    dir: p.dir || 'down', walking: !!p.walking, sleeping: !!p.sleeping, bubble: null, emo: null
  };
  if (old) { old.x = p.x; old.y = p.y; old.tx = p.x; old.ty = p.y; old.sleeping = !!p.sleeping; old.prof = p.prof || old.prof; }
  else S.players.set(p.nick, base);
}
function addBot(b, old) {
  const rec = {
    id: b.id, char: b.char, name: b.name || b.char, mode: b.mode || 'bot', controlled: !!b.controlled,
    x: b.x, y: b.y, rx: b.x, ry: b.y, tx: b.x, ty: b.y,
    dir: b.dir || 'down', walking: !!b.walking, bubble: old ? old.bubble : null, emo: old ? old.emo : null
  };
  if (old) { rec.rx = old.rx; rec.ry = old.ry; rec.tx = old.tx; rec.ty = old.ty; }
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
  /* 창밖 바다기차 터치 (한 편에 한 번만) */
  if (S.train && !S.train.tapped) {
    const wd = MAP.windows[S.train.wi];
    if (wd && inRect(p, { x: wd.x, y: wd.y + wd.h * 0.5, w: wd.w, h: wd.h * 0.5 })) {
      S.train.tapped = true;
      send({ t: 'train_bonus', tid: S.train.id });
      return;
    }
  }
  /* 현관 쪽지판 터치 */
  if (MAP.board && inRect(p, MAP.board)) { openNotes(); return; }

  if (S.edit) {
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

  /* 별사탕 줍기 : 가까이 가면 자동으로 주워진다 (하쿠는 별을 먹지 않는다) */
  if (S.role !== 'haku') for (const st of S.starMap.values()) {
    if (S.pickSent.has(st.id)) continue;
    if (dist(me.x, me.y, st.x, st.y) < 38) {
      S.pickSent.add(st.id);
      send({ t: 'star_take', id: st.id });
    }
  }

  if (now - S.lastSend > 80) {
    send({ t: 'move', x: Math.round(me.x), y: Math.round(me.y), d: me.dir, w: me.walking ? 1 : 0 });
    S.lastSend = now;
  }
  for (const p of S.players.values()) {
    p.rx += (p.tx - p.rx) * Math.min(1, dt * 11);
    p.ry += (p.ty - p.ry) * Math.min(1, dt * 11);
  }
  updateBots(dt, now);
  scheduleTrain(now);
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
  if (!el) return;
  el.classList.add('hidden');
  void el.offsetWidth;
  el.classList.remove('hidden');
  clearTimeout(trainMsgTimer);
  trainMsgTimer = setTimeout(() => el.classList.add('hidden'), 5200);
}
function trainFall(wi) {
  const wd = MAP.windows[typeof wi === 'number' ? wi : (S.train ? S.train.wi : 0)] || MAP.windows[0];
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
  g2.imageSmoothingEnabled = ZOOM < 0.98;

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
      g2.drawImage(ensureSky(wd.w, wd.h, wi), 0, 0, ww, wh);
      g2.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      g2.beginPath(); g2.rect(wx, wy, ww, wh); g2.clip();
    } else {
      g2.drawImage(ensureSky(wd.w, wd.h, wi), wx, wy, ww, wh);
    }
    drawWeather(g2, wx, wy, ww, wh, now);
    if (S.train && S.train.wi === wi) drawTrain(wx, wy, ww, wh, now);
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

  /* 별사탕 (콘페이토) */
  for (const st of S.starMap.values()) drawStar(st, now);
  /* 기차가 떨어뜨린 별 */
  drawFalling(now);

  positionBubbles(now);
  positionBoardTag();
}

/* 게시판 이름표를 화면 좌표로 얹어 어떤 줌에서도 또렷하게 */
function positionBoardTag() {
  const el = $('#boardTag');
  if (!el || !MAP.board) return;
  const b = MAP.board;
  const px = sx(b.x + b.w / 2), py = sy(b.y + 11);
  if (px < -70 || px > VW + 70 || py < -16 || py > VH + 16) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.style.left = clamp(px, 40, VW - 40) + 'px';
  el.style.top = Math.max(10, py) + 'px';
}

function drawTrain(wx, wy, ww, wh, now) {
  const p = clamp((now - S.train.t0) / S.train.dur, 0, 1);
  const carH = wh * 0.215;               /* 예전보다 훨씬 큰 바다기차 */
  const carW = ww * 0.30;
  const cars = 4;
  const total = carW * cars;
  const railY = wy + wh * 0.60;
  const trY = railY - carH;
  const x0 = wx - total - 12 + p * (ww + total + 24);
  /* 선로 위 그늘 */
  g2.fillStyle = 'rgba(6,12,20,.34)';
  g2.fillRect(wx, railY - 1, ww, 3);
  for (let i = 0; i < cars; i++) {
    const cx = x0 + i * carW;
    if (cx > wx + ww || cx + carW < wx) continue;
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
  if (headX > wx - 20 && headX < wx + ww + 20) {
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
  const key = d === 'left' ? '|L' : d === 'right' ? '|R' : '';
  if (isBot) return SPR[e.char + key] || SPR[e.char] || null;
  return spriteOfDir(e.prof, d);
}

function drawChar(e, isBot, now) {
  const spr = spriteFor(e, isBot);
  const px = sx(e.rx), py = sy(e.ry);
  const name = isBot ? (e.name || e.char) : e.nick;
  let h = (spr && spr.h ? spr.h : 196) * ZOOM;
  if (px < -140 || px > VW + 140 || py < -60 || py > VH + 140) {
    hideBubble(e);
    e._tagY = null;
    return;
  }
  /* 감정 표현 점프 */
  let jump = 0;
  if (e.emo && e.emo.until > now) {
    const passed = 2600 - (e.emo.until - now);
    jump = -Math.abs(Math.sin(passed / 105)) * 10 * ZOOM;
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
    /* 캐릭터이미지가 바라보는 방향과 이동 방향을 맞춘다 */
    const base = isBot ? ((spr && spr.facing) || 'right') : ((e.prof && e.prof.facing) || 'right');
    const flip = !(spr && spr.noFlip) && ((e.dir === 'left' && base === 'right') || (e.dir === 'right' && base === 'left'));
    g2.save();
    g2.translate(px, py + bob + float + jump);
    if (flip) g2.scale(-1, 1);
    g2.drawImage(spr.cv, Math.round(-w / 2), Math.round(-h), Math.round(w), Math.round(h));
    g2.restore();
  }
  /* 이름표 */
  const tagY = py - h - 7 * ZOOM - 4 + jump;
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

    /* 감정 표현 말풍선 */
    const ee = emoEls.get(key);
    if (e.emo && e.emo.until > now && e._tagY != null) {
      let d = ee;
      if (!d) {
        d = document.createElement('div');
        d.className = 'ebubble';
        $('#bubbles').appendChild(d);
        emoEls.set(key, d);
        d.textContent = e.emo.e;
      }
      d.style.left = clamp(sx(e.rx), 18, VW - 18) + 'px';
      d.style.top = Math.max(12, e._tagY - 18) + 'px';
    } else if (ee) { ee.remove(); emoEls.delete(key); }
  }
}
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
  const crown = nick === '이솜' ? '👑' : nick === '하쿠' ? '🐉' : '';
  d.innerHTML = crown + '<b style="color:' + nameColor(nick) + '">' + esc(nick) + '</b> ' + esc(txt) +
    ' <span style="color:#7a5a44;font-size:9px">' + hh + ':' + mm + '</span>';
  return d;
}
function appendChat(nick, txt, ts) {
  const log = $('#log');
  const ph = document.getElementById('ph');
  if (ph) ph.remove();
  log.appendChild(chatLine(nick, txt, ts));
  trimLog();
  log.scrollTop = log.scrollHeight;
  /* 전체 채팅이 열려 있으면 거기에도 이어 붙인다 */
  if ($('#chatFull').classList.contains('open')) {
    const full = $('#chatFullLog');
    full.appendChild(chatLine(nick, txt, ts));
    while (full.children.length > 260) full.removeChild(full.firstChild);
    full.scrollTop = full.scrollHeight;
  }
}
function renderChatFull() {
  const box = $('#chatFullLog');
  box.innerHTML = '';
  (S.chat || []).forEach((m) => box.appendChild(chatLine(m.nick, m.txt, m.ts)));
  while (box.children.length > 260) box.removeChild(box.firstChild);
  box.scrollTop = box.scrollHeight;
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
  $('#chatPanel').style.flexBasis = chatFolded ? '28px' : '208px';
  $('#log').classList.toggle('hidden', chatFolded);
  $('#inputRow').classList.toggle('hidden', chatFolded);
  $('#emoRow').classList.toggle('hidden', chatFolded);
  $('#chatPad').classList.toggle('hidden', chatFolded);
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
  $('#myStars').textContent = S.myStars || 0;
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
  const admin = isSomi || isHaku;
  const show = (sel, on) => { const el = $(sel); if (el) el.classList.toggle('hidden', !on); };
  /* 하단 최근 채팅 오른쪽 끝 세로 1열 — 화면을 가리던 위쪽 도구 줄은 없앴다 */
  show('#btnChar', true);
  show('#btnRank', true);
  show('#btnNotes', true);
  show('#btnInvite', admin);
  show('#btnDeco', admin);
  show('#btnTicket', admin);
  show('#btnKick', admin);
  show('#btnAdmin', isHaku);
  $('#inviteField').classList.remove('hidden');
  if (!admin && S.edit) setEdit(false);
  buildInvite();
  buildDojo();
  renderTickets();
}

/* ═══════════ 내 캐릭터 · 캐릭터 변경 · 탈퇴 ═══════════ */
function openMe() {
  if (!S.me) return;
  const roleTxt = S.role === 'haku' ? ' · 하쿠(관리자)' : S.role === 'somi' ? ' · 이솜(주인공)' : '';
  $('#meNick').textContent = S.me.nick + roleTxt;
  $('#meChange').classList.toggle('hidden', S.role === 'haku');
  $('#meDelete').classList.toggle('hidden', S.role === 'haku' || S.me.nick === '이솜');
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
$('#meLogout').addEventListener('click', () => { $('#me').classList.add('hidden'); $('#logout').click(); });
$('#meDelete').addEventListener('click', () => {
  askConfirm('계정을 삭제할까요?', '닉네임·캐릭터·내 별 기록이 모두 지워지고 되돌릴 수 없어요.', () => send({ t: 'unregister' }));
});

/* ═══════════ 확인창 (실수 방지 1회) ═══════════ */
let cfFn = null;
function askConfirm(title, body, fn) {
  $('#cfTitle').textContent = title;
  $('#cfBody').textContent = body;
  cfFn = fn;
  $('#confirm').classList.remove('hidden');
}
$('#cfYes').addEventListener('click', () => {
  const f = cfFn; cfFn = null;
  $('#confirm').classList.add('hidden');
  if (f) f();
});
$('#cfNo').addEventListener('click', () => { cfFn = null; $('#confirm').classList.add('hidden'); });

/* ═══════════ 하쿠 관리 : 별 수치 · 이용자 · 소환 캐릭터 ═══════════ */
function openAdmin() {
  if (S.role !== 'haku') return;
  $('#admin').classList.remove('hidden');
  setAdminTab(adminTab);
  send({ t: 'admin_stars' });
  send({ t: 'admin_users' });
  send({ t: 'admin_bots' });
  send({ t: 'admin_invites' });
}
let adminTab = 'stars';
function setAdminTab(t) {
  adminTab = t;
  document.querySelectorAll('#admin .tabs button').forEach((b) => b.classList.toggle('sel', b.dataset.atab === t));
  $('#atab-stars').classList.toggle('hidden', t !== 'stars');
  $('#atab-users').classList.toggle('hidden', t !== 'users');
  $('#atab-bots').classList.toggle('hidden', t !== 'bots');
  $('#atab-invites').classList.toggle('hidden', t !== 'invites');
  $('#atab-new').classList.toggle('hidden', t !== 'new');
}
function smallBtn(txt, fn, danger) {
  const b = document.createElement('button');
  b.textContent = txt;
  if (danger) b.className = 'danger';
  b.addEventListener('click', fn);
  return b;
}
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
    if (u.nick !== '하쿠' && u.nick !== '이솜') {
      d.appendChild(smallBtn('계정 삭제', () => askConfirm(u.nick + ' 계정을 삭제할까요?', '계정·캐릭터·별 기록이 완전히 지워져요. 되돌릴 수 없어요.', () => send({ t: 'admin_user_del', nick: u.nick })), true));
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
let newCut = null, newFacing = 'right', newCutL = null, newCutR = null;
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
async function handleNewImg(file, which) {
  try {
    const img = await loadImgFile(file);
    let cv = cutout(img);
    if ($('#newDot').checked) cv = dotify(cv);
    if (which === 'left') newCutL = cv;
    else if (which === 'right') newCutR = cv;
    else newCut = cv;
    paintNewPrev();
    const label = which === 'left' ? '왼쪽면' : which === 'right' ? '오른쪽면' : '앞면';
    $('#newCharMsg').textContent = label + '을 넣었어요. 이름과 별을 정해 주세요';
  } catch (err) {
    $('#newCharMsg').textContent = '사진을 읽지 못했어요. 다른 사진으로 해 주세요.';
  }
}
$('#newImgIn').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) handleNewImg(f, 'front'); });
$('#newLeftIn').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) handleNewImg(f, 'left'); });
$('#newRightIn').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) handleNewImg(f, 'right'); });
$('#newMulti').addEventListener('change', () => {
  const on = $('#newMulti').checked;
  $('#newViews').classList.toggle('hidden', !on);
  $('#newImgBtn').classList.toggle('hidden', on);
  const faceRow = document.querySelector('#atab-new .facing');
  if (faceRow) faceRow.classList.toggle('hidden', on);
  $('#newCharMsg').textContent = on ? '앞면·왼쪽면·오른쪽면을 각각 넣어 주세요' : '';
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
    if (newCutL) msg.left = newCutL.toDataURL('image/png');
    if (newCutR) msg.right = newCutR.toDataURL('image/png');
    msg.facing = 'right';
  }
  send(msg);
  $('#newCharName').value = '';
  newCut = null; newCutL = null; newCutR = null;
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
  ['chihiro', 'lin', 'noface', 'soot', 'girl1', 'girl2', 'boy1', 'boy2'].forEach((a) => {
    const o = document.createElement('option');
    o.value = a;
    const nm = (SPR[a] && (a === 'chihiro' ? '치히로' : a === 'lin' ? '린' : a === 'noface' ? '가오나시' : a === 'soot' ? '숯검댕이' : a === 'girl1' ? '소녀①' : a === 'girl2' ? '소녀②' : a === 'boy1' ? '소년①' : '소년②')) || a;
    o.textContent = nm;
    sel.appendChild(o);
  });
}
function buildAdminRows() {
  const box = $('#adminRows');
  if (!box) return;
  box.innerHTML = '';
  (S.chars || []).forEach((c) => {
    const row = document.createElement('div');
    row.className = 'adminRow';
    const lb = document.createElement('label');
    lb.textContent = c.name;
    const inp = document.createElement('input');
    inp.type = 'number'; inp.min = '0'; inp.max = '99'; inp.value = String(c.cost);
    const btn = document.createElement('button');
    btn.textContent = '저장';
    btn.addEventListener('click', () => send({ t: 'char_cost', id: c.id, cost: Number(inp.value) || 0 }));
    row.appendChild(lb); row.appendChild(inp); row.appendChild(btn);
    if (!['soot', 'chihiro', 'lin', 'noface'].includes(c.id)) {
      const del = document.createElement('button');
      del.textContent = '삭제';
      del.addEventListener('click', () => send({ t: 'char_del', id: c.id }));
      row.appendChild(del);
    }
    box.appendChild(row);
  });
}
$('#newAdd').addEventListener('click', () => {
  const name = $('#newName').value.trim();
  if (!name) return toast('이름을 적어 주세요');
  send({ t: 'char_add', name, art: $('#newArt').value, cost: Number($('#newCost').value) || 0 });
  $('#newName').value = '';
});
$('#dojoClose').addEventListener('click', () => $('#dojo').classList.add('hidden'));

/* ═══════════ 친구 초대 (이솜·하쿠) ═══════════ */
function buildInvite() {
  const row = $('#inviteRow');
  if (!row) return;
  row.innerHTML = '';
  (S.chars || []).forEach((c) => {
    const s = SPR[c.art];
    if (!s) return;
    const card = document.createElement('div');
    card.className = 'icard';
    card.dataset.char = c.id;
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
function refreshInviteCards() {
  const row = $('#inviteRow');
  if (!row) return;
  const cards = [...row.children];
  const state = cards.map((card) => {
    const c = (S.chars || []).find((x) => x.id === card.dataset.char);
    const on = c && [...S.bots.values()].find((b) => b.char === c.art && b.mode === 'invite');
    return { card, on };
  });
  state.sort((a, b) => (a.on ? 1 : 0) - (b.on ? 1 : 0));
  state.forEach(({ card, on }) => {
    row.appendChild(card);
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
$('#inviteClose').addEventListener('click', () => {
  $('#invite').classList.remove('open');
  $('#btnInvite').classList.remove('on');
});

/* ═══════════ 초대장 (기차 티켓) ═══════════ */
function inviteLink(code) { return location.origin + '/?invite=' + code; }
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
    const copy = document.createElement('button');
    copy.textContent = '🔗 링크 복사';
    copy.addEventListener('click', () => { copyText(inviteLink(inv.code)); toast('초대 링크를 복사했어요'); });
    acts.appendChild(copy);
    if (!inv.used && !inv.revoked) {
      const rev = document.createElement('button');
      rev.textContent = '🧺 회수 (별 환불)';
      rev.addEventListener('click', () => send({ t: 'invite_revoke', code: inv.code }));
      acts.appendChild(rev);
    }
    d.appendChild(acts);
    box.appendChild(d);
  });
  $('#ticketCost').textContent = String((S.meta && S.meta.starRules && S.meta.starRules.inviteCost) || 5);
  $('#ticketCost2').textContent = String((S.meta && S.meta.starRules && S.meta.starRules.inviteCost) || 5);
}
$('#btnTicket').addEventListener('click', () => { renderTickets(); $('#ticket').classList.remove('hidden'); });
$('#ticketClose').addEventListener('click', () => $('#ticket').classList.add('hidden'));
$('#ticketNew').addEventListener('click', () => send({ t: 'invite_new' }));

/* ═══════════ 방 꾸미기 ═══════════ */
const DECO_ORDER = ['cushion', 'table', 'lamp', 'plant', 'shelf', 'bear', 'drawers'];
function buildDecoBar() {
  const row = $('#decoRow');
  row.innerHTML = '';
  DECO_ORDER.forEach((type) => {
    if (!FURN[type]) return;
    const b = document.createElement('button');
    b.className = 'fchip';
    b.textContent = FURN[type].label;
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
}
function setEdit(on) {
  S.edit = on;
  S.sel = null;
  if (S.drag) endDrag();
  $('#decoBar').classList.toggle('hidden', !on);
  $('#pad').classList.toggle('hidden', on);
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
    this.master.gain.value = (S.muted ? 0 : S.vol) * 0.42;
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
  },
  unlock() {
    this.ensure();
    if (this.ac && this.ac.state === 'suspended') this.ac.resume();
    this.want = true;
    if ((this.custom || S.bgmVer) && this.audio && this.audio.paused) this.playFile(S.bgmVer);
  },
  start() {
    this.ensure();
    if (!this.ac) return;
    this.want = true;
    if (this.ac.state === 'suspended') this.ac.resume();
    if (this.custom || S.bgmVer) { this.playFile(S.bgmVer); return; }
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
    if (!this.ac || this.custom || S.bgmVer) return;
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
    if (this.master) this.master.gain.value = (S.muted ? 0 : v) * 0.42;
    if (this.audio) this.audio.volume = S.muted ? 0 : v;
  },
  /* 업로드 BGM : <audio> 한 갈래로만 재생한다 (WebAudio 디코딩·앰비언트와 절대 겹치지 않게) */
  async loadCustom(ver) {
    this.custom = true;
    this.stopAmbient();
    this.playFile(ver);
  },
  playFile(ver) {
    this.custom = true;
    this.stopAmbient();
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.loop = true;
      this.audio.preload = 'auto';
      this.audio.setAttribute('playsinline', '');
    }
    const v = String(ver || S.bgmVer || 0);
    if (this.audio.dataset.v !== v) {
      this.audio.dataset.v = v;
      this.audio.src = '/api/bgm?v=' + v;
      this.audio.load();
    }
    this.audio.volume = S.muted ? 0 : S.vol;
    try {
      const p = this.audio.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  },
  fallbackAudio(ver) { this.playFile(ver); }
};
window.__bgm = BGM;
const SFX = {
  ctx() { BGM.ensure(); return BGM.ac; },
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
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  take() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    [880, 1174, 1568].forEach((f, i) => this.blip(f, t + i * 0.07, 0.22, 0.07, 'triangle'));
    this.blip(2349, t + 0.21, 0.3, 0.05, 'sine');
  },
  pop() { this.blip(520, undefined, 0.12, 0.06, 'sine'); this.blip(780, undefined, 0.1, 0.04, 'sine'); },
  chime() {
    const ac = this.ctx();
    if (!ac) return;
    const t = ac.currentTime + 0.01;
    [659, 988, 1318].forEach((f, i) => this.blip(f, t + i * 0.09, 0.4, 0.06, 'sine'));
  }
};

/* ═══════════ 볼륨 팝업 ═══════════ */
function paintVolume() {
  const v = Math.round(S.vol * 100);
  $('#volBig').value = String(v);
  $('#volVal').textContent = S.muted ? '음소거' : String(v);
  $('#volBtn').textContent = (S.muted || S.vol <= 0.005) ? '🔇 볼륨조절' : S.vol < 0.34 ? '🔉 볼륨조절' : '🔊 볼륨조절';
  document.querySelectorAll('#volQuick button').forEach((b) => {
    const bv = Number(b.dataset.v);
    b.classList.toggle('on', bv === 0 ? S.muted : Math.abs(bv / 100 - S.vol) < 0.06 && !S.muted);
  });
}
(function initVolume() {
  let v = 0.55;
  try { const s = localStorage.getItem('somi.vol'); if (s !== null) v = clamp(parseFloat(s), 0, 1); } catch (e) {}
  S.vol = isNaN(v) ? 0.55 : v;
  S.muted = S.vol <= 0.005;
  paintVolume();
})();
function setVolume(v, muted) {
  S.vol = clamp(v, 0, 1);
  if (muted === undefined) S.muted = S.vol <= 0.005;
  else S.muted = muted;
  BGM.setVolume(S.vol);
  paintVolume();
  try { localStorage.setItem('somi.vol', String(S.vol)); } catch (e) {}
  BGM.unlock();
  if (!S.muted) BGM.start();
}
$('#volBtn').addEventListener('click', () => { paintVolume(); $('#volPop').classList.remove('hidden'); });
$('#volClose').addEventListener('click', () => $('#volPop').classList.add('hidden'));
$('#volBig').addEventListener('input', (e) => setVolume(parseInt(e.target.value, 10) / 100));
document.querySelectorAll('#volQuick button').forEach((b) => {
  b.addEventListener('click', () => {
    const v = Number(b.dataset.v);
    if (v === 0) setVolume(0, true);
    else setVolume(v / 100, false);
  });
});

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
function hideScreens() { $('#login').classList.add('hidden'); $('#create').classList.add('hidden'); $('#claim').classList.add('hidden'); }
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
$('#lPw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lGo').click(); });
$('#lInvite').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lGo').click(); });
$('#claimYes').addEventListener('click', () => {
  S.claimSomi = 1;
  S.pending.nick = '이솜';
  $('#claim').classList.add('hidden');
  showCreate();
});
$('#claimNo').addEventListener('click', () => {
  S.claimSomi = 0;
  $('#claim').classList.add('hidden');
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
  drawPreviewInto('#facePrev', faceSpr);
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
  $('#faceMsg').textContent = '확인! 이 얼굴로 아지트에 갈게요';
  $('#faceOk').disabled = true;
  $('#faceMsg').style.color = '#2c7a3a';
});
$('#faceAgain').addEventListener('click', () => {
  faceThumbCanvas = null; faceSpr = null; S.faceData = null; S.faceAdj = null;
  $('#faceOk').disabled = true;
  drawPreviewInto('#facePrev', null);
  $('#faceMsg').style.color = '';
  $('#faceMsg').textContent = '[얼굴사진]을 넣고 위치를 맞춰 주세요';
  $('#camIn').click();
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
let cutCanvas = null, cutLeft = null, cutRight = null;
async function handleCutFile(file, which) {
  try {
    const img = await loadImgFile(file);
    let cv = cutout(img);
    if ($('#cutDot').checked) cv = dotify(cv);
    if (which === 'left') cutLeft = cv;
    else if (which === 'right') cutRight = cv;
    else cutCanvas = cv;
    paintFacing();
    const label = which === 'left' ? '왼쪽면' : which === 'right' ? '오른쪽면' : '앞면';
    $('#cutMsg').textContent = '[캐릭터이미지] ' + label + '으로 만들었어요' + ($('#cutDot').checked ? ' (2D 도트 필터)' : '');
  } catch (e) {
    $('#cutMsg').textContent = '[캐릭터이미지]를 읽지 못했어요.';
  }
}
$('#cutBtn').addEventListener('click', () => $('#cutIn').click());
$('#cutFrontBtn').addEventListener('click', () => $('#cutIn').click());
$('#cutLeftBtn').addEventListener('click', () => $('#cutLeftIn').click());
$('#cutRightBtn').addEventListener('click', () => $('#cutRightIn').click());
$('#cutIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleCutFile(f, 'front'); });
$('#cutLeftIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleCutFile(f, 'left'); });
$('#cutRightIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) handleCutFile(f, 'right'); });
$('#cutMulti').addEventListener('change', () => {
  const on = $('#cutMulti').checked;
  $('#cutViews').classList.toggle('hidden', !on);
  $('#cutFacing').classList.toggle('hidden', on);
  $('#cutBtn').classList.toggle('hidden', on);
  $('#cutMsg').textContent = on ? '앞면·왼쪽면·오른쪽면을 각각 넣어 주세요' : '';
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
  $('#create').classList.remove('hidden');
  $('#crWho').textContent = (S.claimSomi ? '👑 이솜' : S.pending.nick) + ' 의 캐릭터';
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
  if (tab === 'face') {
    if (!S.faceData) return createErr('[얼굴사진]을 먼저 넣고 [확인]을 눌러 주세요.');
    prof = { kind: 'face', kit: RAND.kit, face: S.faceData, adj: S.faceAdj || { dx: 0, dy: 0, zoom: 1 }, facing: 'right' };
  } else if (tab === 'cut') {
    if (!cutCanvas) return createErr('[캐릭터이미지]를 먼저 넣어 주세요.');
    prof = { kind: 'cut', img: cutCanvas.toDataURL('image/png'), facing };
    if ($('#cutMulti').checked) {
      if (cutLeft) prof.left = cutLeft.toDataURL('image/png');
      if (cutRight) prof.right = cutRight.toDataURL('image/png');
      prof.facing = 'right';
    }
  } else {
    prof = { kind: 'kit', kit: RAND.kit, hair: RAND.hair, outfit: RAND.outfit, facing: 'right' };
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

/* 로그아웃 */
$('#logout').addEventListener('click', () => {
  if (S.me) send({ t: 'bye' });
  S.logout = true;
  localStorage.removeItem('somi.profile');
  setTimeout(() => {
    try { S.ws && S.ws.close(); } catch (e) {}
    location.reload();
  }, 260);
});

/* ═══════════ 가입 후 내 정보 보내기 ═══════════ */
function shareText() {
  const nick = (S.me && S.me.nick) || S.pending.nick;
  const pw = (readProfile() && readProfile().pw) || S.pending.pw;
  return '🏮 이솜이 아지트\n닉네임: ' + nick + '\n비밀번호: ' + pw + '\n아지트 주소: ' + location.origin + '/';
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
      await navigator.share({ title: '🏮 이솜이 아지트', text });
      $('#shareMsg').textContent = '보냈어요!';
      return;
    } catch (e) { /* 취소·미지원 → 복사 안내 */ }
  }
  copyText(text);
  $('#shareMsg').textContent = '공유 시트를 쓸 수 없어 복사했어요. 카톡에 붙여 넣어 주세요.';
});
$('#shareCopy').addEventListener('click', () => { copyText(shareText()); $('#shareMsg').textContent = '복사했어요. 카톡 나와의 채팅에 붙여 넣어 주세요.'; });
$('#shareClose').addEventListener('click', () => $('#share').classList.add('hidden'));
function copyText(txt) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).catch(() => fallbackCopy(txt)); return; }
  } catch (e) {}
  fallbackCopy(txt);
}
function fallbackCopy(txt) {
  const ta = document.createElement('textarea');
  ta.value = txt;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  ta.remove();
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
$('#btnNotes').addEventListener('click', openNotes);
$('#notesClose').addEventListener('click', () => $('#notes').classList.add('hidden'));
$('#noteAdd').addEventListener('click', () => {
  const el = $('#noteTxt');
  const txt = el.value.trim();
  if (!txt) return;
  send({ t: 'note_add', txt });
  el.value = '';
});
$('#noteTxt').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#noteAdd').click(); });

function renderRank() {
  const box = $('#rankList');
  if (!box) return;
  box.innerHTML = '';
  const rows = (S.rank || []).slice();
  const mine = S.me && S.me.nick;
  if (!rows.some((r) => r.nick === mine) && mine) rows.push({ nick: mine, stars: S.myStars });
  rows.sort((a, b) => b.stars - a.stars);
  rows.forEach((r, i) => {
    const d = document.createElement('div');
    d.className = 'li';
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1);
    d.innerHTML = '<span class="no">' + medal + '</span><span class="nm">' + esc(r.nick) + (r.nick === mine ? ' (나)' : '') +
      '</span><span class="st">⭐ ' + r.stars + '</span>';
    box.appendChild(d);
  });
}
$('#btnRank').addEventListener('click', () => { renderRank(); $('#rank').classList.remove('hidden'); });
$('#rankClose').addEventListener('click', () => $('#rank').classList.add('hidden'));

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
    if (p.nick === mine || p.nick === '이솜' || p.nick === '하쿠') btn.disabled = true;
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
  /* 초대 링크 ?invite=CODE */
  try {
    const inv = new URL(location.href).searchParams.get('invite');
    if (inv) {
      S.pending.invite = inv.trim().toUpperCase();
      $('#inviteField').classList.remove('hidden');
      $('#lInvite').value = S.pending.invite;
      loginErr('🎟️ 초대장이 도착했어요. 닉네임과 비밀번호를 정해 주세요.');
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
    S.pending = { nick: saved.nick, pw: saved.pw, invite: S.pending.invite };
    connect(saved.nick, saved.pw);
  }
})();
})();
