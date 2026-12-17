#!/usr/bin/env python3
"""v35 단위 검증 — 필드 몬스터(요괴·정예) 배치 '진짜 랜덤화' (구석 쏠림 해제).

브라우저 없이 dist/worker.js(빌드본)에서 상수·메서드를 떼어 quickjs 로 돌린다. (배포본과 같은 코드)

- 일반 요괴 : '기존 요괴와 가장 먼 자리'를 고르던 방식을 '최소 거리(200px)만 지킨 첫 랜덤 자리'로 바꿔
  10회 배치가 모두 다르고, 구역 안쪽·가운데·길가·외곽 어디에나 고르게 놓이는지 (옛 방식과 분포 비교)
- 구역 배정 : 0,1,2,3 순환 대신 배치판마다 섞은 FIELD_ZONES 순서를 쓰는지
- 정예 : 240px(안 되면 140px)만 지키면 바로 채택 — 재입장마다 다른 자리, 서로 떨어져 섬
- 마지막 폴백도 안전지대 밖 (결계 안에 요괴가 서지 않는다)
"""
import json
import quickjs

root = "/workspace/.work/somi-world-repo"
src = open(root + "/src/worker.js", encoding="utf-8").read()
dist = open(root + "/dist/worker.js", encoding="utf-8").read()
fails = []


def ok(cond, label, detail=""):
    print(("[OK]   " if cond else "[FAIL] ") + label + ((" — " + str(detail)) if detail != "" and detail is not None else ""))
    if not cond:
        fails.append(label)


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

names = ["fieldFree(x, y, r)", "inFieldSafe(x, y, pad)", "yokaiPad(extra)",
         "fieldZoneSpots(zi)", "fieldZoneOrder()", "zoneRandSpot(zi, pad, rad)",
         "fieldRandSpot(pad, rad)", "spotGap(p, taken)", "spreadPick(pick, taken, gaps, tries)",
         "ensureYokai()", "eliteHomePick(idx, taken)", "eliteAnyHome(taken)"]
body = "\n".join(method(dist, "  " + s) for s in names).replace("this.", "self.")

harness = """
%s
var RULES = { monCount: 18, bossCount: 2, safeYokaiBuffer: 60 };
var self = {
  yokai: null, elites: null, _fzSpots: null, _zoneOrder: null, _eliteZoneOrder: null,
  fieldRules: function () { return RULES; }
};
%s
var out = [];
""" % (consts, body)


def run(js):
    ctx = quickjs.Context()
    return json.loads(ctx.eval(harness + js))


# ── 공통 도우미 (테스트 JS 안에 넣는다) ─────────────────────────
HELPERS = r"""
function band(p, lo, hi) {
  var z = FIELD_ZONES[p[2]];
  var fx = (p[0] - z.x0) / (z.x1 - z.x0), fy = (p[1] - z.y0) / (z.y1 - z.y0);
  return (fx >= lo && fx <= hi && fy >= lo && fy <= hi) ? 1 : 0;
}
function outer(p, m) {
  var z = FIELD_ZONES[p[2]];
  var fx = (p[0] - z.x0) / (z.x1 - z.x0), fy = (p[1] - z.y0) / (z.y1 - z.y0);
  return (fx < m || fx > 1 - m || fy < m || fy > 1 - m) ? 1 : 0;
}
function batchOf() { return self.yokai.map(function (m) { return [m.x, m.y, m.zone]; }); }
function freshField(mon, boss) {
  RULES.monCount = (mon === undefined ? 18 : mon);
  RULES.bossCount = (boss === undefined ? 2 : boss);
  self.yokai = null; self.elites = null; self._fzSpots = null;
  self._zoneOrder = null; self._eliteZoneOrder = null;
}
function pairMin(pts) {
  var m = 1e9;
  for (var i = 0; i < pts.length; i++) for (var j = i + 1; j < pts.length; j++) {
    var d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    if (d < m) m = d;
  }
  return m;
}
/* 옛 방식 재현 — 구역 i%5 순환 + 후보 24개 중 '가장 먼 자리' */
function oldMonsters(n) {
  var res = [];
  for (var i = 0; i < n; i++) {
    var zi = i % 5, spots = self.fieldZoneSpots(zi), best = null, bestD = -1;
    for (var k = 0; k < 24; k++) {
      var c = spots[Math.floor(Math.random() * spots.length)];
      var md = 1e9;
      for (var j = 0; j < res.length; j++) md = Math.min(md, Math.hypot(res[j][0] - c[0], res[j][1] - c[1]));
      if (md > bestD) { bestD = md; best = c; }
    }
    res.push([best[0], best[1], zi]);
  }
  return res;
}
"""

# ── 1. 일반 요괴 10회 배치 : 모두 다르고, 구역 배정도 매번 다르다 ──
res = run(HELPERS + r"""
var uniq = {}, z0 = {}, zonesUsed = {}, minGapAll = 1e9, bad = 0;
for (var b = 0; b < 10; b++) {
  freshField(18, 2);
  self.ensureYokai();
  var bt = batchOf();
  if (bt.length !== 18) out.push(['mon-count-' + b, bt.length]);
  uniq[bt.map(function (p) { return p[0] + ':' + p[1]; }).join('|')] = 1;
  z0[bt[0][2]] = 1;
  var zu = {};
  bt.forEach(function (p) {
    zu[p[2]] = 1;
    if (!self.fieldFree(p[0], p[1], 15) || self.inFieldSafe(p[0], p[1], 60)) bad++;
  });
  zonesUsed[Object.keys(zu).length] = 1;
  var g = pairMin(bt);
  if (g < minGapAll) minGapAll = g;
}
out.push(['mon-10-distinct', Object.keys(uniq).length === 10]);
out.push(['zone-order-variety', Object.keys(z0).length >= 3]);
out.push(['zones-used', Object.keys(zonesUsed).length === 1 && zonesUsed['5'] === 1]);
out.push(['mon-gap-200', minGapAll >= 190]);
out.push(['mon-valid-spot', bad === 0]);
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "일반 요괴 10회 배치 — " + name)

# ── 2. 분포 : 구석 몰림 해제 (30회 배치, 새 방식 vs 옛 방식) ─────
res = run(HELPERS + r"""
var N = 30, newC = 0, newO = 0, oldC = 0, oldO = 0, n = 0;
var newUniq = {}, oldUniq = {}, batchUniq = {};
for (var b = 0; b < N; b++) {
  freshField(18, 2);
  self.ensureYokai();
  var bt = batchOf();
  batchUniq[bt.map(function (p) { return p.join(':'); }).join('|')] = 1;
  bt.forEach(function (p) {
    newC += band(p, 0.25, 0.75); newO += outer(p, 0.1); newUniq[p[0] + ',' + p[1]] = 1; n++;
  });
  oldMonsters(18).forEach(function (p) {
    oldC += band(p, 0.25, 0.75); oldO += outer(p, 0.1); oldUniq[p[0] + ',' + p[1]] = 1;
  });
}
out.push(['new-center', newC / n >= 0.15, (newC / n).toFixed(3)]);
out.push(['new-outer', newO / n <= 0.45, (newO / n).toFixed(3)]);
out.push(['old-center', oldC / n <= 0.15, (oldC / n).toFixed(3)]);
out.push(['old-outer', oldO / n >= 0.45, (oldO / n).toFixed(3)]);
out.push(['new-pos-distinct', Object.keys(newUniq).length >= n * 0.98, Object.keys(newUniq).length + '/' + n]);
out.push(['old-pos-repeat', Object.keys(oldUniq).length <= n * 0.85, Object.keys(oldUniq).length + '/' + n]);
out.push(['30-batch-distinct', Object.keys(batchUniq).length === N]);
JSON.stringify(out);
""")
for name, val, *detail in res:
    ok(val, "분포(30회) — " + name, detail[0] if detail else "")

# ── 3. 정예 : 재입장마다 다른 자리 · 서로 떨어져 섬 ─────────────
res = run(HELPERS + r"""
var Z = [[260,1400,1580,2180],[3000,4380,1600,2180],[2000,2880,1556,1690],[620,1900,2262,2352],
         [300,2100,1000,1460],[2200,4380,1000,1460],[3000,4300,2100,2360]];
function ziOf(x, y) {
  for (var i = 0; i < Z.length; i++) {
    var z = Z[i];
    if (x >= z[0] && x <= z[1] && y >= z[2] && y <= z[3]) return i;
  }
  return -1;
}
var uniq = {}, zones = {}, bad = 0, minGap = 1e9, coords = {};
for (var b = 0; b < 10; b++) {
  freshField(18, 2);
  self.ensureYokai();
  var eb = self.elites.map(function (e) { return [e.x, e.y]; });
  uniq[JSON.stringify(eb)] = 1;
  eb.forEach(function (p) {
    coords[p[0] + ',' + p[1]] = 1;
    if (!self.fieldFree(p[0], p[1], 26) || self.inFieldSafe(p[0], p[1], 60)) bad++;
    var zi = ziOf(p[0], p[1]);
    if (zi >= 0) zones[zi] = 1;
  });
  var g = Math.hypot(eb[0][0] - eb[1][0], eb[0][1] - eb[1][1]);
  if (g < minGap) minGap = g;
}
out.push(['elite-10-distinct', Object.keys(uniq).length === 10]);
out.push(['elite-coords-distinct', Object.keys(coords).length === 20]);
out.push(['elite-zone-variety', Object.keys(zones).length >= 4]);
out.push(['elite-240gap', minGap >= 235, Math.round(minGap)]);
out.push(['elite-valid-spot', bad === 0]);
/* 마릿수가 많아 240px 가 안 될 때 140px 완화 */
freshField(18, 8);
self.ensureYokai();
var e8 = self.elites.map(function (e) { return [e.x, e.y]; });
out.push(['elite8-count', e8.length === 8]);
out.push(['elite8-gap-relaxed', pairMin(e8) >= 130, Math.round(pairMin(e8))]);
out.push(['elite8-valid', e8.every(function (p) {
  return self.fieldFree(p[0], p[1], 26) && !self.inFieldSafe(p[0], p[1], 60);
})]);
JSON.stringify(out);
""")
for name, val, *detail in res:
    ok(val, "정예 배치 — " + name, detail[0] if detail else "")

# ── 4. 스트레스 : 최대 마릿수(24) + 정예 20마리도 안전지대 밖 ────
res = run(HELPERS + r"""
var bad = 0, eb = 0, nulls = 0;
for (var b = 0; b < 10; b++) {
  freshField(24, 20);
  self.ensureYokai();
  if (self.yokai.length !== 24 || self.elites.length !== 20) nulls++;
  self.yokai.forEach(function (m) {
    if (!self.fieldFree(m.x, m.y, 15) || self.inFieldSafe(m.x, m.y, 60)) bad++;
  });
  self.elites.forEach(function (m) {
    if (!self.fieldFree(m.x, m.y, 26) || self.inFieldSafe(m.x, m.y, 60)) eb++;
  });
}
out.push(['stress-count', nulls === 0]);
out.push(['stress-mon-valid', bad === 0]);
out.push(['stress-elite-valid', eb === 0]);
JSON.stringify(out);
""")
for name, val in res:
    ok(val, "스트레스(24·20) — " + name)

# ── 5. 소스 배선 ────────────────────────────────────────────────
ensure = method(src, "  ensureYokai()")
e_home = method(src, "  eliteHomePick(idx, taken)")
e_any = method(src, "  eliteAnyHome(taken)")
ok("bestD" not in ensure, "ensureYokai : '가장 먼 자리(bestD)' 최대화 제거")
ok("if (md > bestD) { bestD = md; best = c; }" not in ensure, "ensureYokai : 후보 24개 훑기 제거")
ok("this.spreadPick(() => this.zoneRandSpot(zi, 30, 15), this.yokai, [200, 140, 90], 32)" in ensure,
   "ensureYokai : 첫 유효 후보 채택 (200 → 140 → 90px 완화)")
ok("const zord = this.fieldZoneOrder();" in ensure and "const zi = zord[i % FIELD_ZONES.length];" in ensure,
   "ensureYokai : 구역 배정을 섞은 순서로")
ok("if (this.yokai.length === 0) this._zoneOrder = null;" in ensure, "새 배치판이면 구역 순서 다시 섞기")
ok("if (md > bestD) { bestD = md; best = { x: Math.round(x), y: Math.round(y) }; }" not in e_home,
   "eliteHomePick : 48개 중 '가장 먼 자리' 제거")
ok("this.spreadPick(pick, taken, [240, 140], 48)" in e_home, "eliteHomePick : 240 → 140px 완화 후 첫 유효 후보")
ok("this.spreadPick(() => this.zoneRandSpot(zi, 80, 26), taken, [240, 140], 20)" in e_any,
   "eliteAnyHome : 구역을 섞어 돌며 첫 유효 후보")
ok("this.spreadPick(() => this.fieldRandSpot(30, 15), this.yokai, [140, 90], 40)" in ensure,
   "ensureYokai : 마지막 폴백도 안전지대 밖 랜덤 자리")
for f, label in ((src, "src/worker.js"), (dist, "dist/worker.js")):
    have = all(k in f for k in ("fieldZoneOrder()", "zoneRandSpot(zi, pad, rad)", "fieldRandSpot(pad, rad)",
                                "spotGap(p, taken)", "spreadPick(pick, taken, gaps, tries)"))
    ok(have, label + " : v35 도우미 5종 포함")

print()
if fails:
    print("실패 %d건: %s" % (len(fails), ", ".join(fails)))
    raise SystemExit(1)
print("모든 검증 통과")
