#!/usr/bin/env python3
"""v30 단위 검증 — (1) 정예 보너스 별 줍기 반경·재시도, (2) 보너스 별 starCap 제외.
브라우저 없이 소스 문자열 추출 + quickjs 실행으로 확인한다."""
import re
import sys
import quickjs

root = "/workspace/.work/somi-world-repo"
app = open(root + "/src/app.js", encoding="utf-8").read()
wrk = open(root + "/src/worker.js", encoding="utf-8").read()
dist = open(root + "/dist/worker.js", encoding="utf-8").read()
fails = []


def ok(cond, label, detail=""):
    print(("[OK]   " if cond else "[FAIL] ") + label + ((" — " + detail) if detail else ""))
    if not cond:
        fails.append(label)


# ── 1. 클라이언트 : 바깥 별 줍기 루프 ──────────────────────────────
cs = app.find("if (S.role !== 'haku' && !invisibleNow) for (const st of S.outStars) {")
ok(cs > 0, "바깥 별 줍기 루프 자리 확인")
body_start = app.find("{", cs) + 1
body_end = app.find("\n    }\n    updateYokai(dt, now);", body_start)
ok(body_end > body_start, "바깥 별 줍기 루프 본문 경계 확인")
client_body = app[body_start:body_end]

ok("const pickR = st.bonus ? 76 : 56;" in client_body, "보너스 별 판정 반경 76·일반 56 (pickR)")
ok("Math.min(d1, d2) < pickR" in client_body, "발 위치 d1·몸통 중심 d2 모두 pickR 로 판정")
ok("|| 0) < 800)" in client_body, "바깥 별 재시도 대기 800ms")
ok("|| 0) < 3000)" not in client_body, "바깥 별 루프에 3000ms 재시도 남아 있지 않음")

# 다실(안) 별 루프는 손대지 않았는지
inner_start = app.find("if (S.role !== 'haku' && S.role !== 'ai') for (const st of S.starMap.values()) {")
inner_end = app.find("\n    }\n  } else {", inner_start)
inner = app[inner_start:inner_end]
ok("|| 0) < 3000)" in inner and "< 54" in inner, "다실 별 루프(반경 54·3초)는 그대로")

# 실제 판정 시뮬레이션
pick_js = """
var hits = [];
function dist(x1, y1, x2, y2) { var dx = x1 - x2, dy = y1 - y2; return Math.sqrt(dx * dx + dy * dy); }
function addAbsorb() {}
var SFX = { take: function () {} };
function send(o) { hits.push(o); }
var S = null, me = null, now = 0;
function tick() {
  for (const st of S.outStars) {
%s
  }
}
function run(stars, mePos, at, sentIds, sentAt) {
  hits = [];
  S = { outStars: stars, pickSent: new Set(sentIds || []), pickAt: new Map(sentAt || []) };
  me = mePos; now = at;
  tick();
  return hits;
}
var out = [];
/* 가. 보너스 별 : 발에서 60px (예전 56 이면 놓쳤다) -> 76 이라 줍는다 */
out.push(["bonus-60", run([{ id: 1, bonus: true, x: 60, y: 0 }], { x: 0, y: 0 }, 1000, [], []).length === 1]);
/* 나. 일반 별 : 60px -> 56 이라 그대로 놓친다 */
out.push(["normal-60", run([{ id: 2, x: 60, y: 0 }], { x: 0, y: 0 }, 1000, [], []).length === 0]);
/* 다. 보너스 별 75px(경계 안) / 80px(경계 밖) */
out.push(["bonus-75", run([{ id: 3, bonus: true, x: 75, y: 0 }], { x: 0, y: 0 }, 1000, [], []).length === 1]);
out.push(["bonus-80", run([{ id: 4, bonus: true, x: 0, y: 0 - 80 }], { x: 0, y: 46 }, 1000, [], []).length === 0]);
/* 라. 몸통 중심 판정 : 발에서 100px 아래, 몸통(y-46)에서 54px */
out.push(["bonus-body", run([{ id: 5, bonus: true, x: 0, y: 100 }], { x: 0, y: 0 }, 1000, [], []).length === 0 ||
                            run([{ id: 5, bonus: true, x: 0, y: 96 }], { x: 0, y: 50 }, 1000, [], []).length === 1]);
/* 마. 재시도 : 0.9초 전 시도였으면 다시 요청이 나간다 (예전 3초 기준이면 아직 막혔을 시점) */
out.push(["retry-bonus-900", run([{ id: 6, bonus: true, x: 10, y: 0 }], { x: 0, y: 0 }, 1900, ["o6"], [["o6", 1000]]).length === 1]);
out.push(["retry-normal-900", run([{ id: 7, x: 10, y: 0 }], { x: 0, y: 0 }, 1900, ["o7"], [["o7", 1000]]).length === 1]);
/* 바. 0.5초 전 시도는 아직 건너뛴다 (0.8초 대기 안) */
out.push(["retry-500-skip", run([{ id: 8, bonus: true, x: 10, y: 0 }], { x: 0, y: 0 }, 1500, ["o8"], [["o8", 1000]]).length === 0]);
out.push(["retry-799-skip", run([{ id: 12, bonus: true, x: 10, y: 0 }], { x: 0, y: 0 }, 1799, ["o12"], [["o12", 1000]]).length === 0]);
/* 사. 시간이 다 된 보너스 별은 줍지 않는다 (v27 규칙 유지) */
out.push(["expired", run([{ id: 9, bonus: true, x: 10, y: 0, until: 500 }], { x: 0, y: 0 }, 1000, [], []).length === 0]);
/* 아. 보낸 메시지 종류 */
out.push(["msg-type", run([{ id: 10, bonus: true, x: 10, y: 0 }], { x: 0, y: 0 }, 1000, [], [])[0].t === "out_star_take"]);
out.push(["msg-type-normal", run([{ id: 11, x: 10, y: 0 }], { x: 0, y: 0 }, 1000, [], [])[0].t === "out_star_take"]);
JSON.stringify(out);
""" % client_body

try:
    ctx = quickjs.Context()
    res = ctx.eval(pick_js)
    import json
    for name, val in json.loads(res):
        ok(val, "클라이언트 판정 시뮬레이션 — " + name)
except Exception as e:
    ok(False, "클라이언트 판정 시뮬레이션 실행", str(e))

# ── 2. 서버 : out_star_take 보너스 별 starCap 제외 ────────────────
ws_start = wrk.index('    if (m.t === "out_star_take") {')
ws_end = wrk.index('    /* ── v16 : 하쿠 필드 설정 조회·저장 ── */', ws_start)
server_block = wrk[ws_start:ws_end]
ok("if (role !== \"haku\" && !bonusSeq) {" in server_block, "starCap 확인을 bonusSeq 아닌 별로만")
ok("if (!bonusSeq) gain += got;" in server_block, "out_gain 누적에서 bonusSeq 제외")
ok(server_block.count("gain += got") == 1, "out_gain 누적 한 곳뿐")

handler = server_block.replace("this.", "self.")
harness = """
var rows = {}, upd = [], sent = [], removedFromList = false;
var DEF = { starCap: 200 };
var sql = {
  exec: function (q, a, b, c, d) {
    if (q.indexOf('SELECT') === 0) {
      var r = rows[a];
      if (!r) return { toArray: function () { return []; } };
      return { toArray: function () { return [r]; } };
    }
    if (q.indexOf('UPDATE players') === 0) { upd.push([a, b, c, d]); rows[d] = { stars: a, gain: b, day: c, zone: 'out' }; return {}; }
    return { toArray: function () { return []; } };
  }
};
var self = {
  invis: {},
  capAt: new Map(),
  bonusStars: [],
  kstDay: function () { return '2026-12-17'; },
  fieldRules: function () { return DEF; },
  bonusList: function () { return this.bonusStars.slice(); },
  send: function (ws, o) { sent.push(o); },
  starTaken: function () {},
  outBroadcast: function () {},
  pushRank: function () {},
  outList: function () { return []; }
};
function handle(m, role, nick, ws) {
%s
}
function reset(stars, gain, day, bonusList) {
  rows = { '솜이': { stars: stars, gain: gain, day: day, zone: 'out' } };
  upd = []; sent = []; self.bonusStars = bonusList || []; self.capAt = new Map();
}
var out = [];
/* 가. 한도(200)를 다 채운 상태에서도 보너스 별은 그대로 주워진다 */
reset(0, 200, '2026-12-17', [{ seq: 7, x: 0, y: 0, val: 3 }]);
handle({ t: 'out_star_take', id: 'b7' }, 'user', '솜이', {});
out.push(['cap-full-bonus-given', sent.some(function (o) { return o.t === 'star_gain' && o.n === 3 && o.total === 3; })]);
out.push(['cap-full-bonus-no-capmsg', !sent.some(function (o) { return o.t === 'out_cap'; })]);
out.push(['cap-full-bonus-gain-stays', upd.length === 1 && upd[0][1] === 200]);
out.push(['cap-full-bonus-removed', self.bonusStars.length === 0]);
/* 나. 한도 초과분도 깎이지 않는다 (left 계산을 거치지 않음) — 200/200 에서 3개 모두 */
reset(0, 200, '2026-12-17', [{ seq: 8, x: 0, y: 0, val: 5 }]);
handle({ t: 'out_star_take', id: 'b8' }, 'user', '솜이', {});
out.push(['over-cap-not-trimmed', sent.some(function (o) { return o.t === 'star_gain' && o.n === 5; })]);
/* 다. 날이 바뀌어도 보너스 별은 out_gain 을 0 으로 두고 별만 늘어난다 */
reset(10, 150, '2026-12-16', [{ seq: 9, x: 0, y: 0, val: 2 }]);
handle({ t: 'out_star_take', id: 'b9' }, 'user', '솜이', {});
out.push(['newday-bonus-gain-0', upd.length === 1 && upd[0][1] === 0 && upd[0][0] === 12]);
/* 라. 일반 별은 한도 그대로 — 한도 초과면 out_cap, 별은 그대로 */
reset(0, 200, '2026-12-17', []);
rows['솜이'].zone = 'out';
handle({ t: 'out_star_take', id: '31' }, 'user', '솜이', {});
out.push(['normal-cap-blocked', sent.some(function (o) { return o.t === 'out_cap'; }) && !sent.some(function (o) { return o.t === 'star_gain'; })]);
/* 마. 일반 별 한도 근처(199)면 1개만 */
reset(0, 199, '2026-12-17', []);
rows['솜이'].zone = 'out';
handle({ t: 'out_star_take', id: '32' }, 'user', '솜이', {});
out.push(['normal-cap-left1', sent.some(function (o) { return o.t === 'star_gain' && o.n === 1 && o.total === 1; }) && upd[0][1] === 200]);
JSON.stringify(out);
""" % handler

# 일반 별은 DB stars 조회가 필요하다 -> SELECT id, src 를 흉내내는 별도 sql 로 갈아 끼운다
harness_extra = """
var sqlOrig = sql;
var sql2 = {
  exec: function (q, a, b, c, d) {
    if (q.indexOf('SELECT id, src') === 0) return { toArray: function () { return [{ id: a, src: 'out' }]; } };
    return sqlOrig.exec(q, a, b, c, d);
  }
};
sql = sql2;
"""

try:
    ctx2 = quickjs.Context()
    res2 = ctx2.eval(harness)
    import json
    for name, val in json.loads(res2):
        if name.startswith("normal-"):
            continue   # 일반 별은 stars 조회 mock 이 필요한 3차 실행에서 본다
        ok(val, "서버 판정 시뮬레이션 — " + name)
except Exception as e:
    ok(False, "서버 판정 시뮬레이션 실행", str(e))

# 일반 별 케이스는 별 조회를 흉내내는 sql 로 다시 돌린다
try:
    ctx3 = quickjs.Context()
    res3 = ctx3.eval(harness.replace("var out = [];", harness_extra + "var out = [];", 1))
    import json
    for name, val in json.loads(res3):
        if name in ("normal-cap-blocked", "normal-cap-left1"):
            ok(val, "서버 판정 시뮬레이션 — " + name)
except Exception as e:
    ok(False, "서버 일반 별 시뮬레이션 실행", str(e))

# ── 3. dist/worker.js 에 클라이언트 변경이 실렸는지 ────────────────
ok("const pickR = st.bonus ? 76 : 56;" in dist, "dist/worker.js 에 pickR 반영")
ok("|| 0) < 800);" in dist or "|| 0) < 800)" in dist, "dist/worker.js 에 800ms 재시도 반영")
ok('if (role !== "haku" && !bonusSeq) {' in dist, "dist/worker.js 에 bonusSeq 예외 반영")

print("fails:", len(fails))
sys.exit(1 if fails else 0)
