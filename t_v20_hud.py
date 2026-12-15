import json
from playwright.sync_api import sync_playwright
CHROME="/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell"
URL="https://somi-world.wass8800.workers.dev/"
def tap(pg,x,y):
    r=pg.evaluate("()=>{const b=document.querySelector('#game').getBoundingClientRect();return{x:b.left,y:b.top};}")
    pg.mouse.click(r["x"]+x, r["y"]+y)
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=CHROME,args=["--no-sandbox","--disable-dev-shm-usage"])
    ctx=br.new_context(viewport={"width":900,"height":1400})
    pg=ctx.new_page()
    pg.goto(URL,wait_until="domcontentloaded")
    pg.wait_for_selector("#lNick",state="visible",timeout=20000)
    pg.fill("#lNick","테스트"); pg.fill("#lPw","1111")
    pg.evaluate("()=>document.querySelector('#lGo').click()")
    pg.wait_for_function("()=>window.__somi&&__somi.joined===true",timeout=25000)
    pg.wait_for_timeout(1200)
    pg.evaluate("()=>{const t=document.querySelector('#tut'); if(t) t.classList.add('hidden');}")
    pg.evaluate("()=>{const d=[...__somi.bots.values()].find(b=>b.char==='dalgu'); if(d){__somi.me.x=__somi.me.rx=d.rx; __somi.me.y=__somi.me.ry=d.ry-46;}}")
    pg.wait_for_timeout(900)
    d=pg.evaluate("()=>{const d=[...__somi.bots.values()].find(b=>b.char==='dalgu');return d?{x:__somi.sx(d.rx),y:__somi.sy(d.ry)-30}:null;}")
    tap(pg,d["x"],d["y"]); pg.wait_for_timeout(800)
    pg.evaluate("()=>{const b=[...document.querySelectorAll('#botMenu .bm')].find(x=>x.textContent.includes('산책')); if(b) b.click();}")
    pg.wait_for_timeout(1400)
    info=pg.evaluate("""()=>{
      const h=document.querySelector('#buffHud'); const r=h.getBoundingClientRect();
      const b=h.querySelector('.buff'); const cs=b?getComputedStyle(b):null;
      return {rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
        op: cs?cs.opacity:null, bgimg: cs?cs.backgroundImage.slice(0,30):null, txt:h.innerText.replace(/\\n/g,' | ')};}""")
    print(json.dumps(info,ensure_ascii=False),flush=True)
    r=info['rect']
    pg.screenshot(path="/workspace/browser/v20-hud-clip.png", clip={"x":max(0,r[0]-8),"y":max(0,r[1]-8),"width":r[2]+16,"height":r[3]+16})
    pg.screenshot(path="/workspace/browser/v20-buff-hud.png")
    pg.evaluate("()=>{const b=document.querySelector('#buffHud [data-dogoff]'); if(b) b.click();}")
    pg.wait_for_timeout(600)
    print('after off', pg.evaluate("()=>{const h=document.querySelector('#buffHud');return {hidden:h.classList.contains('hidden'), txt:h.innerText.slice(0,40)};}"),flush=True)
    br.close()
