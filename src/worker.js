/* 이솜이 아지트 · 센과 치히로 2D 도트 채팅월드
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
const CHAR_SIZE = { haku: 202, chihiro: 182, lin: 206, noface: 212, soot: 82 };
/* 봇이 걷지 못하는 자리 (방의 벽 · 가구) : 클라이언트 MAP.solids 와 같은 값 */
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
function freeSpot(x, y) {
  for (const s of SOLIDS) {
    if (x + 10 > s.x && x - 10 < s.x + s.w && y + 6 > s.y && y - 6 < s.y + s.h) return false;
  }
  return true;
}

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

const SPAWN = [[520, 760], [760, 920], [330, 700], [620, 560], [300, 920], [900, 700], [520, 1080], [980, 560]];

export class AgitRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.initSchema();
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
    sql.exec("INSERT OR IGNORE INTO bots (id, char, x, y, dir, walking, mode, controlled, ts) VALUES ('haku','haku',860,700,'down',0,'bot',0,0)");
  }

  sql() {
    return this.ctx.storage.sql;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/api/bgm") {
      if (request.method === "POST") return this.putBgm(request);
      return this.getBgm(url);
    }
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("expected websocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /* ── 배경 음악 ── */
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

  getBgm(url) {
    const meta = this.sql().exec("SELECT mime, size, ver FROM bgm_meta WHERE id = 1").toArray()[0];
    if (!meta) return new Response("no bgm", { status: 404 });
    const chunks = this.sql().exec("SELECT data FROM bgm_chunk ORDER BY idx ASC").toArray();
    let total = 0;
    for (const c of chunks) total += c.data.byteLength;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(new Uint8Array(c.data), off);
      off += c.data.byteLength;
    }
    return new Response(out, {
      headers: {
        "content-type": meta.mime || "audio/mpeg",
        "content-length": String(total),
        "cache-control": "no-store",
        "accept-ranges": "none"
      }
    });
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

  roster() {
    return this.sql()
      .exec("SELECT nick, prof, x, y, dir, walking, sleeping, role FROM players ORDER BY ts ASC")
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

  botList() {
    return this.sql()
      .exec("SELECT id, char, x, y, dir, walking, mode, controlled FROM bots ORDER BY ts ASC")
      .toArray()
      .map((r) => ({ id: r.id, char: r.char, x: r.x, y: r.y, dir: r.dir, walking: !!r.walking, mode: r.mode, controlled: !!r.controlled }));
  }

  furnList() {
    return this.sql().exec("SELECT id, type, x, y, rot FROM furniture ORDER BY id ASC").toArray();
  }

  bgmVer() {
    const r = this.sql().exec("SELECT ver FROM bgm_meta WHERE id = 1").toArray()[0];
    return r ? r.ver : 0;
  }

  recentChat() {
    return this.sql()
      .exec("SELECT nick, txt, ts FROM chat ORDER BY id DESC LIMIT 40")
      .toArray()
      .reverse();
  }

  attach(ws, nick, sid) {
    try {
      ws.serializeAttachment({ nick, sid });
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

  /* ── 봇 걷기 : 사람이 한 명이라도 있을 때만 ── */
  async alarm() {
    try {
      const humans = this.humans();
      if (!humans.length) return; /* 접속자 0명 → 완전 정지 (무료 한도 절약) */
      const sql = this.sql();
      const placeholders = humans.map(() => "?").join(",");
      const rows = sql.exec(
        "SELECT nick, x, y FROM players WHERE nick IN (" + placeholders + ") AND sleeping = 0",
        ...humans
      ).toArray();
      if (!rows.length) return;
      const bots = sql.exec("SELECT id, char, x, y, controlled, mode FROM bots").toArray();
      for (const b of bots) {
        if (b.controlled) continue;
        const host = rows[Math.floor(Math.random() * rows.length)];
        let x = b.x, y = b.y;
        for (let tryN = 0; tryN < 8; tryN++) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 64 + Math.random() * 90;
          const tx = Math.max(WORLD.minX + 30, Math.min(WORLD.maxX - 30, host.x + Math.cos(ang) * dist));
          const ty = Math.max(WORLD.minY + 20, Math.min(WORLD.maxY - 10, host.y + Math.sin(ang) * dist * 0.75));
          if (freeSpot(tx, ty)) { x = tx; y = ty; break; }
        }
        const dir = Math.abs(x - b.x) > Math.abs(y - b.y) ? (x < b.x ? "left" : "right") : (y < b.y ? "up" : "down");
        sql.exec("UPDATE bots SET x = ?, y = ?, dir = ?, walking = 1, ts = ? WHERE id = ?", x, y, dir, Date.now(), b.id);
        this.broadcast({ t: "bot_move", id: b.id, x, y, d: dir, w: 1 });
        if (Math.random() < 0.12) {
          const lines = BOT_LINES[b.char] || ["…"];
          this.broadcast({ t: "bot_say", id: b.id, txt: lines[Math.floor(Math.random() * lines.length)] });
        }
      }
      await this.ctx.storage.setAlarm(Date.now() + 1700 + Math.random() * 1400);
    } catch (e) {
      await this.ctx.storage.setAlarm(Date.now() + 3000);
    }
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
        if (nick === "하쿠") prof.role = "haku";
        if (nick === "이솜") prof.role = "somi";
        const profStr = JSON.stringify(prof);
        if (profStr.length > 300000) return this.send(ws, { t: "err", code: "big" });
        const exists = sql.exec("SELECT nick FROM players WHERE nick = ?", nick).toArray()[0];
        if (exists) return this.send(ws, { t: "err", code: "taken" });
        const pwHash = await hashPw(nick, pw);
        const others = sql.exec("SELECT x, y FROM players").toArray();
        let spot = SPAWN[0], bestGap = -1;
        for (const sp of SPAWN) {
          let gap = 999;
          for (const o of others) gap = Math.min(gap, Math.hypot(o.x - sp[0], o.y - sp[1]));
          if (gap > bestGap) { bestGap = gap; spot = sp; }
        }
        const sid = crypto.randomUUID();
        sql.exec(
          "INSERT INTO players (nick, pw, prof, x, y, dir, walking, sleeping, sid, role, ts) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
          nick, pwHash, profStr, spot[0], spot[1], "down", 0, 0, sid, prof.role || "", Date.now()
        );
        if (prof.role === "haku") {
          sql.exec("UPDATE bots SET controlled = 1 WHERE id = 'haku'");
          this.broadcast({ t: "haku_ctl", on: true });
          this.broadcast({ t: "bot_move", id: "haku", x: spot[0], y: spot[1], d: "down", w: 0 });
        }
        this.attach(ws, nick, sid);
        this.send(ws, {
          t: "welcome",
          you: { nick, prof, x: spot[0], y: spot[1], role: prof.role || "" },
          players: this.roster(),
          bots: this.botList(),
          chat: this.recentChat(),
          furn: this.furnList(),
          meta: { somi: true, bgm: this.bgmVer() }
        });
        this.broadcast({ t: "join", p: { nick, prof, x: spot[0], y: spot[1], dir: "down", sleeping: false, role: prof.role || "" } }, ws);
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
          "INSERT INTO players (nick, pw, prof, x, y, dir, walking, sleeping, sid, role, ts) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
          "하쿠", pwHash0, JSON.stringify({ kind: "kit", kit: "haku", role: "haku" }), spot[0], spot[1], "down", 0, 0, "", "haku", Date.now()
        );
        row = sql.exec("SELECT * FROM players WHERE nick = ?", "하쿠").toArray()[0];
      }
      if (!row) return this.send(ws, { t: "new", nick: nickIn, meta: { somi: isSomi } });
      const h = await hashPw(nickIn, pw);
      if (h !== row.pw) return this.send(ws, { t: "err", code: "pw" });
      const sid = crypto.randomUUID();
      sql.exec("UPDATE players SET sleeping = 0, sid = ?, ts = ? WHERE nick = ?", sid, Date.now(), nickIn);
      for (const other of this.ctx.getWebSockets()) {
        const a = this.me(other);
        if (other !== ws && a && a.nick === nickIn) {
          this.send(other, { t: "replaced" });
          try { other.close(4001, "replaced"); } catch (e) {}
        }
      }
      const prof = JSON.parse(row.prof);
      const role = row.role || prof.role || "";
      if (role === "haku") {
        sql.exec("UPDATE bots SET controlled = 1 WHERE id = 'haku'");
        this.broadcast({ t: "haku_ctl", on: true }, ws);
        this.broadcast({ t: "bot_move", id: "haku", x: row.x, y: row.y, d: row.dir, w: 0 }, ws);
      }
      this.attach(ws, nickIn, sid);
      this.send(ws, {
        t: "welcome",
        you: { nick: nickIn, prof, x: row.x, y: row.y, role },
        players: this.roster(),
        bots: this.botList(),
        chat: this.recentChat(),
        furn: this.furnList(),
        meta: { somi: isSomi, bgm: this.bgmVer() }
      });
      this.broadcast({ t: "wake", nick: nickIn, prof, x: row.x, y: row.y, role }, ws);
      this.ensureAlarm();
      return;
    }

    const a = this.me(ws);
    if (!a) return;
    const nick = a.nick;
    const row = sql.exec("SELECT role FROM players WHERE nick = ?", nick).toArray()[0] || {};
    const role = row.role || "";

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

    if (m.t === "bye") {
      sql.exec("UPDATE players SET sleeping = 1, walking = 0, sid = '' WHERE nick = ? AND sid = ?", nick, a.sid);
      this.broadcast({ t: "sleep", nick });
      if (role === "haku") {
        /* 하쿠는 잠들지 않고 지킴이 봇으로 복귀 */
        const r = sql.exec("SELECT x, y, dir FROM players WHERE nick = ?", nick).toArray()[0];
        sql.exec("UPDATE players SET sleeping = 0 WHERE nick = ?", nick);
        sql.exec("UPDATE bots SET controlled = 0, x = ?, y = ?, dir = ? WHERE id = 'haku'", r ? r.x : 600, r ? r.y : 700, r ? r.dir : "down");
        this.broadcast({ t: "haku_ctl", on: false });
        this.broadcast({ t: "bot_move", id: "haku", x: r ? r.x : 600, y: r ? r.y : 700, d: r ? r.dir : "down", w: 0 });
        this.ensureAlarm();
      }
      this.attach(ws, null, null);
      try { ws.close(1000, "bye"); } catch (e) {}
      return;
    }

    /* ── 봇 소환 · 해제 (하쿠 도감 / 이솜 친구 초대) ── */
    if (m.t === "bot_spawn") {
      const char = String(m.char || "");
      if (!CHAR_SIZE[char]) return;
      if (char === "haku" && role !== "haku") return;
      if (role !== "haku" && role !== "somi") return;
      const mode = role === "haku" ? "test" : "invite";
      const already = sql.exec("SELECT id FROM bots WHERE char = ?", char).toArray()[0];
      if (already) return this.send(ws, { t: "bots", list: this.botList() });
      const base = sql.exec("SELECT x, y FROM players WHERE nick = ?", nick).toArray()[0] || { x: 560, y: 760 };
      const id = char + "-" + Math.random().toString(36).slice(2, 7);
      const x = Math.max(WORLD.minX + 40, Math.min(WORLD.maxX - 40, base.x + (Math.random() * 90 - 45)));
      const y = Math.max(WORLD.minY + 30, Math.min(WORLD.maxY - 20, base.y + (Math.random() * 60 - 30)));
      sql.exec("INSERT INTO bots (id, char, x, y, dir, walking, mode, controlled, ts) VALUES (?,?,?,?,?,?,?,?,?)", id, char, x, y, "down", 0, mode, 0, Date.now());
      this.broadcast({ t: "bots", list: this.botList() });
      this.ensureAlarm();
      return;
    }

    if (m.t === "bot_remove") {
      if (role !== "haku" && role !== "somi") return;
      const id = String(m.id || "");
      if (id === "haku") return;
      sql.exec("DELETE FROM bots WHERE id = ?", id);
      this.broadcast({ t: "bots", list: this.botList() });
      return;
    }

    /* ── 방 꾸미기 (이솜 전용) ── */
    if (m.t === "furn_add" && role === "somi") {
      const type = String(m.type || "");
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY + 10, Math.min(WORLD.maxY, Number(m.y) || 0));
      sql.exec("INSERT INTO furniture (type, x, y, rot) VALUES (?,?,?,0)", type, x, y);
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_move" && role === "somi") {
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY + 10, Math.min(WORLD.maxY, Number(m.y) || 0));
      sql.exec("UPDATE furniture SET x = ?, y = ? WHERE id = ?", x, y, Number(m.id) || 0);
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_rot" && role === "somi") {
      sql.exec("UPDATE furniture SET rot = ? WHERE id = ?", ((Number(m.rot) || 0) % 4 + 4) % 4, Number(m.id) || 0);
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_del" && role === "somi") {
      sql.exec("DELETE FROM furniture WHERE id = ?", Number(m.id) || 0);
      this.broadcast({ t: "furn", list: this.furnList() });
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
        this.sql().exec("DELETE FROM players WHERE nick = ?", a.nick);
        this.sql().exec("UPDATE bots SET controlled = 0, x = ?, y = ?, dir = ?, walking = 0 WHERE id = 'haku'", r ? r.x : 860, r ? r.y : 700, r ? r.dir : "down");
        this.broadcast({ t: "haku_ctl", on: false });
        this.broadcast({ t: "bot_move", id: "haku", x: r ? r.x : 860, y: r ? r.y : 700, d: r ? r.dir : "down", w: 0 });
        this.broadcast({ t: "gone", nick: a.nick });
        this.ensureAlarm();
      } else {
        this.sql().exec("UPDATE players SET sleeping = 1, walking = 0, ts = ? WHERE nick = ?", Date.now(), a.nick);
        this.broadcast({ t: "sleep", nick: a.nick });
      }
    }
    this.attach(ws, null, null);
  }

  async webSocketClose(ws, code, reason, wasClean) {
    this.sleepSocket(ws);
    try { ws.close(code, reason); } catch (e) {}
  }

  async webSocketError(ws, error) {
    this.sleepSocket(ws);
  }
}
