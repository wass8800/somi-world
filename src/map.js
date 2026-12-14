/* 여러 조각이 함께 쓰는 도구 (전역) */
var mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
var clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* 솜이 아지트 · 방 그리기 (1160×1260)
   밤의 다실 + 복도(장지문) + 창가(바다와 기차) + 도코노마
   buildMap() 은 {cv, solids, windows, lanterns} 를 돌려준다.
   창문 유리는 비워 두고 매 프레임 하늘(sky)을 그린 뒤 창틀만 덧그린다. */

function buildMap(W, H, FLOOR_Y) {
  const cv = mk(W, H);
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const P = (x, y, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
  const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const ell = (cx, cy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); };
  const lanterns = [];
  const windows = [];
  const areas = { board: null, plaque: null, door: null };

  /* ══ 천장 ══ */
  R(0, 0, W, 66, '#150d08');
  R(0, 0, W, 9, '#0b0605');
  for (let x = 0; x < W; x += 46) {
    R(x, 9, 15, 50, '#2a1810');
    R(x + 7, 9, 1, 50, '#3a2314');
    R(x + 14, 9, 2, 50, '#180e09');
  }
  R(0, 9, W, 2, '#3f2717');
  R(0, 57, W, 3, '#3a2314');
  R(0, 60, W, 6, '#120b07');
  for (let i = 0; i < 120; i++) P(rnd(i) * W, 11 + rnd(i + 90) * 40, 'rgba(255,220,170,.08)');

  /* ══ 벽 : 세로 나무 판 ══ */
  R(0, 66, W, FLOOR_Y - 66, '#3a2418');
  for (let x = 0; x < W; x += 26) {
    R(x, 66, 1, FLOOR_Y - 66, '#291810');
    R(x + 1, 66, 2, FLOOR_Y - 66, '#462d1e');
    R(x + 17, 66, 1, FLOOR_Y - 66, 'rgba(88,56,34,.5)');
    for (let y = 70; y < FLOOR_Y - 40; y += 3) {
      if (rnd(x * 3.3 + y * 1.7) > 0.87) P(x + 5 + Math.floor(rnd(x + y) * 13), y, '#513522');
    }
  }
  R(0, 66, W, 3, '#1c110a');
  R(0, FLOOR_Y - 46, W, 4, '#170d08');

  /* ══ 기둥 ══ */
  function pillar(px, pw, y0, y1) {
    R(px, y0, pw, y1 - y0, '#7a2219');
    R(px + 1, y0, 5, y1 - y0, '#a53a29');
    R(px + 6, y0, 1, y1 - y0, '#b8482f');
    R(px + pw - 4, y0, 4, y1 - y0, '#5a1611');
    R(px, y0, pw, 2, '#bf4634');
    R(px, y1 - 5, pw, 5, '#480f0b');
    R(px + 4, y0 + 34, pw - 8, 2, '#c69a56');
    R(px + 4, y0 + 39, pw - 8, 1, '#8a6427');
    for (let y = y0 + 60; y < y1 - 26; y += 58) {
      R(px + 4, y, pw - 8, 1, 'rgba(198,154,86,.36)');
      R(px + 4, y + 2, pw - 8, 1, 'rgba(50,10,8,.30)');
    }
    R(px - 4, y1, pw + 8, 8, '#2f2a26');
    R(px - 3, y1, pw + 6, 5, '#4a423a');
    R(px - 4, y1 + 8, pw + 8, 2, 'rgba(20,10,6,.35)');
  }
  [[18, 26], [252, 20], [474, 20], [698, 20], [920, 20], [1126, 26]].forEach(([x, w]) => pillar(x, w, 66, 300));

  /* ══ 장지문 (왼쪽 복도) ══ */
  (function shoji() {
    const x0 = 44, y0 = 92, pw = 66, ph = 210, n = 3;
    R(x0 - 8, y0 - 8, pw * n + 16, ph + 16, '#22140e');
    R(x0 - 5, y0 - 5, pw * n + 10, ph + 10, '#59381f');
    R(x0 - 5, y0 - 5, pw * n + 10, 2, '#7d5530');
    for (let i = 0; i < n; i++) {
      const px = x0 + i * pw;
      const glow = g.createLinearGradient(0, y0, 0, y0 + ph);
      glow.addColorStop(0, '#fffaea');
      glow.addColorStop(0.55, '#f7ecd2');
      glow.addColorStop(1, '#e9d9b6');
      g.fillStyle = glow;
      g.fillRect(px, y0, pw - 4, ph);
      /* 종이 결 */
      for (let yy = y0 + 4; yy < y0 + ph - 4; yy += 4) R(px + 2, yy, pw - 8, 1, 'rgba(180,158,120,.18)');
      /* 격자 */
      R(px, y0, 3, ph, '#8a5f37');
      R(px, y0, 1, ph, '#a87a4c');
      R(px, y0, pw - 4, 3, '#8a5f37');
      R(px, y0 + ph - 3, pw - 4, 3, '#8a5f37');
      for (let k = 1; k < 5; k++) R(px, y0 + Math.round(ph * k / 5), pw - 4, 2, '#96703f');
      for (let k = 1; k < 3; k++) R(px + Math.round((pw - 4) * k / 3), y0, 2, ph, '#96703f');
      R(px, y0, pw - 4, 1, 'rgba(255,250,235,.35)');
      /* 비치는 불빛 */
      const gg = g.createRadialGradient(px + pw / 2, y0 + ph * 0.45, 4, px + pw / 2, y0 + ph * 0.45, 120);
      gg.addColorStop(0, 'rgba(255,214,150,.20)');
      gg.addColorStop(1, 'rgba(255,214,150,0)');
      g.fillStyle = gg;
      g.fillRect(px - 10, y0 - 10, pw + 20, ph + 20);
    }
    R(x0 - 8, y0 + ph + 8, pw * n + 16, 4, '#3a2415');
  })();

  /* ══ 창 : 밤 바다 · 기차 (유리는 비워 둔다) ══ */
  function windowFrame(x, y, w, h) {
    R(x - 8, y - 8, w + 16, h + 16, '#22140e');
    R(x - 6, y - 6, w + 12, h + 12, '#59381f');
    R(x - 6, y - 6, w + 12, 2, '#7d5530');
    R(x - 6, y + h + 4, w + 12, 2, '#3a2415');
    R(x - 2, y + h + 6, w + 4, 5, '#2a1a10');
    R(x - 4, y + h + 11, w + 8, 2, 'rgba(20,10,6,.3)');
    /* 안쪽 그늘 */
    R(x - 2, y - 2, w + 4, 2, 'rgba(3,6,12,.5)');
    R(x - 2, y + h, w + 4, 2, 'rgba(3,6,12,.45)');
    R(x - 2, y, 2, h, 'rgba(3,6,12,.45)');
    R(x + w, y, 2, h, 'rgba(3,6,12,.45)');
    windows.push({ x, y, w, h });
  }
  windowFrame(246, 80, 180, 202);
  windowFrame(446, 80, 180, 202);
  windowFrame(646, 80, 180, 202);

  /* ══ 현관 쪽지판 (나무 게시판 · 방명록) : 오른쪽 벽 ══ */
  (function board() {
    const bx = 838, by = 100, bw = 104, bh = 188;
    ell(bx + bw / 2, by + bh + 6, bw / 2, 6, 'rgba(20,10,6,.30)');
    R(bx - 6, by - 6, bw + 12, bh + 12, '#2a1a10');
    R(bx - 4, by - 4, bw + 8, bh + 8, '#6b4527');
    R(bx - 4, by - 4, bw + 8, 2, '#9a6c3e');
    for (let y = by; y < by + bh; y += 6) {
      R(bx, y, bw, 1, 'rgba(58,32,18,.28)');
      if (rnd(y) > 0.6) R(bx + Math.floor(rnd(y * 2) * bw), y, 1, 4, 'rgba(40,20,10,.22)');
    }
    R(bx, by, bw, 1, 'rgba(220,170,110,.25)');
    R(bx, by, 1, bh, 'rgba(220,170,110,.20)');
    R(bx + bw, by, 1, bh, 'rgba(30,14,6,.35)');
    R(bx, by + bh, bw, 1, 'rgba(30,14,6,.35)');
    /* 매달린 쪽지들 */
    const papers = [[8, 12, 38, 26, '#f6ecd2'], [54, 8, 42, 22, '#f2e2bd'], [12, 48, 44, 24, '#fbf3dc'], [58, 40, 38, 30, '#f4e6c6'], [10, 84, 40, 22, '#fff6e2'], [56, 78, 42, 26, '#f1e0ba'], [16, 116, 46, 24, '#f8eed6'], [62, 114, 32, 22, '#f3e4c2'], [22, 148, 42, 24, '#fbf2d8'], [68, 144, 28, 22, '#f0dfb8']];
    papers.forEach(([px, py, pw2, ph2, c], i) => {
      const X = bx + px, Y = by + py;
      R(X, Y, pw2, ph2, c);
      R(X, Y, pw2, 1, '#ffffff');
      R(X, Y + ph2 - 1, pw2, 1, 'rgba(150,120,80,.35)');
      R(X + 2, Y + 3, pw2 - 4, 1, 'rgba(80,50,30,.22)');
      R(X + 2, Y + 6, pw2 - 8, 1, 'rgba(80,50,30,.16)');
      P(X + Math.round(pw2 / 2), Y + 1, '#c44132');
      if (i % 3 === 0) R(X + 3, Y + 9, pw2 - 10, 1, 'rgba(80,50,30,.12)');
    });
    /* 이름표 : 밝고 크게 — 한눈에 '메모장'으로 보이게 */
    ell(bx + bw / 2, by - 26, 48, 6, 'rgba(255,220,150,.20)');
    R(bx - 20, by - 41, bw + 40, 32, '#2a160c');
    R(bx - 18, by - 39, bw + 36, 28, '#f3d79a');
    R(bx - 17, by - 38, bw + 34, 26, '#fff2cc');
    R(bx - 17, by - 38, bw + 34, 1, '#fffdf0');
    R(bx - 17, by - 13, bw + 34, 1, '#e2c084');
    R(bx - 18, by - 39, 2, 28, '#c9a25e');
    R(bx + bw + 16, by - 39, 2, 28, '#c9a25e');
    /* 이름 글자는 화면 좌표(#boardTag)에서 또렷하게 얹는다 */
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(bx - 2, by - 33, 6, 16);
    areas.board = { x: bx - 8, y: by - 36, w: bw + 16, h: bh + 42 };
  })();

  /* ══ 목욕탕 나무 약탕패 ══ */
  (function plaque() {
    const px = 500, py = 306, pw = 108, ph = 38;
    R(px - 3, py - 3, pw + 6, ph + 6, '#2a160c');
    R(px, py, pw, ph, '#8a5a30');
    R(px, py, pw, 2, '#b8823f');
    R(px, py + ph - 2, pw, 2, '#5a3618');
    R(px, py, 2, ph, '#a8723a');
    for (let y = py + 4; y < py + ph - 3; y += 5) R(px + 3, y, pw - 6, 1, 'rgba(60,32,14,.16)');
    for (let x = px + 6; x < px + pw - 4; x += 4) P(x, py + 2, 'rgba(255,220,160,.20)');
    g.fillStyle = '#231208';
    g.font = '700 17px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('藥 湯', px + pw / 2, py + ph / 2 + 1);
    g.fillStyle = 'rgba(255,226,170,.55)';
    g.font = '700 6px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    g.fillText('ゆ · 온천', px + pw / 2, py + ph - 6);
    g.textBaseline = 'alphabetic';
    R(px + 10, py + ph, 2, 14, '#4a2c18');
    R(px + pw - 12, py + ph, 2, 14, '#4a2c18');
    areas.plaque = { x: px, y: py, w: pw, h: ph };
  })();

  /* ══ 도코노마 (오른쪽) ══ */
  (function tokonoma() {
    R(950, 74, 172, 286, '#1b110a');
    R(954, 78, 164, 278, '#281a10');
    R(950, 74, 172, 3, '#3c2616');
    R(950, 356, 172, 5, '#120a06');
    R(946, 342, 180, 14, '#2e1c11');
    R(946, 342, 180, 2, '#4c3020');
    /* 족자 */
    R(990, 92, 84, 178, '#d6c69f');
    R(990, 92, 84, 4, '#3a2a1a');
    R(990, 266, 84, 4, '#3a2a1a');
    R(993, 97, 78, 168, '#eadfc0');
    /* 먹 그림 : 달 · 바다 · 배 */
    for (let yy = 0; yy < 74; yy++) R(998, 110 + yy, 68, 1, 'rgba(52,62,74,' + (0.04 + (yy / 74) * 0.12).toFixed(3) + ')');
    ell(1044, 132, 17, 17, 'rgba(110,100,84,.28)');
    ell(1044, 132, 12, 12, '#e9dfbf');
    ell(1042, 131, 8, 8, '#f5efd8');
    for (let i = 0; i < 5; i++) R(1004 + i * 15, 182 + i, 12, 1, 'rgba(52,62,74,.45)');
    R(1016, 196, 3, 2, '#4a4a50'); R(1021, 194, 11, 4, '#4a4a50');
    R(1027, 182, 1, 10, '#4a4a50'); R(1023, 188, 1, 5, '#4a4a50');
    for (let i = 0; i < 3; i++) R(1006 + i * 16, 216 + i * 3, 14, 1, 'rgba(52,62,74,.24)');
    P(1060, 222, '#9e3b2c'); P(1061, 222, '#9e3b2c'); P(1060, 223, '#9e3b2c');
    /* 꽃병 */
    R(1030, 286, 22, 32, '#37414a');
    R(1031, 286, 20, 4, '#4f5a66');
    R(1034, 291, 2, 22, 'rgba(255,255,255,.10)');
    R(1039, 273, 2, 14, '#2e3b2a');
    R(1034, 268, 12, 1, '#2e3b2a');
    P(1036, 263, '#d66a86'); P(1037, 262, '#e88aa2'); P(1034, 265, '#c95a78');
    P(1046, 260, '#e6c46a'); P(1045, 259, '#f2d98c');
    /* 다루마 */
    ell(1086, 320, 15, 17, '#a83227');
    ell(1086, 318, 13, 15, '#c44132');
    ell(1086, 314, 9, 7, '#f6efdc');
    P(1082, 313, '#241a12'); P(1089, 313, '#241a12');
    R(1083, 319, 7, 1, '#241a12');
    R(950, 330, 172, 1, 'rgba(230,200,150,.14)');
  })();

  /* ══ 난간 (벽과 바닥 사이) ══ */
  (function railing() {
    R(0, 300, 946, 7, '#8a2a21');
    R(0, 300, 946, 2, '#b4432f');
    R(0, 306, 946, 1, '#571510');
    for (let x = 8; x < 946; x += 26) {
      R(x, 307, 5, 12, '#79231a');
      R(x, 307, 1, 12, '#a63728');
    }
    R(0, 318, 946, 6, '#8a2a21');
    R(0, 318, 946, 1, '#b4432f');
    for (let x = 8; x < 946; x += 26) {
      R(x, 324, 5, 17, '#6b1e16');
      R(x, 324, 1, 17, '#9c3325');
    }
    R(0, 341, 946, 9, '#5a1710');
    R(0, 341, 946, 2, '#8b2a1f');
    R(0, 350, 946, FLOOR_Y - 350, '#35100c');
    for (let x = 0; x < 946; x += 4) R(x, 350, 1, FLOOR_Y - 350, 'rgba(0,0,0,.20)');
  })();

  /* ══ 초롱 ══ */
  function chochin(cx, cy, r) {
    g.save();
    const halo = g.createRadialGradient(cx, cy, 2, cx, cy, r * 6);
    halo.addColorStop(0, 'rgba(255,200,120,.42)');
    halo.addColorStop(0.3, 'rgba(255,152,62,.18)');
    halo.addColorStop(0.62, 'rgba(255,120,40,.07)');
    halo.addColorStop(1, 'rgba(255,110,30,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(cx, cy, r * 6, 0, 7); g.fill();
    g.restore();
    R(cx, cy - r - 26, 1, 24, '#2a1a12');
    R(cx - 5, cy - r - 6, 11, 6, '#2b1b12');
    R(cx - 5, cy - r - 6, 11, 1, '#4a3020');
    R(cx - 5, cy + r, 11, 6, '#2b1b12');
    for (let y = -r; y <= r; y++) {
      const w = Math.round(r * Math.sqrt(Math.max(0, 1 - (y * y) / (r * r))));
      const t = (y + r) / (2 * r);
      const rr = Math.round(238 - t * 30), gg = Math.round(150 - t * 34), bb = Math.round(64 - t * 20);
      R(cx - w, cy + y, w * 2, 1, 'rgb(' + rr + ',' + gg + ',' + bb + ')');
      if (y % 3 === 0) R(cx - w, cy + y, w * 2, 1, 'rgba(150,60,22,.32)');
      if (y % 3 === 1) { P(cx - w + 1, cy + y, 'rgba(255,226,170,.35)'); P(cx + w - 2, cy + y, 'rgba(120,40,14,.35)'); }
    }
    for (let y = -r + 5; y < r - 3; y++) {
      const w = Math.round(r * Math.sqrt(Math.max(0, 1 - (y * y) / (r * r))));
      P(cx - w + 4, cy + y, 'rgba(255,238,196,.55)');
      P(cx - w + 5, cy + y, 'rgba(255,222,168,.28)');
    }
    R(cx - 3, cy - 5, 7, 11, 'rgba(122,38,16,.36)');
    P(cx, cy - 4, '#ffe0ad'); P(cx - 1, cy - 3, '#ffe0ad'); P(cx + 1, cy - 3, '#ffe0ad');
    P(cx - 2, cy - 1, '#ffe0ad'); P(cx + 2, cy - 1, '#ffe0ad');
    P(cx - 1, cy + 1, '#ffe0ad'); P(cx + 1, cy + 1, '#ffe0ad'); P(cx, cy + 2, '#ffe0ad');
    R(cx - 2, cy + r + 5, 5, 1, '#c8955c');
    R(cx - 1, cy + r + 6, 3, 4, '#a8703c');
    lanterns.push({ x: cx, y: cy, r });
  }
  chochin(232, 118, 12);
  chochin(436, 112, 12);
  chochin(636, 112, 12);
  chochin(944, 116, 11);

  /* ══ 온천장 붉은 초롱불 줄 ══ */
  (function redString() {
    const y0 = 30;
    R(0, y0, W, 1, '#2a1a12');
    R(0, y0 + 1, W, 1, 'rgba(120,80,50,.35)');
    for (let x = 56; x < W - 30; x += 118) {
      const cy = y0 + 20, r = 7;
      const halo = g.createRadialGradient(x, cy, 1, x, cy, r * 5);
      halo.addColorStop(0, 'rgba(255,120,70,.30)');
      halo.addColorStop(1, 'rgba(255,90,40,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(x, cy, r * 5, 0, 7); g.fill();
      R(x, y0 + 1, 1, 6, '#3a2014');
      R(x - 3, y0 + 5, 7, 2, '#2b1b12');
      for (let dy = -r; dy <= r; dy++) {
        const ww = Math.round(r * Math.sqrt(Math.max(0, 1 - (dy * dy) / (r * r))));
        R(x - ww, cy + dy, ww * 2, 1, dy < 0 ? '#d64a34' : '#c03a28');
        if (dy % 3 === 0) R(x - ww, cy + dy, ww * 2, 1, 'rgba(140,30,18,.30)');
      }
      P(x - 3, cy - 2, 'rgba(255,200,160,.55)');
      R(x - 2, cy + r, 5, 2, '#2b1b12');
      R(x - 1, cy + r + 2, 2, 2, '#c8955c');
      lanterns.push({ x, y: cy, r });
    }
  })();

  /* ══ 바닥 : 다다미 ══ */
  R(0, FLOOR_Y, W, H - FLOOR_Y, '#9d7f3f');
  for (let y = FLOOR_Y; y < H; y++) {
    if (y % 2 === 0) R(0, y, W, 1, 'rgba(196,166,96,.22)');
    if (y % 5 === 0) R(0, y, W, 1, 'rgba(110,84,36,.16)');
  }
  function mat(x, y, w, h, seed) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const x0 = Math.max(0, x), y0 = Math.max(FLOOR_Y, y);
    const x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
    if (x1 <= x0 || y1 <= y0) return;
    g.save();
    g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
    R(x, y, w, h, '#b09148');
    for (let yy = y + 3; yy < y + h - 3; yy += 2) {
      R(x + 4, yy, w - 8, 1, 'rgba(126,96,38,.30)');
      if (rnd(seed + yy) > 0.70) R(x + 6 + Math.floor(rnd(seed + yy * 2) * (w - 16)), yy, 7 + Math.floor(rnd(seed + yy) * 12), 1, 'rgba(212,184,116,.38)');
    }
    for (let xx = x + 6; xx < x + w - 4; xx += 9) R(xx, y + 5, 1, h - 10, 'rgba(150,122,58,.11)');
    R(x, y, w, 7, '#2b4437');
    R(x, y + h - 7, w, 7, '#2b4437');
    R(x, y, 7, h, '#2b4437');
    R(x + w - 7, y, 7, h, '#2b4437');
    R(x, y, w, 1, 'rgba(126,166,136,.5)');
    R(x, y + 7, w, 1, 'rgba(0,0,0,.30)');
    R(x, y + h - 1, w, 1, 'rgba(0,0,0,.32)');
    for (let xx = x + 10; xx < x + w - 9; xx += 13) {
      P(xx, y + 2, '#5b856c'); P(xx + 2, y + 3, '#3f6350');
      P(xx, y + h - 5, '#5b856c'); P(xx + 2, y + h - 4, '#3f6350');
    }
    for (let yy = y + 11; yy < y + h - 9; yy += 13) { P(x + 2, yy, '#5b856c'); P(x + w - 4, yy, '#5b856c'); }
    g.restore();
  }
  const MW = 172, MH = 222;
  for (let r = 0, y = FLOOR_Y; y < H; r++, y += MH) {
    const off = (r % 2) ? Math.round(MW / 2) : 0;
    for (let x = -off; x < W; x += MW) mat(x, y, MW + 1, MH + 1, r * 31 + x + 7);
  }
  /* 복도 나무 길 : 바닥 위쪽 띠 */
  R(0, FLOOR_Y, W, 26, '#6b4527');
  R(0, FLOOR_Y, W, 3, '#8a5c34');
  R(0, FLOOR_Y + 23, W, 3, '#3a2415');
  for (let x = 0; x < W; x += 44) R(x, FLOOR_Y + 3, 1, 20, 'rgba(58,32,18,.55)');
  /* 방 가장자리 나무 턱 */
  R(0, FLOOR_Y + 26, 26, H - FLOOR_Y - 26, '#2e1c11');
  R(0, FLOOR_Y + 26, 5, H - FLOOR_Y - 26, '#4c3020');
  R(W - 26, FLOOR_Y + 26, 26, H - FLOOR_Y - 26, '#2e1c11');
  R(W - 5, FLOOR_Y + 26, 5, H - FLOOR_Y - 26, '#4c3020');
  R(0, H - 34, W, 34, '#291a10');
  R(0, H - 34, W, 3, '#4a2f1c');
  R(0, H - 34, W, 1, '#0f0906');

  /* ══ 벽 그늘 · 바닥 반사광 ══ */
  const ao = g.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 54);
  ao.addColorStop(0, 'rgba(40,20,10,.40)');
  ao.addColorStop(1, 'rgba(40,20,10,0)');
  g.fillStyle = ao; g.fillRect(0, FLOOR_Y, W, 54);

  /* 밤 기운 : 전체를 따뜻하고 어둡게 깔고 그 위에 등불을 얹는다 */
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = 'rgb(170,152,136)';
  g.fillRect(0, 0, W, H);
  g.restore();

  g.save();
  g.globalCompositeOperation = 'lighter';
  lanterns.forEach((L) => {
    const gr = g.createRadialGradient(L.x, FLOOR_Y + 74, 4, L.x, FLOOR_Y + 74, 150);
    gr.addColorStop(0, 'rgba(255,178,96,.18)');
    gr.addColorStop(0.42, 'rgba(255,146,62,.07)');
    gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(L.x, FLOOR_Y + 74, 150, 120, 0, 0, 7); g.fill();
  });
  /* 장지문 너머 불빛 */
  const sgj = g.createLinearGradient(0, 92, 0, 302);
  sgj.addColorStop(0, 'rgba(255,238,190,.34)');
  sgj.addColorStop(1, 'rgba(255,226,160,.12)');
  g.fillStyle = sgj;
  g.fillRect(40, 92, 66 * 3 - 4, 210);
  windows.forEach((wd) => {
    const gr = g.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 420);
    gr.addColorStop(0, 'rgba(146,186,255,.11)');
    gr.addColorStop(1, 'rgba(120,160,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(wd.x, FLOOR_Y); g.lineTo(wd.x + wd.w, FLOOR_Y);
    g.lineTo(wd.x + wd.w + 66, FLOOR_Y + 420); g.lineTo(wd.x + 46, FLOOR_Y + 420);
    g.closePath(); g.fill();
  });
  g.restore();

  /* ══ 벽가 소품 : 숯검댕이 + 별사탕 ══ */
  function soot(cx, cy, r) {
    ell(cx, cy + r * 0.7, r + 2, 3, 'rgba(0,0,0,.22)');
    for (let a = 0; a < 28; a++) {
      const th = a / 28 * Math.PI * 2;
      const rr = r + (a % 3 === 0 ? 2 : 0);
      ell(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr * 0.8, 2.4, 2.2, '#17131c');
    }
    ell(cx, cy, r, r * 0.86, '#241f2a');
    ell(cx - 1, cy - 1, r - 2, r * 0.7, '#37303f');
    ell(cx - 3, cy - 1, 2.8, 3.4, '#fbf6ea');
    ell(cx + 3, cy - 1, 2.8, 3.4, '#fbf6ea');
    P(cx - 3, cy - 1, '#221c28'); P(cx + 3, cy - 1, '#221c28');
    P(cx - 4, cy - 2, '#ffffff'); P(cx + 2, cy - 2, '#ffffff');
  }
  soot(272, 402, 7); soot(296, 416, 6); soot(322, 400, 6.5);
  function star(x, y, c) {
    P(x, y - 1, c); P(x - 1, y, c); P(x, y, c); P(x + 1, y, c); P(x, y + 1, c);
  }
  star(288, 428, '#ffe08a'); star(288, 429, '#e8a838'); star(314, 422, '#fff0b0');
  P(310, 436, '#ffe08a'); P(336, 432, '#f8e3a0');

  /* ══ 수납장 (찻단지 · 주전자) ══ */
  (function tansu() {
    const X = 44, Y = 392, Wd = 208, Ht = 76;
    ell(X + Wd / 2, Y + Ht + 3, Wd / 2, 8, 'rgba(30,14,6,.28)');
    R(X, Y, Wd, Ht, '#4a2c1b');
    R(X, Y, Wd, 5, '#6b4227');
    R(X, Y, Wd, 1, '#8a5a35');
    R(X, Y, 2, Ht, '#6b4227');
    R(X + Wd - 2, Y, 2, Ht, '#301b10');
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        const dx = X + 8 + j * 96, dy = Y + 12 + i * 28;
        R(dx, dy, 88, 24, '#5c3823');
        R(dx, dy, 88, 1, '#7d5232');
        R(dx + 38, dy + 9, 12, 3, '#c69a56');
        R(dx + 38, dy + 9, 12, 1, '#e2bc7c');
      }
    }
    R(X, Y + Ht, Wd, 4, '#291509');
    const ty2 = Y - 4;
    R(X + 14, ty2 - 18, 20, 18, '#6e4a2c');
    R(X + 14, ty2 - 18, 20, 4, '#8a5f3a');
    R(X + 17, ty2 - 22, 14, 4, '#523722');
    R(X + 20, ty2 - 9, 9, 1, '#a87a4c');
    const kx = X + 66, ky = ty2 - 4;
    ell(kx, ky, 15, 9, '#3a352f');
    ell(kx, ky - 3, 14, 7, '#4e4840');
    ell(kx - 6, ky - 4, 5, 3, '#6a6258');
    R(kx + 11, ky - 3, 9, 3, '#3a352f');
    R(kx + 18, ky - 6, 3, 4, '#3a352f');
    R(kx - 1, ky - 11, 4, 3, '#2c2824');
    R(X + 104, ty2 - 13, 18, 13, '#4a3a2a');
    R(X + 104, ty2 - 13, 18, 1, '#6b563d');
    for (let i = 0; i < 5; i++) R(X + 107 + i * 4, ty2 - 25 - (i % 2) * 5, 1, 13, '#4f6b38');
    /* 찻잔 */
    ell(X + 150, ty2 - 2, 7, 2.4, '#e4d6bd');
    R(X + 144, ty2 - 7, 12, 1, '#f4ead8');
    R(X + 144, ty2 - 6, 12, 4, '#efe2c8');
  })();

  /* ══ 낮은 탁자 ══ */
  (function table() {
    const TX = 430, TY = 860, TW = 300;
    const grd = g.createRadialGradient(TX + TW / 2, TY + 92, 8, TX + TW / 2, TY + 92, TW / 2 + 14);
    grd.addColorStop(0, 'rgba(38,18,8,.34)');
    grd.addColorStop(0.65, 'rgba(38,18,8,.16)');
    grd.addColorStop(1, 'rgba(38,18,8,0)');
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(TX + TW / 2, TY + 92, TW / 2 + 14, 22, 0, 0, 7); g.fill();
    R(TX + 16, TY + 58, 16, 38, '#3d2015');
    R(TX + 16, TY + 58, 4, 38, '#5c3220');
    R(TX + TW - 32, TY + 58, 16, 38, '#3d2015');
    R(TX + TW - 32, TY + 58, 4, 38, '#5c3220');
    R(TX + 12, TY + 92, 22, 3, 'rgba(20,10,4,.30)');
    R(TX + TW - 34, TY + 92, 22, 3, 'rgba(20,10,4,.30)');
    R(TX + 3, TY, TW - 6, 36, '#7b462a');
    R(TX + 3, TY, TW - 6, 3, '#8f5333');
    R(TX + 3, TY, 3, 36, '#8a5030');
    R(TX + TW - 6, TY, 3, 36, '#4f2919');
    for (let x = TX + 10; x < TX + TW - 10; x += 6) {
      if (rnd(x) > 0.45) R(x, TY + 6 + Math.floor(rnd(x * 2) * 24), 1, 6 + Math.floor(rnd(x) * 9), 'rgba(40,18,8,.16)');
    }
    R(TX + 9, TY + 4, TW - 18, 2, 'rgba(226,176,124,.30)');
    R(TX + 3, TY + 36, TW - 6, 23, '#3e1c11');
    R(TX + 3, TY + 36, TW - 6, 2, '#6e3d26');
    R(TX + 3, TY + 56, TW - 6, 3, '#341708');
    /* 찻주전자 */
    const px = TX + 74, py = TY + 20;
    ell(px, py + 2, 20, 7, 'rgba(0,0,0,.22)');
    ell(px, py - 2, 19, 12, '#52423a');
    ell(px, py - 5, 17, 9, '#6b5348');
    ell(px - 5, py - 8, 7, 4, '#8a7060');
    ell(px, py - 12, 6, 3.4, '#40332c');
    R(px - 2, py - 17, 4, 5, '#c9a86a');
    P(px - 3, py - 18, '#e2c68e');
    R(px + 15, py - 6, 12, 4, '#52423a');
    R(px + 25, py - 9, 3, 5, '#52423a');
    for (let i = 0; i < 7; i++) P(px + 26 + (i % 2), py - 13 - i * 3, 'rgba(240,238,230,' + (0.22 - i * 0.025).toFixed(2) + ')');
    /* 다기 */
    function cup(cx, cy) {
      ell(cx, cy + 4, 7, 2.2, 'rgba(0,0,0,.26)');
      R(cx - 5, cy - 3, 11, 1, '#e4d6bd');
      R(cx - 4, cy - 2, 9, 4, '#f4ead8');
      R(cx - 4, cy + 2, 6, 1, '#c9b795');
      R(cx - 4, cy - 2, 1, 4, '#fffdf4');
      ell(cx, cy - 3, 5.4, 2.2, '#c9b795');
      ell(cx, cy - 3, 4.2, 1.5, '#7d9a68');
      P(cx - 1, cy - 4, 'rgba(255,255,255,.55)');
    }
    cup(TX + 148, TY + 18); cup(TX + 172, TY + 24); cup(TX + 194, TY + 15);
    /* 당고 접시 */
    R(TX + 216, TY + 20, 46, 4, '#d9cbb2');
    R(TX + 218, TY + 24, 42, 3, '#b9a888');
    ['#f0c0cc', '#f6f0dc', '#bcd9a8'].forEach((c, i) => {
      ell(TX + 228 + i * 10, TY + 15, 5, 5, c);
      P(TX + 226 + i * 10, TY + 12, 'rgba(255,255,255,.6)');
    });
  })();

  /* ══ 좌식 방석 ══ */
  function zabuton(cx, cy, w, h, c1, c2, c3) {
    ell(cx, cy + h / 2 - 5, w / 2 + 3, 8, 'rgba(30,16,8,.24)');
    for (let y = 0; y < h; y++) {
      const inset = y < 6 ? Math.round((6 - y) * 1.9) : (y > h - 6 ? (y - (h - 6)) * 1.9 : 0);
      const ww = w - inset * 2;
      R(cx - ww / 2, cy - h / 2 + y, ww, 1, y < 4 ? c2 : (y > h - 6 ? c3 : c1));
    }
    for (let x = -w / 2 + 6; x < w / 2 - 6; x += 5) {
      P(cx + x, cy - h / 2 + 5, 'rgba(255,255,255,.30)');
      P(cx + x, cy + h / 2 - 6, 'rgba(0,0,0,.22)');
    }
    for (let y = -h / 2 + 7; y < h / 2 - 7; y += 5) {
      P(cx - w / 2 + 6, cy + y, 'rgba(255,255,255,.22)');
      P(cx + w / 2 - 7, cy + y, 'rgba(0,0,0,.18)');
    }
    P(cx, cy, 'rgba(0,0,0,.30)'); P(cx + 1, cy, 'rgba(0,0,0,.20)'); P(cx, cy + 1, 'rgba(255,255,255,.18)');
  }
  zabuton(352, 916, 88, 66, '#6a4a86', '#7d5a99', '#4f3364');
  zabuton(806, 908, 88, 66, '#a8443a', '#bd584c', '#843028');
  zabuton(560, 1066, 88, 66, '#4d6a8c', '#5e7d9f', '#3a5270');

  /* ══ 이불 자리 ══ */
  (function futon() {
    const FX = 796, FY = 996, FW = 300, FH = 172;
    ell(FX + FW / 2, FY + FH - 4, FW / 2 + 8, 15, 'rgba(34,16,8,.26)');
    for (let y = 0; y < FH; y++) {
      const inset = y < 9 ? Math.round((9 - y) * 1.7) : (y > FH - 12 ? (y - (FH - 12)) * 2 : 0);
      R(FX + inset, FY + y, FW - inset * 2, 1, y < 5 ? '#f3e9d4' : '#e6d9be');
    }
    R(FX + 10, FY + 4, FW - 20, 1, 'rgba(255,255,255,.55)');
    const QX = FX + 14, QY = FY + 30, QW = FW - 28, QH = 118;
    for (let y = 0; y < QH; y++) {
      const inset = y < 12 ? Math.round((12 - y) * 1.7) : (y > QH - 14 ? (y - (QH - 14)) * 1.8 : 0);
      const c = y < 7 ? '#3f5580' : (y > QH - 9 ? '#26365a' : '#33456e');
      R(QX + inset, QY + y, QW - inset * 2, 1, c);
    }
    R(QX + 7, QY + 2, QW - 14, 1, '#5a719c');
    for (let y = QY + 15; y < QY + QH - 16; y += 17) {
      for (let x = QX + 15; x < QX + QW - 15; x += 17) {
        const ox = (Math.round((y - QY) / 17) % 2) ? 8 : 0;
        P(x + ox, y, 'rgba(226,236,255,.40)');
        P(x + ox + 1, y, 'rgba(226,236,255,.22)');
        P(x + ox, y + 1, 'rgba(226,236,255,.14)');
      }
    }
    R(QX + 8, QY + 10, QW - 16, 18, '#42577f');
    R(QX + 8, QY + 10, QW - 16, 3, '#63799f');
    R(QX + 8, QY + 27, QW - 16, 1, 'rgba(20,30,54,.35)');
    for (let x = QX + 15; x < QX + QW - 15; x += 9) P(x, QY + 24, 'rgba(0,0,0,.12)');
    for (let y = 0; y < 32; y++) {
      const inset = y < 8 ? Math.round((8 - y) * 1.5) : (y > 26 ? (y - 26) * 1.8 : 0);
      R(FX + 22 + inset, FY + 24 + y, 74 - inset * 2, 1, y < 4 ? '#ffffff' : (y > 27 ? '#d6c9b0' : '#faf3e4'));
    }
    R(FX + 30, FY + 34, 58, 1, 'rgba(198,184,158,.45)');
    ell(QX + QW * 0.62, QY + 78, 40, 16, 'rgba(226,232,246,.10)');
    R(QX + 5, QY + QH - 8, QW - 10, 5, '#2a3a60');
    R(QX + 5, QY + QH - 8, QW - 10, 1, '#4b6291');
    R(FX + FW - 42, QY + 18, 28, 84, '#2d3d63');
    R(FX + FW - 42, QY + 18, 4, 84, '#41567f');
    ell(FX + 226, FY + 46, 10, 8, '#f4e6cf');
    ell(FX + 226, FY + 42, 7, 5, '#fff8ec');
    P(FX + 222, FY + 42, '#3a2a1c'); P(FX + 229, FY + 42, '#3a2a1c');
    R(FX + 220, FY + 50, 13, 4, '#e6d5b8');
  })();

  /* ══ 화분 (대나무) ══ */
  (function plant() {
    const cx = 1122, cy = 430;
    ell(cx, cy + 30, 28, 7, 'rgba(30,16,8,.25)');
    R(cx - 22, cy, 44, 32, '#5a3c2a');
    R(cx - 22, cy, 44, 4, '#7d5a3e');
    R(cx - 19, cy + 4, 38, 25, '#472d1e');
    R(cx - 22, cy + 29, 44, 4, '#2a1a10');
    R(cx - 18, cy, 4, 32, 'rgba(255,255,255,.10)');
    for (let i = 0; i < 6; i++) {
      const bx = cx - 14 + i * 6, hh = 48 + Math.round(rnd(i) * 40);
      R(bx, cy - hh, 4, hh, '#4f6b38');
      R(bx, cy - hh, 1, hh, '#6c8c4c');
      for (let k = 0; k < 5; k++) {
        const ly = cy - hh + 8 + k * 13;
        const side = (k + i) % 2 ? 1 : -1;
        R(bx + (side > 0 ? 4 : -8), ly, 10, 3, '#5f8040');
        R(bx + (side > 0 ? 4 : -8), ly, 4, 1, '#7fa05a');
      }
    }
  })();

  /* ══ 바깥으로 나가는 발문 (아래 왼쪽) ══ */
  (function gate() {
    const gx = 52, gy = 1122, gw = 176, gh = 112;
    R(gx - 10, gy - 14, gw + 20, gh + 16, '#1a0f09');
    R(gx - 6, gy - 10, gw + 12, gh + 12, '#4a2c18');
    R(gx - 4, gy - 6, gw + 8, 6, '#6b4227');
    R(gx, gy, gw, gh, '#241610');
    R(gx + 4, gy + 4, gw - 8, gh - 8, '#3a2415');
    for (let x = gx + 10; x < gx + gw - 8; x += 12) R(x, gy + 8, 2, gh - 16, '#54351f');
    /* 문 너머 밤 거리 불빛 */
    const gl = g.createLinearGradient(0, gy + 8, 0, gy + gh - 8);
    gl.addColorStop(0, 'rgba(255,186,110,.55)');
    gl.addColorStop(1, 'rgba(255,140,60,.18)');
    g.fillStyle = gl;
    g.fillRect(gx + 8, gy + 8, gw - 16, gh - 16);
    R(gx + 8, gy + 8, gw - 16, 2, '#8a5a30');
    R(gx + 8, gy + 8, 2, gh - 16, '#8a5a30');
    R(gx + gw - 10, gy + 8, 2, gh - 16, '#8a5a30');
    /* 발문 이름표 */
    R(gx + 44, gy - 30, 88, 22, '#2a160c');
    R(gx + 46, gy - 28, 84, 18, '#f3d79a');
    g.fillStyle = '#5a2a10';
    g.font = '700 11px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🌉 바깥으로', gx + 88, gy - 19);
    g.textBaseline = 'alphabetic';
    areas.door = { x: gx - 10, y: gy - 34, w: gw + 20, h: gh + 40 };
  })();

  /* ══ 벽 전체 그늘 · 비네트 ══ */
  const vg = g.createLinearGradient(0, 0, 0, 140);
  vg.addColorStop(0, 'rgba(0,0,0,.45)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg; g.fillRect(0, 0, W, 140);
  const vg2 = g.createLinearGradient(0, H - 150, 0, H);
  vg2.addColorStop(0, 'rgba(0,0,0,0)'); vg2.addColorStop(1, 'rgba(0,0,0,.38)');
  g.fillStyle = vg2; g.fillRect(0, H - 150, W, 150);
  const vg3 = g.createLinearGradient(0, 0, 84, 0);
  vg3.addColorStop(0, 'rgba(0,0,0,.34)'); vg3.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg3; g.fillRect(0, 0, 84, H);
  const vg4 = g.createLinearGradient(W - 84, 0, W, 0);
  vg4.addColorStop(0, 'rgba(0,0,0,0)'); vg4.addColorStop(1, 'rgba(0,0,0,.34)');
  g.fillStyle = vg4; g.fillRect(W - 84, 0, 84, H);

  const solids = [
    { x: 0, y: 0, w: W, h: FLOOR_Y + 26 },
    { x: 0, y: FLOOR_Y, w: 28, h: H - FLOOR_Y },
    { x: W - 28, y: FLOOR_Y, w: 28, h: H - FLOOR_Y },
    { x: 0, y: H - 36, w: W, h: 36 },
    { x: 40, y: 376, w: 216, h: 96 },      /* 수납장 */
    { x: 424, y: 852, w: 312, h: 158 },    /* 탁자 */
    { x: 790, y: 990, w: 312, h: 182 },    /* 이불 */
    { x: 1096, y: 396, w: 56, h: 70 }      /* 화분 */
  ];
  return { cv, solids, windows, lanterns, board: areas.board, plaque: areas.plaque, door: areas.door };
}

/* ══════════════════════════════════════════════════════════════
   바깥 : 밤의 온천 거리 + 붉은 다리 (다실의 2배 크기, 2320×1260)
   위쪽은 상점가, 가운데는 강과 붉은 다리, 아래쪽은 노점 거리.
   다리 위가 위험 구역(황금 별)이다.
   ══════════════════════════════════════════════════════════════ */
function buildOutside(W, H, FLOOR_Y) {
  const cv = mk(W, H);
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const rnd = (n) => { const s = Math.sin(n * 91.7 + 47.3) * 21873.13; return s - Math.floor(s); };
  const ell = (cx, cy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); };
  const solids = [];
  const lanterns = [];
  const RIVER = { y0: 430, y1: 744 };
  const BRIDGE = { x0: 900, x1: 1420 };

  /* ── 밤하늘 ── */
  const sky = g.createLinearGradient(0, 0, 0, 430);
  sky.addColorStop(0, '#0a1020');
  sky.addColorStop(0.55, '#14203a');
  sky.addColorStop(1, '#2a2a46');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, 430);
  for (let i = 0; i < 240; i++) {
    const x = rnd(i) * W, y = rnd(i + 50) * 320;
    const a = 0.25 + rnd(i + 7) * 0.6;
    R(x, y, 1.5, 1.5, 'rgba(226,236,255,' + a.toFixed(2) + ')');
  }
  /* 달 */
  ell(W * 0.76, 96, 54, 54, 'rgba(255,244,214,.16)');
  ell(W * 0.76, 96, 40, 40, '#f6efd2');
  ell(W * 0.76 - 10, 86, 9, 8, 'rgba(214,206,180,.55)');
  ell(W * 0.76 + 12, 106, 13, 10, 'rgba(214,206,180,.45)');

  /* ── 위쪽 상점가 (여관 · 온천집) ── */
  R(0, 300, W, 140, '#1a1420');
  const shops = [
    { x: 40, w: 300, h: 210, c: '#3a2a24', sign: '溫' },
    { x: 360, w: 260, h: 180, c: '#33262a', sign: '湯' },
    { x: 1480, w: 280, h: 200, c: '#302630', sign: '宿' },
    { x: 1780, w: 260, h: 176, c: '#362a26', sign: '茶' },
    { x: 2060, w: 220, h: 196, c: '#2c2228', sign: '酒' }
  ];
  shops.forEach((s, i) => {
    const y = 430 - s.h;
    R(s.x, y, s.w, s.h, s.c);
    R(s.x, y, s.w, 10, '#4a3a30');
    R(s.x + 8, y + 16, s.w - 16, 6, '#241a18');
    /* 창문 불빛 */
    for (let k = 0; k < Math.floor(s.w / 70); k++) {
      const wx = s.x + 20 + k * 70, wy = y + 46;
      R(wx, wy, 42, 52, 'rgba(255,196,110,.82)');
      R(wx, wy, 42, 3, 'rgba(255,232,170,.9)');
      R(wx + 20, wy, 2, 52, 'rgba(120,60,20,.35)');
      R(wx, wy + 24, 42, 2, 'rgba(120,60,20,.28)');
      R(wx - 3, wy - 3, 48, 3, '#1c1210');
    }
    /* 지붕 */
    g.fillStyle = '#151018';
    g.beginPath();
    g.moveTo(s.x - 14, y + 4);
    g.lineTo(s.x + s.w / 2, y - 34);
    g.lineTo(s.x + s.w + 14, y + 4);
    g.closePath(); g.fill();
    R(s.x - 14, y + 2, s.w + 28, 8, '#221a20');
    /* 간판 */
    R(s.x + s.w - 56, y + 12, 34, 62, '#7a2418');
    R(s.x + s.w - 52, y + 16, 26, 54, '#e8d8b0');
    g.fillStyle = '#5a1a12';
    g.font = '700 20px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s.sign, s.x + s.w - 39, y + 44);
    /* 초롱 */
    const lx = s.x + 26;
    const ly = y + 30;
    const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 70);
    halo.addColorStop(0, 'rgba(255,170,90,.40)');
    halo.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(lx, ly, 70, 0, 7); g.fill();
    ell(lx, ly, 9, 12, '#e0563c');
    R(lx - 9, ly - 3, 18, 2, 'rgba(150,40,24,.4)');
    R(lx - 9, ly + 3, 18, 2, 'rgba(150,40,24,.4)');
    R(lx - 1, ly - 14, 2, 4, '#2a1a12');
    lanterns.push({ x: lx, y: ly, r: 9 });
    solids.push({ x: s.x, y: y + 40, w: s.w, h: s.h - 40 });
  });
  solids.push({ x: 0, y: 0, w: W, h: 430 });

  /* ── 다리 건너 큰 목욕탕 (油屋) ── */
  (function bathhouse() {
    const x0 = 620, x1 = 1500, base = 436;
    /* 본관 */
    R(x0, 210, x1 - x0, base - 210, '#3a2028');
    R(x0, 210, x1 - x0, 6, '#5a3438');
    R(x0 + 12, 224, x1 - x0 - 24, base - 238, '#2a1620');
    /* 창문 불빛 (3줄) */
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 9; c++) {
        const wx = x0 + 46 + c * 88, wy = 250 + r * 58;
        R(wx, wy, 50, 36, r === 1 && c === 4 ? 'rgba(255,246,206,.95)' : 'rgba(255,196,110,.86)');
        R(wx, wy, 50, 3, 'rgba(255,238,180,.9)');
        R(wx + 24, wy, 2, 36, 'rgba(110,50,20,.32)');
        R(wx, wy + 17, 50, 1, 'rgba(110,50,20,.26)');
        R(wx - 4, wy - 4, 58, 3, '#1c1216');
        if (c % 2 === 0) {
          const lx = wx + 25, ly = wy - 12;
          ell(lx, ly, 6, 8, '#e0563c');
          R(lx - 6, ly - 2, 12, 2, 'rgba(150,40,24,.32)');
          R(lx - 1, ly - 11, 2, 4, '#2a1a12');
          lanterns.push({ x: lx, y: ly, r: 6 });
        }
      }
    }
    /* 지붕 3단 */
    function roof(cx, y, half, h, col, edge) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(cx - half, y);
      g.quadraticCurveTo(cx - half * 0.72, y - h * 0.55, cx, y - h);
      g.quadraticCurveTo(cx + half * 0.72, y - h * 0.55, cx + half, y);
      g.quadraticCurveTo(cx + half * 0.6, y + h * 0.18, cx, y + h * 0.10);
      g.quadraticCurveTo(cx - half * 0.6, y + h * 0.18, cx - half, y);
      g.closePath(); g.fill();
      g.fillStyle = edge;
      g.fillRect(cx - half, y - 2, half * 2, 3);
    }
    roof((x0 + x1) / 2, 214, (x1 - x0) / 2 + 12, 34, '#22161c', '#4a3038');
    roof((x0 + x1) / 2, 168, (x1 - x0) / 2 - 70, 30, '#22161c', '#4a3038');
    roof((x0 + x1) / 2, 124, (x1 - x0) / 2 - 190, 28, '#22161c', '#4a3038');
    /* 꼭대기 장식 */
    R((x0 + x1) / 2 - 3, 70, 6, 30, '#6a4a30');
    ell((x0 + x1) / 2, 66, 8, 8, '#c9a04a');
    /* 큰 간판 油屋 */
    const sx2 = (x0 + x1) / 2 + 210, sy2 = 300;
    R(sx2 - 26, sy2 - 52, 52, 104, '#7a2418');
    R(sx2 - 22, sy2 - 48, 44, 96, '#f0dcae');
    g.fillStyle = '#5a1a12';
    g.font = '700 26px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('油', sx2, sy2 - 26);
    g.fillText('屋', sx2, sy2 + 18);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    /* 입구 */
    R((x0 + x1) / 2 - 90, 340, 180, 96, '#1c1216');
    R((x0 + x1) / 2 - 78, 352, 156, 84, 'rgba(255,206,130,.55)');
    R((x0 + x1) / 2 - 78, 352, 156, 3, '#c9a86a');
    for (let x = (x0 + x1) / 2 - 60; x < (x0 + x1) / 2 + 60; x += 8) R(x, 356, 2, 78, 'rgba(120,60,24,.30)');
    /* 입구 초롱 */
    [[-96, 356], [96, 356]].forEach(([dx, dy]) => {
      const lx = (x0 + x1) / 2 + dx, ly = dy;
      const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 64);
      halo.addColorStop(0, 'rgba(255,180,100,.38)');
      halo.addColorStop(1, 'rgba(255,150,70,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(lx, ly, 64, 0, 7); g.fill();
      R(lx - 2, ly - 26, 4, 16, '#2a1a12');
      ell(lx, ly, 11, 15, '#e0563c');
      R(lx - 10, ly - 14, 20, 2, '#7a2a18');
      R(lx - 10, ly + 12, 20, 2, '#7a2a18');
      lanterns.push({ x: lx, y: ly, r: 10 });
    });
    solids.push({ x: x0, y: 200, w: x1 - x0, h: 36 });
  })();

  /* ── 강 ── */
  const water = g.createLinearGradient(0, RIVER.y0, 0, RIVER.y1);
  water.addColorStop(0, '#12243a');
  water.addColorStop(0.5, '#1b3348');
  water.addColorStop(1, '#0f1c2c');
  g.fillStyle = water;
  g.fillRect(0, RIVER.y0, W, RIVER.y1 - RIVER.y0);
  /* 물결 · 달빛 · 등불 반영 */
  for (let i = 0; i < 260; i++) {
    const x = rnd(i + 11) * W;
    const y = RIVER.y0 + 8 + rnd(i + 23) * (RIVER.y1 - RIVER.y0 - 14);
    const w = 6 + rnd(i + 31) * 26;
    R(x, y, w, 1, 'rgba(150,196,232,' + (0.06 + rnd(i + 41) * 0.16).toFixed(2) + ')');
  }
  for (let i = 0; i < 26; i++) {
    const x = (i * 173 + 60) % W;
    R(x, RIVER.y0 + 26, 3, RIVER.y1 - RIVER.y0 - 52, 'rgba(255,186,110,.10)');
    R(x + 1, RIVER.y0 + 30, 1, RIVER.y1 - RIVER.y0 - 60, 'rgba(255,214,150,.10)');
  }
  solids.push({ x: 0, y: RIVER.y0, w: BRIDGE.x0, h: RIVER.y1 - RIVER.y0 });
  solids.push({ x: BRIDGE.x1, y: RIVER.y0, w: W - BRIDGE.x1, h: RIVER.y1 - RIVER.y0 });

  /* ── 붉은 다리 ── */
  (function bridge() {
    const x0 = BRIDGE.x0, x1 = BRIDGE.x1, y0 = RIVER.y0 - 6, y1 = RIVER.y1 + 6;
    /* 다리 그림자 */
    R(x0 - 16, y1, x1 - x0 + 32, 10, 'rgba(6,10,18,.45)');
    /* 다리 바닥 */
    R(x0, y0, x1 - x0, y1 - y0, '#8a2a21');
    R(x0, y0, x1 - x0, 8, '#b4432f');
    R(x0, y1 - 8, x1 - x0, 8, '#5a1611');
    /* 널판 */
    for (let x = x0 + 10; x < x1 - 6; x += 26) {
      R(x, y0 + 8, 2, y1 - y0 - 16, 'rgba(60,14,10,.35)');
      R(x + 2, y0 + 8, 1, y1 - y0 - 16, 'rgba(214,120,90,.22)');
    }
    for (let y = y0 + 24; y < y1 - 12; y += 30) R(x0 + 6, y, x1 - x0 - 12, 1, 'rgba(60,14,10,.28)');
    /* 난간 */
    R(x0 + 6, y0 + 6, x1 - x0 - 12, 7, '#c0503c');
    R(x0 + 6, y0 + 6, x1 - x0 - 12, 2, '#e0705a');
    R(x0 + 6, y1 - 16, x1 - x0 - 12, 7, '#9a3427');
    for (let x = x0 + 14; x < x1 - 10; x += 58) {
      R(x, y0 + 6, 7, y1 - y0 - 20, '#a53a29');
      R(x, y0 + 6, 2, y1 - y0 - 20, '#d06a52');
      R(x - 2, y0 + 2, 11, 5, '#7a2219');
    }
    /* 다리 위 초롱 */
    for (let k = 0; k < 4; k++) {
      const lx = x0 + 70 + k * 130, ly = y0 + 20;
      const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 62);
      halo.addColorStop(0, 'rgba(255,190,110,.38)');
      halo.addColorStop(1, 'rgba(255,150,70,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(lx, ly, 62, 0, 7); g.fill();
      ell(lx, ly, 8, 11, '#f0b45a');
      R(lx - 8, ly - 2, 16, 1, 'rgba(160,80,30,.35)');
      R(lx - 1, ly - 14, 2, 4, '#2a1a12');
    }
    /* 다리 위 위험 표시 (황금 별 구역) */
    R(x0 + 40, y0 + 40, x1 - x0 - 80, 2, 'rgba(255,214,120,.20)');
    g.fillStyle = 'rgba(255,226,150,.55)';
    g.font = '700 13px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.fillText('⚠ 황금 별은 다리 위에', (x0 + x1) / 2, y0 + 58);
  })();

  /* ── 아래쪽 돌길 ── */
  R(0, RIVER.y1, W, H - RIVER.y1, '#3a3630');
  for (let y = RIVER.y1; y < H; y += 26) {
    for (let x = (Math.floor(y / 26) % 2) * 26; x < W; x += 52) {
      R(x + 1, y + 1, 50, 24, rnd(x * 0.7 + y * 1.3) > 0.5 ? '#43403a' : '#3f3c36');
      R(x + 1, y + 1, 50, 1, 'rgba(120,112,96,.20)');
      R(x + 1, y + 24, 50, 1, 'rgba(10,8,6,.35)');
    }
  }
  /* 물에 젖은 자리 반사 */
  for (let i = 0; i < 12; i++) {
    const x = 120 + i * 180, y = RIVER.y1 + 80 + (i % 3) * 90;
    ell(x, y, 46, 12, 'rgba(140,170,200,.07)');
    ell(x, y, 22, 6, 'rgba(255,196,130,.06)');
  }
  /* 노점 · 입간판 */
  (function stalls() {
    const spots = [[220, 980], [640, 1030], [1660, 990], [2040, 1050]];
    spots.forEach(([sx, sy], i) => {
      R(sx - 52, sy - 76, 104, 8, '#5a3a24');
      R(sx - 46, sy - 68, 4, 60, '#4a2c18');
      R(sx + 42, sy - 68, 4, 60, '#4a2c18');
      R(sx - 60, sy - 96, 120, 22, i % 2 ? '#7a2a20' : '#2a3a52');
      R(sx - 60, sy - 96, 120, 3, i % 2 ? '#a8443a' : '#3f5a7a');
      for (let x = sx - 56; x < sx + 54; x += 10) R(x, sy - 74, 2, 10, 'rgba(240,220,180,.35)');
      ell(sx, sy + 2, 54, 10, 'rgba(10,8,6,.30)');
      R(sx - 48, sy - 44, 96, 14, '#6b4527');
      R(sx - 48, sy - 44, 96, 2, '#8a5c34');
      for (let k = 0; k < 5; k++) ell(sx - 34 + k * 17, sy - 48, 6, 4, k % 2 ? '#e8d8b0' : '#c98a5a');
      /* 작은 초롱 */
      ell(sx + 62, sy - 88, 7, 9, '#e0563c');
      lanterns.push({ x: sx + 62, y: sy - 88, r: 7 });
      solids.push({ x: sx - 54, y: sy - 52, w: 108, h: 18 });
    });
  })();
  /* 온천 김이 피어오른다 */
  for (let i = 0; i < 10; i++) {
    const x = 90 + i * 220, y = RIVER.y1 - 30 + (i % 3) * 60;
    const gr = g.createRadialGradient(x, y, 4, x, y, 90);
    gr.addColorStop(0, 'rgba(220,240,240,.10)');
    gr.addColorStop(1, 'rgba(200,230,230,0)');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(x, y, 90, 46, 0, 0, 7); g.fill();
  }
  /* ── 다리 앞 거리 : 초롱 줄 · 입간판 · 돌초롱 ── */
  (function street() {
    /* 거리 위 초롱 줄 */
    for (let bx = 60; bx < W - 40; bx += 420) {
      R(bx, RIVER.y1 + 58, 360, 2, '#241810');
      for (let k = 0; k < 5; k++) {
        const lx = bx + 30 + k * 76, ly = RIVER.y1 + 74;
        const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 46);
        halo.addColorStop(0, 'rgba(255,180,100,.30)');
        halo.addColorStop(1, 'rgba(255,150,70,0)');
        g.fillStyle = halo;
        g.beginPath(); g.arc(lx, ly, 46, 0, 7); g.fill();
        R(lx, RIVER.y1 + 58, 1, 8, '#2a1a12');
        ell(lx, ly, 6, 8, '#e8623e');
        R(lx - 6, ly - 2, 12, 1, 'rgba(150,40,24,.35)');
        lanterns.push({ x: lx, y: ly, r: 6 });
      }
    }
    /* 돌초롱 */
    [[980, 930], [1360, 930], [820, 1120], [1520, 1120]].forEach(([sx, sy]) => {
      ell(sx, sy + 2, 16, 5, 'rgba(8,8,10,.34)');
      R(sx - 3, sy - 34, 6, 34, '#6a6660');
      R(sx - 11, sy - 46, 22, 13, '#7a766e');
      R(sx - 8, sy - 44, 16, 9, 'rgba(255,196,120,.65)');
      R(sx - 14, sy - 50, 28, 5, '#5a564e');
      R(sx - 10, sy - 60, 20, 6, '#6a6660');
      const halo = g.createRadialGradient(sx, sy - 40, 2, sx, sy - 40, 52);
      halo.addColorStop(0, 'rgba(255,190,110,.26)');
      halo.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(sx, sy - 40, 52, 0, 7); g.fill();
      lanterns.push({ x: sx, y: sy - 40, r: 8 });
      solids.push({ x: sx - 12, y: sy - 58, w: 24, h: 26 });
    });
    /* 거리 이름 입간판 */
    const gx = 1040, gy = 1050;
    ell(gx, gy + 2, 22, 6, 'rgba(8,8,10,.34)');
    R(gx - 4, gy - 56, 8, 58, '#4a2c18');
    R(gx - 46, gy - 92, 92, 40, '#2a160c');
    R(gx - 43, gy - 89, 86, 34, '#efd9a8');
    R(gx - 43, gy - 89, 86, 2, '#fff6dc');
    g.fillStyle = '#5a2a10';
    g.font = '700 12px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.fillText('온천 거리', gx, gy - 74);
    g.font = '700 8px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    g.fillStyle = '#8a5a2a';
    g.fillText('ゆ · 夜の街', gx, gy - 62);
    g.textAlign = 'left';
    solids.push({ x: gx - 46, y: gy - 92, w: 92, h: 30 });
  })();

  /* 가장자리 벽 · 비네트 */
  solids.push({ x: 0, y: 0, w: 26, h: H });
  solids.push({ x: W - 26, y: 0, w: 26, h: H });
  solids.push({ x: 0, y: H - 26, w: W, h: 26 });
  const vg = g.createLinearGradient(0, 0, 0, 160);
  vg.addColorStop(0, 'rgba(0,0,0,.45)');
  vg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, 160);
  const vg2 = g.createLinearGradient(0, H - 180, 0, H);
  vg2.addColorStop(0, 'rgba(0,0,0,0)');
  vg2.addColorStop(1, 'rgba(0,0,0,.45)');
  g.fillStyle = vg2;
  g.fillRect(0, H - 180, W, 180);
  const vg3 = g.createLinearGradient(0, 0, 120, 0);
  vg3.addColorStop(0, 'rgba(0,0,0,.40)');
  vg3.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg3;
  g.fillRect(0, 0, 120, H);
  const vg4 = g.createLinearGradient(W - 120, 0, W, 0);
  vg4.addColorStop(0, 'rgba(0,0,0,0)');
  vg4.addColorStop(1, 'rgba(0,0,0,.40)');
  g.fillStyle = vg4;
  g.fillRect(W - 120, 0, 120, H);
  return { cv, solids, windows: [], lanterns, board: null, plaque: null, door: null, river: RIVER, bridge: BRIDGE };
}
