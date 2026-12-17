#!/usr/bin/env python3
"""v33 단위 검증 — 정예 ⚡ 벼락 도깨비 마릿수(bossCount) 상한 해제.

브라우저 없이 dist/worker.js(빌드본)에서 상수·메서드를 떼어 quickjs 로 돌린다.

- FIELD_BOUNDS.bossCount : [0, Infinity] (10·12·30·100 그대로 통과, 음수는 0)
- ensureYokai() : bossCount 10 → 정예 정확히 10마리, 0 → 0마리, -3 → 0마리
- 10마리 : 서로 떨어져 배치(최소 간격)·안전지대 밖·필드 안, 반복 배치에서도 오류 없음
- 30마리 : 배치 시간·개수 (구역 7곳을 돌고도 모자라면 빈 자리로 채운다)
- bonusTick() : 정예 10마리 모두 주기마다 보너스 별 1알씩, 같은 주기 안 중복 없음
- src/index.html 입력칸 frBossCount : max 상한 속성 없음 · min=0 유지
"""
import json
import time
import quickjs

root = "/workspace/.work/somi-world-repo"
src = open(root + "/src/worker.js", encoding="utf-8").read()
dist = open(root + "/dist/worker.js", encoding="utf-8").read()
html = open(root + "/src/index.html", encoding="utf-8").read()
fails = []


def ok(cond, label, detail=""):
    print(("[OK]   " if cond else "[FAIL] ") + label + ((" — " + detail) if detail else ""))
    if not cond:
        fails.append(label)


# ── 0. 소스 추출 도구 ────────────────────────────────────────────
def block(text, head):
    """`const X = {` 부터 짝이 맞는 `};` 까지."""
    start = text.index(head)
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
    return text[start:i + 2]


def method(text, sig):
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


c0 = dist.index("const OUT = {")
c1 = dist.index("const FIELD_DEFAULT = {")
consts = dist[c0:c1] + "\n" + block(dist, "const FIELD_BOUNDS = {") + "\n"

names = ["fieldFree(x, y, r)", "inFieldSafe(x, y, pad)", "yokaiPad(extra)",
         "fieldZoneSpots(zi)", "fieldZoneOrder()", "zoneRandSpot(zi, pad, rad)", "fieldRandSpot(pad, rad)", "spotGap(p, taken)", "spreadPick(pick, taken, gaps, tries)", "ensureYokai()", "eliteHomePick(idx, taken)",
         "eliteAnyHome(taken)", "bonusTick(now)"]
body = "\n".join(method(dist, "  " + s) for s in names).replace("this.", "self.")

harness = """
%s
var RULES = { monCount: 6, bossCount: 2, safeYokaiBuffer: 0, starGap: 0, eliteStarSec: 20, eliteStarN: 3, eliteStarLife: 15 };
var BONUS = 0, BCAST = 0;
var self = {
  _fzSpots: null, yokai: null, elites: null, bonusStars: [], _eliteZoneOrder: null,
  fieldRules: function () { return RULES; },
  outBroadcast: function (o) { BCAST++; },
  outList: function () { return []; },
  spawnBonusStar: function (e, now) { BONUS++; this.bonusStars.push({ seq: BONUS, x: 1, y: 1, val: 3, born: now, until: now + 15000 }); return {}; }
};
%s
function fresh(n) {
  RULES.bossCount = n;
  self.yokai = null; self.elites = null; self.bonusStars = []; self._eliteZoneOrder = null; self._fzSpots = null;
  BONUS = 0; BCAST = 0;
}
function mindist(a) {
  var md = 1e9;
  for (var i = 0; i < a.length; i++) for (var j = i + 1; j < a.length; j++) {
    var d = Math.hypot(a[i].x - a[j].x, a[i].y - a[j].y);
    if (d < md) md = d;
  }
  return md === 1e9 ? -1 : Math.round(md);
}
var out = [];
""" % (consts, body)


def run(js):
    ctx = quickjs.Context()
    t0 = time.time()
    val = ctx.eval(harness + js)
    return json.loads(val), time.time() - t0


# ── 1. 상한 해제 (상수) ─────────────────────────────────────────
for f, label in ((src, "src/worker.js"), (dist, "dist/worker.js")):
    ok("bossCount: [0, Infinity]" in f, label + " : FIELD_BOUNDS.bossCount = [0, Infinity]")
    ok("bossCount: [0, 6]" not in f, label + " : 옛 상한 [0, 6] 없음")

res, _ = run("""
function clampV(v) {
  var n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return 2;
  var lo = FIELD_BOUNDS.bossCount[0], hi = FIELD_BOUNDS.bossCount[1];
  return Math.max(lo, Math.min(hi, n));
}
out.push(['c10', clampV(10) === 10]);
out.push(['c12', clampV(12) === 12]);
out.push(['c30', clampV(30) === 30]);
out.push(['c100', clampV(100) === 100]);
out.push(['c0', clampV(0) === 0]);
out.push(['cneg', clampV(-3) === 0]);
out.push(['cbad', clampV('abc') === 2]);
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "상한 해제 — " + name)

# ── 2. ensureYokai : 10마리 · 0마리 ─────────────────────────────
res, _ = run("""
fresh(10);
self.ensureYokai();
var e = self.elites;
out.push(['ten-count', e.length === 10]);
out.push(['ten-ids', e.map(function (x) { return x.id; }).join(',') === 'e0,e1,e2,e3,e4,e5,e6,e7,e8,e9']);
out.push(['ten-mon-only', self.yokai.length === 6 && self.yokai.every(function (y) { return y.kind === 'mon'; })]);
out.push(['ten-kind', e.every(function (x) { return x.kind === 'elite'; })]);
out.push(['ten-home-set', e.every(function (x) { return x.home && x.home.x === x.x && x.home.y === x.y; })]);
out.push(['ten-distinct-pos', (function () { var s = {}; e.forEach(function (x) { s[x.x + ',' + x.y] = 1; }); return Object.keys(s).length === 10; })()]);
out.push(['ten-spaced', mindist(e) >= 60]);
out.push(['ten-not-safe', e.every(function (x) { return !self.inFieldSafe(x.x, x.y, self.yokaiPad(40)); })]);
out.push(['ten-free', e.every(function (x) { return self.fieldFree(x.x, x.y, 20); })]);
/* 두 번째 호출은 그대로 유지 (다시 뽑지 않는다) */
var before = JSON.stringify(e.map(function (x) { return [x.x, x.y]; }));
self.ensureYokai();
out.push(['ten-stable', before === JSON.stringify(self.elites.map(function (x) { return [x.x, x.y]; }))]);
/* 10 → 2 로 줄이면 2마리만 남는다 */
RULES.bossCount = 2; self.ensureYokai();
out.push(['shrink-2', self.elites.length === 2]);
RULES.bossCount = 10;
fresh(10); self.ensureYokai();
out.push(['re-ten', self.elites.length === 10]);
fresh(0); self.ensureYokai();
out.push(['zero-count', self.elites.length === 0]);
fresh(-3); self.ensureYokai();
out.push(['neg-count', self.elites.length === 0]);
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "ensureYokai — " + name)

# ── 3. 10마리 반복 배치 — 무한 루프·오류 없이 계속 10마리 ────────
res, secs = run("""
fresh(10);
var counts = [], spaced = 1e9, distinct = 1e9;
for (var k = 0; k < 30; k++) {
  self.elites = []; self._eliteZoneOrder = null;
  self.ensureYokai();
  counts.push(self.elites.length);
  var d = mindist(self.elites); if (d < spaced) spaced = d;
  var s = {}; self.elites.forEach(function (x) { s[x.x + ',' + x.y] = 1; });
  if (Object.keys(s).length < distinct) distinct = Object.keys(s).length;
}
out.push(['loop-counts', counts.every(function (c) { return c === 10; })]);
out.push(['loop-spaced', spaced >= 60]);
out.push(['loop-distinct', distinct === 10]);
out.push(['loop-spaced-min', true, String(spaced)]);
JSON.stringify(out);
""")
for row in res:
    name, val = row[0], row[1]
    ok(val, "10마리 × 30회 배치 — " + name, row[2] if len(row) > 2 else "")
print("       (30회 배치 소요 %.2fs)" % secs)
ok(secs < 20, "10마리 30회 배치 시간 < 20초", "%.2fs" % secs)

# ── 4. 30마리 (구역 7곳을 넘는 수) — 개수·시간 ──────────────────
res, secs = run("""
fresh(30);
self.ensureYokai();
var d30 = mindist(self.elites);
var s = {}; self.elites.forEach(function (x) { s[x.x + ',' + x.y] = 1; });
out.push(['thirty-count', self.elites.length === 30]);
out.push(['thirty-distinct', Object.keys(s).length]);
out.push(['thirty-spaced', d30 >= 40]);
out.push(['thirty-not-safe', self.elites.every(function (x) { return !self.inFieldSafe(x.x, x.y, self.yokaiPad(40)); })]);
JSON.stringify(out);
""")
for row in res:
    if row[0] == "thirty-distinct":
        ok(row[1] == 30, "30마리 — 자리 중복 없음", "distinct=%d" % row[1])
    else:
        ok(row[1], "30마리 — " + row[0], row[2] if len(row) > 2 else "")
print("       (30마리 배치 소요 %.2fs)" % secs)
ok(secs < 15, "30마리 배치 시간 < 15초", "%.2fs" % secs)

# ── 5. 정예 자리 고르기 (idx 9 → 구역 순환) ─────────────────────
res, _ = run("""
var Z = [[260,1400,1580,2180],[3000,4380,1600,2180],[2000,2880,1556,1690],[620,1900,2262,2352],
         [300,2100,1000,1460],[2200,4380,1000,1460],[3000,4300,2100,2360]];
function zi(x, y) {
  /* v35 : Z1(동쪽 광장)과 Z6(동남 마당)이 겹쳐서, 겹치는 자리는 넓이가 작은 구역으로 센다 */
  var hit = -1, area = 1e12;
  for (var i = 0; i < Z.length; i++) {
    var z = Z[i];
    if (x >= z[0] && x <= z[1] && y >= z[2] && y <= z[3]) {
      var a = (z[1] - z[0]) * (z[3] - z[2]);
      if (a < area) { area = a; hit = i; }
    }
  }
  return hit;
}
fresh(10);
self.ensureYokai();
var zones = self.elites.map(function (e) { return zi(e.x, e.y); });
out.push(['zone-miss', zones.filter(function (z) { return z === -1; }).length]);
out.push(['zone-first7', zones.slice(0, 7).sort().join(',') === '0,1,2,3,4,5,6']);
out.push(['idx-wrap', self.eliteHomePick(9, []) !== null]);
out.push(['any-home', self.eliteAnyHome([]) !== null]);
JSON.stringify(out);
""")
for name, val in res:
    if name == "zone-miss":
        ok(val == 0, "정예 자리 — 필드 구역 밖 없음", "miss=%d" % val)
    else:
        ok(val, "정예 자리 — " + name)

# ── 6. bonusTick : 10마리 모두 주기마다 1알 ─────────────────────
res, _ = run("""
fresh(10);
self.ensureYokai();
var t = 1000000;
self.bonusTick(t);              /* 첫 tick : bonusAt 예약만 */
var first = BONUS;
self.bonusTick(t + 2000);       /* 1.5초 뒤 : 10마리 모두 한 알씩 */
var after = BONUS;
self.bonusTick(t + 3000);       /* 같은 주기 : 더 안 늘어난다 */
var same = BONUS;
self.bonusTick(t + 25000);      /* 다음 주기 : 다시 10알 */
out.push(['first-none', first === 0]);
out.push(['ten-bonus', after === 10]);
out.push(['no-dup-in-period', same === 10]);
out.push(['next-period', BONUS === 20]);
out.push(['bonus-live', self.bonusStars.length === 10]);   /* 지난 주기 10알은 사라지고 새 10알만 */
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "bonusTick — " + name)

# ── 7. 설정 화면 입력칸 (frBossCount) ───────────────────────────
seg = html[html.index('id="frBossCount"') - 120: html.index('id="frBossCount"') + 160]
ok('id="frBossCount"' in html, "index.html : frBossCount 입력칸 있음")
ok('max="6"' not in seg, "index.html : frBossCount 에 max 상한 없음", seg.strip()[:120])
ok('min="0"' in seg, "index.html : frBossCount min=0 유지")
ok('type="number"' in seg, "index.html : 숫자 입력칸 유지")
ok('max="6"' not in dist, "dist/worker.js : 내장 HTML 에도 max=\"6\" 없음")
ok('bossCount: num(\'frBossCount\', 2)' in open(root + "/src/app.js", encoding="utf-8").read(),
   "src/app.js : collectFieldRules 가 frBossCount 값을 그대로 보낸다(클라 상한 없음)")

print()
if fails:
    print("실패 %d건: %s" % (len(fails), ", ".join(fails)))
    raise SystemExit(1)
print("모든 검증 통과")
