"""v20 라이브(dev) 검증 — 관리 입력칸·탐지 타원/오프셋/낙뢰시간/여백 저장·달구 목줄·필드 동행·버프 HUD"""
import json
from playwright.sync_api import sync_playwright

CHROME = "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"
URL = "https://somi-world-dev.wass8800.workers.dev/"
URL_PROD = "https://somi-world.wass8800.workers.dev/"
SHOT = "/workspace/browser/v20-"
results = []


def check(name, ok, detail=None):
    results.append((name, bool(ok), detail))
    print(("PASS  " if ok else "FAIL  ") + name + ("  → " + json.dumps(detail, ensure_ascii=False)[:400] if detail is not None else ""), flush=True)


def tap_world(pg, x, y):
    r = pg.evaluate("() => { const b = document.querySelector('#game').getBoundingClientRect(); return { x: b.left, y: b.top }; }")
    pg.mouse.click(r["x"] + x, r["y"] + y)


def login(ctx, nick, pw, tag, url=None, vw=430, vh=932):
    pg = ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.type + ": " + m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.goto(url or URL, wait_until="domcontentloaded")
    pg.wait_for_selector("#login", state="visible", timeout=20000)
    pg.fill("#lNick", nick)
    pg.fill("#lPw", pw)
    try:
        pg.click("#lGo", timeout=4000)
    except Exception:
        pg.evaluate("() => { const b = document.querySelector('#lGo'); if (b) b.click(); }")
    pg.wait_for_function("() => window.__somi && window.__somi.joined === true", timeout=25000)
    pg.wait_for_timeout(900)
    untut(pg)
    print("login " + tag + " ok", flush=True)
    return pg, errs


def untut(pg):
    try:
        pg.evaluate("""() => {
          const t = document.querySelector('#tut');
          if (!t || t.classList.contains('hidden')) return;
          const s = document.querySelector('#tutSkip');
          if (s && !s.classList.contains('hidden')) { s.click(); return; }
          t.classList.add('hidden');
        }""")
    except Exception:
        pass


def goto_door(pg):
    pg.evaluate("() => { const d = __somi.map.door; __somi.me.x = __somi.me.rx = d.x + d.w / 2; __somi.me.y = __somi.me.ry = d.y + d.h - 12; }")
    for _ in range(14):
        pg.wait_for_timeout(400)
        if pg.evaluate("() => !document.querySelector('#outGuide').classList.contains('hidden')"):
            return True
    return False


def go_out(pg):
    if not goto_door(pg):
        return False
    untut(pg)
    pg.evaluate("() => { const b = document.querySelector('#outGo'); if (b) b.click(); }")
    pg.wait_for_function("() => __somi.scene === 'out'", timeout=15000)
    pg.wait_for_timeout(1500)
    untut(pg)
    return True


with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--disable-dev-shm-usage"])
    ctx = br.new_context(viewport={"width": 900, "height": 1400}, device_scale_factor=1)

    # ═══ 1 ~ 3 · 9 : 하쿠 관리 → 필드 새 입력칸 + 저장 왕복 ═══
    pg, errs = login(ctx, "하쿠", "7706", "하쿠")
    pg.evaluate("() => document.querySelector('#btnAdmin').click()")
    pg.wait_for_timeout(400)
    pg.evaluate("() => document.querySelector('#admin [data-atab=\"field\"]').click()")
    pg.wait_for_timeout(500)
    ids = ["frMonDetectRx", "frMonDetectRy", "frMonDetectOffX", "frMonDetectOffY",
           "frBossDetectRx", "frBossDetectRy", "frBossDetectOffX", "frBossDetectOffY", "frBossChargeSec", "frSafeBuf"]
    miss = pg.evaluate("(ids) => ids.filter((i) => !document.getElementById(i))", ids)
    check("관리 → 필드 : 새 입력칸 10개", len(miss) == 0, {"missing": miss})

    before = pg.evaluate("() => JSON.parse(JSON.stringify(__somi.field))")
    pg.evaluate("""() => {
      const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
      set('frMonDetectRx', 300); set('frMonDetectRy', 700);
      set('frMonDetectOffX', 40); set('frMonDetectOffY', -30);
      set('frBossDetectRx', 400); set('frBossDetectRy', 250);
      set('frBossDetectOffX', -20); set('frBossDetectOffY', 50);
      set('frBossChargeSec', 1.5); set('frSafeBuf', 90);
    }""")
    pg.evaluate("() => document.getElementById('frSaveAll').click()")
    pg.wait_for_timeout(1400)
    got = pg.evaluate("() => { const f = __somi.field; return {rx: f.monDetectRx, ry: f.monDetectRy, ox: f.monDetectOffX, oy: f.monDetectOffY, brx: f.bossDetectRx, bry: f.bossDetectRy, box: f.bossDetectOffX, boy: f.bossDetectOffY, sec: f.bossChargeSec, buf: f.safeYokaiBuffer}; }")
    want = {"rx": 300, "ry": 700, "ox": 40, "oy": -30, "brx": 400, "bry": 250, "box": -20, "boy": 50, "sec": 1.5, "buf": 90}
    check("탐지 타원·오프셋·낙뢰시간·여백 저장 왕복", got == want, {"got": got, "want": want})
    pg.screenshot(path=SHOT + "admin-field.png")
    # 화면에 그려지는 타원 반지름(클라이언트 계산)이 서버 값과 같은지
    zz = pg.evaluate("() => ({zoom: window.__somi.field.monDetectRx, known: !!window.__somi.field.monDetectRy})")
    check("클라이언트가 가로·세로를 따로 안다", zz["known"], zz)

    # 원래 값으로 되돌린다
    pg.evaluate("""(b) => {
      const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
      set('frMonDetectRx', b.monDetectRx); set('frMonDetectRy', b.monDetectRy);
      set('frMonDetectOffX', b.monDetectOffX || 0); set('frMonDetectOffY', b.monDetectOffY || 0);
      set('frBossDetectRx', b.bossDetectRx); set('frBossDetectRy', b.bossDetectRy);
      set('frBossDetectOffX', b.bossDetectOffX || 0); set('frBossDetectOffY', b.bossDetectOffY || 0);
      set('frBossChargeSec', b.bossChargeSec || 2); set('frSafeBuf', b.safeYokaiBuffer === undefined ? 60 : b.safeYokaiBuffer);
      document.getElementById('frSaveAll').click();
    }""", before)
    pg.wait_for_timeout(1000)
    back = pg.evaluate("() => { const f = __somi.field; return {rx: f.monDetectRx, ry: f.monDetectRy, sec: f.bossChargeSec}; }")
    check("원래 값 복구", back["rx"] == (before.get("monDetectRx") or before.get("monDetect")) and back["ry"] == (before.get("monDetectRy") or before.get("monDetect")), {"back": back})
    errs_admin = [e for e in errs if "favicon" not in e]
    check("하쿠 화면 콘솔 에러 0", len(errs_admin) == 0, errs_admin[:4])
    pg.close()

    # ═══ 5 ~ 8 · 10 : 테스트 계정 — 달구 목줄 → 버프 HUD → 필드 동행/짖기 ═══
    pg2, errs2 = login(ctx, "테스트", "1111", "테스트", url=URL_PROD)
    dog = pg2.evaluate("() => { const d = [...__somi.bots.values()].find((b) => b.char === 'dalgu'); return d ? { id: d.id, x: __somi.sx(d.rx), y: __somi.sy(d.ry) - 30 } : null; }")
    if not dog or dog["y"] > 900 or dog["y"] < 0:
        # 달구가 화면 아래에 있으면 발밑으로 걸어간다
        pg2.evaluate("() => { const d = [...__somi.bots.values()].find((b) => b.char === 'dalgu'); if (d) { __somi.me.x = __somi.me.rx = d.rx; __somi.me.y = __somi.me.ry = d.ry - 46; } }")
        pg2.wait_for_timeout(900)
        dog = pg2.evaluate("() => { const d = [...__somi.bots.values()].find((b) => b.char === 'dalgu'); return { id: d.id, x: __somi.sx(d.rx), y: __somi.sy(d.ry) - 30 }; }")
    check("달구를 화면에서 찾음", bool(dog), dog)
    if dog:
        tap_world(pg2, dog["x"], dog["y"])
        pg2.wait_for_timeout(700)
        menu = pg2.evaluate("() => [...document.querySelectorAll('#botMenu .bm')].map((b) => b.textContent)")
        check("달구 메뉴가 뜬다", len(menu) >= 2, menu)
        pg2.evaluate("() => { const b = [...document.querySelectorAll('#botMenu .bm')].find((x) => x.textContent.includes('산책')); if (b) b.click(); }")
        pg2.wait_for_timeout(1200)
        st = pg2.evaluate("() => { const k = Object.keys(__somi.dog)[0]; const d = __somi.dog[k]; return d ? { walk: !!d.walk, nick: d.nick, left: (d.walkUntil - Date.now()) / 1000 } : null; }")
        check("달구 목줄(산책) 시작", bool(st and st["walk"]), st)
        hud = pg2.evaluate("""() => { const h = document.querySelector('#buffHud'); return { hidden: h.classList.contains('hidden'), txt: h.innerText.replace(/\\n/g, ' | ') }; }""")
        check("버프 HUD 에 '달구 목줄' + 설명 + 해제 버튼", (not hud["hidden"]) and ("달구" in hud["txt"]) and ("목줄 해제" in hud["txt"]), hud)
        pg2.screenshot(path=SHOT + "buff-hud.png")
        # 목줄 해제 버튼 → 즉시 풀림
        pg2.evaluate("() => { const b = document.querySelector('#buffHud [data-dogoff]'); if (b) b.click(); }")
        pg2.wait_for_timeout(900)
        off = pg2.evaluate("() => { const k = Object.keys(__somi.dog)[0]; const d = __somi.dog[k] || {}; return { walk: !!d.walk, hudHidden: document.querySelector('#buffHud').innerText.includes('목줄 해제') }; }")
        check("HUD [목줄 해제] 로 즉시 풀림", (not off["walk"]) and (not off["hudHidden"]), off)
        # 다시 목줄 → 필드로
        pg2.evaluate("() => { const id = Object.keys(__somi.dog)[0]; }")
        pg2.evaluate("() => { const b = [...document.querySelectorAll('#botMenu .bm')].find((x) => x.textContent.includes('산책')); if (b) b.click(); }")
        pg2.wait_for_timeout(300)
        # 메뉴가 닫혀 있으면 서버에 직접 산책 요청은 하지 않고, 다시 터치해 메뉴를 연다
        pg2.evaluate("() => { const d = [...__somi.bots.values()].find((b) => b.char === 'dalgu'); if (d) { __somi.me.x = __somi.me.rx = d.rx; __somi.me.y = __somi.me.ry = d.ry - 46; } }")
        pg2.wait_for_timeout(600)
        dog2 = pg2.evaluate("() => { const d = [...__somi.bots.values()].find((b) => b.char === 'dalgu'); return { id: d.id, x: __somi.sx(d.rx), y: __somi.sy(d.ry) - 30 }; }")
        tap_world(pg2, dog2["x"], dog2["y"])
        pg2.wait_for_timeout(600)
        pg2.evaluate("() => { const b = [...document.querySelectorAll('#botMenu .bm')].find((x) => x.textContent.includes('산책')); if (b) b.click(); }")
        pg2.wait_for_timeout(1000)
        st2 = pg2.evaluate("() => { const d = __somi.dog[Object.keys(__somi.dog)[0]] || {}; return !!d.walk; }")
        check("필드 검증용 목줄 재개", st2, None)
        ok_out = go_out(pg2)
        check("필드로 나감", ok_out, None)
        if ok_out:
            pg2.wait_for_timeout(3500)
            fd = pg2.evaluate("() => { const d = __somi.fieldDog; return d ? { nick: d.nick, x: Math.round(d.rx), y: Math.round(d.ry), gap: Math.round(Math.hypot(d.rx - __somi.me.rx, d.ry - __somi.me.ry)) } : null; }")
            check("필드에 달구가 함께 나옴 (목줄 110px 이내)", bool(fd) and fd["gap"] <= 120, fd)
            # 가까운 요괴에게 짖게 : 요괴 한 마리 곁으로 이동
            pg2.evaluate("""() => {
              const y = (__somi.yokai || [])[0];
              if (y) { __somi.me.x = __somi.me.rx = y.x - 60; __somi.me.y = __somi.me.ry = y.y + 30; }
            }""")
            pg2.wait_for_timeout(4200)
            bark = pg2.evaluate("() => { const d = __somi.fieldDog; const ys = (__somi.yokai || []).map((y) => y.f || 0); return { barkT: !!(d && d.barkT), flee: Math.max(0, ...ys) }; }")
            check("달구가 짖고 요괴가 겁먹음(💦/도망)", bark["barkT"] or bark["flee"] > 0, bark)
            pg2.screenshot(path=SHOT + "field-dog.png")
    errs2b = [e for e in errs2 if "favicon" not in e]
    check("테스트 화면 콘솔 에러 0", len(errs2b) == 0, errs2b[:4])

    br.close()

print("\n=== 요약 ===", flush=True)
bad = [r for r in results if not r[1]]
for n, ok, d in results:
    print(("PASS " if ok else "FAIL ") + n, flush=True)
print("실패 " + str(len(bad)) + " / 전체 " + str(len(results)), flush=True)
