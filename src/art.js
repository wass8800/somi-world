/* 솜이 아지트 · 그림 도구
   - 스프라이트 불러오기 / 색조 변형 / 눈 감은 잠자리 / 얼굴 합성 / 누끼
   - 창밖 하늘 (낮·노을·밤 + 비·눈) 과 창틀
   - 가구 그림 */

const SPR = Object.create(null);      // id -> {img, cv, w, h, face}
const SPCACHE = new Map();

function initSprites() {
  const jobs = [];
  Object.keys(SPRITE_DATA).forEach((id) => {
    const d = SPRITE_DATA[id];
    const img = new Image();
    const job = new Promise((res) => {
      img.onload = () => res();
      img.onerror = () => res();
    });
    img.src = d.src;
    SPR[id] = { img, w: d.w, h: d.h, face: d.face, cv: null };
    jobs.push(job);
  });
  return Promise.all(jobs).then(() => {
    Object.keys(SPR).forEach((id) => {
      const s = SPR[id];
      const cv = mk(s.w, s.h);
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(s.img, 0, 0, s.w, s.h);
      s.cv = cv;
    });
  });
}

/* ── 색 계산 ── */
function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0));
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
function hsl2css(h, s, l) {
  return 'hsl(' + Math.round((h + 360) % 360) + ',' + Math.round(s * 100) + '%,' + Math.round(l * 100) + '%)';
}
function isSkin(r, g, b) {
  return r > 185 && r > g + 10 && g > b - 8 && g - b < 62 && b > 80;
}

/* ── 머리/옷 색조 변형 ── */
function hairMaskOf(id) {
  const s = SPR[id];
  if (s.mask !== undefined) return s.mask;
  if (!s.hair) { s.mask = null; return null; }
  const bin = atob(s.hair);
  const m = new Uint8Array(s.w * s.h);
  for (let i = 0; i < s.w * s.h; i++) {
    const byte = bin.charCodeAt(i >> 3) || 0;
    m[i] = (byte >> (7 - (i & 7))) & 1;
  }
  s.mask = m;
  return m;
}
function tint(r, g, b, hue) {
  const hsl = rgb2hsl(r, g, b);
  const sat = Math.max(0.3, Math.min(0.72, hsl[1] * 1.05 + 0.16));
  const rgb = hslToRgb(((hue % 360) + 360) % 360, sat, hsl[2]);
  return rgb;
}
function variant(id, hairHue, outfitHue) {
  const key = id + '|' + hairHue + '|' + outfitHue;
  if (SPCACHE.has(key)) return SPCACHE.get(key);
  const s = SPR[id];
  const cv = mk(s.w, s.h);
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(s.cv, 0, 0);
  const mask = hairMaskOf(id);
  const chin = s.face ? s.face[3] : s.h * 0.55;
  const img = c.getImageData(0, 0, s.w, s.h);
  const d = img.data;
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const idx = y * s.w + x;
      const i = idx * 4;
      if (d[i + 3] < 40) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const isHair = mask && mask[idx];
      if (isHair) {
        if (hairHue === null) continue;
        if (r > 235 && g > 235 && b > 225) continue;
        const rgb = tint(r, g, b, hairHue);
        d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
        continue;
      }
      if (y < chin * 0.96) continue;
      if (isSkin(r, g, b)) continue;
      const hsl = rgb2hsl(r, g, b);
      if (hsl[1] < 0.16 || hsl[2] < 0.14 || hsl[2] > 0.93) continue;
      if (outfitHue === null) continue;
      const rgb = hslToRgb(((outfitHue % 360) + 360) % 360, Math.max(0.32, Math.min(0.8, hsl[1])), hsl[2]);
      d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
    }
  }
  c.putImageData(img, 0, 0);
  SPCACHE.set(key, cv);
  return cv;
}
function hslToRgb(h, s, l) {
  h /= 360;
  const f = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (s === 0) { r = g = b = l; }
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

/* prof 종류별로 그릴 스프라이트를 고른다
   prof = {kind:'kit', kit, hair, outfit} | {kind:'face', kit, face} | {kind:'cut', img} */
function spriteOf(prof) {
  if (!prof) return null;
  /* 정해진 스프라이트(하쿠·AI 아스라다·AI 건빵이)는 그 그림 그대로 */
  if (prof.kind === 'spr') {
    return SPR[prof.spr] || SPR[prof.kit] || SPR.boy1 || null;
  }
  if (prof.kind === 'cut') {
    const key = 'cut|' + (prof.img || '').length + '|' + (prof.img || '').slice(-24);
    if (SPCACHE.has(key)) return SPCACHE.get(key);
    const rec = { cv: null, w: 100, h: 196, face: null };
    SPCACHE.set(key, rec);
    const img = new Image();
    img.onload = () => {
      const cv = mk(img.width, img.height);
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(img, 0, 0, img.width, img.height);
      rec.cv = cv; rec.w = img.width; rec.h = img.height;
    };
    img.src = prof.img;
    return rec;
  }
  if (prof.kind === 'face') {
    const key = 'face|' + prof.kit + '|' + (prof.adj ? JSON.stringify(prof.adj) : '') + '|' + (prof.face || '').slice(-24);
    if (SPCACHE.has(key)) return SPCACHE.get(key);
    const rec = { cv: null, w: SPR[prof.kit].w, h: SPR[prof.kit].h, face: SPR[prof.kit].face };
    SPCACHE.set(key, rec);
    const img = new Image();
    img.onload = () => { rec.cv = composeFace(prof.kit, img, prof.adj); };
    img.src = prof.face;
    return rec;
  }
  const id = prof.kit || 'boy1';
  const cv = variant(id, prof.hair === undefined ? null : prof.hair, prof.outfit === undefined ? null : prof.outfit);
  const s = SPR[id];
  return { cv, w: s.w, h: s.h, face: s.face };
}

/* ── 그림 한 장 → 그릴 수 있는 레코드 (앞·왼·오른쪽 3장 모드에서 쓴다) ── */
const IMGREC = new Map();
function imgRec(src) {
  if (!src) return null;
  const key = (src.length || 0) + '|' + src.slice(-28);
  let rec = IMGREC.get(key);
  if (rec) return rec;
  rec = { cv: null, w: 100, h: 196, face: null, noFlip: true };
  IMGREC.set(key, rec);
  const img = new Image();
  img.onload = () => {
    const cv = mk(img.width, img.height);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0);
    rec.cv = cv; rec.w = img.width; rec.h = img.height;
  };
  img.src = src;
  return rec;
}

/* ── 뒤통수(뒤 방향) 그림 : 얼굴을 머리카락(또는 몸 색)으로 덮어 뒤에서 본 모습을 만든다 ──
   셀카 합성은 사진 위쪽(머리) 색을 뽑아 뒤통수 머리색으로 쓴다. */
const BACKCACHE = new Map();
function backOf(spr, hair) {
  if (!spr || !spr.cv) return spr;
  let rec = BACKCACHE.get(spr.cv);
  if (!rec) { rec = {}; BACKCACHE.set(spr.cv, rec); }
  const k = hair ? 'h' : 'b';
  if (rec[k]) return rec[k];
  const src = spr.cv, W = src.width, H = src.height;
  const out = mk(W, H);
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(src, 0, 0);
  let data = null;
  try { data = src.getContext('2d').getImageData(0, 0, W, H).data; } catch (e) { data = null; }
  const avg = (x0, y0, w, h) => {
    if (!data) return [44, 34, 26];
    let r = 0, g = 0, b = 0, n = 0;
    const x1 = Math.min(W, Math.round(x0 + w)), y1 = Math.min(H, Math.round(y0 + h));
    for (let y = Math.max(0, Math.round(y0)); y < y1; y += 2) {
      for (let x = Math.max(0, Math.round(x0)); x < x1; x += 2) {
        const i = (y * W + x) * 4;
        if (data[i + 3] > 120) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
      }
    }
    return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [44, 34, 26];
  };
  /* 머리색 : 그림 맨 위 띠 (셀카면 사진 위쪽 머리색) */
  const band = avg(W * 0.28, 0, W * 0.44, Math.max(2, H * 0.13));
  /* 몸색 : 아래쪽 가운데 */
  const body = avg(W * 0.42, H * 0.68, W * 0.16, Math.max(2, H * 0.10));
  const col = hair ? band : body;
  const rgb = (a, f) => 'rgba(' + Math.round(a[0] * f) + ',' + Math.round(a[1] * f) + ',' + Math.round(a[2] * f) + ',1)';
  /* 얼굴(눈) 자리 */
  let fx, fy, fw, fh;
  if (Array.isArray(spr.face) && spr.face.length === 4) {
    fx = spr.face[0]; fy = spr.face[1]; fw = spr.face[2]; fh = spr.face[3];
  } else {
    fx = W * 0.22; fy = H * 0.07; fw = W * 0.56; fh = H * 0.44;
  }
  const bx = fx - fw * 0.08, by = fy - fh * 0.10, bw = fw * 1.16, bh = fh * 1.02;
  c.fillStyle = rgb(col, 1);
  c.beginPath();
  if (c.roundRect) c.roundRect(bx, by, bw, bh, Math.min(bw, bh) * 0.34);
  else c.rect(bx, by, bw, bh);
  c.fill();
  /* 뒤통수 결 : 위쪽 밝은 띠 + 가운데 가르마 */
  c.fillStyle = rgb(col, 1.14);
  c.beginPath();
  if (c.roundRect) c.roundRect(bx + bw * 0.06, by + bh * 0.04, bw * 0.88, bh * 0.26, Math.min(bw, bh) * 0.2);
  else c.rect(bx + bw * 0.06, by + bh * 0.04, bw * 0.88, bh * 0.26);
  c.fill();
  c.strokeStyle = rgb(col, 0.78);
  c.lineWidth = Math.max(1, W * 0.012);
  c.beginPath();
  c.moveTo(bx + bw * 0.5, by + bh * 0.1);
  c.lineTo(bx + bw * 0.5, by + bh * 0.95);
  c.stroke();
  /* 목 그늘 */
  c.fillStyle = 'rgba(40,26,18,.18)';
  c.fillRect(bx + bw * 0.2, by + bh * 0.92, bw * 0.6, Math.max(2, bh * 0.10));
  const res = { cv: out, w: W, h: H, face: null, noFlip: true, facing: 'right' };
  rec[k] = res;
  return res;
}

/* prof 를 이동 방향에 맞는 그림으로 : 4장이 있으면 앞·뒤·왼·오른쪽을 골라 쓴다 */
function spriteOfDir(prof, dir) {
  if (!prof) return null;
  /* 정해진 그림(하쿠 등)에 뒤모습(|U)이 따로 있으면 그것을 쓴다 */
  if (prof.kind === 'spr' && dir === 'up' && prof.spr && SPR[prof.spr + '|U']) return SPR[prof.spr + '|U'];
  if (prof.kind === 'cut') {
    if (dir === 'left' && prof.left) return imgRec(prof.left);
    if (dir === 'right' && prof.right) return imgRec(prof.right);
    if (dir === 'up') return prof.back ? imgRec(prof.back) : backOf(imgRec(prof.img), true);
    return imgRec(prof.img);
  }
  const s = spriteOf(prof);
  if (dir === 'up') return backOf(s, true);
  return s;
}
/* 소환 캐릭터(AI·원작) 4방향 : 올려다보는 뒤 모습은 뒤통수 그림 */
const BOT_HAIR = { haku: 1, chihiro: 1, lin: 1 };
function botSprite(char, dir) {
  const base = SPR[char];
  if (!base) return null;
  if (dir === 'left' && SPR[char + '|L']) return SPR[char + '|L'];
  if (dir === 'right' && SPR[char + '|R']) return SPR[char + '|R'];
  if (dir === 'up') return SPR[char + '|U'] || backOf(base, !!BOT_HAIR[char]);
  return base;
}

/* ── 2D 도트 필터 : 작게 줄였다가 픽셀 단위로 되살리고 색을 줄인 뒤 얇은 외곽선 ── */
function dotify(cv) {
  const targetH = 64;
  const k = Math.max(1, Math.round(cv.height / targetH));
  const w = Math.max(1, Math.round(cv.width / k)), h = Math.max(1, Math.round(cv.height / k));
  const small = mk(w, h);
  const sc = small.getContext('2d');
  sc.imageSmoothingEnabled = true;
  sc.drawImage(cv, 0, 0, w, h);
  const sid = sc.getImageData(0, 0, w, h);
  const sd = sid.data;
  for (let i = 0; i < sd.length; i += 4) {
    if (sd[i + 3] < 60) { sd[i + 3] = 0; continue; }
    for (let c = 0; c < 3; c++) sd[i + c] = Math.round(sd[i + c] / 26) * 26;
    sd[i + 3] = 255;
  }
  sc.putImageData(sid, 0, 0);
  const out = mk(cv.width, cv.height);
  const oc = out.getContext('2d');
  oc.imageSmoothingEnabled = false;
  oc.drawImage(small, 0, 0, w, h, 0, 0, out.width, out.height);
  /* 얇은 외곽선 */
  const W = out.width, H = out.height;
  const id = oc.getImageData(0, 0, W, H);
  const d = id.data;
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] > 70 ? 1 : 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (solid[i]) continue;
      const near = (x > 0 && solid[i - 1]) || (x < W - 1 && solid[i + 1]) || (y > 0 && solid[i - W]) || (y < H - 1 && solid[i + W]);
      if (near) { d[i * 4] = 26; d[i * 4 + 1] = 18; d[i * 4 + 2] = 14; d[i * 4 + 3] = 235; }
    }
  }
  oc.putImageData(id, 0, 0);
  return out;
}

/* ── 얼굴 합성 : 사진 얼굴을 SD 얼굴 자리에 (adj 로 위치·크기 미세 조정) ── */
function composeFace(kit, photo, adj) {
  adj = adj || {};
  const zoom = clamp(adj.zoom === undefined ? 1 : adj.zoom, 0.6, 1.8);
  const ox = clamp(adj.dx || 0, -1, 1);
  const oy = clamp(adj.dy || 0, -1, 1);
  const s = SPR[kit];
  const cv = mk(s.w, s.h);
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(s.cv, 0, 0);
  const f = s.face || [s.w * 0.2, s.h * 0.3, s.w * 0.8, s.h * 0.52];
  const fx = f[0], fy = f[1], fw = f[2] - f[0], fh = f[3] - f[1];
  /* 사진에서 얼굴만 정사각으로 (얼굴은 보통 가운데, 눈은 위쪽 1/3) */
  const base = Math.min(photo.width, photo.height) * 0.62;
  const side = Math.max(12, Math.min(photo.width, photo.height, Math.round(base / zoom)));
  const freeX = Math.max(0, photo.width - side);
  const freeY = Math.max(0, photo.height - side);
  const sx0 = clamp(freeX / 2 + ox * freeX * 0.45, 0, freeX);
  const sy0 = clamp(photo.height * 0.16 + oy * photo.height * 0.34, 0, freeY);
  const tmp = mk(fw, fh);
  const tc = tmp.getContext('2d');
  tc.imageSmoothingEnabled = true;
  tc.imageSmoothingQuality = 'high';
  tc.drawImage(photo, sx0, sy0, side, side, 0, 0, fw, fh);
  /* 살색 보정 + 팔레트 정리 (도트 느낌) */
  const idata = tc.getImageData(0, 0, fw, fh);
  const d = idata.data;
  /* 스프라이트 얼굴 살색(목표) 과 사진 얼굴 평균(현재) 을 맞춘다 */
  const sc = s.cv.getContext('2d');
  const sdraw = sc.getImageData(fx, fy, fw, fh).data;
  let tr = 0, tg = 0, tb = 0, tn = 0;
  for (let i = 0; i < sdraw.length; i += 4) {
    if (sdraw[i + 3] > 60 && isSkin(sdraw[i], sdraw[i + 1], sdraw[i + 2])) {
      tr += sdraw[i]; tg += sdraw[i + 1]; tb += sdraw[i + 2]; tn++;
    }
  }
  if (tn) { tr /= tn; tg /= tn; tb /= tn; } else { tr = 255; tg = 220; tb = 194; }
  let pr = 0, pg = 0, pb = 0, pn = 0;
  const x0 = Math.round(fw * 0.25), x1 = Math.round(fw * 0.75);
  const y0 = Math.round(fh * 0.25), y1 = Math.round(fh * 0.75);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * fw + x) * 4;
      if (d[i + 3] < 60) continue;
      pr += d[i]; pg += d[i + 1]; pb += d[i + 2]; pn++;
    }
  }
  if (pn) { pr /= pn; pg /= pn; pb /= pn; } else { pr = 200; pg = 170; pb = 150; }
  const cl = (v) => Math.max(0.8, Math.min(1.3, v));
  const kr = 1 + (tr / Math.max(1, pr) - 1) * 0.55;
  const kg = 1 + (tg / Math.max(1, pg) - 1) * 0.55;
  const kb = 1 + (tb / Math.max(1, pb) - 1) * 0.55;
  const fr = cl(kr), fg = cl(kg), fb = cl(kb);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.min(255, Math.round(d[i] * fr / 16) * 16);
    d[i + 1] = Math.min(255, Math.round(d[i + 1] * fg / 16) * 16);
    d[i + 2] = Math.min(255, Math.round(d[i + 2] * fb / 16) * 16);
  }
  tc.putImageData(idata, 0, 0);
  /* 테두리 부드럽게 (가장자리로 갈수록 투명) */
  tc.globalCompositeOperation = 'destination-in';
  tc.save();
  tc.translate(fw / 2, fh / 2);
  tc.scale(1, fh / fw);
  const gr = tc.createRadialGradient(0, 0, fw * 0.30, 0, 0, fw * 0.52);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.72, 'rgba(0,0,0,1)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  tc.fillStyle = gr;
  tc.beginPath(); tc.arc(0, 0, fw * 0.52, 0, 7); tc.fill();
  tc.restore();
  tc.globalCompositeOperation = 'source-over';
  c.drawImage(tmp, fx, fy);
  /* 얼굴 결 그림자 */
  c.save();
  c.globalAlpha = 0.10;
  c.strokeStyle = '#5a3a22';
  c.lineWidth = 1;
  c.beginPath();
  c.ellipse(fx + fw / 2, fy + fh / 2, fw / 2 - 0.5, fh / 2 - 0.5, 0, 0, 7);
  c.stroke();
  c.restore();
  return cv;
}

/* ── 잠자리 (옆으로 누운 모습) ── */
const SLEEPCACHE = new Map();
function sleepCanvas(spr) {
  if (spr.cv && SLEEPCACHE.has(spr.cv)) return SLEEPCACHE.get(spr.cv);
  const key = null;
  const W2 = spr.h + 44, H2 = 132;
  const cv = mk(W2, H2);
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  /* 그림자 */
  c.fillStyle = 'rgba(30,14,8,.22)';
  c.beginPath(); c.ellipse(W2 / 2, H2 - 20, W2 / 2 - 8, 10, 0, 0, 7); c.fill();
  /* 베개 */
  c.fillStyle = '#f7efdf';
  c.fillRect(10, 40, 34, 22);
  c.fillStyle = '#ffffff'; c.fillRect(10, 40, 34, 4);
  c.fillStyle = '#d8ccb3'; c.fillRect(10, 58, 34, 4);
  /* 누운 몸 */
  c.save();
  c.translate(W2 / 2, 62);
  c.rotate(-Math.PI / 2);
  c.drawImage(spr.cv, -spr.w / 2, -spr.h / 2);
  /* 감은 눈 (같은 회전 좌표계) : 눈 자리를 살색으로 덮고 눈꺼풀 선을 긋는다 */
  const f = spr.face;
  if (f) {
    const fx = f[0], fy = f[1], fw = f[2] - f[0], fh = f[3] - f[1];
    let skin = '#ffdcc2';
    try {
      const sp = spr.cv.getContext('2d').getImageData(Math.round(fx + fw * 0.5), Math.round(fy + fh * 0.92), 1, 1).data;
      if (sp[3] > 60) skin = 'rgb(' + sp[0] + ',' + sp[1] + ',' + sp[2] + ')';
    } catch (e) {}
    c.fillStyle = skin;
    const ex = fx + fw * 0.08 - spr.w / 2;
    const ey = fy + fh * 0.25 - spr.h / 2;
    const ew = fw * 0.84, eh = fh * 0.42;
    c.beginPath();
    if (c.roundRect) c.roundRect(ex, ey, ew, eh, Math.max(2, eh * 0.4));
    else c.rect(ex, ey, ew, eh);
    c.fill();
    /* 편안히 감은 눈 : ◡ ◡ */
    const ly = ey + eh * 0.60;
    const lw = Math.max(4, ew * 0.30);
    const gap = ew * 0.14;
    const eye = (cx) => {
      c.strokeStyle = '#4a3038';
      c.lineWidth = 1.3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(cx - lw / 2, ly - 1.2);
      c.quadraticCurveTo(cx, ly + 2.0, cx + lw / 2, ly - 1.2);
      c.stroke();
      c.fillStyle = 'rgba(120,80,80,.30)';
      c.fillRect(Math.round(cx - lw / 2), Math.round(ly + 1), 1, 1);
      c.fillRect(Math.round(cx + lw / 2), Math.round(ly + 1), 1, 1);
    };
    eye(ex + ew / 2 - gap / 2 - lw / 2);
    eye(ex + ew / 2 + gap / 2 + lw / 2);
    /* 입 (작게) */
    c.fillStyle = 'rgba(190,110,110,.75)';
    c.fillRect(ex + ew / 2 - 2, ey + eh * 0.78, 4, 1);
  }
  c.restore();
  /* 덮는 이불 */
  const bx = W2 / 2 + 2, bw = W2 - bx - 12;
  const grd = c.createLinearGradient(0, 34, 0, 96);
  grd.addColorStop(0, '#4a6fab');
  grd.addColorStop(0.5, '#38558c');
  grd.addColorStop(1, '#26375e');
  c.fillStyle = grd;
  c.beginPath();
  c.ellipse(bx + bw / 2, 70, bw / 2, 30, 0, 0, 7);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,.16)';
  c.beginPath(); c.ellipse(bx + bw / 2 - 8, 58, bw / 3.2, 10, 0, 0, 7); c.fill();
  for (let x = bx + 12; x < bx + bw - 8; x += 14) {
    c.fillStyle = 'rgba(226,236,255,.22)';
    c.fillRect(x, 66, 2, 2); c.fillRect(x + 6, 80, 2, 2);
  }
  c.fillStyle = '#1f2d4f';
  c.fillRect(bx - 4, 96, bw + 4, 5);
  if (spr.cv) SLEEPCACHE.set(spr.cv, cv);
  return cv;
}

/* ══════════ 창밖 하늘 ══════════ */
const SKY = { phase: 'night', wx: 'none', temp: null, at: 0 };
let skyCv = null, skyKey = '';

function kst() {
  const now = new Date(Date.now() + (9 * 60 + new Date().getTimezoneOffset()) * 60000);
  return { h: now.getHours() + now.getMinutes() / 60, d: now };
}
function phaseNow() {
  const h = kst().h;
  if (h >= 7 && h < 17) return 'day';
  if (h >= 17 && h < 19.6) return 'dusk';
  return 'night';
}

function buildSky(w, h, si) {
  si = si || 0;
  const cv = mk(w, h);
  const g = cv.getContext('2d');
  const phase = SKY.phase, wx = SKY.wx;
  const R = (x, y, ww, hh, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
  const rnd = (n) => { const s = Math.sin((n + si * 31.7) * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  const pal = {
    day:   ['#7fb4e8', '#b7d8f2', '#cfe6f6'],
    dusk:  ['#2a2a5e', '#b0566a', '#f0a25e'],
    night: ['#050b18', '#0a1730', '#132a4a']
  }[phase];
  if (wx === 'rain') {
    pal[0] = phase === 'night' ? '#1a2436' : '#6d7c8c';
    pal[1] = phase === 'night' ? '#243042' : '#93a1ad';
    pal[2] = phase === 'night' ? '#2e3c4e' : '#b3bec6';
  } else if (wx === 'snow') {
    pal[0] = phase === 'night' ? '#1e2a3c' : '#a9bccd';
    pal[1] = phase === 'night' ? '#2c3a4c' : '#ccdae4';
    pal[2] = phase === 'night' ? '#3a4a5c' : '#e2ecf2';
  }
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const c0 = pal[0], c1 = pal[t < 0.55 ? 1 : 2];
    const k = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45;
    const mix = (a, b) => Math.round(a + (b - a) * k);
    const rgb = [
      mix(parseInt(c0.slice(1, 3), 16), parseInt(c1.slice(1, 3), 16)),
      mix(parseInt(c0.slice(3, 5), 16), parseInt(c1.slice(3, 5), 16)),
      mix(parseInt(c0.slice(5, 7), 16), parseInt(c1.slice(5, 7), 16))
    ];
    R(0, y, w, 1, 'rgb(' + rgb.join(',') + ')');
  }
  /* 구름 */
  if (phase === 'day' || wx === 'rain' || wx === 'snow') {
    for (let i = 0; i < 5; i++) {
      const cx = rnd(i * 7) * w, cy = 10 + rnd(i * 3) * h * 0.32, rr = 8 + rnd(i) * 12;
      g.fillStyle = wx === 'none' ? 'rgba(255,255,255,.55)' : 'rgba(190,200,210,.35)';
      g.beginPath(); g.ellipse(cx, cy, rr, rr * 0.44, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(cx + rr * 0.7, cy + 2, rr * 0.7, rr * 0.3, 0, 0, 7); g.fill();
    }
  }
  /* 해 (낮에만, 오른쪽 창) */
  if (phase === 'day' && wx === 'none' && si === 2) {
    const sx = w * 0.72, sy = phase === 'day' ? h * 0.2 : h * 0.42;
    const gg = g.createRadialGradient(sx, sy, 2, sx, sy, 40);
    gg.addColorStop(0, phase === 'day' ? 'rgba(255,246,200,.95)' : 'rgba(255,180,90,.9)');
    gg.addColorStop(0.35, phase === 'day' ? 'rgba(255,240,170,.45)' : 'rgba(255,140,60,.4)');
    gg.addColorStop(1, 'rgba(255,200,100,0)');
    g.fillStyle = gg; g.beginPath(); g.arc(sx, sy, 40, 0, 7); g.fill();
    g.fillStyle = phase === 'day' ? '#fffbe6' : '#ffd27a';
    g.beginPath(); g.arc(sx, sy, phase === 'day' ? 11 : 13, 0, 7); g.fill();
  }
  /* 별 · 달 */
  if (phase === 'night' || phase === 'dusk') {
    const n = phase === 'night' ? 46 : 14;
    for (let i = 0; i < n; i++) {
      const sx = 3 + rnd(i * 3.7) * (w - 6), sy = 3 + rnd(i * 1.9) * h * 0.62;
      const br = rnd(i * 5.1);
      R(sx, sy, 1, 1, br > 0.85 ? '#ffffff' : br > 0.6 ? 'rgba(226,240,255,.85)' : 'rgba(160,194,238,.5)');
      if (br > 0.95) { R(sx - 1, sy, 1, 1, 'rgba(255,255,255,.4)'); R(sx + 1, sy, 1, 1, 'rgba(255,255,255,.4)'); }
    }
    if (wx === 'none' && si === 1) {
      const mx = w * 0.7, my = h * 0.2, mr = phase === 'night' ? 13 : 15;
      g.fillStyle = 'rgba(250,246,222,.07)'; g.beginPath(); g.arc(mx, my, mr + 9, 0, 7); g.fill();
      g.fillStyle = 'rgba(250,246,222,.12)'; g.beginPath(); g.arc(mx, my, mr + 4, 0, 7); g.fill();
      g.fillStyle = phase === 'night' ? '#fdf7dc' : '#ffe0a0'; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();
      g.fillStyle = phase === 'night' ? '#fffbee' : '#fff0c8'; g.beginPath(); g.arc(mx - 1, my - 1, mr - 3, 0, 7); g.fill();
    }
  }
  /* 바다 */
  const hy = Math.round(h * (wx === 'rain' ? 0.62 : 0.6));
  R(0, hy, w, 1, phase === 'night' ? '#31527a' : phase === 'dusk' ? '#5a4a6a' : '#4a7ea8');
  for (let y = hy + 1; y < h; y++) {
    const t = (y - hy) / (h - hy);
    const base = phase === 'night' ? [13 - t * 6, 33 - t * 12, 54 - t * 18] : phase === 'dusk' ? [60 - t * 30, 44 - t * 24, 74 - t * 34] : [50 - t * 20, 96 - t * 34, 140 - t * 50];
    R(0, y, w, 1, 'rgb(' + base.map((v) => Math.max(0, Math.round(v))).join(',') + ')');
    for (let x = Math.floor(rnd(y * 1.7) * 8); x < w; x += 8) {
      if (rnd(x * 0.9 + y * 2.1) > 0.62) R(x, y, 1, 1, 'rgba(150,196,238,' + (0.07 + t * 0.12).toFixed(3) + ')');
    }
  }
  /* 달빛 물결 */
  if (phase !== 'day' && wx === 'none' && si === 1) {
    const mx = w * 0.7;
    for (let y = hy + 2; y < h - 2; y += 3) {
      const wob = Math.round(Math.sin(y * 0.6) * 2);
      const len = 3 + Math.round(rnd(y) * 9);
      R(mx - len / 2 + wob, y, len, 1, 'rgba(244,242,208,' + (0.24 - (y - hy) / h * 0.12).toFixed(3) + ')');
    }
  }
  /* 바다 위 기찻길(선로) — 창밖에 또렷하게 보이도록 크게 */
  R(0, hy - 3, w, 1, 'rgba(160,190,220,.55)');
  R(0, hy - 2, w, 3, '#26374a');
  R(0, hy + 1, w, 2, '#101a26');
  for (let x = 0; x < w; x += 7) R(x, hy + 2, 3, 1, '#40586f');
  /* 다리 기둥 */
  for (let x = 6; x < w; x += 34) R(x, hy + 3, 3, Math.max(6, Math.round((h - hy) * 0.26)), '#16222f');
  /* 먼 기슭 + 불빛 */
  for (let i = 0; i < 7; i++) {
    const bx = 8 + i * (w / 7) + rnd(i) * 6;
    const bw = 8 + Math.round(rnd(i + 3) * 10);
    const bh = 3 + Math.round(rnd(i + 7) * 7);
    R(bx, hy - 4 - bh, bw, bh, phase === 'night' ? '#101a26' : 'rgba(50,60,80,.6)');
    if (i % 2 === 0 && phase !== 'day') R(bx + 2, hy - 3 - Math.round(bh / 2), 1, 1, '#ffc978');
  }
  /* 바다 위 기차 : 멀리 지나가는 작은 기차 (크게 지나가는 기차는 이벤트로 따로 그린다) */
  if (phase !== 'day') {
    const carW = Math.round(Math.min(26, Math.max(18, w / 9)));
    const carH = 12;
    const ty = hy - carH - 3;
    const off = Math.round(Math.sin(si * 1.7) * 8) - 4;
    for (let car = 0; car < 9; car++) {
      const cx0 = off + car * (carW + 2);
      if (cx0 > w) break;
      R(cx0, ty, carW, carH, '#141e2c');
      R(cx0 - 1, ty - 2, carW + 2, 2, '#22303f');
      R(cx0, ty, carW, 1, '#33465c');
      for (let k = 0; k < 3; k++) R(cx0 + 2 + k * Math.round(carW / 3), ty + 3, Math.round(carW / 3) - 2, 4, 'rgba(255,214,138,.90)');
      R(cx0 + 2, ty + carH - 3, carW - 4, 1, '#070d14');
      R(cx0 + 3, ty + carH, 2, 1, '#0a1119');
      R(cx0 + carW - 5, ty + carH, 2, 1, '#0a1119');
    }
    /* 기차 앞 불빛 */
    const hx = off + 9 * (carW + 2) - 2;
    if (hx < w + 10) {
      const g2r = g.createRadialGradient(hx, ty + 6, 1, hx, ty + 6, 14);
      g2r.addColorStop(0, 'rgba(255,247,205,.9)');
      g2r.addColorStop(1, 'rgba(255,220,140,0)');
      g.fillStyle = g2r;
      g.beginPath(); g.arc(hx, ty + 6, 14, 0, 7); g.fill();
    }
  }
  /* 비 / 눈 : 하늘색만 살짝 어둡게 */
  if (wx !== 'none') {
    for (let i = 0; i < 30; i++) {
      R(rnd(i) * w, rnd(i + 11) * h, 1, 1, wx === 'rain' ? 'rgba(180,200,220,.25)' : 'rgba(255,255,255,.35)');
    }
  }
  /* 유리 반사 */
  g.save();
  const gl = g.createLinearGradient(0, 0, w * 0.6, h);
  gl.addColorStop(0, 'rgba(190,220,255,.10)');
  gl.addColorStop(0.5, 'rgba(190,220,255,0)');
  gl.addColorStop(1, 'rgba(160,190,240,.07)');
  g.fillStyle = gl; g.fillRect(0, 0, w, h);
  g.restore();
  return cv;

}

function ensureSky(w, h, si) {
  const key = SKY.phase + '|' + SKY.wx + '|' + w + 'x' + h + '#' + (si || 0);
  if (key !== skyKey) { skyCv = buildSky(w, h, si); skyKey = key; }
  return skyCv;
}

/* 창틀 (살대) */
let barCv = null, barKey = '';
function buildBars(w, h) {
  const cv = mk(w, h);
  const g = cv.getContext('2d');
  for (let i = 1; i < 3; i++) {
    const x = Math.round(w * i / 3);
    g.fillStyle = '#472d1b'; g.fillRect(x - 1, 0, 3, h);
    g.fillStyle = '#6d4526'; g.fillRect(x - 1, 0, 1, h);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 2, 0, 1, h);
  }
  for (let i = 1; i < 3; i++) {
    const y = Math.round(h * i / 3);
    g.fillStyle = '#3a2515'; g.fillRect(0, y - 1, w, 2);
    g.fillStyle = '#6a4325'; g.fillRect(0, y, w, 1);
  }
  return cv;
}
function ensureBars(w, h) {
  const key = w + 'x' + h;
  if (key !== barKey) { barCv = buildBars(w, h); barKey = key; }
  return barCv;
}

/* 비 · 눈 입자 (매 프레임) */
function drawWeather(g, x, y, w, h, now) {
  if (SKY.wx === 'rain') {
    g.strokeStyle = 'rgba(180,208,235,.55)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i < 26; i++) {
      const t = (now / 260 + i * 137.7) % (h + 30);
      const px = x + ((i * 61.7) % w) + Math.sin(i + now / 900) * 3;
      const py = y - 20 + t;
      g.moveTo(px, py); g.lineTo(px + 1.5, py + 9);
    }
    g.stroke();
  } else if (SKY.wx === 'snow') {
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 20; i++) {
      const t = (now / 1400 + i * 91.3) % (h + 20);
      const px = x + ((i * 53.1) % w) + Math.sin(now / 1100 + i) * 6;
      const py = y - 10 + t;
      g.fillRect(Math.round(px), Math.round(py), 2, 2);
    }
  }
}

/* ══════════ 가구 ══════════ */
const FURN = {
  cushion: { w: 96, h: 62, solid: [70, 30], label: '방석',
    draw(g) {
      const W = 96, H = 62;
      g.fillStyle = 'rgba(28,14,8,.24)';
      g.beginPath(); g.ellipse(48, H - 8, 42, 8, 0, 0, 7); g.fill();
      const grad = g.createLinearGradient(0, 6, 0, H - 8);
      grad.addColorStop(0, '#8a63a8'); grad.addColorStop(1, '#5a3f74');
      g.fillStyle = grad;
      g.beginPath(); g.ellipse(48, 32, 44, 23, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.22)';
      g.beginPath(); g.ellipse(44, 24, 26, 8, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,.18)';
      g.beginPath(); g.ellipse(48, 44, 40, 10, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.25)';
      g.setLineDash([3, 4]);
      g.beginPath(); g.ellipse(48, 32, 38, 19, 0, 0, 7); g.stroke();
      g.setLineDash([]);
    } },
  table: { w: 168, h: 100, solid: [150, 40], label: '탁자',
    draw(g) {
      const W = 168, H = 100;
      g.fillStyle = 'rgba(28,14,8,.26)';
      g.beginPath(); g.ellipse(84, H - 12, 76, 11, 0, 0, 7); g.fill();
      g.fillStyle = '#3d2015'; g.fillRect(14, 52, 14, 34); g.fillRect(W - 28, 52, 14, 34);
      g.fillStyle = '#5c3220'; g.fillRect(14, 52, 4, 34); g.fillRect(W - 28, 52, 4, 34);
      g.fillStyle = '#7b462a'; g.fillRect(3, 22, W - 6, 34);
      g.fillStyle = '#8f5333'; g.fillRect(3, 22, W - 6, 3);
      g.fillStyle = '#4f2919'; g.fillRect(W - 7, 22, 3, 34);
      g.fillStyle = '#3e1c11'; g.fillRect(3, 56, W - 6, 18);
      g.fillStyle = '#6e3d26'; g.fillRect(3, 56, W - 6, 2);
      g.fillStyle = '#efe2c8';
      g.fillRect(58, 28, 16, 5); g.fillRect(59, 33, 14, 8);
      g.fillStyle = '#c9b795'; g.fillRect(59, 40, 14, 2);
    } },
  plant: { w: 62, h: 100, solid: [44, 26], label: '화분',
    draw(g) {
      const W = 62, H = 100;
      g.fillStyle = 'rgba(28,14,8,.24)';
      g.beginPath(); g.ellipse(W / 2, H - 8, 24, 6, 0, 0, 7); g.fill();
      g.fillStyle = '#5a3c2a'; g.fillRect(W / 2 - 20, 66, 40, 26);
      g.fillStyle = '#7d5a3e'; g.fillRect(W / 2 - 20, 66, 40, 4);
      g.fillStyle = '#472d1e'; g.fillRect(W / 2 - 16, 70, 32, 20);
      for (let i = 0; i < 5; i++) {
        const bx = W / 2 - 14 + i * 6, hh = 34 + (i % 3) * 12;
        g.fillStyle = '#4f6b38'; g.fillRect(bx, 66 - hh, 3, hh);
        g.fillStyle = '#6c8c4c'; g.fillRect(bx, 66 - hh, 1, hh);
        g.fillStyle = '#5f8040'; g.fillRect(bx + (i % 2 ? 3 : -7), 66 - hh + 8, 8, 3);
      }
    } },
  shelf: { w: 120, h: 128, solid: [108, 32], label: '책장',
    draw(g) {
      const W = 120, H = 128;
      g.fillStyle = 'rgba(28,14,8,.26)';
      g.beginPath(); g.ellipse(W / 2, H - 8, 56, 9, 0, 0, 7); g.fill();
      g.fillStyle = '#4a2c1b'; g.fillRect(6, 12, W - 12, H - 20);
      g.fillStyle = '#6b4227'; g.fillRect(6, 12, W - 12, 4);
      g.fillStyle = '#301b10'; g.fillRect(W - 10, 12, 4, H - 20);
      const rows = 3;
      for (let r = 0; r < rows; r++) {
        const y = 26 + r * 34;
        g.fillStyle = '#2b1a10'; g.fillRect(10, y + 26, W - 20, 4);
        const cols = ['#8a4a3a', '#3f6a8a', '#6a8a4a', '#8a7a3a', '#7a4a7a'];
        for (let b = 0; b < 6; b++) {
          const bw = 8 + (b % 3) * 2, bh = 18 + (b % 2) * 4;
          g.fillStyle = cols[(r + b) % cols.length];
          g.fillRect(14 + b * 15, y + 26 - bh, bw, bh);
          g.fillStyle = 'rgba(255,255,255,.18)';
          g.fillRect(14 + b * 15, y + 26 - bh, 1, bh);
        }
      }
    } },
  lamp: { w: 60, h: 116, solid: [26, 22], label: '조명',
    draw(g) {
      const W = 60, H = 116;
      g.fillStyle = 'rgba(255,190,110,.14)';
      g.beginPath(); g.arc(W / 2, 40, 40, 0, 7); g.fill();
      g.fillStyle = '#3a2a1c'; g.fillRect(W / 2 - 3, 50, 6, 56);
      g.fillStyle = '#5a4030'; g.fillRect(W / 2 - 12, H - 14, 24, 6);
      g.fillStyle = '#e9d9b4';
      g.beginPath(); g.moveTo(W / 2 - 20, 50); g.lineTo(W / 2 + 20, 50); g.lineTo(W / 2 + 13, 18); g.lineTo(W / 2 - 13, 18); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,230,180,.9)';
      g.beginPath(); g.moveTo(W / 2 - 16, 48); g.lineTo(W / 2 + 16, 48); g.lineTo(W / 2 + 10, 22); g.lineTo(W / 2 - 10, 22); g.closePath(); g.fill();
      g.fillStyle = '#8a6a3a'; g.fillRect(W / 2 - 21, 50, 42, 3);
    } },
  bear: { w: 62, h: 72, solid: [34, 20], label: '곰인형',
    draw(g) {
      const W = 62, H = 72;
      g.fillStyle = 'rgba(28,14,8,.24)';
      g.beginPath(); g.ellipse(W / 2, H - 6, 22, 6, 0, 0, 7); g.fill();
      g.fillStyle = '#b98a5e';
      g.beginPath(); g.arc(W / 2 - 14, 16, 9, 0, 7); g.fill();
      g.beginPath(); g.arc(W / 2 + 14, 16, 9, 0, 7); g.fill();
      g.beginPath(); g.ellipse(W / 2, 28, 18, 16, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(W / 2, 56, 20, 18, 0, 0, 7); g.fill();
      g.fillStyle = '#e2c19a';
      g.beginPath(); g.ellipse(W / 2, 32, 8, 7, 0, 0, 7); g.fill();
      g.fillStyle = '#3a2418';
      g.fillRect(W / 2 - 9, 24, 3, 3); g.fillRect(W / 2 + 6, 24, 3, 3);
      g.fillRect(W / 2 - 2, 30, 4, 3);
      g.fillStyle = '#8a5a3a';
      g.fillRect(W / 2 - 12, 50, 6, 8); g.fillRect(W / 2 + 6, 50, 6, 8);
    } },
  /* 가마할아범 약재 서랍장 */
  drawers: { w: 104, h: 118, solid: [96, 30], label: '약재 서랍장',
    draw(g) {
      const W = 104, H = 118;
      g.fillStyle = 'rgba(28,14,8,.26)';
      g.beginPath(); g.ellipse(W / 2, H - 7, 50, 8, 0, 0, 7); g.fill();
      g.fillStyle = '#4a2c1b'; g.fillRect(4, 10, W - 8, H - 18);
      g.fillStyle = '#6b4227'; g.fillRect(4, 10, W - 8, 4);
      g.fillStyle = '#301b10'; g.fillRect(W - 8, 10, 4, H - 18);
      g.fillStyle = '#2b1a10'; g.fillRect(8, 16, W - 16, 4);
      /* 3×4 작은 약재 서랍 */
      for (let r = 0; r < 4; r++) {
        for (let k = 0; k < 3; k++) {
          const dx = 10 + k * 28, dy = 22 + r * 22;
          g.fillStyle = '#7a4c2c'; g.fillRect(dx, dy, 26, 19);
          g.fillStyle = '#946033'; g.fillRect(dx, dy, 26, 2);
          g.fillStyle = '#3a2314'; g.fillRect(dx, dy + 17, 26, 2);
          g.fillStyle = '#c9a86a'; g.fillRect(dx + 10, dy + 9, 7, 2);
          g.fillStyle = '#f2e6c8'; g.fillRect(dx + 4, dy + 6, 18, 6);
          g.fillStyle = '#5a3a22';
          g.fillRect(dx + 8, dy + 8, 1, 1); g.fillRect(dx + 11, dy + 8, 1, 1);
          g.fillRect(dx + 14, dy + 8, 1, 1); g.fillRect(dx + 17, dy + 8, 1, 1);
          g.fillRect(dx + 8, dy + 10, 1, 1); g.fillRect(dx + 12, dy + 10, 1, 1); g.fillRect(dx + 16, dy + 10, 1, 1);
        }
      }
      /* 위에 놓인 약초 다발 */
      g.fillStyle = '#4f6b38'; g.fillRect(16, 2, 2, 10);
      g.fillRect(24, 0, 2, 12); g.fillRect(32, 3, 2, 9);
      g.fillStyle = '#6c8c4c'; g.fillRect(18, 4, 6, 2); g.fillRect(26, 6, 6, 2);
      g.fillStyle = '#c9a86a'; g.fillRect(20, 10, 18, 2);
    } },
  /* ── 비밀 가구 : 별을 모으면 열린다 ── */
  snack: { w: 112, h: 78, solid: [98, 34], label: '가오나시 간식상',
    draw(g) {
      const W = 112, H = 78;
      g.fillStyle = 'rgba(28,14,8,.26)';
      g.beginPath(); g.ellipse(W / 2, H - 8, 52, 8, 0, 0, 7); g.fill();
      g.fillStyle = '#3d2015'; g.fillRect(16, 46, 12, 26); g.fillRect(W - 28, 46, 12, 26);
      g.fillStyle = '#7b462a'; g.fillRect(6, 34, W - 12, 16);
      g.fillStyle = '#8f5333'; g.fillRect(6, 34, W - 12, 3);
      g.fillStyle = '#3e1c11'; g.fillRect(6, 46, W - 12, 6);
      /* 접시 · 당고 · 과자 */
      g.fillStyle = '#e8dcc2';
      g.beginPath(); g.ellipse(34, 32, 18, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#f0c0cc'; g.beginPath(); g.arc(28, 27, 4, 0, 7); g.fill();
      g.fillStyle = '#f6f0dc'; g.beginPath(); g.arc(34, 27, 4, 0, 7); g.fill();
      g.fillStyle = '#bcd9a8'; g.beginPath(); g.arc(40, 27, 4, 0, 7); g.fill();
      g.fillStyle = '#e8dcc2';
      g.beginPath(); g.ellipse(78, 32, 20, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#d8a86a'; g.fillRect(68, 26, 9, 8); g.fillRect(79, 25, 10, 9);
      g.fillStyle = '#f2e2b8'; g.fillRect(69, 27, 7, 2); g.fillRect(80, 26, 8, 2);
      /* 찻잔 */
      g.fillStyle = '#efe2c8'; g.fillRect(96, 26, 9, 7);
      g.fillStyle = '#c9b795'; g.fillRect(96, 32, 9, 2);
    } },
  dragon: { w: 80, h: 98, solid: [52, 26], label: '하쿠의 용 인형',
    draw(g) {
      const W = 80, H = 98;
      g.fillStyle = 'rgba(28,14,8,.24)';
      g.beginPath(); g.ellipse(W / 2, H - 6, 30, 6, 0, 0, 7); g.fill();
      /* 꼬리 */
      g.fillStyle = '#3f7a6a';
      g.beginPath(); g.moveTo(58, 84); g.quadraticCurveTo(76, 78, 70, 60);
      g.lineTo(64, 64); g.quadraticCurveTo(66, 76, 54, 80); g.closePath(); g.fill();
      /* 몸통 */
      g.fillStyle = '#4f8f7c';
      g.beginPath(); g.ellipse(W / 2, 62, 25, 28, 0, 0, 7); g.fill();
      g.fillStyle = '#d9efd8';
      g.beginPath(); g.ellipse(W / 2, 66, 15, 20, 0, 0, 7); g.fill();
      /* 머리 */
      g.fillStyle = '#4f8f7c';
      g.beginPath(); g.ellipse(W / 2, 30, 22, 19, 0, 0, 7); g.fill();
      /* 뿔 · 수염 */
      g.fillStyle = '#d8c48a'; g.fillRect(28, 10, 5, 10); g.fillRect(48, 10, 5, 10);
      g.fillStyle = '#e8e0c0';
      g.beginPath(); g.moveTo(W / 2, 34); g.quadraticCurveTo(W / 2 - 22, 40, W / 2 - 26, 30);
      g.quadraticCurveTo(W / 2 - 14, 42, W / 2, 38); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(W / 2, 34); g.quadraticCurveTo(W / 2 + 22, 40, W / 2 + 26, 30);
      g.quadraticCurveTo(W / 2 + 14, 42, W / 2, 38); g.closePath(); g.fill();
      /* 눈 */
      g.fillStyle = '#1e2a26'; g.beginPath(); g.arc(32, 27, 3.4, 0, 7); g.fill();
      g.beginPath(); g.arc(48, 27, 3.4, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.fillRect(31, 25, 2, 2); g.fillRect(47, 25, 2, 2);
      g.fillStyle = '#c46a7a'; g.fillRect(36, 36, 8, 2);
    } },
  footbath: { w: 112, h: 74, solid: [98, 30], label: '온천 족욕통',
    draw(g) {
      const W = 112, H = 74;
      g.fillStyle = 'rgba(28,14,8,.26)';
      g.beginPath(); g.ellipse(W / 2, H - 7, 52, 8, 0, 0, 7); g.fill();
      /* 나무 통 */
      g.fillStyle = '#6b4527'; g.fillRect(8, 34, W - 16, 34);
      g.fillStyle = '#8a5c34'; g.fillRect(8, 34, W - 16, 4);
      g.fillStyle = '#4a2c18'; g.fillRect(8, 64, W - 16, 4);
      for (let x = 18; x < W - 10; x += 14) g.fillStyle = 'rgba(58,32,18,.5)', g.fillRect(x, 38, 1, 26);
      g.fillStyle = '#c9a86a'; g.fillRect(8, 42, W - 16, 3); g.fillRect(8, 56, W - 16, 3);
      /* 물 */
      g.fillStyle = '#7ec6c0';
      g.beginPath(); g.ellipse(W / 2, 35, 46, 8, 0, 0, 7); g.fill();
      g.fillStyle = '#a8e0d6';
      g.beginPath(); g.ellipse(W / 2 - 8, 33, 30, 4, 0, 0, 7); g.fill();
      /* 김이 피어오른다 */
      g.strokeStyle = 'rgba(232,246,240,.55)';
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.moveTo(32 + i * 22, 28);
        g.bezierCurveTo(26 + i * 22, 20, 40 + i * 22, 16, 32 + i * 22, 6);
        g.stroke();
      }
    } }
};

function drawFurn(g, f, sel) {
  const d = FURN[f.type];
  if (!d) return;
  g.save();
  g.translate(f.x, f.y);
  if (f.rot) g.rotate(f.rot * Math.PI / 2);
  g.translate(-d.w / 2, -d.h);
  d.draw(g);
  if (sel) {
    g.strokeStyle = 'rgba(255,224,130,.95)';
    g.lineWidth = 1.5;
    g.setLineDash([5, 4]);
    g.strokeRect(1, 1, d.w - 2, d.h - 2);
    g.setLineDash([]);
  }
  g.restore();
}
