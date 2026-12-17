#!/usr/bin/env python3
"""v32 단위 검증 — 필드 재입장 시 몬스터(요괴·정예) 위치 랜덤 재배치.
브라우저 없이 dist/worker.js(빌드본)에서 상수·메서드를 떼어 quickjs 로 돌린다.

- 혼자 입장 → 퇴장 → 재입장 : 요괴·정예 자리가 매번 새로 뽑힌다
- 다른 사람이 필드에 남아 있으면 : 추가 입장해도 기존 자리 그대로 (모두 같은 자리)
- 마지막 사람이 나가면(귀환·강제 귀환·접속 끊김 = outDel) : 자리를 비운다 (보너스 별 포함)
- 정예(eliteHomePick) : 재입장마다 서로 다른 구역에서 나온다 (구역 순서 섞기)
"""
import json
import quickjs

root = "/workspace/.work/somi-world-repo"
src = open(root + "/src/worker.js", encoding="utf-8").read()
dist = open(root + "/dist/worker.js", encoding="utf-8").read()
fails = []


def ok(cond, label, detail=""):
    print(("[OK]   " if cond else "[FAIL] ") + label + ((" — " + detail) if detail else ""))
    if not cond:
        fails.append(label)


# ── 0. 소스 추출 도구 ────────────────────────────────────────────
def method(text, sig):
    """`  이름(...) {` 부터 짝이 맞는 닫는 `  }` 까지 떼어낸다."""
    start = text.index("\n" + sig + " {")
    i = text.index("{", start)
    depth = 0
    while True:
        ch = text[i]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                break
        i += 1
    raw = text[start + 1:i + 1]
    name = sig.split("(")[0].strip()
    return raw.replace("  " + name + "(", "  self." + name + " = function (", 1)


# 상수 묶음 (dist : __THEME_JSON__ 이 실제 테마 JSON 으로 치환된 빌드본)
c0 = dist.index("const OUT = {")
c1 = dist.index("const FIELD_DEFAULT = {")
consts = dist[c0:c1]

# 메서드 (dist 기준 — 배포본과 같은 코드인지도 함께 본다)
names = ["fieldFree(x, y, r)", "inFieldSafe(x, y, pad)", "yokaiPad(extra)", "outNicks()",
         "outAdd(nick)", "outDel(nick)", "outOnlineOthers(exclude)", "fieldResetMonsters()",
         "fieldZoneSpots(zi)", "fieldZoneOrder()", "zoneRandSpot(zi, pad, rad)", "fieldRandSpot(pad, rad)", "spotGap(p, taken)", "spreadPick(pick, taken, gaps, tries)", "ensureYokai()", "eliteHomePick(idx, taken)", "eliteAnyHome(taken)"]
body = "\n".join(method(dist, "  " + s) for s in names).replace("this.", "self.")

# out_enter 처리부 (요청 본문 그대로 — 배선까지 검증한다)
e0 = src.index('    if (m.t === "out_enter") {')
e1 = src.index('    if (m.t === "out_leave") {')
enter_block = src[e0:e1].replace("this.", "self.")
enter_block = enter_block.replace('    if (m.t === "out_enter") {', "function enter(nick, role, ws) {", 1)

harness = """
%s
var sent = [];
var DBROWS = [];
var CUR = { stars: 50, gain: 0, day: '', trips: 0, trip_day: '' };
var sql = {
  exec: function (q) {
    if (q.indexOf('FROM players WHERE COALESCE(zone') >= 0) {
      return { toArray: function () {
        return DBROWS.map(function (n) { return { nick: n, x: 2320, y: 2280, dir: 'down' }; });
      } };
    }
    if (q.indexOf('COALESCE(out_gain') >= 0) return { toArray: function () { return [CUR]; } };
    return { toArray: function () { return []; } };
  }
};
var SOCKETS = [];
var RULES = { monCount: 6, bossCount: 2, safeYokaiBuffer: 0, starGap: 0,
              entryMinStars: 0, entryUnlimited: 1, entryDailyMax: 5 };
var self = {
  ctx: { getWebSockets: function () { return SOCKETS; } },
  me: function (ws) { return ws.att; },
  posLive: new Map(),
  _outSet: null,
  _sleepSet: new Set(),
  _fzSpots: null,
  yokai: null, elites: null, bonusStars: [], _eliteZoneOrder: null,
  sql: function () { return sql; },
  fieldRules: function () { return RULES; },
  kstDay: function () { return '2026-12-17'; },
  send: function (ws, o) { sent.push(o); },
  zoneAnnounce: function () {}, roster: function () { return []; },
  recentChat: function () { return []; }, fieldSkillsOf: function () { return {}; },
  ensureAlarm: function () {}, ensureOutStars: function () { return []; },
  outList: function () { return []; },
  yokaiPayload: function () {
    return { t: 'yokai',
      list: (this.yokai || []).map(function (y) { return { x: y.x, y: y.y }; }),
      elite: (this.elites || []).map(function (e) { return { x: e.x, y: e.y }; }) };
  }
};
%s
%s
function snap() {
  return JSON.stringify({
    y: self.yokai.map(function (m) { return [m.kind, Math.round(m.x), Math.round(m.y)]; }),
    e: self.elites.map(function (e) { return [Math.round(e.x), Math.round(e.y)]; })
  });
}
function fresh() {
  self.yokai = null; self.elites = null; self.bonusStars = []; self._eliteZoneOrder = null;
  self._outSet = null; self._fzSpots = null; self._sleepSet = new Set(); self.posLive = new Map();
  SOCKETS = []; DBROWS = []; sent = [];
}
var out = [];
""" % (consts, body, enter_block)


def run(js):
    ctx = quickjs.Context()
    return json.loads(ctx.eval(harness + js))


# ── 1. 혼자 : 입장 → 퇴장 → 재입장 10회, 매번 자리가 달라야 한다 ──
res = run("""
var A = { att: { nick: 'A' } };
fresh();
var snaps = [];
for (var i = 0; i < 10; i++) {
  SOCKETS = [A]; DBROWS = ['A'];
  if (i === 0) { self._outSet = null; DBROWS = []; }
  enter('A', '', A);
  snaps.push(snap());
  /* 입장 화면에 보낸 yokai 좌표가 지금 서버 좌표와 같은지 */
  var pl = sent.filter(function (o) { return o && o.t === 'yokai'; }).pop();
  var now = JSON.parse(snap());
  if (!(pl.list[0].x === now.y[0][1] && pl.list[0].y === now.y[0][2] &&
        pl.elite.length === now.e.length && Math.round(pl.elite[0].x) === now.e[0][0])) {
    out.push(['payload-mismatch-' + i, false]);
  }
  DBROWS = ['A'];
  self.outDel('A');          /* 필드에서 나감 (귀환·강제 귀환·접속 끊김 모두 이 함수를 지난다) */
  if (self.yokai.length !== 0 || self.elites.length !== 0) out.push(['not-cleared-' + i, false]);
}
var uniq = {};
for (var i = 0; i < snaps.length; i++) uniq[snaps[i]] = 1;
out.push(['solo-10-distinct', Object.keys(uniq).length === 10]);
out.push(['solo-has-elite', JSON.parse(snaps[0]).e.length === 2]);
out.push(['solo-has-mon', JSON.parse(snaps[0]).y.length === 6]);
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "혼자 재입장 — " + name)


# ── 2. 여럿 : 다른 사람이 남아 있으면 자리 유지 ──────────────────
res = run("""
var A = { att: { nick: 'A' } }, B = { att: { nick: 'B' } };
fresh();
SOCKETS = [A]; DBROWS = [];
enter('A', '', A);
var p1 = snap();
SOCKETS = [A, B]; DBROWS = ['A'];
enter('B', '', B);
var p2 = snap();
out.push(['keep-when-others', p1 === p2]);
var last = sent.filter(function (o) { return o && o.t === 'yokai'; }).pop();
out.push(['joiner-sees-same', JSON.stringify(last.list.map(function (m) { return [Math.round(m.x), Math.round(m.y)]; })) ===
          JSON.stringify(JSON.parse(p1).y.map(function (m) { return [m[1], m[2]]; }))]);
/* 1명이 나가도 남은 1명이 있으면 그대로 */
self.outDel('B');
out.push(['one-left-keeps', snap() === p1]);
/* 마지막 사람이 나가면 비운다 */
self.outDel('A');
out.push(['last-out-clears', self.yokai.length === 0 && self.elites.length === 0]);
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "여럿 — " + name)


# ── 3. 정예 자리 : 배치마다 구역이 섞인다 ───────────────────────
res = run("""
var Z = [[260,1400,1580,2180],[3000,4380,1600,2180],[2000,2880,1556,1690],[620,1900,2262,2352],
         [300,2100,1000,1460],[2200,4380,1000,1460],[3000,4300,2100,2360]];
function zi(x, y) {
  for (var i = 0; i < Z.length; i++) {
    var z = Z[i];
    if (x >= z[0] && x <= z[1] && y >= z[2] && y <= z[3]) return i;
  }
  return -1;
}
fresh();
var seen = {}, zones = [];
for (var k = 0; k < 40; k++) {
  self.fieldResetMonsters();
  self.ensureYokai();
  var e = self.elites[0];
  zones.push(zi(e.x, e.y));
  seen[Math.round(e.x) + ',' + Math.round(e.y)] = 1;
}
var zset = {};
zones.forEach(function (v) { zset[v] = 1; });
out.push(['elite-zone-variety', Object.keys(zset).length >= 3]);
out.push(['elite-pos-variety', Object.keys(seen).length >= 35]);
out.push(['elite-outside-zones', zones.indexOf(-1) === -1]);
/* 두 마리일 때 서로 다른 구역 */
fresh(); self.ensureYokai();
out.push(['two-elites-apart', Math.hypot(self.elites[0].x - self.elites[1].x, self.elites[0].y - self.elites[1].y) > 300]);
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "정예 자리 — " + name)


# ── 4. 보너스 별도 함께 정리 ────────────────────────────────────
res = run("""
var A = { att: { nick: 'A' } };
fresh();
SOCKETS = [A]; DBROWS = [];
enter('A', '', A);
self.bonusStars = [{ seq: 1, x: 100, y: 100, val: 3, born: 1, until: Date.now() + 9000 }];
self.outDel('A');
out.push(['bonus-cleared', self.bonusStars.length === 0]);
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "보너스 별 — " + name)


# ── 5. 소스 배선 확인 ───────────────────────────────────────────
ok(enter_block.index("self.outOnlineOthers(nick)") < enter_block.index("self.outAdd(nick)"),
   "out_enter : 인원 확인이 outAdd(내 입장)보다 먼저")
ok(enter_block.index("self.fieldResetMonsters()") < enter_block.index("self.ensureYokai()"),
   "out_enter : 초기화가 ensureYokai()보다 먼저")
ok("=== 0) self.fieldResetMonsters();" in enter_block, "out_enter : 0명일 때만 초기화")
ok("out_leave" in src and "self.outOnlineOthers" not in src[src.index('    if (m.t === "out_leave") {'):src.index('    if (m.t === "out_hit") {')],
   "out_leave 본문은 그대로 (비우기는 outDel 한 곳에서 처리)")
ok('if (this.outOnlineOthers("") === 0) this.fieldResetMonsters();' in src, "outDel : 마지막 사람이 나가면 자리 비움")
ok("if (this.elites.length === 0) this._eliteZoneOrder = null;" in src, "ensureYokai : 새 배치면 구역 순서 다시 섞기")
ok("const z = Z[this._eliteZoneOrder[" in src, "eliteHomePick : 섞은 구역 순서로 고름")
ok("this.ctx.getWebSockets()" in method(src, "  outOnlineOthers(exclude)"), "outOnlineOthers : 접속 중인 사람만 센다")
for f, label in ((src, "src/worker.js"), (dist, "dist/worker.js")):
    ok("outOnlineOthers(exclude)" in f and "fieldResetMonsters()" in f, label + " : v32 코드 포함")

print()
if fails:
    print("실패 %d건: %s" % (len(fails), ", ".join(fails)))
    raise SystemExit(1)
print("모든 검증 통과")
