/* 이솜이 아지트 · 센과 치히로 2D 도트 채팅월드
   Cloudflare Worker + Durable Object (SQLite, Hibernation WebSocket)
   빌드 시 build.py가 아래 HTML 상수 자리에 클라이언트 HTML을 넣습니다. */

const HTML = __HTML__;

const WORLD = { minX: 34, maxX: 726, minY: 330, maxY: 848 };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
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

export class AgitRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    const sql = ctx.storage.sql;
    sql.exec(
      "CREATE TABLE IF NOT EXISTS players (" +
        "nick TEXT PRIMARY KEY, pw TEXT NOT NULL, prof TEXT NOT NULL, " +
        "x REAL DEFAULT 380, y REAL DEFAULT 620, dir TEXT DEFAULT 'down', " +
        "walking INTEGER DEFAULT 0, sleeping INTEGER DEFAULT 0, sid TEXT DEFAULT '', ts INTEGER DEFAULT 0)"
    );
    sql.exec("CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, nick TEXT, txt TEXT, ts INTEGER)");
  }

  async fetch(request) {
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("expected websocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  sql() {
    return this.ctx.storage.sql;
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
      .exec("SELECT nick, prof, x, y, dir, walking, sleeping FROM players ORDER BY ts ASC")
      .toArray()
      .map((r) => ({
        nick: r.nick,
        prof: JSON.parse(r.prof),
        x: r.x,
        y: r.y,
        dir: r.dir,
        walking: !!r.walking,
        sleeping: !!r.sleeping
      }));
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

  async webSocketMessage(ws, raw) {
    let m;
    try {
      m = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    } catch (e) {
      return;
    }
    if (!m || typeof m.t !== "string") return;
    const sql = this.sql();

    if (m.t === "login") {
      const nick = String(m.nick || "").trim().slice(0, 12);
      const pw = String(m.pw || "").slice(0, 8);
      if (!nick || !/^\d{4}$/.test(pw)) return this.send(ws, { t: "err", code: "form" });
      const row = sql.exec("SELECT * FROM players WHERE nick = ?", nick).toArray()[0];
      if (!row) return this.send(ws, { t: "new", nick });
      const h = await hashPw(nick, pw);
      if (h !== row.pw) return this.send(ws, { t: "err", code: "pw" });
      const sid = crypto.randomUUID();
      sql.exec("UPDATE players SET sleeping = 0, sid = ?, ts = ? WHERE nick = ?", sid, Date.now(), nick);
      for (const other of this.ctx.getWebSockets()) {
        const a = this.me(other);
        if (other !== ws && a && a.nick === nick) {
          this.send(other, { t: "replaced" });
          try { other.close(4001, "replaced"); } catch (e) {}
        }
      }
      this.attach(ws, nick, sid);
      this.send(ws, {
        t: "welcome",
        you: { nick, prof: JSON.parse(row.prof), x: row.x, y: row.y },
        players: this.roster(),
        chat: this.recentChat()
      });
      this.broadcast({ t: "wake", nick, prof: JSON.parse(row.prof), x: row.x, y: row.y }, ws);
      return;
    }

    if (m.t === "register") {
      const nick = String(m.nick || "").trim().slice(0, 12);
      const pw = String(m.pw || "").slice(0, 8);
      const prof = m.prof && typeof m.prof === "object" ? m.prof : null;
      if (!nick || !/^\d{4}$/.test(pw) || !prof) return this.send(ws, { t: "err", code: "form" });
      const profStr = JSON.stringify(prof);
      if (profStr.length > 60000) return this.send(ws, { t: "err", code: "big" });
      const exists = sql.exec("SELECT nick FROM players WHERE nick = ?", nick).toArray()[0];
      if (exists) return this.send(ws, { t: "err", code: "taken" });
      const pwHash = await hashPw(nick, pw);
      const spots = [[380, 470], [286, 500], [474, 500], [380, 400], [220, 470], [560, 470], [330, 520]];
      const cnt = sql.exec("SELECT COUNT(*) AS c FROM players").toArray()[0].c || 0;
      const spot = spots[cnt % spots.length];
      const x = spot[0], y = spot[1], sid = crypto.randomUUID();
      sql.exec(
        "INSERT INTO players (nick, pw, prof, x, y, dir, walking, sleeping, sid, ts) VALUES (?,?,?,?,?,?,?,?,?,?)",
        nick, pwHash, profStr, x, y, "down", 0, 0, sid, Date.now()
      );
      this.attach(ws, nick, sid);
      this.send(ws, {
        t: "welcome",
        you: { nick, prof, x, y },
        players: this.roster(),
        chat: this.recentChat()
      });
      this.broadcast({ t: "join", p: { nick, prof, x, y, dir: "down", sleeping: false } }, ws);
      return;
    }

    const a = this.me(ws);
    if (!a) return;
    const nick = a.nick;

    if (m.t === "move") {
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY, Math.min(WORLD.maxY, Number(m.y) || 0));
      const dir = ["up", "down", "left", "right"].includes(m.d) ? m.d : "down";
      const walking = m.w ? 1 : 0;
      sql.exec("UPDATE players SET x = ?, y = ?, dir = ?, walking = ?, ts = ? WHERE nick = ?", x, y, dir, walking, Date.now(), nick);
      this.broadcast({ t: "move", nick, x, y, d: dir, w: walking }, ws);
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
      this.attach(ws, null, null);
      try { ws.close(1000, "bye"); } catch (e) {}
      return;
    }
  }

  sleepSocket(ws) {
    const a = this.me(ws);
    if (!a || !a.nick) return;
    const row = this.sql().exec("SELECT sid, sleeping FROM players WHERE nick = ?", a.nick).toArray()[0];
    if (!row) return;
    if (row.sid !== a.sid) return; // 다른 창이 이미 이어받은 세션
    if (row.sleeping) return;
    this.sql().exec("UPDATE players SET sleeping = 1, walking = 0, ts = ? WHERE nick = ?", Date.now(), a.nick);
    this.broadcast({ t: "sleep", nick: a.nick });
  }

  async webSocketClose(ws, code, reason, wasClean) {
    this.sleepSocket(ws);
    try { ws.close(code, reason); } catch (e) {}
  }

  async webSocketError(ws, error) {
    this.sleepSocket(ws);
  }
}
