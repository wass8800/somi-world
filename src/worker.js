/* 이솜이 아지트 · 센과 치히로 2D 도트 채팅월드 (v3)
   Cloudflare Worker + Durable Object (SQLite, Hibernation WebSocket)
   빌드 시 build.py가 아래 HTML 상수 자리에 클라이언트 HTML을 넣습니다. */

const HTML = __HTML__;

const WORLD = { minX: 30, maxX: 1130, minY: 392, maxY: 1216 };
const BOT_LINES = {
  haku: ['오늘도 조용하네…', '이솜아, 창밖에 기차가 지나가.', '밤 바다는 늘 같구나.'],
  chihiro: ['여기 진짜 신기하다!', '같이 다실 구경할래?', '이솜아, 반가워!'],
  lin: ['일할 시간이야!', '밥은 먹었어?', '또 왔구나, 꼬마야.'],
  noface: ['……', '아…아…', '금은 줄게.'],
  soot: ['짹짹!', '별사탕 줄게!', '부지런히 일하자!']
};
/* 그릴 수 있는 그림(스프라이트) 크기 */
const ARTS = { haku: 202, chihiro: 182, lin: 206, noface: 212, soot: 82, girl1: 196, girl2: 196, boy1: 196, boy2: 196 };
const ART_NAME = { haku: '하쿠', chihiro: '치히로', lin: '린', noface: '가오나시', soot: '숯검댕이', girl1: '소녀', girl2: '소녀2', boy1: '소년', boy2: '소년2' };
/* 기본 소환 캐릭터 (별 개수 차등) */
const DEFAULT_CHARS = [
  { id: 'soot', name: '숯검댕이', art: 'soot', cost: 3, sort: 1 },
  { id: 'chihiro', name: '치히로', art: 'chihiro', cost: 5, sort: 2 },
  { id: 'lin', name: '린', art: 'lin', cost: 7, sort: 3 },
  { id: 'noface', name: '가오나시', art: 'noface', cost: 10, sort: 4 }
];
/* 별사탕(콘페이토) 리스폰 규칙 */
const STAR = { maxLive: 30, perHour: 5, per12h: 15, per24h: 30, minGap: 60000, inviteCost: 5, inviteHours: 48 };
/* 창밖 바다기차 : 접속자가 있을 때만 서버가 한 편씩 띄운다 (1편당 1인 1회) */
const TRAIN = { dur: 12000, gapMin: 100000, gapMax: 240000 };
/* 봇이 걷지 못하는 자리 (방의 벽 · 고정 가구) : 클라이언트 MAP.solids 와 같은 값 */
const SOLIDS = [
  { x: 0, y: 0, w: 1160, h: 406 },
  { x: 0, y: 380, w: 28, h: 880 },
  { x: 1132, y: 380, w: 28, h: 880 },
  { x: 0, y: 1224, w: 1160, h: 36 },
  { x: 40, y: 376, w: 216, h: 96 },
  { x: 424, y: 852, w: 312, h: 158 },
  { x: 790, y: 990, w: 312, h: 182 },
  { x: 1096, y: 396, w: 56, h: 70 }
];
const FURN_SOLID = { cushion: [70, 30], table: [150, 40], plant: [44, 26], shelf: [108, 32], lamp: [26, 22], bear: [34, 20], drawers: [96, 30] };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws" || url.pathname.startsWith("/api/")) {
      const id = env.AGIT_ROOM.idFromName("sen-chihiro-agit-main");
      return env.AGIT_ROOM.get(id).fetch(request);
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(HTML, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-cache, no-store, must-revalidate"
        }
      });
    }
    if (url.pathname === "/health") return new Response("ok");
    return new Response("Not Found", { status: 404 });
  }
};

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPw(nick, pw) {
  const data = new TextEncoder().encode("somi|" + nick + "|" + pw + "|agit");
  return hex(await crypto.subtle.digest("SHA-256", data));
}

function makeCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  const r = crypto.getRandomValues(new Uint8Array(6));
  for (let i = 0; i < 6; i++) s += A[r[i] % A.length];
  return s;
}

const SPAWN = [[520, 760], [760, 920], [330, 700], [620, 560], [300, 920], [900, 700], [520, 1080], [980, 560]];

export class AgitRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.initSchema();
  }

  sql() {
    return this.ctx.storage.sql;
  }

  initSchema() {
    const sql = this.ctx.storage.sql;
    sql.exec(
      "CREATE TABLE IF NOT EXISTS players (nick TEXT PRIMARY KEY, pw TEXT NOT NULL, prof TEXT NOT NULL, " +
        "x REAL DEFAULT 520, y REAL DEFAULT 760, dir TEXT DEFAULT 'down', walking INTEGER DEFAULT 0, " +
        "sleeping INTEGER DEFAULT 0, sid TEXT DEFAULT '', role TEXT DEFAULT '', ts INTEGER DEFAULT 0)"
    );
    sql.exec("CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, nick TEXT, txt TEXT, ts INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS bots (id TEXT PRIMARY KEY, char TEXT, x REAL, y REAL, dir TEXT DEFAULT 'down', walking INTEGER DEFAULT 0, mode TEXT DEFAULT 'bot', controlled INTEGER DEFAULT 0, ts INTEGER DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS furniture (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, x REAL, y REAL, rot INTEGER DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS bgm_meta (id INTEGER PRIMARY KEY, mime TEXT, size INTEGER, ver INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS bgm_chunk (idx INTEGER PRIMARY KEY, data BLOB)");
    /* v3 새 표 */
    sql.exec("CREATE TABLE IF NOT EXISTS chars (id TEXT PRIMARY KEY, name TEXT, art TEXT, cost INTEGER DEFAULT 3, sort INTEGER DEFAULT 0, ts INTEGER DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS stars (id INTEGER PRIMARY KEY AUTOINCREMENT, x REAL, y REAL, born INTEGER, taken INTEGER DEFAULT 0, by TEXT DEFAULT '', taken_ts INTEGER DEFAULT 0, src TEXT DEFAULT 'timer')");
    sql.exec("CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, by TEXT, ts INTEGER, used INTEGER DEFAULT 0, used_by TEXT DEFAULT '', revoked INTEGER DEFAULT 0, refunded INTEGER DEFAULT 0, expires INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, nick TEXT, txt TEXT, ts INTEGER)");
    /* v4 : 기차 한 편당 한 사람 한 번 */
    sql.exec("CREATE TABLE IF NOT EXISTS train_take (tid TEXT, nick TEXT, ts INTEGER, PRIMARY KEY (tid, nick))");
    /* 기존 DB 에 v3 열을 더한다 */
    const add = [
      ["players", "stars", "INTEGER DEFAULT 0"],
      ["players", "away", "INTEGER DEFAULT 0"],
      ["players", "sleep_ts", "INTEGER DEFAULT 0"],
      ["players", "facing", "TEXT DEFAULT 'right'"],
      ["bots", "name", "TEXT DEFAULT ''"],
      ["bots", "art", "TEXT DEFAULT ''"],
      ["bots", "owner", "TEXT DEFAULT ''"],
      ["bots", "cost", "INTEGER DEFAULT 0"],
      ["bots", "tx", "REAL DEFAULT 0"],
      ["bots", "ty", "REAL DEFAULT 0"],
      ["bots", "next_ts", "INTEGER DEFAULT 0"],
      ["chars", "img", "TEXT DEFAULT ''"],
      ["chars", "facing", "TEXT DEFAULT 'right'"],
      ["chars", "scale", "REAL DEFAULT 1"],
      ["chars", "left_img", "TEXT DEFAULT ''"],
      ["chars", "right_img", "TEXT DEFAULT ''"]
    ];
    for (const [t, c, d] of add) {
      try { sql.exec("ALTER TABLE " + t + " ADD COLUMN " + c + " " + d); } catch (e) {}
    }
    for (const c of DEFAULT_CHARS) {
      sql.exec("INSERT OR IGNORE INTO chars (id, name, art, cost, sort, ts) VALUES (?,?,?,?,?,?)", c.id, c.name, c.art, c.cost, c.sort, 0);
    }
    sql.exec("INSERT OR IGNORE INTO bots (id, char, x, y, dir, walking, mode, controlled, ts) VALUES ('haku','haku',860,700,'down',0,'bot',0,0)");
    try { sql.exec("UPDATE bots SET art = char WHERE art = '' OR art IS NULL"); } catch (e) {}
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/api/bgm") {
      if (request.method === "POST") return this.putBgm(request);
      return this.getBgm(request);
    }
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("expected websocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /* ── 배경 음악 : Range 요청까지 지원해야 iOS·사파리 <audio> 가 재생한다 ── */
  async putBgm(request) {
    const buf = await request.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 12 * 1024 * 1024) {
      return new Response(JSON.stringify({ ok: false, error: "size" }), { status: 400, headers: { "content-type": "application/json" } });
    }
    const sql = this.sql();
    const mime = request.headers.get("content-type") || "audio/mpeg";
    sql.exec("DELETE FROM bgm_chunk");
    const CH = 400 * 1024;
    let idx = 0;
    for (let off = 0; off < buf.byteLength; off += CH) {
      const piece = buf.slice(off, Math.min(buf.byteLength, off + CH));
      sql.exec("INSERT INTO bgm_chunk (idx, data) VALUES (?, ?)", idx++, piece);
    }
    const ver = Date.now();
    sql.exec("INSERT OR REPLACE INTO bgm_meta (id, mime, size, ver) VALUES (1, ?, ?, ?)", mime, buf.byteLength, ver);
    this.broadcast({ t: "bgm", v: ver });
    return new Response(JSON.stringify({ ok: true, size: buf.byteLength, ver }), { headers: { "content-type": "application/json" } });
  }

  bgmBytes() {
    const meta = this.sql().exec("SELECT mime, size, ver FROM bgm_meta WHERE id = 1").toArray()[0];
    if (!meta) return null;
    const chunks = this.sql().exec("SELECT data FROM bgm_chunk ORDER BY idx ASC").toArray();
    let total = 0;
    for (const c of chunks) total += c.data.byteLength;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(new Uint8Array(c.data), off);
      off += c.data.byteLength;
    }
    return { meta, out };
  }

  getBgm(request) {
    const b = this.bgmBytes();
    if (!b) return new Response("no bgm", { status: 404, headers: { "cache-control": "no-store" } });
    const { meta, out } = b;
    const mime = meta.mime || "audio/mpeg";
    const range = request.headers.get("range");
    const base = {
      "content-type": mime,
      "cache-control": "no-store",
      "accept-ranges": "bytes",
      "access-control-allow-origin": "*"
    };
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : out.byteLength - 1;
      if (!(start >= 0)) start = 0;
      if (end >= out.byteLength) end = out.byteLength - 1;
      if (start > end) return new Response("range", { status: 416, headers: { ...base, "content-range": "bytes */" + out.byteLength } });
      const slice = out.slice(start, end + 1);
      return new Response(slice, {
        status: 206,
        headers: { ...base, "content-length": String(slice.byteLength), "content-range": "bytes " + start + "-" + end + "/" + out.byteLength }
      });
    }
    return new Response(out, { headers: { ...base, "content-length": String(out.byteLength) } });
  }

  send(ws, obj) {
    try {
      if (ws.readyState === 1) ws.send(JSON.stringify(obj));
    } catch (e) {}
  }

  broadcast(obj, except) {
    const msg = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) {
      if (except && ws === except) continue;
      try {
        if (ws.readyState === 1) ws.send(msg);
      } catch (e) {}
    }
  }

  /* 하쿠만 보는 테스트 캐릭터의 움직임·대사는 하쿠 세션에만 보낸다 */
  sendBot(id, obj) {
    const b = this.sql().exec("SELECT owner, mode FROM bots WHERE id = ?", id).toArray()[0];
    if (b && b.mode === "test") {
      for (const ws of this.ctx.getWebSockets()) {
        const a = this.me(ws);
        if (a && a.sid && a.sid === b.owner) this.send(ws, obj);
      }
      return;
    }
    this.broadcast(obj);
  }

  sendTo(nick, obj) {
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (a && a.nick === nick) this.send(ws, obj);
    }
  }

  /* ── 조회 ── */
  roster() {
    return this.sql()
      .exec("SELECT nick, prof, x, y, dir, walking, sleeping, role FROM players WHERE COALESCE(away,0) = 0 ORDER BY ts ASC")
      .toArray()
      .map((r) => ({
        nick: r.nick,
        prof: JSON.parse(r.prof),
        x: r.x,
        y: r.y,
        dir: r.dir,
        walking: !!r.walking,
        sleeping: !!r.sleeping,
        role: r.role || ""
      }));
  }

  allBots() {
    return this.sql()
      .exec("SELECT id, char, name, art, x, y, dir, walking, mode, controlled, owner, cost FROM bots ORDER BY ts ASC, id ASC")
      .toArray()
      .map((r) => ({
        id: r.id, char: r.art || r.char, name: r.name || ART_NAME[r.art || r.char] || r.char,
        x: r.x, y: r.y, dir: r.dir, walking: !!r.walking, mode: r.mode, controlled: !!r.controlled,
        owner: r.owner || "", cost: r.cost || 0
      }));
  }

  /* 하쿠가 소환한 테스트 캐릭터는 하쿠 본인 화면(세션)에만 보인다 */
  botListFor(a) {
    return this.allBots().filter((b) => (b.mode === "test" ? !!(a && a.sid && b.owner === a.sid) : true));
  }

  syncBots() {
    const adminList = this.allBots().filter((b) => b.id !== "haku");
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (!a) continue;
      this.send(ws, { t: "bots", list: this.botListFor(a) });
      if (a.role === "haku") this.send(ws, { t: "admin_bots", list: adminList });
    }
  }

  charList() {
    return this.sql()
      .exec("SELECT id, name, art, cost, COALESCE(img,'') AS img, COALESCE(left_img,'') AS left_img, COALESCE(right_img,'') AS right_img, COALESCE(facing,'right') AS facing, COALESCE(scale,1) AS scale FROM chars ORDER BY sort ASC, ts ASC")
      .toArray()
      .map((c) => ({
        id: c.id, name: c.name, art: c.art, cost: c.cost,
        img: c.img || "", left: c.left_img || "", right: c.right_img || "",
        facing: c.facing || "right", scale: c.scale || 1
      }));
  }

  furnList() {
    return this.sql().exec("SELECT id, type, x, y, rot FROM furniture ORDER BY id ASC").toArray();
  }

  starList() {
    return this.sql()
      .exec("SELECT id, x, y, born FROM stars WHERE taken = 0 AND taken_ts = 0 ORDER BY id ASC")
      .toArray()
      .map((s) => ({ id: s.id, x: s.x, y: s.y, born: s.born }));
  }

  noteList() {
    return this.sql().exec("SELECT id, nick, txt, ts FROM notes ORDER BY id DESC LIMIT 40").toArray().reverse();
  }

  rankList() {
    return this.sql().exec("SELECT nick, COALESCE(stars,0) AS stars FROM players WHERE COALESCE(away,0) = 0 OR COALESCE(stars,0) > 0 ORDER BY stars DESC, nick ASC LIMIT 20").toArray()
      .map((r) => ({ nick: r.nick, stars: r.stars }));
  }

  inviteList(nick) {
    return this.sql()
      .exec("SELECT code, by, ts, used, used_by, revoked, refunded, expires FROM invites WHERE by = ? ORDER BY ts DESC LIMIT 20", nick)
      .toArray();
  }

  counts() {
    const bots = this.allBots().filter((b) => b.id !== "haku" && b.mode !== "test" && !b.controlled).length;
    const humans = this.humans();
    let online = 0;
    if (humans.length) {
      const rows = this.sql()
        .exec("SELECT nick, sleeping FROM players WHERE nick IN (" + humans.map(() => "?").join(",") + ")", ...humans)
        .toArray();
      for (const r of rows) if (!r.sleeping) online++;
    }
    const sleepTotal = this.sql().exec("SELECT COUNT(*) AS c FROM players WHERE sleeping = 1 AND COALESCE(away,0) = 0").toArray()[0].c;
    return { bots, online, sleeping: sleepTotal, ai: 0 };
  }

  pushCounts() {
    this.broadcast({ t: "counts", c: this.counts() });
  }

  bgmVer() {
    const r = this.sql().exec("SELECT ver FROM bgm_meta WHERE id = 1").toArray()[0];
    return r ? r.ver : 0;
  }

  recentChat() {
    return this.sql()
      .exec("SELECT nick, txt, ts FROM chat ORDER BY id DESC LIMIT 120")
      .toArray()
      .reverse();
  }

  /* ── 창밖 바다기차 ── */
  trainPayload() {
    const t = this.trainState;
    if (!t) return null;
    if (Date.now() - t.t0 > TRAIN.dur) return null;
    return { id: t.id, wi: t.wi, t0: t.t0, dur: TRAIN.dur };
  }

  maybeTrain() {
    const now = Date.now();
    if (this.trainState && now - this.trainState.t0 < TRAIN.dur) return;
    if (!this.humans().length) return;
    if (now < (this.trainNext || 0)) return;
    const wi = Math.floor(Math.random() * 3);
    this.trainState = { id: "T" + now.toString(36), wi, t0: now };
    this.trainNext = now + TRAIN.dur + TRAIN.gapMin + Math.random() * (TRAIN.gapMax - TRAIN.gapMin);
    this.broadcast({ t: "train", id: this.trainState.id, wi, t0: now, dur: TRAIN.dur });
  }

  /* 하쿠 관리 : 전체 이용자 상태 */
  adminUsers() {
    const humans = new Set(this.humans());
    return this.sql()
      .exec("SELECT nick, COALESCE(role,'') AS role, sleeping, COALESCE(away,0) AS away, COALESCE(stars,0) AS stars, ts FROM players")
      .toArray()
      .map((r) => ({
        nick: r.nick,
        role: r.role || "",
        stars: r.stars || 0,
        state: r.away ? "away" : (r.sleeping ? "sleeping" : (humans.has(r.nick) ? "online" : "offline")),
        ts: r.ts || 0
      }))
      .sort((a, b) => {
        const rank = (s) => (s === "online" ? 0 : s === "sleeping" ? 1 : s === "offline" ? 2 : 3);
        return rank(a.state) - rank(b.state) || a.nick.localeCompare(b.nick);
      });
  }

  attach(ws, nick, sid, role) {
    try {
      ws.serializeAttachment({ nick, sid, role: role || "" });
    } catch (e) {}
  }

  me(ws) {
    try {
      const a = ws.deserializeAttachment();
      return a && a.nick ? a : null;
    } catch (e) {
      return null;
    }
  }

  humans() {
    const seen = new Map();
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (a && a.nick) seen.set(a.nick, a);
    }
    return [...seen.keys()];
  }

  async ensureAlarm() {
    const cur = await this.ctx.storage.getAlarm();
    if (cur === null) await this.ctx.storage.setAlarm(Date.now() + 900);
  }

  welcomePayload(nick, prof, x, y, role, isSomi, extra) {
    const row = this.sql().exec("SELECT COALESCE(stars,0) AS stars FROM players WHERE nick = ?", nick).toArray()[0];
    return {
      t: "welcome",
      you: { nick, prof, x, y, role, stars: row ? row.stars : 0 },
      players: this.roster(),
      bots: this.botListFor(this.me(extra) || { nick, sid: "" }),
      chat: this.recentChat(),
      furn: this.furnList(),
      stars: this.starList(),
      notes: this.noteList(),
      chars: this.charList(),
      invites: role === "somi" || role === "haku" ? this.inviteList(nick) : [],
      rank: this.rankList(),
      counts: this.counts(),
      train: this.trainPayload(),
      meta: { somi: isSomi, bgm: this.bgmVer(), starRules: STAR }
    };
  }

  /* ── 걷기 ── */
  freeSpot(x, y, furn) {
    for (const s of SOLIDS) {
      if (x + 12 > s.x && x - 12 < s.x + s.w && y + 8 > s.y && y - 8 < s.y + s.h) return false;
    }
    for (const f of furn || []) {
      const d = FURN_SOLID[f.type];
      if (!d) continue;
      let w = d[0], h = d[1];
      if (f.rot % 2) { const t = w; w = h; h = t; }
      const bx = f.x - w / 2, by = f.y - h;
      if (x + 12 > bx && x - 12 < bx + w && y + 8 > by && y - 8 < f.y) return false;
    }
    return true;
  }

  randomSpot(furn, nearX, nearY, minD, maxD) {
    for (let i = 0; i < 16; i++) {
      let x, y;
      if (nearX) {
        const ang = Math.random() * Math.PI * 2;
        const d = minD + Math.random() * (maxD - minD);
        x = Math.max(WORLD.minX + 40, Math.min(WORLD.maxX - 40, nearX + Math.cos(ang) * d));
        y = Math.max(WORLD.minY + 30, Math.min(WORLD.maxY - 20, nearY + Math.sin(ang) * d * 0.8));
      } else {
        x = WORLD.minX + 40 + Math.random() * (WORLD.maxX - WORLD.minX - 80);
        y = WORLD.minY + 40 + Math.random() * (WORLD.maxY - WORLD.minY - 70);
      }
      if (this.freeSpot(x, y, furn)) return { x, y };
    }
    const sp = SPAWN[Math.floor(Math.random() * SPAWN.length)];
    return { x: sp[0], y: sp[1] };
  }

  /* ── 봇 : 방 전체를 넓게 돌아다니고, 가까이 왔다가 멈춘다 ── */
  moveBots(furn) {
    const humans = this.sql()
      .exec("SELECT nick, x, y FROM players WHERE COALESCE(away,0) = 0 AND sleeping = 0 AND nick IN (" +
        (this.humans().length ? this.humans().map(() => "?").join(",") : "''") + ")", ...(this.humans().length ? this.humans() : []))
      .toArray();
    const list = this.sql().exec("SELECT id, art, char, x, y, controlled, mode, tx, ty, next_ts FROM bots").toArray();
    const now = Date.now();
    for (const b of list) {
      if (b.controlled) continue;
      const art = b.art || b.char;
      const host = humans.length ? humans[Math.floor(Math.random() * humans.length)] : null;
      let tx = b.tx || 0, ty = b.ty || 0;
      const reached = tx && Math.hypot(tx - b.x, ty - b.y) < 24;
      if (!tx || reached || now > (b.next_ts || 0)) {
        let p;
        if (host && Math.random() < 0.34) p = this.randomSpot(furn, host.x, host.y, 140, 250);
        else p = this.randomSpot(furn, 0, 0, 0, 0);
        tx = p.x; ty = p.y;
        const pause = reached ? 4200 + Math.random() * 7000 : 1400 + Math.random() * 2600;
        this.sql().exec("UPDATE bots SET tx = ?, ty = ?, next_ts = ? WHERE id = ?", tx, ty, now + pause, b.id);
      }
      const dx = tx - b.x, dy = ty - b.y;
      const d = Math.hypot(dx, dy);
      if (d < 4) {
        if (b.walking) {
          this.sql().exec("UPDATE bots SET walking = 0, ts = ? WHERE id = ?", now, b.id);
          this.sendBot(b.id, { t: "bot_move", id: b.id, x: b.x, y: b.y, d: b.dir || "down", w: 0 });
        }
        continue;
      }
      /* 한 번에 너무 많이 움직이지 않는다 (클라이언트가 이어서 걷는다) */
      const stepLen = Math.min(d, art === "soot" ? 50 : art === "noface" ? 34 : 62);
      let nx = b.x + dx / d * stepLen, ny = b.y + dy / d * stepLen;
      if (!this.freeSpot(nx, ny, furn)) {
        if (this.freeSpot(nx, b.y, furn)) ny = b.y;
        else if (this.freeSpot(b.x, ny, furn)) nx = b.x;
        else { this.sql().exec("UPDATE bots SET tx = 0, ty = 0, next_ts = 0 WHERE id = ?", b.id); continue; }
      }
      nx = Math.max(WORLD.minX + 20, Math.min(WORLD.maxX - 20, nx));
      ny = Math.max(WORLD.minY + 10, Math.min(WORLD.maxY - 6, ny));
      const dir = Math.abs(nx - b.x) > Math.abs(ny - b.y) ? (nx < b.x ? "left" : "right") : (ny < b.y ? "up" : "down");
      this.sql().exec("UPDATE bots SET x = ?, y = ?, dir = ?, walking = 1, ts = ? WHERE id = ?", nx, ny, dir, now, b.id);
      this.sendBot(b.id, { t: "bot_move", id: b.id, x: nx, y: ny, d: dir, w: 1 });
      if (Math.random() < 0.1) {
        const lines = BOT_LINES[art] || ["…"];
        this.sendBot(b.id, { t: "bot_say", id: b.id, txt: lines[Math.floor(Math.random() * lines.length)] });
      }
    }
  }

  /* ── 별사탕 리스폰 ── */
  starStats() {
    const now = Date.now();
    const q = (ms) => this.sql().exec("SELECT COUNT(*) AS c FROM stars WHERE born > ?", now - ms).toArray()[0].c;
    const live = this.sql().exec("SELECT COUNT(*) AS c FROM stars WHERE taken = 0 AND taken_ts = 0").toArray()[0].c;
    const last = this.sql().exec("SELECT MAX(born) AS b FROM stars").toArray()[0].b || 0;
    return { now, live, h1: q(3600000), h12: q(12 * 3600000), h24: q(24 * 3600000), last };
  }

  spawnStar(force, src) {
    const st = this.starStats();
    if (st.live >= STAR.maxLive) return null;
    if (st.h1 >= STAR.perHour || st.h12 >= STAR.per12h || st.h24 >= STAR.per24h) return null;
    if (st.last && st.now - st.last < STAR.minGap) return null;
    if (!force) {
      const elapsed = st.last ? st.now - st.last : 1e9;
      const chance = Math.min(0.55, elapsed / (9 * 60000));
      if (Math.random() > chance) return null;
    }
    const spot = this.randomSpot(this.furnList(), 0, 0, 0, 0);
    this.sql().exec("INSERT INTO stars (x, y, born, taken, by, taken_ts, src) VALUES (?,?,?,0,'',0,?)", spot.x, spot.y, st.now, src || "timer");
    const list = this.starList();
    this.broadcast({ t: "stars", list });
    return list[list.length - 1];
  }

  /* ── 48시간 잠든 캐릭터 내보내기 · 초대장 만료 환불 ── */
  upkeep() {
    const now = Date.now();
    const gone = this.sql()
      .exec("SELECT nick FROM players WHERE sleeping = 1 AND COALESCE(away,0) = 0 AND COALESCE(NULLIF(sleep_ts, 0), ts) < ?", now - 48 * 3600000)
      .toArray();
    for (const g of gone) {
      this.sql().exec("UPDATE players SET away = 1, sid = '' WHERE nick = ?", g.nick);
      this.broadcast({ t: "away", nick: g.nick, why: "48h" });
    }
    if (gone.length) this.pushCounts();
    try { this.sql().exec("DELETE FROM train_take WHERE ts < ?", now - 3600000); } catch (e) {}
    const exp = this.sql()
      .exec("SELECT code, by FROM invites WHERE used = 0 AND revoked = 0 AND expires < ?", now)
      .toArray();
    for (const e of exp) {
      this.sql().exec("UPDATE invites SET revoked = 1, refunded = 1 WHERE code = ?", e.code);
      const byRow = this.sql().exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", e.by).toArray()[0];
      if (!byRow || byRow.role !== "haku") {
        this.sql().exec("UPDATE players SET stars = COALESCE(stars,0) + ? WHERE nick = ?", STAR.inviteCost, e.by);
        this.sendTo(e.by, { t: "star_gain", n: STAR.inviteCost, why: "invite_expired" });
      }
      this.sendTo(e.by, { t: "invites", list: this.inviteList(e.by) });
    }
  }

  async alarm() {
    let next = 45000 + Math.random() * 25000;
    try {
      this.upkeep();
      this.spawnStar(false, "timer");
      const humans = this.humans();
      if (humans.length) {
        this.moveBots(this.furnList());
        this.maybeTrain();
        next = 1800 + Math.random() * 1400;
      }
    } catch (e) {
      next = 5000;
    }
    await this.ctx.storage.setAlarm(Date.now() + next);
  }

  async webSocketMessage(ws, raw) {
    let m;
    try {
      m = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    } catch (e) {
      return;
    }
    if (!m || typeof m.t !== "string") return;
    const sql = this.sql();

    if (m.t === "login" || m.t === "register") {
      const nickIn = String(m.nick || "").trim().slice(0, 12);
      const pw = String(m.pw || "").slice(0, 8);
      if (!nickIn || !/^\d{4}$/.test(pw)) return this.send(ws, { t: "err", code: "form" });
      const somiRow = sql.exec("SELECT nick FROM players WHERE nick = ?", "이솜").toArray()[0];
      const isSomi = !!somiRow;
      /* 하쿠 · 이솜은 정해진 비밀번호 */
      if (nickIn === "하쿠" && pw !== "7706") return this.send(ws, { t: "err", code: "pw" });
      if (nickIn === "이솜" && m.claimSomi !== 1 && isSomi) {
        const row0 = sql.exec("SELECT * FROM players WHERE nick = ?", "이솜").toArray()[0];
        const h0 = await hashPw("이솜", pw);
        if (!row0 || h0 !== row0.pw) return this.send(ws, { t: "err", code: "pw" });
      }

      if (m.t === "register") {
        let nick = nickIn;
        const wantSomi = m.claimSomi === 1;
        if (wantSomi) {
          if (isSomi) return this.send(ws, { t: "err", code: "somi_taken" });
          nick = "이솜";
        }
        if (nick === "이솜" && !wantSomi) return this.send(ws, { t: "err", code: "somi_claim" });
        const prof = m.prof && typeof m.prof === "object" ? m.prof : null;
        if (!prof) return this.send(ws, { t: "err", code: "form" });
        const isFirstSomi = nick === "이솜";
        const needsInvite = !(isFirstSomi || nick === "하쿠");
        /* ① 초대장 검사 : 첫 이솜 · 하쿠 는 예외 */
        let inviteCode = "";
        if (needsInvite) {
          inviteCode = String(m.invite || "").trim().toUpperCase().slice(0, 12);
          if (!inviteCode) return this.send(ws, { t: "err", code: "invite_need" });
          const inv = sql.exec("SELECT * FROM invites WHERE code = ?", inviteCode).toArray()[0];
          if (!inv || inv.used || inv.revoked || inv.expires < Date.now()) return this.send(ws, { t: "err", code: "invite_bad" });
        }
        if (nick === "하쿠") { prof.role = "haku"; prof.kind = "spr"; prof.spr = "haku"; }
        if (nick === "이솜") prof.role = "somi";
        if (!prof.facing) prof.facing = "right";
        const profStr = JSON.stringify(prof);
        if (profStr.length > 1200000) return this.send(ws, { t: "err", code: "big" });
        const exists = sql.exec("SELECT nick FROM players WHERE nick = ?", nick).toArray()[0];
        if (exists) return this.send(ws, { t: "err", code: "taken" });
        const pwHash = await hashPw(nick, pw);
        const others = sql.exec("SELECT x, y FROM players WHERE COALESCE(away,0) = 0").toArray();
        let spot = SPAWN[0], bestGap = -1;
        for (const sp of SPAWN) {
          let gap = 999;
          for (const o of others) gap = Math.min(gap, Math.hypot(o.x - sp[0], o.y - sp[1]));
          if (gap > bestGap) { bestGap = gap; spot = sp; }
        }
        const sid = crypto.randomUUID();
        sql.exec(
          "INSERT INTO players (nick, pw, prof, x, y, dir, walking, sleeping, sid, role, ts, stars, away, sleep_ts, facing) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0,0,?)",
          nick, pwHash, profStr, spot[0], spot[1], "down", 0, 0, sid, prof.role || "", Date.now(), prof.facing
        );
        if (inviteCode) sql.exec("UPDATE invites SET used = 1, used_by = ? WHERE code = ?", nick, inviteCode);
        if (prof.role === "haku") {
          sql.exec("UPDATE bots SET controlled = 1 WHERE id = 'haku'");
          this.broadcast({ t: "haku_ctl", on: true });
          this.broadcast({ t: "bot_move", id: "haku", x: spot[0], y: spot[1], d: "down", w: 0 });
        }
        this.attach(ws, nick, sid, prof.role || "");
        const payload = this.welcomePayload(nick, prof, spot[0], spot[1], prof.role || "", true, ws);
        payload.newUser = true;
        this.send(ws, payload);
        this.broadcast({ t: "join", p: { nick, prof, x: spot[0], y: spot[1], dir: "down", sleeping: false, role: prof.role || "" } }, ws);
        this.pushCounts();
        this.ensureAlarm();
        return;
      }

      /* login */
      let row = sql.exec("SELECT * FROM players WHERE nick = ?", nickIn).toArray()[0];
      if (!row && nickIn === "하쿠" && pw === "7706") {
        /* 하쿠는 정해진 비밀번호로 바로 들어온다 (지킴이 봇과 같은 몸) */
        const spot = [860, 700];
        const pwHash0 = await hashPw("하쿠", "7706");
        sql.exec(
          "INSERT INTO players (nick, pw, prof, x, y, dir, walking, sleeping, sid, role, ts, stars, away, sleep_ts, facing) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0,0,'right')",
          "하쿠", pwHash0, JSON.stringify({ kind: "kit", kit: "boy2", hair: null, outfit: 240, role: "haku", facing: "right" }), spot[0], spot[1], "down", 0, 0, "", "haku", Date.now()
        );
        row = sql.exec("SELECT * FROM players WHERE nick = ?", "하쿠").toArray()[0];
      }
      if (!row) return this.send(ws, { t: "new", nick: nickIn, meta: { somi: isSomi, needInvite: !(nickIn === "이솜" || nickIn === "하쿠") } });
      const h = await hashPw(nickIn, pw);
      if (h !== row.pw) return this.send(ws, { t: "err", code: "pw" });
      const sid = crypto.randomUUID();
      sql.exec("UPDATE players SET sleeping = 0, away = 0, sleep_ts = 0, sid = ?, ts = ? WHERE nick = ?", sid, Date.now(), nickIn);
      for (const other of this.ctx.getWebSockets()) {
        const a = this.me(other);
        if (other !== ws && a && a.nick === nickIn) {
          this.send(other, { t: "replaced" });
          try { other.close(4001, "replaced"); } catch (e) {}
        }
      }
      const prof = JSON.parse(row.prof);
      const role = row.role || prof.role || "";
      /* 하쿠는 늘 원래 하쿠 모습(흰 기모노·남색 하카마) 그대로 */
      if (role === "haku") {
        prof.kind = "spr"; prof.spr = "haku"; prof.facing = prof.facing || "right"; prof.role = "haku";
        sql.exec("UPDATE players SET prof = ? WHERE nick = ?", JSON.stringify(prof), nickIn);
        /* 하쿠는 별을 쓰지도 받지도 않는다 : 보유 별은 늘 0 */
        sql.exec("UPDATE players SET stars = 0 WHERE nick = ?", nickIn);
      }
      /* 하쿠가 로그인하면 지난 세션의 테스트 캐릭터는 정리 */
      if (role === "haku") {
        sql.exec("DELETE FROM bots WHERE mode = 'test'");
        sql.exec("UPDATE bots SET controlled = 1 WHERE id = 'haku'");
        this.broadcast({ t: "haku_ctl", on: true }, ws);
        this.broadcast({ t: "bot_move", id: "haku", x: row.x, y: row.y, d: row.dir, w: 0 }, ws);
      }
      this.attach(ws, nickIn, sid, role);
      const payload = this.welcomePayload(nickIn, prof, row.x, row.y, role, isSomi, ws);
      this.send(ws, payload);
      this.broadcast({ t: "prof", nick: nickIn, prof }, ws);
      this.broadcast({ t: "wake", nick: nickIn, prof, x: row.x, y: row.y, role }, ws);
      this.syncBots();
      this.pushCounts();
      this.ensureAlarm();
      return;
    }

    const a = this.me(ws);
    if (!a) return;
    const nick = a.nick;
    const row = sql.exec("SELECT role, COALESCE(stars,0) AS stars FROM players WHERE nick = ?", nick).toArray()[0] || {};
    const role = row.role || a.role || "";
    const isAdmin = role === "haku" || role === "somi";

    if (m.t === "move") {
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY, Math.min(WORLD.maxY, Number(m.y) || 0));
      const dir = ["up", "down", "left", "right"].includes(m.d) ? m.d : "down";
      const walking = m.w ? 1 : 0;
      sql.exec("UPDATE players SET x = ?, y = ?, dir = ?, walking = ?, ts = ? WHERE nick = ?", x, y, dir, walking, Date.now(), nick);
      this.broadcast({ t: "move", nick, x, y, d: dir, w: walking }, ws);
      if (role === "haku") {
        sql.exec("UPDATE bots SET x = ?, y = ?, dir = ?, walking = ?, ts = ? WHERE id = 'haku'", x, y, dir, walking, Date.now());
      }
      return;
    }

    if (m.t === "chat") {
      const txt = String(m.txt || "").trim().slice(0, 120);
      if (!txt) return;
      const ts = Date.now();
      sql.exec("INSERT INTO chat (nick, txt, ts) VALUES (?,?,?)", nick, txt, ts);
      sql.exec("DELETE FROM chat WHERE id <= (SELECT MAX(id) - 300 FROM chat)");
      this.broadcast({ t: "chat", nick, txt, ts });
      return;
    }

    if (m.t === "emote") {
      const e = String(m.e || "").slice(0, 4);
      if (!["❤️", "👋", "🎵", "😮", "⭐"].includes(e)) return;
      this.broadcast({ t: "emote", nick, e });
      return;
    }

    if (m.t === "bye") {
      if (role === "haku") {
        /* 하쿠는 잠들지 않고 지킴이 봇으로 복귀 (row 는 away 로 숨겨 별 기록만 남긴다) */
        const r = sql.exec("SELECT x, y, dir FROM players WHERE nick = ?", nick).toArray()[0];
        sql.exec("UPDATE players SET sleeping = 1, away = 1, walking = 0, sid = '', sleep_ts = ? WHERE nick = ?", Date.now(), nick);
        sql.exec("DELETE FROM bots WHERE mode = 'test'");
        sql.exec("UPDATE bots SET controlled = 0, x = ?, y = ?, dir = ?, walking = 0, tx = 0, ty = 0 WHERE id = 'haku'", r ? r.x : 860, r ? r.y : 700, r ? r.dir : "down");
        this.broadcast({ t: "haku_ctl", on: false });
        this.broadcast({ t: "bot_move", id: "haku", x: r ? r.x : 860, y: r ? r.y : 700, d: r ? r.dir : "down", w: 0 });
        this.broadcast({ t: "gone", nick });
        this.syncBots();
        this.pushCounts();
        this.attach(ws, null, null, "");
        try { ws.close(1000, "bye"); } catch (e) {}
        this.ensureAlarm();
        return;
      }
      sql.exec("UPDATE players SET sleeping = 1, walking = 0, sid = '', sleep_ts = ? WHERE nick = ? AND sid = ?", Date.now(), nick, a.sid);
      this.broadcast({ t: "sleep", nick });
      this.attach(ws, null, null, "");
      this.pushCounts();
      try { ws.close(1000, "bye"); } catch (e) {}
      return;
    }

    /* ── 내 캐릭터 바꾸기 (이솜·일반 이용자) ── */
    if (m.t === "prof_set") {
      if (role === "haku") return this.send(ws, { t: "err", code: "haku_fixed" });
      const prof = m.prof && typeof m.prof === "object" ? m.prof : null;
      if (!prof || !["kit", "face", "cut"].includes(prof.kind)) return this.send(ws, { t: "err", code: "form" });
      if (!prof.facing) prof.facing = "right";
      if (JSON.stringify(prof).length > 1200000) return this.send(ws, { t: "err", code: "big" });
      sql.exec("UPDATE players SET prof = ? WHERE nick = ?", JSON.stringify(prof), nick);
      this.broadcast({ t: "prof", nick, prof });
      return;
    }

    /* ── 본인 계정(캐릭터) 삭제 : 탈퇴 ── */
    if (m.t === "unregister") {
      if (role === "haku" || nick === "이솜") return this.send(ws, { t: "err", code: "protect" });
      sql.exec("DELETE FROM notes WHERE nick = ?", nick);
      sql.exec("DELETE FROM players WHERE nick = ?", nick);
      for (const other of this.ctx.getWebSockets()) {
        const oa = this.me(other);
        if (oa && oa.nick === nick) {
          this.send(other, { t: "unregistered" });
          this.attach(other, null, null, "");
          try { other.close(4004, "unregister"); } catch (e) {}
        }
      }
      this.broadcast({ t: "gone", nick, why: "unregister" });
      this.pushCounts();
      return;
    }

    /* ── 하쿠 관리 : 별 수치 조회 · 수정 · 초기화 ── */
    if (m.t === "admin_stars") {
      if (role !== "haku") return;
      this.send(ws, { t: "admin_stars", list: this.adminUsers().filter((u) => u.role !== "haku") });
      return;
    }
    if (m.t === "star_set") {
      if (role !== "haku") return;
      const target = String(m.nick || "").trim();
      if (!target || target === "하쿠") return this.send(ws, { t: "err", code: "protect" });
      const n = Math.max(0, Math.min(99999, Math.floor(Number(m.n) || 0)));
      const ex = sql.exec("SELECT nick FROM players WHERE nick = ?", target).toArray()[0];
      if (!ex) return this.send(ws, { t: "err", code: "kick_none" });
      sql.exec("UPDATE players SET stars = ? WHERE nick = ?", n, target);
      this.sendTo(target, { t: "star_gain", total: n, why: "admin" });
      this.send(ws, { t: "admin_stars", list: this.adminUsers().filter((u) => u.role !== "haku") });
      return;
    }

    /* ── 하쿠 관리 : 전체 이용자 목록 · 계정 삭제 ── */
    if (m.t === "admin_users") {
      if (role !== "haku") return;
      this.send(ws, { t: "admin_users", list: this.adminUsers() });
      return;
    }
    if (m.t === "admin_bots") {
      if (role !== "haku") return;
      this.send(ws, { t: "admin_bots", list: this.allBots().filter((b) => b.id !== "haku") });
      return;
    }
    if (m.t === "admin_invites") {
      if (role !== "haku") return;
      const list = sql.exec("SELECT code, by, ts, used, used_by, revoked, refunded, expires FROM invites ORDER BY ts DESC LIMIT 40").toArray();
      this.send(ws, { t: "admin_invites", list });
      return;
    }
    if (m.t === "star_reset_all") {
      if (role !== "haku") return;
      const rows = sql.exec("SELECT nick FROM players WHERE COALESCE(stars,0) <> 0 AND COALESCE(role,'') <> 'haku'").toArray();
      sql.exec("UPDATE players SET stars = 0 WHERE COALESCE(role,'') <> 'haku'");
      for (const r of rows) this.sendTo(r.nick, { t: "star_gain", total: 0, why: "admin" });
      this.send(ws, { t: "admin_stars", list: this.adminUsers().filter((u) => u.role !== "haku") });
      return;
    }
    if (m.t === "admin_user_del") {
      if (role !== "haku") return;
      const target = String(m.nick || "").trim();
      if (!target) return;
      if (target === "하쿠" || target === "이솜") return this.send(ws, { t: "err", code: "kick_protect" });
      const ex = sql.exec("SELECT nick FROM players WHERE nick = ?", target).toArray()[0];
      if (!ex) return this.send(ws, { t: "err", code: "kick_none" });
      for (const other of this.ctx.getWebSockets()) {
        const oa = this.me(other);
        if (oa && oa.nick === target) {
          this.send(other, { t: "deleted", by: nick });
          this.attach(other, null, null, "");
          try { other.close(4003, "deleted"); } catch (e) {}
        }
      }
      sql.exec("DELETE FROM notes WHERE nick = ?", target);
      sql.exec("DELETE FROM players WHERE nick = ?", target);
      this.broadcast({ t: "gone", nick: target, why: "deleted" });
      this.pushCounts();
      this.send(ws, { t: "admin_users", list: this.adminUsers() });
      return;
    }

    /* ── 소환 · 해제 (하쿠 도감 / 이솜 친구 초대) ── */
    if (m.t === "bot_spawn") {
      if (!isAdmin) return;
      const cid = String(m.char || "");
      const c = sql.exec("SELECT id, name, art, cost, COALESCE(img,'') AS img FROM chars WHERE id = ?", cid).toArray()[0];
      if (!c) return;
      const art = c.art;
      if (!ARTS[art] && !c.img) return;
      /* 이미 소환된 캐릭터는 다른 사람도 중복 소환 불가 */
      const already = sql.exec("SELECT id FROM bots WHERE (art = ? OR char = ?) AND id <> 'haku'", art, art).toArray()[0];
      if (already) return this.send(ws, { t: "err", code: "dup", name: c.name });
      /* 하쿠가 소환한 캐릭터는 도감·친구 초대 어느 쪽이든 하쿠 본인 세션에만 보인다 */
      const hakuOnly = role === "haku";
      const free = hakuOnly;   /* 하쿠는 별을 쓰지 않는다 */
      const test = hakuOnly;
      if (!free) {
        if ((row.stars || 0) < c.cost) return this.send(ws, { t: "err", code: "stars", need: c.cost, have: row.stars || 0 });
        sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", c.cost, nick);
      }
      const base = sql.exec("SELECT x, y FROM players WHERE nick = ?", nick).toArray()[0] || { x: 560, y: 760 };
      const id = c.id + "-" + Math.random().toString(36).slice(2, 7);
      const spot = this.randomSpot(this.furnList(), base.x, base.y, 90, 170);
      sql.exec(
        "INSERT INTO bots (id, char, name, art, x, y, dir, walking, mode, controlled, owner, cost, ts, tx, ty, next_ts) VALUES (?,?,?,?,?,?,?,0,?,0,?,?,?,0,0,0)",
        id, art, c.name, art, spot.x, spot.y, "down", test ? "test" : "invite", a.sid || nick, c.cost, Date.now()
      );
      this.syncBots();
      this.pushCounts();
      this.send(ws, { t: "stars_you", n: free ? (row.stars || 0) : row.stars - c.cost, spent: 0 });
      this.ensureAlarm();
      return;
    }

    if (m.t === "bot_remove") {
      if (!isAdmin) return;
      const id = String(m.id || "");
      if (id === "haku") return;
      const b = sql.exec("SELECT id, mode, owner FROM bots WHERE id = ?", id).toArray()[0];
      if (!b) return;
      sql.exec("DELETE FROM bots WHERE id = ?", id);
      this.syncBots();
      this.pushCounts();
      return;
    }

    /* ── 방 꾸미기 (이솜 · 하쿠 관리자) ── */
    if (m.t === "furn_add" && isAdmin) {
      const type = String(m.type || "");
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY + 10, Math.min(WORLD.maxY, Number(m.y) || 0));
      sql.exec("INSERT INTO furniture (type, x, y, rot) VALUES (?,?,?,0)", type, x, y);
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_move" && isAdmin) {
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY + 10, Math.min(WORLD.maxY, Number(m.y) || 0));
      sql.exec("UPDATE furniture SET x = ?, y = ? WHERE id = ?", x, y, Number(m.id) || 0);
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_rot" && isAdmin) {
      sql.exec("UPDATE furniture SET rot = ? WHERE id = ?", ((Number(m.rot) || 0) % 4 + 4) % 4, Number(m.id) || 0);
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_del" && isAdmin) {
      sql.exec("DELETE FROM furniture WHERE id = ?", Number(m.id) || 0);
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }

    /* ── 별사탕 줍기 (하쿠는 별을 먹지 않는다) ── */
    if (m.t === "star_take") {
      if (role === "haku") return;
      const id = Number(m.id) || 0;
      const st = sql.exec("SELECT id, x, y FROM stars WHERE id = ? AND taken = 0 AND taken_ts = 0", id).toArray()[0];
      if (!st) return;
      const p = sql.exec("SELECT x, y FROM players WHERE nick = ?", nick).toArray()[0];
      if (!p) return;
      if (Math.hypot((p.x || 0) - st.x, (p.y || 0) - st.y) > 62) return;
      sql.exec("UPDATE stars SET taken = 1, by = ?, taken_ts = ? WHERE id = ? AND taken = 0 AND taken_ts = 0", nick, Date.now(), id);
      sql.exec("UPDATE players SET stars = COALESCE(stars,0) + 1 WHERE nick = ?", nick);
      const total = sql.exec("SELECT COALESCE(stars,0) AS s FROM players WHERE nick = ?", nick).toArray()[0].s;
      this.broadcast({ t: "stars", list: this.starList() });
      this.broadcast({ t: "star_taken", id, nick, total });
      this.send(ws, { t: "star_gain", n: 1, total, why: "pick" });
      return;
    }

    /* ── 창밖 바다기차 보너스 : 한 편에 한 사람 한 번, 하쿠는 제외 ── */
    if (m.t === "train_bonus") {
      const tr = this.trainPayload();
      if (!tr || String(m.tid || "") !== tr.id) return this.send(ws, { t: "train_over" });
      if (role === "haku") return this.send(ws, { t: "train_no" });
      const dup = sql.exec("SELECT tid FROM train_take WHERE tid = ? AND nick = ?", tr.id, nick).toArray()[0];
      if (dup) return this.send(ws, { t: "train_already" });
      sql.exec("INSERT OR IGNORE INTO train_take (tid, nick, ts) VALUES (?,?,?)", tr.id, nick, Date.now());
      sql.exec("UPDATE players SET stars = COALESCE(stars,0) + 1 WHERE nick = ?", nick);
      const total = sql.exec("SELECT COALESCE(stars,0) AS s FROM players WHERE nick = ?", nick).toArray()[0].s;
      this.send(ws, { t: "train_ok", tid: tr.id, total, win: tr.wi });
      return;
    }

    /* ── 현관 쪽지판(방명록) ── */
    if (m.t === "note_add") {
      const txt = String(m.txt || "").trim().slice(0, 60);
      if (!txt) return;
      sql.exec("INSERT INTO notes (nick, txt, ts) VALUES (?,?,?)", nick, txt, Date.now());
      sql.exec("DELETE FROM notes WHERE id <= (SELECT MAX(id) - 200 FROM notes)");
      this.broadcast({ t: "notes", list: this.noteList() });
      return;
    }

    /* ── 메모장 : 본인 글은 본인이, 하쿠는 모든 글 삭제 ── */
    if (m.t === "note_del") {
      const id = Number(m.id) || 0;
      const n = sql.exec("SELECT id, nick FROM notes WHERE id = ?", id).toArray()[0];
      if (!n) return;
      if (n.nick !== nick && role !== "haku") return this.send(ws, { t: "err", code: "note_perm" });
      sql.exec("DELETE FROM notes WHERE id = ?", id);
      this.broadcast({ t: "notes", list: this.noteList() });
      return;
    }

    /* ── 초대장 (이솜 · 하쿠) ── */
    if (m.t === "invite_new") {
      if (!isAdmin) return;
      const cur = sql.exec("SELECT COUNT(*) AS c FROM invites WHERE by = ? AND used = 0 AND revoked = 0", nick).toArray()[0].c;
      if (cur >= 3) return this.send(ws, { t: "err", code: "invite_max" });
      const free = role === "haku";
      if (!free && (row.stars || 0) < STAR.inviteCost) return this.send(ws, { t: "err", code: "stars", need: STAR.inviteCost, have: row.stars || 0 });
      let code = makeCode();
      for (let i = 0; i < 5; i++) {
        if (!sql.exec("SELECT code FROM invites WHERE code = ?", code).toArray()[0]) break;
        code = makeCode();
      }
      const now = Date.now();
      sql.exec("INSERT INTO invites (code, by, ts, used, used_by, revoked, refunded, expires) VALUES (?,?,?,0,'',0,0,?)", code, nick, now, now + STAR.inviteHours * 3600000);
      if (!free) sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", STAR.inviteCost, nick);
      this.sendTo(nick, { t: "invites", list: this.inviteList(nick) });
      this.send(ws, { t: "star_gain", n: free ? 0 : -(STAR.inviteCost), total: free ? (row.stars || 0) : (row.stars || 0) - STAR.inviteCost, why: "invite_new" });
      return;
    }

    if (m.t === "invite_revoke") {
      if (!isAdmin) return;
      const code = String(m.code || "").trim().toUpperCase();
      const inv = sql.exec("SELECT * FROM invites WHERE code = ?", code).toArray()[0];
      if (!inv || inv.used || inv.revoked) return this.send(ws, { t: "err", code: "invite_gone" });
      /* 하쿠는 전체 초대장을 회수, 이용자는 자기 것만 */
      if (inv.by !== nick && role !== "haku") return this.send(ws, { t: "err", code: "invite_gone" });
      sql.exec("UPDATE invites SET revoked = 1, refunded = 1 WHERE code = ?", code);
      const issuerRow = sql.exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", inv.by).toArray()[0];
      const freeIssuer = !issuerRow || issuerRow.role === "haku";
      if (!freeIssuer) {
        sql.exec("UPDATE players SET stars = COALESCE(stars,0) + ? WHERE nick = ?", STAR.inviteCost, inv.by);
        this.sendTo(inv.by, { t: "star_gain", n: STAR.inviteCost, why: "invite_revoke" });
      }
      this.sendTo(inv.by, { t: "invites", list: this.inviteList(inv.by) });
      if (role === "haku" && inv.by !== nick) this.send(ws, { t: "invite_revoked", code, by: inv.by });
      return;
    }

    /* ── 하쿠 : 소환 캐릭터 관리 ── */
    if (m.t === "char_cost") {
      if (role !== "haku") return;
      const id = String(m.id || "");
      const cost = Math.max(0, Math.min(99, Number(m.cost) || 0));
      sql.exec("UPDATE chars SET cost = ? WHERE id = ?", cost, id);
      this.broadcast({ t: "chars", list: this.charList() });
      return;
    }
    if (m.t === "char_add") {
      if (role !== "haku") return;
      const name = String(m.name || "").trim().slice(0, 10);
      const cost = Math.max(0, Math.min(99, Number(m.cost) || 0));
      if (!name) return this.send(ws, { t: "err", code: "form" });
      /* 이미지 파일로 새 소환 캐릭터 만들기 (배경 제거·방향·크기는 클라이언트에서 다듬어 보낸다) */
      const img = typeof m.img === "string" && m.img.startsWith("data:image/") ? m.img : "";
      if (img) {
        const clean = (v) => (typeof v === "string" && v.startsWith("data:image/") ? v : "");
        const left = clean(m.left);
        const right = clean(m.right);
        if (img.length > 900000 || left.length > 900000 || right.length > 900000) return this.send(ws, { t: "err", code: "big" });
        const id = "cm" + Math.random().toString(36).slice(2, 7);
        const facing = (left || right) ? "right" : (m.facing === "left" ? "left" : "right");
        const scale = Math.max(0.5, Math.min(2, Number(m.scale) || 1));
        sql.exec(
          "INSERT INTO chars (id, name, art, cost, sort, ts, img, facing, scale, left_img, right_img) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
          id, name, id, cost, 60, Date.now(), img, facing, scale, left, right
        );
        this.broadcast({ t: "chars", list: this.charList() });
        return;
      }
      const art = String(m.art || "");
      if (!ARTS[art] || art === "haku") return this.send(ws, { t: "err", code: "form" });
      const id = "c" + Math.random().toString(36).slice(2, 7);
      sql.exec("INSERT INTO chars (id, name, art, cost, sort, ts) VALUES (?,?,?,?,?,?)", id, name, art, cost, 50, Date.now());
      this.broadcast({ t: "chars", list: this.charList() });
      return;
    }
    if (m.t === "char_del") {
      if (role !== "haku") return;
      const id = String(m.id || "");
      if (DEFAULT_CHARS.some((c) => c.id === id)) return;
      const c = sql.exec("SELECT art FROM chars WHERE id = ?", id).toArray()[0];
      sql.exec("DELETE FROM chars WHERE id = ?", id);
      /* 그 캐릭터가 소환되어 있으면 함께 내린다 */
      if (c && c.art && c.art !== "haku") sql.exec("DELETE FROM bots WHERE char = ? AND id <> 'haku'", c.art);
      this.broadcast({ t: "chars", list: this.charList() });
      this.syncBots();
      this.pushCounts();
      return;
    }

    /* ── 강퇴 (이솜 · 하쿠) ── */
    if (m.t === "kick") {
      if (!isAdmin) return;
      const target = String(m.nick || "").trim();
      if (!target || target === nick) return;
      if (target === "이솜" || target === "하쿠") return this.send(ws, { t: "err", code: "kick_protect" });
      const trow = sql.exec("SELECT nick FROM players WHERE nick = ?", target).toArray()[0];
      if (!trow) return this.send(ws, { t: "err", code: "kick_none" });
      sql.exec("UPDATE players SET sleeping = 1, away = 1, walking = 0, sid = '', sleep_ts = ? WHERE nick = ?", Date.now(), target);
      for (const other of this.ctx.getWebSockets()) {
        const oa = this.me(other);
        if (oa && oa.nick === target) {
          this.send(other, { t: "kicked", by: nick });
          try { other.close(4002, "kicked"); } catch (e) {}
        }
      }
      this.broadcast({ t: "away", nick: target, by: nick, why: "kick" });
      this.pushCounts();
      return;
    }
  }

  sleepSocket(ws) {
    const a = this.me(ws);
    if (!a || !a.nick) return;
    const row = this.sql().exec("SELECT sid, sleeping, role FROM players WHERE nick = ?", a.nick).toArray()[0];
    if (!row) return;
    if (row.sid !== a.sid) return; /* 다른 창이 이미 이어받은 세션 */
    if (!row.sleeping) {
      if (row.role === "haku") {
        const r = this.sql().exec("SELECT x, y, dir FROM players WHERE nick = ?", a.nick).toArray()[0];
        this.sql().exec("UPDATE players SET sleeping = 1, away = 1, walking = 0, sid = '', sleep_ts = ? WHERE nick = ?", Date.now(), a.nick);
        this.sql().exec("DELETE FROM bots WHERE mode = 'test'");
        this.sql().exec("UPDATE bots SET controlled = 0, x = ?, y = ?, dir = ?, walking = 0, tx = 0, ty = 0 WHERE id = 'haku'", r ? r.x : 860, r ? r.y : 700, r ? r.dir : "down");
        this.broadcast({ t: "haku_ctl", on: false });
        this.broadcast({ t: "bot_move", id: "haku", x: r ? r.x : 860, y: r ? r.y : 700, d: r ? r.dir : "down", w: 0 });
        this.broadcast({ t: "gone", nick: a.nick });
        this.syncBots();
        this.ensureAlarm();
      } else {
        this.sql().exec("UPDATE players SET sleeping = 1, walking = 0, sleep_ts = ? WHERE nick = ?", Date.now(), a.nick);
        this.broadcast({ t: "sleep", nick: a.nick });
      }
      this.pushCounts();
    }
    this.attach(ws, null, null, "");
  }

  async webSocketClose(ws, code, reason, wasClean) {
    this.sleepSocket(ws);
    try { ws.close(code, reason); } catch (e) {}
  }

  async webSocketError(ws, error) {
    this.sleepSocket(ws);
  }
}
