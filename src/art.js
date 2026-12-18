/* 솜이 아지트 · 그림 도구
   - 스프라이트 불러오기 / 색조 변형 / 눈 감은 잠자리 / 얼굴 합성 / 누끼
   - 창밖 하늘 (낮·노을·밤 + 비·눈) 과 창틀
   - 가구 그림 */

const SPR = Object.create(null);      // id -> {img, cv, w, h, face}
const SPCACHE = new Map();


/* ── 몸·옷 안쪽의 투명 구멍 메우기 ──
   누끼(배경 지우기)나 도트 변환에서 밝은 옷·머리카락이 배경과 섞여
   실루엣 '안쪽'에 alpha 0 픽셀이 남는 경우가 있다. 바깥과 이어진 투명은 그대로 두고,
   바깥에서 닿지 않는(둘러싸인) 투명 픽셀만 주변 색으로 채운다. */
function fillInnerHoles(cv) {
  if (!cv || !cv.width || !cv.height) return 0;
  const W = cv.width, H = cv.height;
  const c = cv.getContext('2d');
  let img;
  try { img = c.getImageData(0, 0, W, H); } catch (e) { return 0; }
  const d = img.data;
  const trans = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) trans[i] = d[i * 4 + 3] < 40 ? 1 : 0;
  const seen = new Uint8Array(W * H);
  const stack = [];
  const push = (x, y) => { const i = y * W + x; if (trans[i] && !seen[i]) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W, y = (i - x) / W;
    if (x > 0) push(x - 1, y);
    if (x < W - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < H - 1) push(x, y + 1);
  }
  let filled = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!trans[i] || seen[i]) continue;
      let col = null;
      for (let r = 1; r <= 5 && !col; r++) {
        for (let dy = -r; dy <= r && !col; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const j = (ny * W + nx) * 4;
            if (d[j + 3] > 60) { col = [d[j], d[j + 1], d[j + 2]]; break; }
          }
        }
      }
      if (!col) col = [40, 30, 24];
      const j = i * 4;
      d[j] = col[0]; d[j + 1] = col[1]; d[j + 2] = col[2]; d[j + 3] = 255;
      filled++;
    }
  }
  if (filled) c.putImageData(img, 0, 0);
  return filled;
}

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
    /* hair : 머리카락 마스크(bitmap) — 옷색이 머리에 묻지 않게 variant() 가 쓴다 */
    SPR[id] = { img, w: d.w, h: d.h, face: d.face, hair: d.hair, pet: !!(d.pet || PET_IDS[id]), cv: null };
    jobs.push(job);
  });
  return Promise.all(jobs).then(() => {
    Object.keys(SPR).forEach((id) => {
      const s = SPR[id];
      const cv = mk(s.w, s.h);
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(s.img, 0, 0, s.w, s.h);
      fillInnerHoles(cv);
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
/* 머리카락 색 팔레트 : 그림 위쪽 띠에서 가장 많은 색 몇 가지 (정수리 색) */
function hairPaletteOf(s) {
  if (s.hpal) return s.hpal;
  let d = null;
  try { d = s.cv.getContext('2d').getImageData(0, 0, s.w, s.h).data; } catch (e) { d = null; }
  const bins = new Map();
  const bandH = Math.max(2, Math.round(s.h * 0.16));
  if (d) {
    for (let y = 0; y < bandH; y++) {
      for (let x = 0; x < s.w; x++) {
        const i = (y * s.w + x) * 4;
        if (d[i + 3] < 60) continue;
        if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 225) continue;
        const key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
        const e = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
        e.n++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2];
        bins.set(key, e);
      }
    }
  }
  const pal = [...bins.values()].sort((a, b) => b.n - a.n).slice(0, 3)
    .map((e) => [Math.round(e.r / e.n), Math.round(e.g / e.n), Math.round(e.b / e.n)]);
  s.hpal = pal;
  return pal;
}
function nearHair(s, r, g, b, tol) {
  const pal = hairPaletteOf(s);
  const t = tol || 40;
  for (const q of pal) {
    const dr = r - q[0], dg = g - q[1], db = b - q[2];
    if (dr * dr + dg * dg + db * db < t * t) return true;
  }
  return false;
}
/* ── 머리 마스크 보정 ──
   저장된 마스크는 얼굴 옆 그늘진 긴 머리 끝단을 조금 놓친다. 놓친 픽셀은 옷색으로 물들고
   머리색을 바꿔도 원래 색이 남는다. 그래서 마스크에서 이어진 머리카락 픽셀을
   (같은 색 계열 + 이웃한 머리카락과 비슷한 색) 조건으로 이어 붙여 마스크를 완성한다. */
function fullHairMask(id) {
  const s = SPR[id];
  if (s.fmask !== undefined) return s.fmask;
  const base = hairMaskOf(id);
  if (!base || !s.cv) { s.fmask = base; return base; }
  let d = null;
  try { d = s.cv.getContext('2d').getImageData(0, 0, s.w, s.h).data; } catch (e) { d = null; }
  if (!d) { s.fmask = base; return base; }
  const W = s.w, H = s.h;
  const m = base.slice();
  const ylim = Math.round(H * 0.88);
  const dist2 = (i, x, y) => {
    const dr = d[i] - d[(y * W + x) * 4], dg = d[i + 1] - d[(y * W + x) * 4 + 1], db = d[i + 2] - d[(y * W + x) * 4 + 2];
    return dr * dr + dg * dg + db * db;
  };
  /* 얼굴 상자 둘레에 붙은 머리카락(앞머리·옆머리)은 저장된 마스크가 얼굴 원을 비우면서 빠졌다.
     피부·눈이 아닌 머리색 픽셀은 여기서 먼저 채워 넣는다. */
  if (Array.isArray(s.face) && s.face.length === 4) {
    const f = s.face;
    const pad = Math.max(4, Math.round((f[2] - f[0]) * 0.10));
    for (let y = Math.max(0, f[1] - pad); y < Math.min(H, f[3] + pad); y++) {
      for (let x = Math.max(0, f[0] - pad); x < Math.min(W, f[2] + pad); x++) {
        const i = (y * W + x) * 4;
        if (d[i + 3] < 40) continue;
        if (isSkin(d[i], d[i + 1], d[i + 2])) continue;
        if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 225) continue;
        if (!nearHair(s, d[i], d[i + 1], d[i + 2], 62)) continue;
        m[y * W + x] = 1;
      }
    }
  }
  /* 얼굴 둘레 머리카락의 '그늘진 결'은 색이 어두워 위 규칙에 걸리지 않는다.
     이미 머리로 잡힌 픽셀에서 3칸까지만(피부를 건너뛰지 못한다) 같은 색 계열을 이어 붙인다. */
  if (Array.isArray(s.face) && s.face.length === 4) {
    const pal0 = hairPaletteOf(s)[0];
    if (pal0) {
      const hsl0 = rgb2hsl(pal0[0], pal0[1], pal0[2]);
      const f = s.face;
      const pad = Math.max(4, Math.round((f[2] - f[0]) * 0.12));
      const x0 = Math.max(0, f[0] - pad), x1 = Math.min(W, f[2] + pad);
      const y0 = Math.max(0, f[1] - pad), y1 = Math.min(H, f[3] + pad);
      let frontier = [];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (m[y * W + x]) frontier.push(y * W + x);
      for (let depth = 0; depth < 3 && frontier.length; depth++) {
        const next = [];
        for (const i of frontier) {
          const x = i % W, y = (i - x) / W;
          for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
            if (nx < x0 || ny < y0 || nx >= x1 || ny >= y1) continue;
            const j = ny * W + nx;
            if (m[j]) continue;
            const k = j * 4;
            if (d[k + 3] < 40) continue;
            const r = d[k], g = d[k + 1], b = d[k + 2];
            if (isSkin(r, g, b)) continue;
            if (r > 235 && g > 235 && b > 225) continue;
            const q = rgb2hsl(r, g, b);
            let dh = Math.abs(q[0] - hsl0[0]);
            dh = Math.min(dh, 360 - dh);
            if (q[1] < 0.26 || dh > 26 || q[2] > 0.66) continue;
            m[j] = 1;
            next.push(j);
          }
        }
        frontier = next;
      }
    }
  }
  const stack = [];
  for (let i = 0; i < m.length; i++) if (m[i]) stack.push(i);
  while (stack.length) {
    const i = stack.pop();
    const x = i % W, y = (i - x) / W;
    const nb = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
    for (const [nx, ny] of nb) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= ylim) continue;
      const j = ny * W + nx;
      if (m[j]) continue;
      const k = j * 4;
      if (d[k + 3] < 40) continue;
      if (d[k] > 235 && d[k + 1] > 235 && d[k + 2] > 225) continue;
      if (!nearHair(s, d[k], d[k + 1], d[k + 2], 46)) continue;
      /* 이웃한 머리카락과 색이 크게 다르면(옷단·리본) 붙이지 않는다 */
      const mj = m[y * W + nx] ? [nx, y] : (nx === x ? [x, ny] : null);
      if (!mj) continue;
      if (dist2(k, mj[0], mj[1]) > 40 * 40) continue;
      m[j] = 1; stack.push(j);
    }
  }
  s.fmask = m;
  return m;
}
function tint(r, g, b, hue) {
  const hsl = rgb2hsl(r, g, b);
  const sat = Math.max(0.3, Math.min(0.72, hsl[1] * 1.05 + 0.16));
  const rgb = hslToRgb(((hue % 360) + 360) % 360, sat, hsl[2]);
  return rgb;
}
/* ── 부위별 색 : 머리 / 옷 / 구두 ──
   · 머리 : 저장된 머리 마스크(둘레 보정 포함) 픽셀만
   · 옷   : 턱선 아래 ~ 발목 위의 옷(원피스·셔츠·바지) 픽셀만 — 구두·양말·피부·머리는 건드리지 않는다
   · 구두 : 발끝 띠(아래 8%) 안의 신발 픽셀만 — 옷색이 구두를 물들이지 않는다
   이렇게 하면 화면에서 고른 부위와 실제로 바뀌는 부위가 정확히 같아진다. */
function shoeTopOf(s) {
  if (s.shoeTop !== undefined) return s.shoeTop;
  /* 발끝 띠 : 스프라이트 높이의 아래 8% (196px 기준 약 16px) */
  s.shoeTop = Math.round(s.h * 0.918);
  return s.shoeTop;
}
function variant(id, hairHue, outfitHue, shoeHue) {
  const key = id + '|' + hairHue + '|' + outfitHue + '|' + shoeHue;
  if (SPCACHE.has(key)) return SPCACHE.get(key);
  const s = SPR[id];
  const cv = mk(s.w, s.h);
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(s.cv, 0, 0);
  const mask = fullHairMask(id);
  const chin = s.face ? s.face[3] : s.h * 0.55;
  const shoeTop = shoeTopOf(s);
  const img = c.getImageData(0, 0, s.w, s.h);
  const d = img.data;
  const color = (hue, r, g, b, satMin) => {
    const hsl = rgb2hsl(r, g, b);
    const h = ((hue % 360) + 360) % 360;
    /* 흰 천(원피스·운동화)도 고른 색으로 물든다 : 아주 옅게 색을 입혀 음영은 남긴다 */
    if (hsl[1] < 0.13) {
      if (hsl[2] < 0.55) return null;              /* 회색 그림자·검정은 그대로 */
      return hslToRgb(h, 0.34, Math.max(0.42, Math.min(0.9, hsl[2] * 0.95)));
    }
    if (hsl[1] < 0.16 || hsl[2] < 0.14 || hsl[2] > 0.985) return null;
    return hslToRgb(h, Math.max(satMin, Math.min(0.8, hsl[1])), hsl[2]);
  };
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
      /* 마스크가 놓친 머리카락 픽셀에는 옷·구두색을 입히지 않는다 */
      if (nearHair(s, r, g, b, 34)) continue;
      if (y >= shoeTop) {
        /* 발끝 띠 = 구두. 흰 양말·운동화의 흰 부분은 그대로 둔다 */
        if (shoeHue === null) continue;
        const rgb = color(shoeHue, r, g, b, 0.3);
        if (!rgb) continue;
        d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
        continue;
      }
      if (outfitHue === null) continue;
      const rgb = color(outfitHue, r, g, b, 0.32);
      if (!rgb) continue;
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
      fillInnerHoles(cv);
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
  const cv = variant(id, prof.hair === undefined ? null : prof.hair, prof.outfit === undefined ? null : prof.outfit, prof.shoe === undefined ? null : prof.shoe);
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
    fillInnerHoles(cv);
    rec.cv = cv; rec.w = img.width; rec.h = img.height;
  };
  img.src = src;
  return rec;
}

/* ── 뒤통수(뒤 방향) 그림 ──
   · 앞모습의 얼굴을 지우고 뒤에서 본 머리(두상)를 다시 그린다.
   · 납작한 원형 패치 대신 머리 실루엣을 따라 둥근 볼륨(위는 밝고 아래·가장자리는 어둡게)과
     은은한 머릿결·가운데 가르마가 부드럽게 이어지게 그린다.
   · 얼굴 상자(face)가 있는 그림 : 얼굴 전면부를 머리색으로 덮고 실루엣 안쪽만 채운다.
   · 얼굴 상자가 없는 그림(사진 누끼·동물 등) : 실루엣에서 머리 꼭대기 ~ 목(가장 좁은 줄)을 찾아 덮는다.
   · 몸색은 아래 띠에서 '가장 많은 색'(모드)으로 뽑는다 → 배 가운데 장식(숯검댕이의 노란 별사탕)에 물들지 않는다. */
/* 동물·정령 캐릭터 : 흰색이 옷깃이 아니라 털·눈이라 뒤통수에서도 덮어야 한다 */
const PET_IDS = { soot: 1, dalgu: 1, koko: 1, fubao: 1, chiikawa: 1, hachiware: 1, usagi: 1,
  /* v26(11) */ hamzzi: 1, tokki: 1, nyangi: 1, ppiyak: 1, gongryong: 1 };
/* ── 동물·정령의 뒷모습 ──
   얼굴(눈·코·입)만 털색으로 지우고 몸·귀·무늬는 그대로 둔다.
   사람처럼 두상을 다시 그리지 않아 색이 번지거나 뭉개지지 않는다. */
const PETBACK = new Map();
function petBack(spr) {
  if (PETBACK.has(spr.cv)) return PETBACK.get(spr.cv);
  const src = spr.cv, W = src.width, H = src.height;
  const out = mk(W, H);
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(src, 0, 0);
  let data = null;
  try { data = src.getContext('2d').getImageData(0, 0, W, H).data; } catch (e) { data = null; }
  const mkRes = () => { const r = { cv: out, w: W, h: H, face: null, noFlip: true, facing: 'right' }; PETBACK.set(spr.cv, r); return r; };
  if (!data) return mkRes();
  /* 털색 : 얼굴 바로 위쪽에서 가장 많은 색 */
  const box = Array.isArray(spr.face) && spr.face.length === 4 ? spr.face : null;
  const bx0 = box ? box[0] : W * 0.2, by0 = box ? box[1] : H * 0.2;
  const bx1 = box ? box[2] : W * 0.8, by1 = box ? box[3] : H * 0.6;
  const fw = Math.max(6, bx1 - bx0), fh = Math.max(6, by1 - by0);
  const sampleY0 = Math.max(0, by0 - fh * 0.55), sampleY1 = Math.max(1, by0 + fh * 0.10);
  const bins = new Map();
  for (let y = Math.round(sampleY0); y < Math.round(sampleY1); y++) {
    for (let x = Math.round(bx0 - fw * 0.2); x < Math.round(bx1 + fw * 0.2); x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = (y * W + x) * 4;
      if (data[i + 3] < 150) continue;
      const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      const e = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      e.n++; e.r += data[i]; e.g += data[i + 1]; e.b += data[i + 2];
      bins.set(key, e);
    }
  }
  let best = null;
  bins.forEach((e) => { if (!best || e.n > best.n) best = e; });
  const fur = best ? [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)] : [240, 240, 240];
  const img = c.getImageData(0, 0, W, H);
  const d = img.data;
  if (box) {
    /* 얼굴 상자 안쪽 타원을 털색으로 (가장자리는 2px 부드럽게) */
    const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
    const rx = (fw / 2) * 1.02, ry = (fh / 2) * 1.04;
    for (let y = Math.max(0, Math.floor(cy - ry - 2)); y <= Math.min(H - 1, Math.ceil(cy + ry + 2)); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx - 2)); x <= Math.min(W - 1, Math.ceil(cx + rx + 2)); x++) {
        const i = (y * W + x) * 4;
        if (d[i + 3] < 40) continue;
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        const nrr = Math.sqrt(nx * nx + ny * ny);
        if (nrr > 1.14) continue;
        const a = nrr < 1.0 ? 1 : Math.max(0, (1.14 - nrr) / 0.14);
        d[i] = Math.round(d[i] * (1 - a) + fur[0] * a);
        d[i + 1] = Math.round(d[i + 1] * (1 - a) + fur[1] * a);
        d[i + 2] = Math.round(d[i + 2] * (1 - a) + fur[2] * a);
      }
    }
    /* 얼굴 자리의 은은한 그늘 : 위는 살짝 밝게, 아래는 살짝 어둡게 */
    for (let y = Math.round(cy - ry); y <= Math.min(H - 1, Math.round(cy + ry)); y++) {
      for (let x = Math.round(cx - rx); x <= Math.min(W - 1, Math.round(cx + rx)); x++) {
        const i = (y * W + x) * 4;
        if (d[i + 3] < 120) continue;
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        if (nx * nx + ny * ny > 0.95) continue;
        const f = 1.005 - 0.035 * ((ny + 2) / 2);
        d[i] = Math.min(255, Math.round(d[i] * f));
        d[i + 1] = Math.min(255, Math.round(d[i + 1] * f));
        d[i + 2] = Math.min(255, Math.round(d[i + 2] * f));
      }
    }
  } else {
    /* 얼굴 상자가 없는 정령(숯검댕이) : 머리~눈 높이를 털색으로 덮되 장식(노란 별사탕)은 남긴다 */
    const ylim = Math.round(H * 0.88);
    const dist2 = (r, g, b) => (r - fur[0]) * (r - fur[0]) + (g - fur[1]) * (g - fur[1]) + (b - fur[2]) * (b - fur[2]);
    for (let y = 0; y < ylim; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (d[i + 3] < 40) continue;
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
        if (mx - mn > 46 && dist2(d[i], d[i + 1], d[i + 2]) > 55 * 55) continue;
        const t = y / Math.max(1, ylim);
        const f = 1.08 - 0.22 * t;
        d[i] = Math.min(255, Math.round(fur[0] * f));
        d[i + 1] = Math.min(255, Math.round(fur[1] * f));
        d[i + 2] = Math.min(255, Math.round(fur[2] * f));
      }
    }
  }
  c.putImageData(img, 0, 0);
  return mkRes();
}

const BACKCACHE = new Map();
function backOf(spr, hair) {
  if (!spr || !spr.cv) return spr;
  /* 동물·정령은 얼굴만 지우는 전용 뒷모습 */
  if (spr.pet) return petBack(spr);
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
  const px = (x, y) => {
    if (!data) return null;
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    const i = (y * W + x) * 4;
    return data[i + 3] > 40 ? [data[i], data[i + 1], data[i + 2]] : null;
  };
  /* 띠 안에서 가장 많은 색(모드) : 평균과 달리 작은 무늬(별사탕·리본)에 휘둘리지 않는다 */
  const modeColor = (x0, y0, w, h) => {
    if (!data) return [44, 34, 26];
    const x1 = Math.min(W, Math.round(x0 + w)), y1 = Math.min(H, Math.round(y0 + h));
    const bins = new Map();
    for (let y = Math.max(0, Math.round(y0)); y < y1; y++) {
      for (let x = Math.max(0, Math.round(x0)); x < x1; x++) {
        const i = (y * W + x) * 4;
        if (data[i + 3] < 150) continue;
        const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
        const e = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
        e.n++; e.r += data[i]; e.g += data[i + 1]; e.b += data[i + 2];
        bins.set(key, e);
      }
    }
    let best = null;
    bins.forEach((e) => { if (!best || e.n > best.n) best = e; });
    return best ? [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)] : [44, 34, 26];
  };
  /* 머리색 : 그림 맨 위 띠 (셀카면 사진 위쪽 머리색) */
  const band = modeColor(W * 0.24, 0, W * 0.52, Math.max(2, H * 0.11));
  /* 몸색 : 아래쪽 띠에서 가장 많은 색 (배 가운데 별사탕·무늬는 소수라 뽑히지 않는다) */
  const body = modeColor(W * 0.10, H * 0.60, W * 0.80, H * 0.28);
  const col = hair ? band : body;
  const pet = !!spr.pet;
  /* ── 실루엣 줄 계산 : 줄마다 왼·오른 끝 ── */
  const rowW = new Array(H).fill(0), rowMin = new Array(H).fill(-1), rowMax = new Array(H).fill(-1);
  for (let y = 0; y < H; y++) {
    let x0 = -1, x1 = -1;
    for (let x = 0; x < W; x++) {
      if (px(x, y)) { if (x0 < 0) x0 = x; x1 = x; }
    }
    rowMin[y] = x0; rowMax[y] = x1;
    rowW[y] = x0 < 0 ? 0 : x1 - x0 + 1;
  }
  let headTop = 0;
  while (headTop < H && rowW[headTop] === 0) headTop++;
  let widest = 0, wideY = headTop;
  for (let y = headTop; y < Math.min(H, headTop + H * 0.42); y++) {
    if (rowW[y] > widest) { widest = rowW[y]; wideY = y; }
  }
  let useCircle = false;
  let cx, cy, rxc, ryc, fw, fh, headBot;
  if (Array.isArray(spr.face) && spr.face.length === 4) {
    const fx0 = spr.face[0], fy0 = spr.face[1], fx1 = spr.face[2], fy1 = spr.face[3];
    const fw0 = Math.max(6, fx1 - fx0), fh0 = Math.max(6, fy1 - fy0);
    const R = Math.max(8, Math.min(W * 0.46, Math.max(fw0, fh0) * 0.63)) + 1.2;
    cx = clamp(fx0 + fw0 / 2, R + 1, W - R - 1);
    cy = clamp(fy0 + fh0 / 2 - fh0 * 0.02, R * 0.72 + 1, H - R - 1);
    rxc = R; ryc = R; fw = R * 2; fh = R * 2;
    headTop = Math.max(0, Math.round(cy - R - 1));
    headBot = Math.min(H - 1, Math.round(cy + R + 1));
    useCircle = true;
  } else {
    let neckY = Math.round(headTop + H * 0.34);
    for (let y = wideY; y < Math.min(H, wideY + H * 0.42); y++) {
      if (rowW[y] > 0 && rowW[y] < widest * 0.58) { neckY = y; break; }
    }
    neckY = Math.min(neckY, Math.round(headTop + H * 0.44));
    if (neckY <= wideY) neckY = Math.round(wideY + H * 0.10);
    headBot = Math.max(headTop + 6, Math.min(H - 1, neckY + 2));
    /* 동물·정령은 눈이 몸통 가운데까지 내려오므로 조금 더 아래까지 덮는다 */
    if (pet) headBot = Math.max(headBot, Math.min(H - 1, Math.round(headTop + H * 0.74)));
    cx = (rowMin[wideY] + rowMax[wideY]) / 2;
    fw = widest; fh = Math.max(6, headBot - headTop);
    rxc = fw / 2 + 1; ryc = Math.max(fh / 2 + 1, 6);
    cy = (headTop + headBot) / 2;
  }
  /* ── 턱선·목선 위로 엄격히 제한 ──
     headBot 이 흰 셔츠 깃·목 아래까지 내려가면 턱 밑 셔츠 위에 갈색 삼각형이 번진다.
     얼굴 상자(face)가 있으면 그 아래 끝(턱선)을, 없으면 headTop + H*0.35 를 한계로 둔다. */
  const faceBox = (Array.isArray(spr.face) && spr.face.length === 4) ? spr.face : null;
  const chinY = faceBox ? Math.round(faceBox[3]) : Math.round(headTop + H * 0.35);
  if (!pet) headBot = Math.min(headBot, Math.max(headTop + Math.round(H * 0.18), chinY));
  const img = c.getImageData(0, 0, W, H);
  const d = img.data;
  const whiteish = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) < 16 && Math.min(r, g, b) > 196;
  const dist2 = (r, g, b, q) => (r - q[0]) * (r - q[0]) + (g - q[1]) * (g - q[1]) + (b - q[2]) * (b - q[2]);
  const hairLike = (r, g, b) => dist2(r, g, b, col) < 74 * 74;
  /* 얼굴 안쪽 중심부(눈·눈썹·입) : 머리색이 어두우면 까만 눈·눈썹도 hairLike 에 걸린다.
     여기서는 예외를 두지 않고 불투명하게 두상 색으로 덮어 뒤통수 너머로 절대 비치지 않게 한다. */
  const inCore = (x, y) => {
    if (faceBox) {
      const mx = (faceBox[2] - faceBox[0]) * 0.10, my = (faceBox[3] - faceBox[1]) * 0.08;
      if (x > faceBox[0] + mx && x < faceBox[2] - mx && y > faceBox[1] + my && y < faceBox[3] - my) return true;
    }
    const nx = (x - cx) / Math.max(1, rxc), ny = (y - cy) / Math.max(1, ryc);
    return Math.abs(nx) < 0.62 && ny > -0.62 && ny < 0.72;
  };
  const spanY = Math.max(1, headBot - headTop);
  /* ── 1단계 : 얼굴을 지우고 두상(둥근 볼륨)을 칠한다 ── */
  for (let y = Math.max(0, Math.floor(headTop)); y <= Math.min(H - 1, Math.ceil(headBot)); y++) {
    const x0 = rowMin[y], x1 = rowMax[y];
    if (x0 < 0) continue;
    const ty = (y - headTop) / spanY;                 /* 0 위 → 1 아래 */
    for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] < 40) continue;
      const nx = (x - cx) / Math.max(1, rxc), ny = (y - cy) / Math.max(1, ryc);
      const nrr = Math.sqrt(nx * nx + ny * ny);
      if (useCircle && nrr > 1.03) continue;
      /* 사람 캐릭터의 흰 깃(옷깃)만 목선 바로 아래 얇은 띠에서 남긴다
         (동물·정령은 흰색이 털·눈이라 그대로 덮어 뒤통수를 만든다)
         headBot 이 턱선 위로 제한된 뒤로는 깃이 두상 안에 들어오지 않으므로,
         흰색 예외는 최소한만 둔다 (턱 밑에 흰 줄이 남지 않게) */
      if (!pet && whiteish(d[i], d[i + 1], d[i + 2]) && y > headBot - fh * 0.03) continue;
      /* 동물의 귀(검은 판다 귀 등) : 머리 위쪽에서 털색과 뚜렷이 다른 픽셀은 남긴다 */
      if (pet && y < headTop + H * 0.30) {
        const dr = d[i] - col[0], dg = d[i + 1] - col[1], dbb = d[i + 2] - col[2];
        if (dr * dr + dg * dg + dbb * dbb > 70 * 70) continue;
      }
      if (!useCircle && !pet && !inCore(x, y) && hairLike(d[i], d[i + 1], d[i + 2])) continue;
      /* 동물·정령의 장식(숯검댕이의 노란 별사탕 등)은 덮지 않는다 */
      if (pet && !useCircle) {
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
        if (mx - mn > 46 && dist2(d[i], d[i + 1], d[i + 2], col) > 55 * 55) continue;
      }
      /* 볼륨 음영 : 위는 밝고 아래로 갈수록 어둡게 + 가장자리로 갈수록 살짝 어둡게 */
      let f = 1.13 - 0.30 * ty;
      f -= 0.17 * Math.max(0, (nrr - 0.55) / 0.45);
      /* 왼쪽 위에서 비치는 은은한 하이라이트 */
      const hx = nx + 0.30, hy = ny + 0.46;
      f += 0.10 * Math.max(0, 1 - (hx * hx + hy * hy) / 0.34);
      const tr = Math.min(255, Math.round(col[0] * f));
      const tg = Math.min(255, Math.round(col[1] * f));
      const tb = Math.min(255, Math.round(col[2] * f));
      /* 머리카락이던 자리는 조금 덜 덮어 머릿결이 부드럽게 이어지게 한다.
         테두리 가까이는 원래 그림에 서서히 섞어 칠한 자리의 경계선이 보이지 않게 한다 */
      let w = (hairLike(d[i], d[i + 1], d[i + 2]) && !inCore(x, y)) ? 0.52 : 1;
      if (useCircle) w *= clamp((1.03 - nrr) / 0.13, 0, 1);
      d[i] = Math.round(d[i] * (1 - w) + tr * w);
      d[i + 1] = Math.round(d[i + 1] * (1 - w) + tg * w);
      d[i + 2] = Math.round(d[i + 2] * (1 - w) + tb * w);
    }
  }
  /* ── 2단계 : 머릿결 · 가운데 가르마 · 정수리 광 ── */
  for (let y = Math.max(0, Math.floor(headTop)); y <= Math.min(H - 1, Math.ceil(headBot)); y++) {
    const x0 = rowMin[y], x1 = rowMax[y];
    if (x0 < 0) continue;
    for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] < 120) continue;
      const nx = (x - cx) / Math.max(1, rxc), ny = (y - cy) / Math.max(1, ryc);
      if (useCircle && nx * nx + ny * ny > 1.0) continue;
      if (!hairLike(d[i], d[i + 1], d[i + 2])) continue;
      /* 가는 머릿결 : 세로로 흐르는 은은한 밝고 어두운 결 (동물은 매끈한 털이라 넣지 않는다) */
      if (pet) continue;
      const s = (x * 7 + y * 3) % 23;
      if (s === 0) {
        d[i] = Math.min(255, Math.round(d[i] * 1.07) + 2);
        d[i + 1] = Math.min(255, Math.round(d[i + 1] * 1.07) + 2);
        d[i + 2] = Math.min(255, Math.round(d[i + 2] * 1.07) + 2);
      } else if (s === 11) {
        d[i] = Math.round(d[i] * 0.94); d[i + 1] = Math.round(d[i + 1] * 0.94); d[i + 2] = Math.round(d[i + 2] * 0.94);
      }
    }
  }
  /* 가운데 가르마 : 아주 옅게, 위에서 아래로 */
  const pcx = Math.round(cx);
  for (let y = headTop + Math.round(fh * 0.10); y < headBot - Math.round(fh * 0.06); y++) {
    if (y < 0 || y >= H) continue;
    const i = (y * W + pcx) * 4;
    if (d[i + 3] > 120) {
      d[i] = Math.round(d[i] * 0.955); d[i + 1] = Math.round(d[i + 1] * 0.955); d[i + 2] = Math.round(d[i + 2] * 0.955);
    }
  }
  /* 정수리의 둥근 광 : 머리 위쪽에 부드러운 밝은 띠 */
  const glowY = headTop + fh * 0.20, glowX = cx - fw * 0.10;
  for (let y = Math.max(0, Math.round(glowY - fh * 0.14)); y <= Math.min(H - 1, Math.round(glowY + fh * 0.14)); y++) {
    for (let x = Math.max(0, Math.round(glowX - fw * 0.30)); x <= Math.min(W - 1, Math.round(glowX + fw * 0.30)); x++) {
      const i = (y * W + x) * 4;
      if (d[i + 3] < 120) continue;
      const ex = (x - glowX) / (fw * 0.30), ey = (y - glowY) / (fh * 0.14);
      const e2 = ex * ex + ey * ey;
      if (e2 > 1) continue;
      const a = 0.16 * (1 - e2);
      d[i] = Math.min(255, Math.round(d[i] + 255 * a * (col[0] / 255) * 0.9));
      d[i + 1] = Math.min(255, Math.round(d[i + 1] + 255 * a * (col[1] / 255) * 0.9));
      d[i + 2] = Math.min(255, Math.round(d[i + 2] + 255 * a * (col[2] / 255) * 0.9));
    }
  }
  /* 목덜미 그늘 : 머리 아래쪽을 살짝 가라앉힌다 */
  for (let y = headBot - Math.round(fh * 0.20); y <= headBot; y++) {
    if (y < 0 || y >= H) continue;
    const al = Math.max(0, (y - (headBot - fh * 0.20)) / Math.max(1, fh * 0.20)) * 0.16;
    for (let x = Math.round(cx - fw * 0.42); x <= Math.round(cx + fw * 0.42); x++) {
      if (x < 0 || x >= W) continue;
      const i = (y * W + x) * 4;
      if (d[i + 3] > 120) { d[i] = Math.round(d[i] * (1 - al)); d[i + 1] = Math.round(d[i + 1] * (1 - al)); d[i + 2] = Math.round(d[i + 2] * (1 - al)); }
    }
  }
  c.putImageData(img, 0, 0);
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
const BOT_HAIR = { haku: 1, chihiro: 1, lin: 1, soot: 1, dalgu: 1, koko: 1, fubao: 1, chiikawa: 1, hachiware: 1, usagi: 1 };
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
  fillInnerHoles(out);
  return out;
}

/* ── 얼굴 합성 : 사진 얼굴을 SD 얼굴 자리에 (adj 로 위치·크기 미세 조정) ──
   얼굴 자리를 머리 전체를 덮는 크고 둥근 원으로 넓혀서(16267 빨간 원처럼)
   답답하지 않게 사진 얼굴이 들어간다. */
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
  const f = s.face || [s.w * 0.18, s.h * 0.28, s.w * 0.82, s.h * 0.54];
  const fx0 = f[0], fy0 = f[1], fw0 = f[2] - f[0], fh0 = f[3] - f[1];
  /* 크고 둥근 얼굴 원 : 얼굴 상자보다 1.26배 넓게, 머리 한가운데에 */
  const R = Math.max(8, Math.min(s.w * 0.46, Math.max(fw0, fh0) * 0.63));
  let cx = fx0 + fw0 / 2, cy = fy0 + fh0 / 2 - fh0 * 0.02;
  cx = clamp(cx, R + 1, s.w - R - 1);
  cy = clamp(cy, R * 0.72 + 1, s.h - R - 1);
  const side = Math.round(R * 2);
  const fx = Math.round(cx - R), fy = Math.round(cy - R), fw = side, fh = side;
  /* 사진에서 얼굴만 정사각으로 (얼굴은 보통 가운데, 눈은 위쪽 1/3) */
  const base = Math.min(photo.width, photo.height) * 0.66;
  const pside = Math.max(12, Math.min(photo.width, photo.height, Math.round(base / zoom)));
  const freeX = Math.max(0, photo.width - pside);
  const freeY = Math.max(0, photo.height - pside);
  const sx0 = clamp(freeX / 2 + ox * freeX * 0.45, 0, freeX);
  const sy0 = clamp(photo.height * 0.15 + oy * photo.height * 0.34, 0, freeY);
  const tmp = mk(fw, fh);
  const tc = tmp.getContext('2d');
  tc.imageSmoothingEnabled = true;
  tc.imageSmoothingQuality = 'high';
  tc.drawImage(photo, sx0, sy0, pside, pside, 0, 0, fw, fh);
  /* 살색 보정 + 팔레트 정리 (도트 느낌) */
  const idata = tc.getImageData(0, 0, fw, fh);
  const d = idata.data;
  const sc = s.cv.getContext('2d');
  const sdraw = sc.getImageData(fx0, fy0, fw0, fh0).data;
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
  /* 둥근 원 테두리 : 가장자리만 부드럽게 사라진다 */
  tc.globalCompositeOperation = 'destination-in';
  const gr = tc.createRadialGradient(fw / 2, fh / 2, fw * 0.34, fw / 2, fh / 2, fw * 0.50);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.80, 'rgba(0,0,0,1)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  tc.fillStyle = gr;
  tc.beginPath(); tc.arc(fw / 2, fh / 2, fw * 0.50, 0, 7); tc.fill();
  tc.globalCompositeOperation = 'source-over';
  c.drawImage(tmp, fx, fy);
  /* 얼굴 결 그림자 */
  c.save();
  c.globalAlpha = 0.10;
  c.strokeStyle = '#5a3a22';
  c.lineWidth = 1;
  c.beginPath();
  c.arc(cx, cy, R - 0.5, 0, 7);
  c.stroke();
  c.restore();
  fillInnerHoles(cv);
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

/* ══════════ 가구 (2.5D · 0°/90°/180°/270° 회전 대응) ══════════
   빛은 왼쪽 위에서 온다고 보고, 모든 가구를
   [바닥 그림자 → 옆면 → 윗면 → 앞면 → 디테일] 순서로 그린다.
   회전해도 그림을 돌리지 않고 각 방향의 앞·옆·뒷면을 다시 그리므로
   뒤집히거나 눕지 않는다. */

function fShadow(g, cx, y, rx, ry, a) {
  g.fillStyle = 'rgba(26,13,7,' + (a === undefined ? 0.26 : a) + ')';
  g.beginPath(); g.ellipse(cx, y, rx, ry, 0, 0, 7); g.fill();
}

/* 몸통 : 윗면(밝음) + 앞면(중간) + 옆면(어두움) + 위 테두리 하이라이트
   dir 0 : 앞면, 옆면은 오른쪽 / dir 2 : 뒷면, 옆면은 오른쪽
   dir 1 : 오른쪽 면이 앞, 옆면은 왼쪽 / dir 3 : 왼쪽 면이 앞, 옆면은 오른쪽 */
function fBody(g, W, H, dir, c) {
  const dep = c.dep === undefined ? 9 : c.dep;
  const x0 = c.x0 === undefined ? 3 : c.x0;
  const x1 = c.x1 === undefined ? W - 3 : c.x1;
  const y1 = c.y1 === undefined ? H - 3 : c.y1;
  const y0 = c.y0 === undefined ? 9 : c.y0;
  const w = x1 - x0, h = y1 - y0;
  const sideRight = (dir === 0 || dir === 2);
  /* 옆면 (빛 반대쪽은 더 어둡게) */
  g.fillStyle = c.side || qshade(c.front, -0.30);
  if (sideRight) g.fillRect(x0 + w - dep, y0 + 2, dep, h - 2);
  else g.fillRect(x0, y0 + 2, dep, h - 2);
  /* 윗면 : 뒤쪽으로 살짝 물러난 사각형 */
  g.fillStyle = c.top || qshade(c.front, 0.22);
  g.beginPath();
  g.moveTo(x0 + 2, y0 - 2);
  g.lineTo(x1 - 2, y0 - 2);
  g.lineTo(x1, y0 + 2);
  g.lineTo(x0, y0 + 2);
  g.closePath(); g.fill();
  g.fillStyle = c.topEdge || qshade(c.front, 0.36);
  g.fillRect(x0 + 2, y0 - 2, w - 4, 1);
  /* 앞면 */
  const fx = sideRight ? x0 : x0 + dep;
  const fw = w - dep;
  const fg = g.createLinearGradient(0, y0, 0, y1);
  fg.addColorStop(0, c.front);
  fg.addColorStop(1, c.frontDark || qshade(c.front, -0.18));
  g.fillStyle = fg;
  g.fillRect(fx, y0 + 2, fw, h - 2);
  /* 앞면 윗 테두리 · 옆면 경계 */
  g.fillStyle = c.edge || 'rgba(255,236,200,.30)';
  g.fillRect(fx, y0 + 2, fw, 1);
  g.fillStyle = 'rgba(20,10,5,.28)';
 g.fillRect(sideRight ? fx + fw : fx - 1, y0 + 2, 1, h - 2);
  return { x: fx, y: y0 + 2, w: fw, h: h - 2 };
}

/* '#rrggbb' 밝기 조절 */
function qshade(hex, k) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
}

const FURN = {
  cushion: { w: 96, h: 64, solid: [70, 30], label: '방석',
    draw(g, dir) {
      const W = 96, H = 64, cx = W / 2;
      const dep = 10;
      fShadow(g, cx + 3, H - 6, 42, 8, 0.24);
      /* 옆면(두께) : 앞쪽이 두껍고 뒤쪽이 얇다 */
      const band = dir === 2 ? 6 : dep;
      g.fillStyle = '#4f3364';
      g.beginPath();
      g.ellipse(cx, H - 16, 44, 13, 0, 0, 7); g.fill();
      g.fillStyle = '#5f4078';
      g.beginPath();
      g.ellipse(cx, H - 18, 44, 12, 0, 0, 7); g.fill();
      /* 윗면 */
      const gr = g.createLinearGradient(0, 12, 0, H - 16);
      gr.addColorStop(0, '#8f6cb0'); gr.addColorStop(0.6, '#7a569c'); gr.addColorStop(1, '#674a88');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(cx, H - 18 - band, 44, 23, 0, 0, 7); g.fill();
      /* 윗면 하이라이트 · 이음선 */
      g.fillStyle = 'rgba(255,255,255,.26)';
      g.beginPath(); g.ellipse(cx - 5, H - 30 - band, 25, 8, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.28)';
      g.setLineDash([3, 4]);
      g.beginPath(); g.ellipse(cx, H - 18 - band, 37, 18, 0, 0, 7); g.stroke();
      g.setLineDash([]);
      /* 가운데 단추 · 방향에 따라 위치가 살짝 바뀐다 */
      const bx = cx + (dir === 1 ? 4 : dir === 3 ? -4 : 0);
      g.fillStyle = 'rgba(40,22,52,.5)';
      g.beginPath(); g.arc(bx, H - 18 - band + 1, 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,236,210,.55)';
      g.fillRect(bx - 1, H - 19 - band, 2, 1);
      /* 네 귀 (뒤쪽은 보이지 않는다) */
      g.fillStyle = '#6a4a86';
      const earY = dir === 2 ? H - 34 : H - 12 - band;
      g.fillRect(cx - 42, earY, 6, 5);
      g.fillRect(cx + 36, earY, 6, 5);
    } },

  table: { w: 168, h: 104, solid: [150, 40], label: '탁자',
    draw(g, dir) {
      const W = 168, H = 104;
      fShadow(g, W / 2 + 6, H - 8, 78, 12, 0.28);
      const topY = 26, topH = 26, legH = 40;
      const inset = dir === 1 || dir === 3 ? 26 : 12;
      /* 다리 */
      g.fillStyle = '#3d2015';
      g.fillRect(inset + 6, topY + topH + 4, 13, legH);
      g.fillRect(W - inset - 19, topY + topH + 4, 13, legH);
      g.fillStyle = '#5c3220';
      g.fillRect(inset + 6, topY + topH + 4, 4, legH);
      g.fillRect(W - inset - 19, topY + topH + 4, 4, legH);
      /* 접지 그림자 */
      g.fillStyle = 'rgba(20,10,4,.26)';
      g.fillRect(inset + 4, topY + topH + legH + 2, 17, 3);
      g.fillRect(W - inset - 21, topY + topH + legH + 2, 17, 3);
      /* 앞 널 (아래 두께) */
      g.fillStyle = '#3e1c11';
      g.fillRect(6, topY + topH, W - 12, 16);
      g.fillStyle = '#6e3d26';
      g.fillRect(6, topY + topH, W - 12, 2);
      g.fillStyle = '#341708';
      g.fillRect(6, topY + topH + 14, W - 12, 2);
      /* 상판 : 윗면 */
      g.fillStyle = '#8f5333';
      g.beginPath();
      g.moveTo(10, topY); g.lineTo(W - 10, topY);
      g.lineTo(W - 4, topY + 8); g.lineTo(4, topY + 8);
      g.closePath(); g.fill();
      const gr = g.createLinearGradient(0, topY + 8, 0, topY + topH);
      gr.addColorStop(0, '#8a5030'); gr.addColorStop(1, '#6b3a22');
      g.fillStyle = gr;
      g.fillRect(4, topY + 8, W - 8, topH - 8);
      /* 나뭇결 */
      for (let x = 12; x < W - 12; x += 6) {
        if ((x * 7) % 11 < 4) { g.fillStyle = 'rgba(40,18,8,.16)'; g.fillRect(x, topY + 10 + (x % 7), 1, 6 + (x % 9)); }
      }
      g.fillStyle = 'rgba(232,186,136,.35)';
      g.fillRect(4, topY + 8, W - 8, 1);
      g.fillStyle = 'rgba(0,0,0,.18)';
      g.fillRect(4, topY + topH - 1, W - 8, 1);
      /* 찻주전자 · 다기 : 0° 앞, 180° 뒤에서도 보이게 자리만 바꾼다 */
      const px = dir === 3 ? W / 2 - 34 : dir === 1 ? W / 2 + 34 : W / 2 - 30;
      const py = topY + 16;
      g.fillStyle = 'rgba(0,0,0,.22)';
      g.beginPath(); g.ellipse(px, py + 3, 17, 6, 0, 0, 7); g.fill();
      g.fillStyle = '#52423a';
      g.beginPath(); g.ellipse(px, py - 3, 17, 11, 0, 0, 7); g.fill();
      g.fillStyle = '#6b5348';
      g.beginPath(); g.ellipse(px, py - 6, 15, 8, 0, 0, 7); g.fill();
      g.fillStyle = '#8a7060';
      g.beginPath(); g.ellipse(px - 4, py - 9, 6, 3.4, 0, 0, 7); g.fill();
      g.fillStyle = '#40332c';
      g.beginPath(); g.ellipse(px, py - 12, 5, 3, 0, 0, 7); g.fill();
      g.fillStyle = '#c9a86a'; g.fillRect(px - 2, py - 17, 4, 5);
      g.fillStyle = '#52423a'; g.fillRect(px + 14, py - 6, 11, 3);
      /* 다기 두 잔 */
      for (let i = 0; i < 2; i++) {
        const cxp = px + 34 + i * 18, cyp = py + 2 - i * 3;
        g.fillStyle = 'rgba(0,0,0,.22)';
        g.beginPath(); g.ellipse(cxp, cyp + 3, 6, 2, 0, 0, 7); g.fill();
        g.fillStyle = '#efe2c8'; g.fillRect(cxp - 4, cyp - 3, 9, 4);
        g.fillStyle = '#f7f0e0'; g.fillRect(cxp - 4, cyp - 3, 9, 1);
        g.fillStyle = '#7d9a68';
        g.beginPath(); g.ellipse(cxp, cyp - 3, 3.6, 1.4, 0, 0, 7); g.fill();
      }
    } },

  plant: { w: 64, h: 104, solid: [44, 26], label: '화분',
    draw(g, dir) {
      const W = 64, H = 104, cx = W / 2;
      fShadow(g, cx + 3, H - 6, 24, 6, 0.24);
      /* 잎 : 방향이 바뀌면 잎 다발도 조금씩 옮겨 간다 */
      const lean = dir === 1 ? 4 : dir === 3 ? -4 : 0;
      for (let i = 0; i < 6; i++) {
        const bx = cx - 15 + i * 6 + lean * (i % 2 ? 1 : -0.4);
        const hh = 40 + ((i * 37) % 36);
        g.fillStyle = '#4f6b38';
        g.fillRect(bx, H - 34 - hh, 3, hh);
        g.fillStyle = '#6c8c4c';
        g.fillRect(bx, H - 34 - hh, 1, hh);
        g.fillStyle = '#5f8040';
        const lx = bx + (i % 2 ? 3 : -7);
        g.fillRect(lx, H - 34 - hh + 8, 9, 3);
        g.fillRect(lx + (i % 3 ? 1 : -1), H - 34 - hh + 20, 7, 2);
        g.fillStyle = 'rgba(255,255,255,.14)';
        g.fillRect(lx, H - 34 - hh + 8, 9, 1);
      }
      /* 화분 : 2.5D 몸통 */
      const b = fBody(g, W, H, dir, { dep: 8, x0: 8, x1: W - 8, y0: H - 34, y1: H - 5, front: '#5a3c2a', top: '#7d5a3e', side: '#442c1e' });
      g.fillStyle = '#472d1e';
      g.fillRect(b.x + 2, b.y + 4, b.w - 4, b.h - 6);
      g.fillStyle = 'rgba(255,255,255,.08)';
      g.fillRect(b.x, b.y, b.w, 1);
      /* 흙 */
      g.fillStyle = '#2e1c11';
      g.fillRect(b.x + 3, b.y + 1, b.w - 6, 3);
    } },

  shelf: { w: 120, h: 128, solid: [108, 32], label: '책장',
    draw(g, dir) {
      const W = 120, H = 128;
      fShadow(g, W / 2 + 6, H - 6, 56, 9, 0.28);
      const b = fBody(g, W, H, dir, { dep: 10, x0: 6, x1: W - 6, y0: 12, y1: H - 6, front: '#4a2c1b', top: '#6b4227', side: '#301b10' });
      if (dir === 2) {
        /* 뒷면 : 널판 · 가로대 */
        g.fillStyle = 'rgba(0,0,0,.18)';
        for (let y = b.y + 8; y < b.y + b.h - 6; y += 16) g.fillRect(b.x + 4, y, b.w - 8, 1);
        g.fillStyle = '#5a3823';
        g.fillRect(b.x, b.y + 26, b.w, 4);
        g.fillRect(b.x, b.y + 62, b.w, 4);
        g.fillStyle = 'rgba(255,226,180,.16)';
        g.fillRect(b.x, b.y + 26, b.w, 1);
        g.fillRect(b.x, b.y + 62, b.w, 1);
      } else if (dir === 1 || dir === 3) {
        /* 옆면 : 책등만 보인다 */
        const cols = ['#8a4a3a', '#3f6a8a', '#6a8a4a', '#8a7a3a', '#7a4a7a'];
        for (let r = 0; r < 3; r++) {
          const y = b.y + 8 + r * 36;
          g.fillStyle = '#2b1a10';
          g.fillRect(b.x, y + 26, b.w, 3);
          for (let k = 0; k < Math.floor(b.w / 7); k++) {
            g.fillStyle = cols[(r + k) % cols.length];
            g.fillRect(b.x + 3 + k * 7, y + 4, 4, 22);
            g.fillStyle = 'rgba(255,255,255,.16)';
            g.fillRect(b.x + 3 + k * 7, y + 4, 1, 22);
          }
        }
      } else {
        /* 앞면 : 3단 책 */
        const cols = ['#8a4a3a', '#3f6a8a', '#6a8a4a', '#8a7a3a', '#7a4a7a'];
        for (let r = 0; r < 3; r++) {
          const y = b.y + 8 + r * 36;
          g.fillStyle = '#2b1a10';
          g.fillRect(b.x + 2, y + 26, b.w - 4, 4);
          g.fillStyle = 'rgba(255,226,180,.14)';
          g.fillRect(b.x + 2, y + 26, b.w - 4, 1);
          for (let k = 0; k < 6; k++) {
            const bw = 8 + (k % 3) * 2, bh = 18 + (k % 2) * 5;
            g.fillStyle = cols[(r + k) % cols.length];
            g.fillRect(b.x + 6 + k * 15, y + 26 - bh, bw, bh);
            g.fillStyle = 'rgba(255,255,255,.20)';
            g.fillRect(b.x + 6 + k * 15, y + 26 - bh, 1, bh);
            g.fillStyle = 'rgba(0,0,0,.22)';
            g.fillRect(b.x + 6 + k * 15 + bw - 1, y + 26 - bh, 1, bh);
          }
        }
      }
      /* 위 판 */
      g.fillStyle = '#6b4227';
      g.fillRect(b.x - 2, b.y - 1, b.w + 4, 3);
    } },

  drawers: { w: 104, h: 118, solid: [96, 30], label: '약재 서랍장',
    draw(g, dir) {
      const W = 104, H = 118;
      fShadow(g, W / 2 + 5, H - 6, 50, 8, 0.28);
      const b = fBody(g, W, H, dir, { dep: 10, x0: 4, x1: W - 4, y0: 10, y1: H - 7, front: '#4a2c1b', top: '#6b4227', side: '#2f1b10' });
      if (dir === 0) {
        for (let r = 0; r < 4; r++) {
          for (let k = 0; k < 3; k++) {
            const dx = b.x + 3 + k * 28, dy = b.y + 6 + r * 22;
            g.fillStyle = '#7a4c2c'; g.fillRect(dx, dy, 26, 19);
            g.fillStyle = '#946033'; g.fillRect(dx, dy, 26, 2);
            g.fillStyle = '#3a2314'; g.fillRect(dx, dy + 17, 26, 2);
            g.fillStyle = '#f2e6c8'; g.fillRect(dx + 4, dy + 6, 18, 7);
            g.fillStyle = '#5a3a22';
            for (let i = 0; i < 4; i++) {
              g.fillRect(dx + 8 + i * 3, dy + 8, 1, 1);
              g.fillRect(dx + 8 + i * 3, dy + 10, 1, 1);
            }
            g.fillStyle = '#c9a86a'; g.fillRect(dx + 10, dy + 14, 6, 2);
          }
        }
      } else if (dir === 2) {
        /* 뒷면 : 세로 널 · 나무못 */
        g.fillStyle = 'rgba(0,0,0,.16)';
        for (let x = b.x + 6; x < b.x + b.w - 4; x += 12) g.fillRect(x, b.y + 4, 1, b.h - 10);
        g.fillStyle = '#5a3823';
        g.fillRect(b.x + 2, b.y + 18, b.w - 4, 4);
        g.fillRect(b.x + 2, b.y + b.h - 26, b.w - 4, 4);
      } else {
        /* 옆면 : 서랍 단면이 겹겹이 */
        for (let r = 0; r < 4; r++) {
          const dy = b.y + 6 + r * 22;
          g.fillStyle = '#3a2314'; g.fillRect(b.x + 2, dy + 18, b.w - 4, 2);
          g.fillStyle = '#5c3823'; g.fillRect(b.x + 2, dy, b.w - 4, 1);
        }
      }
      /* 위쪽 약초 다발 (0°·180° 모두 보이게) */
      const hx = W / 2 + (dir === 1 ? 8 : dir === 3 ? -8 : 0);
      g.fillStyle = '#4f6b38';
      g.fillRect(hx - 14, 1, 2, 10); g.fillRect(hx - 6, 0, 2, 11); g.fillRect(hx + 2, 2, 2, 9);
      g.fillStyle = '#6c8c4c';
      g.fillRect(hx - 12, 4, 6, 2); g.fillRect(hx - 4, 6, 6, 2);
      g.fillStyle = '#c9a86a'; g.fillRect(hx - 10, 9, 16, 2);
    } },

  lamp: { w: 62, h: 118, solid: [26, 22], label: '조명',
    draw(g, dir) {
      const W = 62, H = 118, cx = W / 2;
      /* 불빛 : 방향과 상관없이 둥글게 퍼진다 */
      const halo = g.createRadialGradient(cx, 44, 2, cx, 44, 42);
      halo.addColorStop(0, 'rgba(255,206,130,.34)');
      halo.addColorStop(0.55, 'rgba(255,186,96,.14)');
      halo.addColorStop(1, 'rgba(255,170,80,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(cx, 44, 42, 0, 7); g.fill();
      fShadow(g, cx + 2, H - 6, 15, 5, 0.24);
      /* 받침 (2.5D) */
      g.fillStyle = '#5a4030';
      g.beginPath(); g.ellipse(cx, H - 12, 13, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#75543c';
      g.beginPath(); g.ellipse(cx, H - 14, 13, 5, 0, 0, 7); g.fill();
      /* 기둥 */
      g.fillStyle = '#3a2a1c'; g.fillRect(cx - 3, 50, 6, H - 62);
      g.fillStyle = '#5a4030'; g.fillRect(cx - 3, 50, 2, H - 62);
      /* 갓 : 앞면(천) + 윗면(밝은 테두리) */
      g.fillStyle = '#f6ecd4';
      g.beginPath();
      g.moveTo(cx - 21, 52); g.lineTo(cx + 21, 52);
      g.lineTo(cx + 13, 18); g.lineTo(cx - 13, 18);
      g.closePath(); g.fill();
      const gr = g.createLinearGradient(cx - 20, 0, cx + 20, 0);
      gr.addColorStop(0, 'rgba(255,255,255,.55)');
      gr.addColorStop(0.45, 'rgba(255,222,160,.20)');
      gr.addColorStop(1, 'rgba(160,110,50,.22)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(cx - 19, 50); g.lineTo(cx + 19, 50);
      g.lineTo(cx + 12, 21); g.lineTo(cx - 12, 21);
      g.closePath(); g.fill();
      /* 갓 테두리 · 윗면 */
      g.fillStyle = '#d9c7a2';
      g.fillRect(cx - 22, 52, 44, 3);
      g.fillStyle = '#b79b6c';
      g.fillRect(cx - 22, 55, 44, 1);
      g.fillStyle = '#8a6a3a';
      g.beginPath(); g.ellipse(cx, 18, 12, 3, 0, 0, 7); g.fill();
      g.fillStyle = '#d9c7a2';
      g.beginPath(); g.ellipse(cx, 17, 11, 2.6, 0, 0, 7); g.fill();
    } },

  bear: { w: 64, h: 76, solid: [34, 20], label: '곰인형',
    draw(g, dir) {
      const W = 64, H = 76, cx = W / 2;
      fShadow(g, cx + 2, H - 6, 22, 6, 0.24);
      const back = dir === 2;
      const sideL = dir === 3, sideR = dir === 1;
      const ox = sideR ? 3 : sideL ? -3 : 0;
      /* 몸통 */
      const gr = g.createLinearGradient(0, 40, 0, H - 4);
      gr.addColorStop(0, '#c4956b'); gr.addColorStop(1, '#a87b52');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(cx + ox * 0.6, H - 22, 20, 18, 0, 0, 7); g.fill();
      /* 발 */
      g.fillStyle = '#8a5a3a';
      g.fillRect(cx - 13 + ox, H - 12, 7, 8);
      g.fillRect(cx + 6 + ox, H - 12, 7, 8);
      g.fillStyle = '#b98a5e';
      g.fillRect(cx - 13 + ox, H - 12, 7, 2);
      g.fillRect(cx + 6 + ox, H - 12, 7, 2);
      /* 귀 */
      g.fillStyle = '#b98a5e';
      g.beginPath(); g.arc(cx - 14 + ox, 16, 9, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + 14 + ox, 16, 9, 0, 7); g.fill();
      g.fillStyle = '#a87b52';
      g.beginPath(); g.arc(cx - 14 + ox, 16, 5, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + 14 + ox, 16, 5, 0, 7); g.fill();
      /* 머리 : 윗면 하이라이트 + 앞면 */
      g.fillStyle = '#c4956b';
      g.beginPath(); g.ellipse(cx + ox, 30, 18, 16, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.16)';
      g.beginPath(); g.ellipse(cx + ox - 3, 23, 11, 5, 0, 0, 7); g.fill();
      if (!back) {
        /* 얼굴 : 옆을 보면 한쪽 눈만 · 코는 그쪽으로 */
        g.fillStyle = '#e2c19a';
        g.beginPath(); g.ellipse(cx + ox + (sideR ? 4 : sideL ? -4 : 0), 33, 8, 7, 0, 0, 7); g.fill();
        g.fillStyle = '#3a2418';
        if (sideR) { g.fillRect(cx + 2, 25, 3, 3); }
        else if (sideL) { g.fillRect(cx - 5, 25, 3, 3); }
        else { g.fillRect(cx - 9 + ox, 25, 3, 3); g.fillRect(cx + 6 + ox, 25, 3, 3); }
        g.fillRect(cx - 2 + ox + (sideR ? 4 : sideL ? -4 : 0), 30, 4, 3);
        g.fillStyle = '#8a5a3a';
        g.fillRect(cx - 1 + ox, 35, 3, 1);
      } else {
        /* 뒷모습 : 꼬리 · 머리 결 */
        g.fillStyle = '#e2c19a';
        g.beginPath(); g.arc(cx, 52, 5, 0, 7); g.fill();
        g.fillStyle = 'rgba(90,56,34,.25)';
        g.fillRect(cx - 8, 24, 1, 8); g.fillRect(cx + 7, 24, 1, 8);
      }
      /* 팔 */
      g.fillStyle = '#b98a5e';
      g.beginPath(); g.ellipse(cx - 19 + ox, 50, 7, 10, 0.3, 0, 7); g.fill();
      g.beginPath(); g.ellipse(cx + 19 + ox, 50, 7, 10, -0.3, 0, 7); g.fill();
      g.fillStyle = '#8a5a3a';
      g.fillRect(cx - 22 + ox, 48, 6, 9);
      g.fillRect(cx + 16 + ox, 48, 6, 9);
    } },

  /* ── 비밀 가구 ── */
  snack: { w: 112, h: 82, solid: [98, 34], label: '가오나시 간식상',
    draw(g, dir) {
      const W = 112, H = 82;
      fShadow(g, W / 2 + 5, H - 7, 52, 9, 0.28);
      /* 다리 */
      g.fillStyle = '#3d2015';
      g.fillRect(18, 52, 11, 24); g.fillRect(W - 29, 52, 11, 24);
      g.fillStyle = '#5c3220';
      g.fillRect(18, 52, 4, 24); g.fillRect(W - 29, 52, 4, 24);
      /* 상판 */
      const b = fBody(g, W, H, dir, { dep: 8, x0: 6, x1: W - 6, y0: 34, y1: 52, front: '#7b462a', top: '#9a5c34', side: '#4f2919' });
      g.fillStyle = 'rgba(255,226,180,.22)';
      g.fillRect(b.x, b.y, b.w, 1);
      /* 접시 · 당고 · 과자 */
      const o = dir === 1 ? 6 : dir === 3 ? -6 : 0;
      g.fillStyle = '#e8dcc2';
      g.beginPath(); g.ellipse(34 + o, 44, 18, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#f0c0cc'; g.beginPath(); g.arc(28 + o, 39, 4, 0, 7); g.fill();
      g.fillStyle = '#f6f0dc'; g.beginPath(); g.arc(34 + o, 39, 4, 0, 7); g.fill();
      g.fillStyle = '#bcd9a8'; g.beginPath(); g.arc(40 + o, 39, 4, 0, 7); g.fill();
      g.fillStyle = '#e8dcc2';
      g.beginPath(); g.ellipse(78 + o, 44, 20, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#d8a86a'; g.fillRect(68 + o, 38, 9, 8); g.fillRect(79 + o, 37, 10, 9);
      g.fillStyle = '#f2e2b8'; g.fillRect(69 + o, 39, 7, 2); g.fillRect(80 + o, 38, 8, 2);
      g.fillStyle = '#efe2c8'; g.fillRect(96 + o, 38, 9, 7);
      g.fillStyle = '#c9b795'; g.fillRect(96 + o, 44, 9, 2);
    } },

  dragon: { w: 82, h: 100, solid: [52, 26], label: '하쿠의 용 인형',
    draw(g, dir) {
      const W = 82, H = 100, cx = W / 2;
      fShadow(g, cx + 2, H - 6, 30, 7, 0.24);
      const back = dir === 2, sideR = dir === 1, sideL = dir === 3;
      const ox = sideR ? 3 : sideL ? -3 : 0;
      /* 꼬리 : 뒤쪽으로 말린다 */
      g.fillStyle = '#3f7a6a';
      g.beginPath();
      g.moveTo(cx + 16 + ox, H - 18);
      g.quadraticCurveTo(cx + 34 + ox, H - 24, cx + 28 + ox, H - 42);
      g.lineTo(cx + 22 + ox, H - 38);
      g.quadraticCurveTo(cx + 24 + ox, H - 26, cx + 12 + ox, H - 22);
      g.closePath(); g.fill();
      /* 몸통 */
      const gr = g.createLinearGradient(0, 40, 0, H - 6);
      gr.addColorStop(0, '#5c9d89'); gr.addColorStop(1, '#3f7a6a');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(cx + ox, H - 32, 25, 27, 0, 0, 7); g.fill();
      g.fillStyle = back ? 'rgba(70,120,104,.9)' : '#d9efd8';
      g.beginPath(); g.ellipse(cx + ox, H - 28, back ? 18 : 14, 19, 0, 0, 7); g.fill();
      if (back) {
        g.fillStyle = 'rgba(255,255,255,.18)';
        for (let y = H - 46; y < H - 14; y += 7) g.fillRect(cx - 10 + ox, y, 20, 1);
      }
      /* 머리 */
      g.fillStyle = '#4f8f7c';
      g.beginPath(); g.ellipse(cx + ox, 30, 22, 19, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.beginPath(); g.ellipse(cx + ox - 4, 22, 12, 6, 0, 0, 7); g.fill();
      /* 뿔 */
      g.fillStyle = '#d8c48a'; g.fillRect(cx - 13 + ox, 10, 5, 10); g.fillRect(cx + 7 + ox, 10, 5, 10);
      if (!back) {
        /* 수염 · 눈 */
        g.fillStyle = '#e8e0c0';
        const tipX = sideR ? cx + 30 : sideL ? cx - 30 : cx;
        if (sideR || sideL) {
          g.beginPath(); g.moveTo(cx + ox, 34);
          g.quadraticCurveTo(tipX, 40, tipX, 30);
          g.quadraticCurveTo(cx + ox + (sideR ? 14 : -14), 42, cx + ox, 38);
          g.closePath(); g.fill();
        } else {
          g.beginPath(); g.moveTo(cx, 34); g.quadraticCurveTo(cx - 22, 40, cx - 26, 30);
          g.quadraticCurveTo(cx - 14, 42, cx, 38); g.closePath(); g.fill();
          g.beginPath(); g.moveTo(cx, 34); g.quadraticCurveTo(cx + 22, 40, cx + 26, 30);
          g.quadraticCurveTo(cx + 14, 42, cx, 38); g.closePath(); g.fill();
        }
        g.fillStyle = '#1e2a26';
        if (sideR) g.beginPath(), g.arc(cx + 8, 27, 3.4, 0, 7), g.fill();
        else if (sideL) g.beginPath(), g.arc(cx - 8, 27, 3.4, 0, 7), g.fill();
        else { g.beginPath(); g.arc(cx - 9, 27, 3.4, 0, 7); g.fill(); g.beginPath(); g.arc(cx + 7, 27, 3.4, 0, 7); g.fill(); }
        g.fillStyle = '#fff';
        if (sideR) g.fillRect(cx + 7, 25, 2, 2);
        else if (sideL) g.fillRect(cx - 9, 25, 2, 2);
        else { g.fillRect(cx - 10, 25, 2, 2); g.fillRect(cx + 6, 25, 2, 2); }
        g.fillStyle = '#c46a7a';
        g.fillRect(cx - 4 + ox + (sideR ? 6 : sideL ? -6 : 0), 36, 8, 2);
      } else {
        g.fillStyle = 'rgba(60,110,96,.85)';
        g.fillRect(cx - 12 + ox, 24, 24, 12);
        g.fillStyle = '#d8c48a';
        for (let i = 0; i < 3; i++) g.fillRect(cx - 8 + ox + i * 7, 28, 4, 2);
      }
    } },

  footbath: { w: 112, h: 78, solid: [98, 30], label: '온천 족욕통',
    draw(g, dir) {
      const W = 112, H = 78, cx = W / 2;
      fShadow(g, cx + 4, H - 7, 52, 8, 0.28);
      /* 통 : 2.5D */
      const b = fBody(g, W, H, dir, { dep: 9, x0: 8, x1: W - 8, y0: 36, y1: H - 5, front: '#6b4527', top: '#8a5c34', side: '#452a17' });
      g.fillStyle = 'rgba(40,20,10,.35)';
      for (let x = b.x + 8; x < b.x + b.w - 4; x += 14) g.fillRect(x, b.y + 4, 1, b.h - 6);
      g.fillStyle = '#c9a86a';
      g.fillRect(b.x, b.y + 6, b.w, 3);
      g.fillRect(b.x, b.y + b.h - 10, b.w, 3);
      /* 물 (윗면) */
      const gr = g.createLinearGradient(0, 18, 0, 40);
      gr.addColorStop(0, '#9fe0d6'); gr.addColorStop(1, '#6fbcb6');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(cx, 36, 44, 11, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.42)';
      g.beginPath(); g.ellipse(cx - 8, 33, 26, 5, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.lineWidth = 1;
      g.beginPath(); g.ellipse(cx, 36, 34, 7, 0, 0, 7); g.stroke();
      /* 김 */
      g.strokeStyle = 'rgba(236,250,246,.55)';
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.moveTo(34 + i * 22, 30);
        g.bezierCurveTo(28 + i * 22, 22, 42 + i * 22, 18, 34 + i * 22, 6);
        g.stroke();
      }
    } },

  /* ── 달구집 : 달구가 들어가 한 바퀴 돌고 머리를 내밀어 쉬는 집 ── */
  doghouse: { w: 148, h: 122, solid: [116, 30], label: '달구집',
    draw(g, dir) {
      const W = 148, H = 122, cx = W / 2;
      fShadow(g, cx + 4, H - 6, 60, 9, 0.28);
      /* 앞면 벽 */
      const b = fBody(g, W, H, dir, { dep: 10, x0: 14, x1: W - 14, y0: 46, y1: H - 5, front: '#b98a4e', top: '#d0a468', side: '#8a6132' });
      /* 나무 판결 */
      g.fillStyle = 'rgba(122,80,36,.35)';
      for (let x = b.x + 7; x < b.x + b.w - 3; x += 11) g.fillRect(x, b.y + 3, 1, b.h - 5);
      g.fillStyle = 'rgba(255,236,190,.28)';
      g.fillRect(b.x, b.y + 1, b.w, 1);
      /* 지붕 : 짚/나무 기와 */
      g.fillStyle = '#7a4a26';
      g.beginPath();
      g.moveTo(6, 52); g.lineTo(cx, 8); g.lineTo(W - 6, 52); g.lineTo(W - 14, 58); g.lineTo(cx, 20); g.lineTo(14, 58);
      g.closePath(); g.fill();
      g.fillStyle = '#9a6434';
      g.beginPath(); g.moveTo(6, 52); g.lineTo(cx, 8); g.lineTo(W - 6, 52); g.lineTo(W - 10, 52); g.lineTo(cx, 14); g.lineTo(10, 52); g.closePath(); g.fill();
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const x = 10 + (W - 20) * t, y = 52 - Math.sin(t * Math.PI) * 30;
        g.fillStyle = 'rgba(70,40,18,.28)';
        g.fillRect(Math.round(x), Math.round(y), 1, 8);
      }
      g.fillStyle = '#5a3618';
      g.fillRect(4, 50, W - 8, 5);
      g.fillStyle = '#c08a4a';
      g.fillRect(4, 50, W - 8, 1);
      /* 굴 입구 : 어두운 아치 */
      const dx = cx, dy = H - 6, dw = 40, dh = 44;
      g.fillStyle = '#2a1a0e';
      g.beginPath();
      g.moveTo(dx - dw / 2, dy);
      g.lineTo(dx - dw / 2, dy - dh * 0.55);
      g.quadraticCurveTo(dx, dy - dh - 6, dx + dw / 2, dy - dh * 0.55);
      g.lineTo(dx + dw / 2, dy);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.beginPath();
      g.moveTo(dx - dw / 2 + 5, dy);
      g.lineTo(dx - dw / 2 + 5, dy - dh * 0.52);
      g.quadraticCurveTo(dx, dy - dh + 1, dx + dw / 2 - 5, dy - dh * 0.52);
      g.lineTo(dx + dw / 2 - 5, dy);
      g.closePath(); g.fill();
      /* 입구 테두리 */
      g.strokeStyle = '#7a4a26'; g.lineWidth = 3;
      g.beginPath();
      g.moveTo(dx - dw / 2, dy);
      g.lineTo(dx - dw / 2, dy - dh * 0.55);
      g.quadraticCurveTo(dx, dy - dh - 6, dx + dw / 2, dy - dh * 0.55);
      g.lineTo(dx + dw / 2, dy);
      g.stroke();
      /* 이름 팻말 */
      g.fillStyle = '#3a2414'; g.fillRect(cx - 22, 52, 44, 13);
      g.fillStyle = '#f0d7a4'; g.fillRect(cx - 20, 54, 40, 9);
      g.fillStyle = '#6a3f18';
      g.font = '700 7px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('달구집', cx, 59);
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    } },

  /* ── 달구 밥그릇 : 밥을 먹으러 오는 자리 ── */
  bowl: { w: 76, h: 50, solid: [56, 14], label: '달구 밥그릇',
    draw(g, dir) {
      const W = 76, H = 50, cx = W / 2;
      fShadow(g, cx + 2, H - 5, 28, 5, 0.24);
      /* 그릇 몸통 */
      const body = g.createLinearGradient(0, 22, 0, H - 6);
      body.addColorStop(0, '#d8d2c4'); body.addColorStop(1, '#a49c8c');
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(10, 24); g.lineTo(W - 10, 24);
      g.quadraticCurveTo(W - 6, H - 6, cx, H - 6);
      g.quadraticCurveTo(6, H - 6, 10, 24);
      g.closePath(); g.fill();
      /* 물그릇 테두리 */
      g.fillStyle = '#efe9dc';
      g.beginPath(); g.ellipse(cx, 24, 28, 8, 0, 0, 7); g.fill();
      /* 밥 : 갈색 사료 더미 */
      g.fillStyle = '#8a5a30';
      g.beginPath(); g.ellipse(cx, 22, 20, 6, 0, 0, 7); g.fill();
      g.fillStyle = '#a56f3c';
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        g.beginPath(); g.arc(cx + Math.cos(a) * (5 + (i % 3) * 4), 21 + Math.sin(a) * 2.4, 1.6, 0, 7); g.fill();
      }
      /* 물그릇 옆 물컵 */
      g.fillStyle = '#9fc6d8'; g.fillRect(W - 22, 14, 12, 10);
      g.fillStyle = '#c8e6f0'; g.fillRect(W - 22, 14, 12, 2);
      g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(W - 20, 17, 2, 5);
    } },

  /* ── v36 : 🍀 코코 풀잎 놀이터 ──
     코코(사마귀)가 사뿐 올라타 노는 넓은 풀잎 화분.
     가운데 큰 잎은 그네처럼 살랑이고, 작은 클로버 잎과 새순이 함께 자란다. */
  leaf_park: { w: 116, h: 120, solid: [78, 26], label: '🍀 코코 풀잎 놀이터',
    draw(g, dir) {
      const W = 116, H = 120, cx = W / 2;
      const T = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const lean = dir === 1 ? 3 : dir === 3 ? -3 : 0;
      fShadow(g, cx + 4, H - 6, 40, 8, 0.26);
      /* 화분 : 흙이 보이는 도자기 화분 */
      const b = fBody(g, W, H, dir, { dep: 9, x0: 18, x1: W - 18, y0: H - 30, y1: H - 5, front: '#8a5a3a', top: '#a9744c', side: '#5f3a22' });
      g.fillStyle = '#3a2314';
      g.fillRect(b.x + 3, b.y + 1, b.w - 6, 4);
      g.fillStyle = 'rgba(255,232,190,.22)';
      g.fillRect(b.x, b.y, b.w, 1);
      g.fillStyle = 'rgba(70,40,20,.30)';
      for (let x = b.x + 7; x < b.x + b.w - 4; x += 13) g.fillRect(x, b.y + 8, 1, b.h - 12);
      /* 화분 앞 무늬 : 작은 네잎 클로버 */
      g.fillStyle = '#e8d7ae';
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2;
        g.beginPath(); g.arc(cx + Math.cos(a) * 3.4, b.y + b.h - 9 + Math.sin(a) * 2.4, 2.2, 0, 7); g.fill();
      }
      /* 줄기 : 화분 흙에서 뻗어 나온다 */
      g.strokeStyle = '#3f7a42'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - 8, H - 31); g.quadraticCurveTo(cx - 20 + lean, 84, cx - 34 + lean, 60); g.stroke();
      g.beginPath(); g.moveTo(cx + 4, H - 31); g.quadraticCurveTo(cx + 10 + lean, 78, cx + 28 + lean, 52); g.stroke();
      g.beginPath(); g.moveTo(cx, H - 31); g.quadraticCurveTo(cx + lean, 84, cx + lean, 74); g.stroke();
      /* 작은 클로버 잎 두 다발 (좌 · 우) */
      const clover = (lx, ly, s) => {
        g.fillStyle = '#4f9c46';
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI / 2 + (i - 1) * 1.0;
          g.beginPath(); g.ellipse(lx + Math.cos(a) * 5 * s, ly + Math.sin(a) * 4 * s, 5.4 * s, 4.2 * s, a * 0.3, 0, 7); g.fill();
        }
        g.fillStyle = 'rgba(210,255,186,.38)';
        g.beginPath(); g.ellipse(lx - 2 * s, ly - 3 * s, 2.6 * s, 1.6 * s, -0.5, 0, 7); g.fill();
      };
      clover(cx - 34 + lean, 57, 0.9);
      clover(cx + 28 + lean, 49, 0.8);
      /* 큰 잎 : 코코가 올라타는 자리 — 살랑살랑 흔들린다 */
      const sw = Math.sin(T * 1.5) * 2.4 + lean;
      g.save();
      g.translate(cx + sw, 74);
      g.rotate(Math.sin(T * 1.5) * 0.035);
      const lg = g.createLinearGradient(0, -22, 0, 14);
      lg.addColorStop(0, '#74c95c'); lg.addColorStop(1, '#3d8b39');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(-36, 2);
      g.quadraticCurveTo(-27, -21, 0, -23);
      g.quadraticCurveTo(27, -21, 36, 2);
      g.quadraticCurveTo(18, 15, 0, 15);
      g.quadraticCurveTo(-18, 15, -36, 2);
      g.closePath(); g.fill();
      /* 잎맥 */
      g.strokeStyle = 'rgba(26,80,32,.45)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(0, 13); g.lineTo(0, -19); g.stroke();
      for (let i = 1; i <= 3; i++) {
        const y = -18 + i * 8;
        g.beginPath(); g.moveTo(0, y); g.lineTo(-14 + i * 2.5, y + 6); g.stroke();
        g.beginPath(); g.moveTo(0, y); g.lineTo(14 - i * 2.5, y + 6); g.stroke();
      }
      g.fillStyle = 'rgba(216,255,192,.42)';
      g.beginPath(); g.ellipse(-9, -8, 11, 4, -0.38, 0, 7); g.fill();
      g.restore();
      /* 잎 끝에 맺힌 이슬 한 방울 */
      const dw = Math.sin(T * 2.1) * 0.6;
      g.fillStyle = 'rgba(206,244,255,.85)';
      g.beginPath(); g.arc(cx + sw + 30, 66 + dw, 2.4, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.beginPath(); g.arc(cx + sw + 29.2, 65.2 + dw, 0.9, 0, 7); g.fill();
    } },

  /* ── v23 : 🎄 크리스마스 트리 ──
     꼭대기 금빛 별이 은은하게 빛나고, 빨강·노랑·초록·파랑 오너먼트 전구가
     저마다 다른 박자로 반짝인다. 다실의 따뜻한 조명과 어울리는 색감. */
  xmas_tree: { w: 124, h: 152, solid: [56, 26], label: '🎄 크리스마스 트리',
    draw(g, dir) {
      const W = 124, H = 152, cx = W / 2;
      const T = performance.now() / 1000;
      const lean = dir === 1 ? 2 : dir === 3 ? -2 : 0;
      fShadow(g, cx + 3, H - 5, 38, 8, 0.30);
      /* 다실에 번지는 따뜻한 불빛 */
      const halo = g.createRadialGradient(cx, 84, 6, cx, 84, 76);
      halo.addColorStop(0, 'rgba(255,214,140,' + (0.17 + 0.05 * Math.sin(T * 1.5)).toFixed(3) + ')');
      halo.addColorStop(0.55, 'rgba(255,188,104,.08)');
      halo.addColorStop(1, 'rgba(255,170,80,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(cx, 84, 76, 0, 7); g.fill();

      /* 화분 : 짚바구니 */
      g.fillStyle = '#5a3a22';
      g.beginPath();
      g.moveTo(cx - 25, 122); g.lineTo(cx + 25, 122); g.lineTo(cx + 18, 147); g.lineTo(cx - 18, 147);
      g.closePath(); g.fill();
      g.fillStyle = '#7b5030';
      g.beginPath();
      g.moveTo(cx - 22, 125); g.lineTo(cx + 22, 125); g.lineTo(cx + 17, 134); g.lineTo(cx - 17, 134);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(40,20,10,.30)';
      for (let i = 0; i < 5; i++) g.fillRect(cx - 20 + i * 9, 136, 1, 9);
      g.fillStyle = '#c9a86a';
      g.fillRect(cx - 26, 118, 52, 4);
      g.fillStyle = '#ecdcae';
      g.fillRect(cx - 26, 118, 52, 1);
      /* 기둥 */
      g.fillStyle = '#4a2c18'; g.fillRect(cx - 4, 110, 8, 12);

      /* 나무 : 세 단 (밑변은 잎결로 살짝 물결) */
      const tiers = [
        { y0: 122, w0: 104, y1: 74, c1: '#2c6b45' },
        { y0: 96, w0: 82, y1: 50, c1: '#2a6842' },
        { y0: 70, w0: 58, y1: 26, c1: '#276241' }
      ];
      tiers.forEach((t) => {
        const bx = cx + lean;
        g.fillStyle = t.c1;
        g.beginPath();
        g.moveTo(bx, t.y1);
        g.lineTo(bx + t.w0 / 2, t.y0 - 2);
        const N = 6;
        for (let i = 0; i < N; i++) {
          const xa = bx + t.w0 / 2 - (t.w0 / N) * i;
          const xb = xa - (t.w0 / N);
          g.quadraticCurveTo((xa + xb) / 2, t.y0 + 5, xb, t.y0 - 1);
        }
        g.closePath(); g.fill();
        /* 왼쪽 볕 · 오른쪽 그늘 */
        const lg = g.createLinearGradient(bx - t.w0 / 2, 0, bx + t.w0 / 2, 0);
        lg.addColorStop(0, 'rgba(150,220,170,.30)');
        lg.addColorStop(0.45, 'rgba(255,255,255,.04)');
        lg.addColorStop(1, 'rgba(4,24,14,.34)');
        g.fillStyle = lg;
        g.beginPath();
        g.moveTo(bx, t.y1 + 2);
        g.lineTo(bx + t.w0 / 2 - 3, t.y0 - 3);
        g.lineTo(bx - t.w0 / 2 + 3, t.y0 - 3);
        g.closePath(); g.fill();
      });

      /* 가랜드 줄 : 나무를 감는 금빛 실 */
      g.strokeStyle = 'rgba(255,226,150,.34)';
      g.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        const yb = 110 - k * 26;
        g.beginPath();
        g.moveTo(cx - 46 + k * 14 + lean, yb);
        g.quadraticCurveTo(cx + lean, yb - 15, cx + 42 - k * 12 + lean, yb - 5);
        g.stroke();
      }

      /* 오너먼트 전구 : 박자가 조금씩 다르게 반짝인다 */
      const ORN = [
        [cx - 30, 111, '#e0443a'], [cx + 21, 106, '#f2c14a'], [cx - 8, 100, '#57a866'],
        [cx + 32, 92, '#5a9ff0'], [cx - 30, 84, '#f2c14a'], [cx + 7, 80, '#e0443a'],
        [cx + 24, 70, '#57a866'], [cx - 18, 60, '#5a9ff0'], [cx + 10, 52, '#f2c14a'],
        [cx - 6, 40, '#e0443a']
      ];
      ORN.forEach(([x0, y0, col], i) => {
        const x = x0 + lean;
        const tw = 0.5 + 0.5 * Math.sin(T * 2.1 + i * 1.9);
        const glow = g.createRadialGradient(x, y0, 0, x, y0, 9);
        glow.addColorStop(0, 'rgba(255,244,200,' + (0.34 * tw).toFixed(3) + ')');
        glow.addColorStop(1, 'rgba(255,220,140,0)');
        g.fillStyle = glow;
        g.beginPath(); g.arc(x, y0, 9, 0, 7); g.fill();
        g.globalAlpha = 0.70 + 0.30 * tw;
        g.fillStyle = col;
        g.beginPath(); g.arc(x, y0, 4.2, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,' + (0.42 + 0.5 * tw).toFixed(3) + ')';
        g.beginPath(); g.arc(x - 1.3, y0 - 1.4, 1.5, 0, 7); g.fill();
        g.fillStyle = '#c49a42';
        g.fillRect(x - 1, y0 - 6.4, 2, 2.4);
        g.globalAlpha = 1;
      });

      /* 꼭대기 금빛 별 */
      const sy0 = 15;
      const pulse = 0.5 + 0.5 * Math.sin(T * 2.6);
      const sg = g.createRadialGradient(cx, sy0, 0, cx, sy0, 22 + pulse * 8);
      sg.addColorStop(0, 'rgba(255,246,200,' + (0.52 + 0.34 * pulse).toFixed(3) + ')');
      sg.addColorStop(0.42, 'rgba(255,214,120,' + (0.22 + 0.16 * pulse).toFixed(3) + ')');
      sg.addColorStop(1, 'rgba(255,190,80,0)');
      g.fillStyle = sg;
      g.beginPath(); g.arc(cx, sy0, 22 + pulse * 8, 0, 7); g.fill();
      g.save();
      g.translate(cx, sy0);
      g.rotate(Math.sin(T * 0.8) * 0.12);
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 4.2 : 9.5;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      const starFill = g.createLinearGradient(0, -10, 0, 10);
      starFill.addColorStop(0, '#fff8cf');
      starFill.addColorStop(1, '#e8a52c');
      g.fillStyle = starFill; g.fill();
      g.strokeStyle = 'rgba(255,238,170,.9)'; g.lineWidth = 0.8; g.stroke();
      g.restore();
      /* 별빛 십자 */
      g.strokeStyle = 'rgba(255,244,190,' + (0.30 + 0.28 * pulse).toFixed(2) + ')';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(cx, sy0 - 15 - pulse * 4); g.lineTo(cx, sy0 + 15 + pulse * 4);
      g.moveTo(cx - 15 - pulse * 4, sy0); g.lineTo(cx + 15 + pulse * 4, sy0);
      g.stroke();

      /* 잎 위 서리 반짝임 */
      for (let i = 0; i < 9; i++) {
        const a = (i * 2.399 + T * 0.35) % 6.283;
        const rr = 12 + ((i * 17) % 30);
        const x = cx + Math.cos(a) * rr;
        const y = 100 - ((i * 13) % 66);
        const tw = 0.5 + 0.5 * Math.sin(T * 3.1 + i * 1.3);
        g.fillStyle = 'rgba(255,250,220,' + (0.08 + 0.34 * tw).toFixed(3) + ')';
        g.fillRect(x, y, 1.6, 1.6);
      }
    } },

  /* ── v26(11) : 아이들 놀이 가구 — 탈 수 있는 것(viking·carousel·slide·swing·trampoline)은 별을 주고 산다 ── */
  viking: { w: 190, h: 150, solid: [150, 40], label: '🎠 바이킹',
    draw(g, dir) {
      const W = 190, H = 150, cx = W / 2;
      const T = performance.now() / 1000;
      fShadow(g, cx + 3, H - 4, 78, 10, 0.30);
      /* 바닥 널 */
      g.fillStyle = '#4a3322'; g.fillRect(12, H - 12, W - 24, 8);
      g.fillStyle = '#6b4a2e'; g.fillRect(12, H - 12, W - 24, 2);
      /* 양쪽 기둥 A자 */
      g.strokeStyle = '#8c6238'; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(26, H - 12); g.lineTo(54, 26); g.moveTo(82, H - 12); g.lineTo(54, 26);
      g.moveTo(W - 26, H - 12); g.lineTo(W - 54, 26); g.moveTo(W - 82, H - 12); g.lineTo(W - 54, 26); g.stroke();
      g.strokeStyle = '#b8874e'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(26, H - 12); g.lineTo(54, 26); g.moveTo(W - 26, H - 12); g.lineTo(W - 54, 26); g.stroke();
      /* 가로대 */
      g.strokeStyle = '#7d5732'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(54, 26); g.lineTo(W - 54, 26); g.stroke();
      /* 그네줄 = 배 모양 그네 */
      const swing = Math.sin(T * 1.15) * 0.5;
      g.save();
      g.translate(cx, 28);
      g.rotate(swing);
      g.strokeStyle = '#d8cfae'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-46, 0); g.lineTo(-40, 74); g.moveTo(46, 0); g.lineTo(40, 74); g.stroke();
      /* 배 모양 좌석 */
      const bgr = g.createLinearGradient(0, 62, 0, 96);
      bgr.addColorStop(0, '#e05a4a'); bgr.addColorStop(1, '#a8302a');
      g.fillStyle = bgr;
      g.beginPath();
      g.moveTo(-46, 66); g.lineTo(46, 66); g.lineTo(32, 92); g.lineTo(-32, 92);
      g.closePath(); g.fill();
      g.fillStyle = '#ffd9a0';
      g.fillRect(-46, 64, 92, 4);
      g.fillStyle = '#fff2c8';
      for (let i = 0; i < 5; i++) g.fillRect(-36 + i * 18, 74, 4, 12);
      /* 돛대 별 깃발 */
      g.strokeStyle = '#c8b48a'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, 64); g.lineTo(0, 30); g.stroke();
      g.fillStyle = '#ffd85a';
      g.beginPath(); g.moveTo(0, 30); g.lineTo(18, 36); g.lineTo(0, 42); g.closePath(); g.fill();
      g.restore();
    } },

  carousel: { w: 168, h: 148, solid: [128, 40], label: '🎡 회전목마',
    draw(g, dir) {
      const W = 168, H = 148, cx = W / 2;
      const T = performance.now() / 1000;
      fShadow(g, cx + 3, H - 4, 62, 9, 0.28);
      /* 바닥 원반 */
      g.fillStyle = '#5b3f24';
      g.beginPath(); g.ellipse(cx, H - 10, 60, 14, 0, 0, 7); g.fill();
      g.fillStyle = '#7d5a33';
      g.beginPath(); g.ellipse(cx, H - 13, 60, 14, 0, 0, 7); g.fill();
      /* 지붕 */
      g.fillStyle = '#c8402f';
      g.beginPath(); g.moveTo(cx - 58, 52); g.lineTo(cx, 14); g.lineTo(cx + 58, 52); g.closePath(); g.fill();
      g.fillStyle = '#f2e4c0';
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(cx - 58 + i * 29, 52); g.lineTo(cx - 44 + i * 29, 52); g.lineTo(cx - 10 + i * 29, 16); g.lineTo(cx - 22 + i * 29, 26);
        g.closePath(); g.fill();
      }
      g.fillStyle = '#ffd85a';
      g.beginPath(); g.arc(cx, 12, 4, 0, 7); g.fill();
      /* 가운데 기둥 */
      g.fillStyle = '#e8d29a'; g.fillRect(cx - 3, 34, 6, H - 40);
      /* 회전하는 말·토끼 */
      for (let i = 0; i < 3; i++) {
        const a = T * 1.1 + i * (Math.PI * 2 / 3);
        const px2 = cx + Math.sin(a) * 40;
        const bob = Math.abs(Math.cos(a)) * 6;
        const near = Math.cos(a) > 0 ? 1 : 0.78;
        g.globalAlpha = near;
        g.strokeStyle = '#c8b48a'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(px2, 48); g.lineTo(px2, 52 + bob); g.stroke();
        g.fillStyle = i % 2 ? '#f0d0e0' : '#f6e0b8';
        g.beginPath(); g.ellipse(px2, 60 + bob, 11, 8, 0, 0, 7); g.fill();
        g.fillStyle = i % 2 ? '#c88cc0' : '#c88c48';
        g.beginPath(); g.arc(px2 + 9, 54 + bob, 5.5, 0, 7); g.fill();
        g.fillStyle = '#3a2416';
        g.beginPath(); g.arc(px2 + 11, 53 + bob, 1.2, 0, 7); g.fill();
        g.globalAlpha = 1;
      }
    } },

  slide: { w: 112, h: 130, solid: [70, 30], label: '🛝 미끄럼틀',
    draw(g, dir) {
      const W = 112, H = 130, cx = W / 2;
      fShadow(g, cx + 3, H - 4, 44, 8, 0.26);
      /* 사다리 */
      g.strokeStyle = '#8c6238'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(26, H - 6); g.lineTo(26, 24); g.moveTo(46, H - 6); g.lineTo(46, 24); g.stroke();
      g.lineWidth = 2;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(26, H - 14 - i * 18); g.lineTo(46, H - 14 - i * 18); g.stroke(); }
      /* 상단 발판 */
      g.fillStyle = '#c8402f'; g.fillRect(20, 20, 34, 8);
      /* 미끄럼판 (노랑) */
      const sg2 = g.createLinearGradient(46, 30, W - 6, H - 10);
      sg2.addColorStop(0, '#ffd85a'); sg2.addColorStop(1, '#f0a02a');
      g.fillStyle = sg2;
      g.beginPath();
      g.moveTo(48, 28); g.lineTo(60, 30); g.lineTo(W - 4, H - 14); g.lineTo(W - 16, H - 6);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(52, 34); g.lineTo(W - 12, H - 12); g.stroke();
      /* 밑동 받침 */
      g.fillStyle = '#7d5732';
      g.beginPath(); g.moveTo(44, H - 8); g.lineTo(66, H - 8); g.lineTo(60, H - 2); g.lineTo(50, H - 2); g.closePath(); g.fill();
    } },

  swing: { w: 160, h: 128, solid: [110, 26], label: '🌳 나무 그네',
    draw(g, dir) {
      const W = 160, H = 128;
      const T = performance.now() / 1000;
      fShadow(g, W / 2, H - 4, 62, 8, 0.26);
      /* 나뭇가지 */
      g.strokeStyle = '#4a3320'; g.lineWidth = 9; g.lineCap = 'round';
      g.beginPath(); g.moveTo(18, H - 4); g.lineTo(20, 56); g.lineTo(140, 30); g.stroke();
      g.strokeStyle = '#6b4a2e'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(20, 56); g.lineTo(140, 30); g.stroke();
      /* 잎 */
      g.fillStyle = 'rgba(46,104,66,.92)';
      g.beginPath(); g.ellipse(30, 30, 26, 18, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(56,124,78,.85)';
      g.beginPath(); g.ellipse(150, 22, 20, 14, 0, 0, 7); g.fill();
      /* 그네줄 */
      const sw = Math.sin(T * 1.35) * 0.34;
      g.save();
      g.translate(112, 34);
      g.rotate(sw);
      g.strokeStyle = '#d8cfae'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-14, 0); g.lineTo(-14, 62); g.moveTo(14, 0); g.lineTo(14, 62); g.stroke();
      g.fillStyle = '#b8874e';
      g.fillRect(-20, 60, 40, 6);
      g.fillStyle = '#e0b070';
      g.fillRect(-20, 60, 40, 2);
      g.restore();
    } },

  ballpool: { w: 132, h: 84, solid: [96, 30], label: '🎶 별빛 볼풀',
    draw(g, dir) {
      const W = 132, H = 84, cx = W / 2;
      const T = performance.now() / 1000;
      fShadow(g, cx + 2, H - 4, 54, 8, 0.26);
      /* 풀장 */
      g.fillStyle = '#3f6fa8';
      g.beginPath(); g.ellipse(cx, H - 22, 56, 20, 0, 0, 7); g.fill();
      g.fillStyle = '#5b8ec8';
      g.beginPath(); g.ellipse(cx, H - 24, 56, 20, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.22)';
      g.beginPath(); g.ellipse(cx, H - 26, 44, 14, 0, 0, 7); g.fill();
      /* 공들 */
      const cols = ['#ff8fa8', '#ffd85a', '#8fd8b0', '#a9c6ff', '#f0b0ff', '#ffb070'];
      for (let i = 0; i < 14; i++) {
        const a = i * 2.399 + T * 0.15;
        const rr = 8 + ((i * 13) % 40);
        const x = cx + Math.cos(a) * rr;
        const y = H - 34 + Math.sin(a) * rr * 0.36 - Math.abs(Math.sin(T + i)) * 2;
        g.fillStyle = cols[i % cols.length];
        g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)';
        g.beginPath(); g.arc(x - 2, y - 2, 2, 0, 7); g.fill();
      }
    } },

  sandbox: { w: 148, h: 66, solid: [110, 34], label: '🏖️ 모래놀이터',
    draw(g, dir) {
      const W = 148, H = 66, cx = W / 2;
      fShadow(g, cx + 2, H - 3, 62, 6, 0.24);
      /* 나무 테두리 */
      g.fillStyle = '#8c6238';
      g.beginPath(); g.ellipse(cx, H - 18, 68, 24, 0, 0, 7); g.fill();
      g.fillStyle = '#c9a86a';
      g.beginPath(); g.ellipse(cx, H - 22, 62, 20, 0, 0, 7); g.fill();
      g.fillStyle = '#e6cf9a';
      g.beginPath(); g.ellipse(cx, H - 24, 56, 16, 0, 0, 7); g.fill();
      /* 삽·양동이 */
      g.fillStyle = '#e05a4a';
      g.fillRect(cx + 18, H - 34, 14, 12);
      g.strokeStyle = '#c8b48a'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx + 22, H - 34); g.lineTo(cx + 30, H - 42); g.stroke();
      g.strokeStyle = '#6b8ec8'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - 26, H - 40); g.lineTo(cx - 14, H - 28); g.stroke();
    } },

  trampoline: { w: 140, h: 78, solid: [90, 30], label: '🎪 트램폴린',
    draw(g, dir) {
      const W = 140, H = 78, cx = W / 2;
      fShadow(g, cx + 2, H - 3, 58, 7, 0.26);
      /* 다리 */
      g.strokeStyle = '#8a8f98'; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - 40, H - 6); g.lineTo(cx - 30, H - 30); g.moveTo(cx + 40, H - 6); g.lineTo(cx + 30, H - 30); g.stroke();
      /* 원형 매트 */
      g.fillStyle = '#3f4a5a';
      g.beginPath(); g.ellipse(cx, H - 32, 58, 22, 0, 0, 7); g.fill();
      g.fillStyle = '#5b6b82';
      g.beginPath(); g.ellipse(cx, H - 34, 58, 22, 0, 0, 7); g.fill();
      g.fillStyle = '#8fb8e0';
      g.beginPath(); g.ellipse(cx, H - 35, 46, 16, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,216,90,.85)'; g.lineWidth = 3;
      g.beginPath(); g.ellipse(cx, H - 35, 52, 19, 0, 0, 7); g.stroke();
    } }
};

/* ── v23 : 트리를 터치하면 잠깐 반짝이는 반응 ── */
const XMAS_TAP = new Map();
function xmasTapFx(id) { XMAS_TAP.set(String(id), performance.now()); }
function xmasTapK(id) {
  const t0 = XMAS_TAP.get(String(id));
  if (!t0) return -1;
  const k = (performance.now() - t0) / 1100;
  if (k >= 1) { XMAS_TAP.delete(String(id)); return -1; }
  return k;
}
function drawXmasTapBurst(g, W, H, k) {
  const cx = W / 2, cy = 44;
  const e = 1 - Math.pow(1 - k, 2);
  g.save();
  /* 퍼져 나가는 빛 테두리 */
  g.globalAlpha = (1 - k) * 0.55;
  g.strokeStyle = 'rgba(255,236,168,.95)';
  g.lineWidth = 1.4;
  g.beginPath(); g.ellipse(cx, cy, 14 + e * 34, (14 + e * 34) * 0.7, 0, 0, 7); g.stroke();
  /* 사방으로 흩어지는 반짝이 */
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + k * 0.6;
    const r = 10 + e * (28 + (i % 3) * 10);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.85;
    const al = Math.max(0, 1 - k) * (i % 2 ? 0.95 : 0.7);
    g.globalAlpha = al;
    g.fillStyle = i % 3 === 0 ? 'rgba(255,206,120,.95)' : 'rgba(255,250,222,.95)';
    const s = i % 2 ? 2.4 : 1.6;
    g.fillRect(x - s / 2, y, s, s);
    g.fillRect(x, y - s / 2, s * 0.7, s * 1.7);
  }
  g.globalAlpha = 1;
  g.restore();
}

function drawFurn(g, f, sel, dir) {
  const d = FURN[f.type];
  if (!d) return;
  g.save();
  g.translate(f.x, f.y);
  g.translate(-d.w / 2, -d.h);
  d.draw(g, ((dir === undefined ? f.rot : dir) | 0) % 4);
  if (sel) {
    g.strokeStyle = 'rgba(255,224,130,.95)';
    g.lineWidth = 1.5;
    g.setLineDash([5, 4]);
    g.strokeRect(1, 1, d.w - 2, d.h - 2);
    g.setLineDash([]);
  }
  g.restore();
}
