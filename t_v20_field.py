import json
from playwright.sync_api import sync_playwright
CHROME="/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"
DEV="https://somi-world-dev.wass8800.workers.dev/"
PROD="https://somi-world.wass8800.workers.dev/"
res=[]
def chk(n,ok,d=None):
    res.append((n,bool(ok),d)); print(("PASS  " if ok else "FAIL  ")+n+("  → "+json.dumps(d,ensure_ascii=False)[:300] if d is not None else ""),flush=True)
def login(ctx,url,nick,pw,tag):
    pg=ctx.new_page(); errs=[]
    pg.on("pageerror",lambda e: errs.append(str(e)))
    pg.on("console",lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.goto(url,wait_until="domcontentloaded")
    pg.wait_for_selector("#lNick",state="visible",timeout=20000)
    pg.fill("#lNick",nick); pg.fill("#lPw",pw)
    pg.evaluate("()=>document.querySelector('#lGo').click()")
    pg.wait_for_function("()=>window.__somi&&__somi.joined===true",timeout=25000)
    pg.wait_for_timeout(1200)
    pg.evaluate("()=>{const t=document.querySelector('#tut'); if(t) t.classList.add('hidden');}")
    return pg,errs
def tap(pg,x,y):
    r=pg.evaluate("()=>{const b=document.querySelector('#game').getBoundingClientRect();return{x:b.left,y:b.top};}")
    pg.mouse.click(r["x"]+x,r["y"]+y)
def door(pg):
    pg.evaluate("()=>{const d=__somi.map.door; __somi.me.x=__somi.me.rx=d.x+d.w/2; __somi.me.y=__somi.me.ry=d.y+d.h-12;}")
    for _ in range(14):
        pg.wait_for_timeout(400)
        if pg.evaluate("()=>!document.querySelector('#outGuide').classList.contains('hidden')"):
            pg.evaluate("()=>{const b=document.querySelector('#outGo'); if(b) b.click();}")
            pg.wait_for_function("()=>__somi.scene==='out'",timeout=15000)
            pg.wait_for_timeout(1500)
            return True
    return False
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=CHROME,args=["--no-sandbox","--disable-dev-shm-usage"])
    ctx=br.new_context(viewport={"width":900,"height":1400})
    # A) 테스트 · 운영 — 달구 목줄 + 필드 동행 + 짖기 (버프 HUD 함께)
    pg,e=login(ctx,PROD,"테스트","1111","테스트")
    pg.evaluate("()=>{const d=[...__somi.bots.values()].find(b=>b.char==='dalgu'); if(d){__somi.me.x=__somi.me.rx=d.rx; __somi.me.y=__somi.me.ry=d.ry-46;}}")
    pg.wait_for_timeout(900)
    d=pg.evaluate("()=>{const d=[...__somi.bots.values()].find(b=>b.char==='dalgu');return{x:__somi.sx(d.rx),y:__somi.sy(d.ry)-30};}")
    tap(pg,d["x"],d["y"]); pg.wait_for_timeout(800)
    pg.evaluate("()=>{const b=[...document.querySelectorAll('#botMenu .bm')].find(x=>x.textContent.includes('산책')); if(b) b.click();}")
    pg.wait_for_timeout(1000)
    ok=door(pg); chk("운영 · 필드로 나감",ok)
    pg.wait_for_timeout(3500)
    fd=pg.evaluate("()=>{const d=__somi.fieldDog; const h=document.querySelector('#buffHud'); const r=h.getBoundingClientRect(); return d?{gap:Math.round(Math.hypot(d.rx-__somi.me.rx,d.ry-__somi.me.ry)), hud:[Math.round(r.width),Math.round(r.height)], hudTxt:h.innerText.replace(/\\n/g,' | ')}:null;}")
    chk("운영 · 필드 달구 + 목줄 110px + HUD", bool(fd) and fd["gap"]<=120 and fd["hud"][0]>0, fd)
    pg.evaluate("""()=>{const y=(__somi.yokai||[])[0]; if(y){__somi.me.x=__somi.me.rx=y.x-70; __somi.me.y=__somi.me.ry=y.y+40;}}""")
    pg.wait_for_timeout(1200)
    pg.screenshot(path="/workspace/browser/v20-field-dog.png")
    pg.wait_for_timeout(3200)
    st=pg.evaluate("()=>{const d=__somi.fieldDog; const ys=(__somi.yokai||[]).map(y=>y.f||0); return {bark:!!(d&&d.barkT), flee:Math.max(0,...ys)};}")
    chk("운영 · 짖음 + 요괴 겁먹음", st["bark"] and st["flee"]>0, st)
    pg.evaluate("()=>{const b=document.querySelector('#buffHud [data-dogoff]'); if(b) b.click();}")
    pg.wait_for_timeout(800)
    off=pg.evaluate("()=>({fd:!!__somi.fieldDog, walk:!!(__somi.dog[Object.keys(__somi.dog)[0]]||{}).walk})")
    chk("목줄 해제 시 필드 달구도 사라짐", (not off["fd"]) and (not off["walk"]), off)
    chk("운영 콘솔 에러 0", len([x for x in e if 'favicon' not in x])==0, e[:3])
    pg.close()
    # B) 하쿠 · 개발 — 타원(rx≠ry)+오프셋 화면 확인 후 원복
    pg2,e2=login(ctx,DEV,"하쿠","7706","하쿠")
    before=pg2.evaluate("()=>JSON.parse(JSON.stringify(__somi.field))")
    pg2.evaluate("()=>{document.querySelector('#btnAdmin').click();}")
    pg2.wait_for_timeout(400)
    pg2.evaluate("()=>document.querySelector('#admin [data-atab=\"field\"]').click()")
    pg2.wait_for_timeout(400)
    pg2.evaluate("""()=>{const set=(i,v)=>{const e=document.getElementById(i); if(e) e.value=v;};
      set('frMonDetectRx',520); set('frMonDetectRy',240); set('frMonDetectOffX',0); set('frMonDetectOffY',-40);
      set('frBossDetectRx',300); set('frBossDetectRy',300); set('frBossChargeSec',1.0); set('frSafeBuf',120);
      document.getElementById('frSaveAll').click();}""")
    pg2.wait_for_timeout(1200)
    okb=door(pg2); chk("개발 · 필드로 나감",okb)
    if okb:
        pg2.evaluate("""()=>{const y=(__somi.yokai||[])[0]; if(y){__somi.me.x=__somi.me.rx=y.x+230; __somi.me.y=__somi.me.ry=y.y+60;}}""")
        pg2.wait_for_timeout(1600)
        pg2.screenshot(path="/workspace/browser/v20-ellipse.png")
        chk("개발 · 필드 화면 캡처", True)
        pg2.evaluate("""(b)=>{document.querySelector('#btnAdmin').click();}""", None)
        pg2.wait_for_timeout(300)
        pg2.evaluate("()=>document.querySelector('#admin [data-atab=\"field\"]').click()")
        pg2.wait_for_timeout(300)
        pg2.evaluate("""(b)=>{const set=(i,v)=>{const e=document.getElementById(i); if(e) e.value=v;};
          set('frMonDetectRx',b.monDetectRx); set('frMonDetectRy',b.monDetectRy);
          set('frMonDetectOffX',b.monDetectOffX||0); set('frMonDetectOffY',b.monDetectOffY||0);
          set('frBossDetectRx',b.bossDetectRx); set('frBossDetectRy',b.bossDetectRy);
          set('frBossChargeSec',b.bossChargeSec||2); set('frSafeBuf',b.safeYokaiBuffer===undefined?60:b.safeYokaiBuffer);
          document.getElementById('frSaveAll').click();}""", before)
        pg2.wait_for_timeout(1200)
        back=pg2.evaluate("()=>({rx:__somi.field.monDetectRx, ry:__somi.field.monDetectRy, sec:__somi.field.bossChargeSec, buf:__somi.field.safeYokaiBuffer})")
        chk("개발 · 설정 원복", back["rx"]==(before.get("monDetectRx") or before.get("monDetect")) and back["sec"]==2, {"back":back,"before":{k:before.get(k) for k in ("monDetectRx","monDetectRy","bossChargeSec","safeYokaiBuffer")}})
    chk("개발 콘솔 에러 0", len([x for x in e2 if 'favicon' not in x])==0, e2[:3])
    br.close()
print("실패",len([r for r in res if not r[1]]),"／",len(res),flush=True)
