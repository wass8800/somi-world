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

  /* ══ 도코노마 자리 : 메모장 오른쪽 출입문 (전통 나무 문틀 · 미닫이 문 · 문턱) ══ */
  (function sideDoor() {
    const X0 = 952, X1 = 1122, Y0 = 74, Y1 = 366;
    /* 벽감(문이 들어앉는 틀) */
    R(X0, Y0, X1 - X0, Y1 - Y0, '#1b110a');
    R(X0 + 4, Y0 + 4, X1 - X0 - 8, Y1 - Y0 - 8, '#2a1a10');
    R(X0, Y0, X1 - X0, 3, '#3c2616');
    R(X0, Y1 - 6, X1 - X0, 6, '#120a06');
    R(X0 - 4, Y1 - 22, X1 - X0 + 8, 16, '#2e1c11');
    R(X0 - 4, Y1 - 22, X1 - X0 + 8, 2, '#4c3020');

    const dx = 966, dy = 92, dw = 142, dh = 254;   /* 문틀 바깥 */
    /* 은은한 황금빛 아우라 (문 뒤에서 새어 나오는 빛) */
    const aura = g.createRadialGradient(dx + dw / 2, dy + dh * 0.52, 6, dx + dw / 2, dy + dh * 0.52, 122);
    aura.addColorStop(0, 'rgba(255,208,120,.34)');
    aura.addColorStop(0.42, 'rgba(255,178,80,.17)');
    aura.addColorStop(1, 'rgba(255,150,50,0)');
    g.fillStyle = aura;
    g.beginPath(); g.ellipse(dx + dw / 2, dy + dh * 0.52, 122, 138, 0, 0, 7); g.fill();

    /* 문틀 : 바깥 어두운 나무 → 안쪽 밝은 나무 */
    R(dx - 6, dy - 8, dw + 12, dh + 14, '#1a0f09');
    R(dx - 3, dy - 5, dw + 6, dh + 9, '#5a3820');
    R(dx - 1, dy - 3, dw + 2, dh + 5, '#7d5530');
    /* 위 인방(가로대) · 옆 기둥 · 아래 문턱 */
    R(dx, dy, dw, 12, '#6b4527');
    R(dx, dy, dw, 2, '#9a6c3e');
    R(dx, dy + 12, dw, 2, 'rgba(30,14,6,.45)');
    R(dx, dy, 10, dh, '#6b4527');
    R(dx, dy, 2, dh, '#9a6c3e');
    R(dx + dw - 10, dy, 10, dh, '#5a3820');
    R(dx + dw - 2, dy, 2, dh, '#2f1b10');

    /* 미닫이 문 : 두 짝 (왼짝은 닫힘, 오른짝은 살짝 열려 바깥 불빛) */
    const px0 = dx + 10, py0 = dy + 14, pw = dw - 20, ph = dh - 26;
    /* 열린 틈으로 보이는 밤 거리 */
    R(px0 + pw * 0.52, py0, pw * 0.48, ph, '#0d1220');
    const nb = g.createLinearGradient(0, py0, 0, py0 + ph);
    nb.addColorStop(0, 'rgba(80,110,170,.55)');
    nb.addColorStop(0.45, 'rgba(255,170,90,.45)');
    nb.addColorStop(1, 'rgba(255,120,50,.28)');
    g.fillStyle = nb;
    g.fillRect(px0 + pw * 0.54, py0 + 4, pw * 0.44, ph - 8);
    /* 먼 등불 · 다리 실루엣 */
    for (let i = 0; i < 4; i++) {
      const lx = px0 + pw * 0.58 + i * 12, ly = py0 + 40 + (i % 2) * 26;
      const hg = g.createRadialGradient(lx, ly, 1, lx, ly, 12);
      hg.addColorStop(0, 'rgba(255,214,140,.75)');
      hg.addColorStop(1, 'rgba(255,170,80,0)');
      g.fillStyle = hg; g.beginPath(); g.arc(lx, ly, 12, 0, 7); g.fill();
      R(lx - 1, ly - 3, 3, 5, '#e0563c');
    }
    R(px0 + pw * 0.52, py0 + ph * 0.62, pw * 0.48, 3, 'rgba(160,60,44,.55)');
    R(px0 + pw * 0.52, py0 + ph * 0.62, pw * 0.48, 1, 'rgba(255,150,110,.5)');
    /* 왼짝 : 격자 + 종이 불빛 */
    const gx0 = px0, gw = pw * 0.54;
    const paper = g.createLinearGradient(0, py0, 0, py0 + ph);
    paper.addColorStop(0, '#fff6dd');
    paper.addColorStop(0.55, '#f7e7c0');
    paper.addColorStop(1, '#e9d3a4');
    g.fillStyle = paper;
    g.fillRect(gx0, py0, gw, ph);
    for (let yy = py0 + 6; yy < py0 + ph - 4; yy += 5) R(gx0 + 2, yy, gw - 4, 1, 'rgba(176,146,102,.16)');
    /* 격자 (3×5) */
    R(gx0, py0, 3, ph, '#7a4f2c');
    R(gx0, py0, 1, ph, '#a87a4c');
    R(gx0 + gw - 3, py0, 3, ph, '#6b4527');
    R(gx0, py0, gw, 3, '#7a4f2c');
    R(gx0, py0 + ph - 3, gw, 3, '#6b4527');
    for (let k = 1; k < 5; k++) R(gx0, py0 + Math.round(ph * k / 5), gw, 2, '#8a6134');
    for (let k = 1; k < 3; k++) R(gx0 + Math.round(gw * k / 3), py0, 2, ph, '#8a6134');
    /* 오른짝 : 반쯤 열린 미닫이 판 */
    const ox0 = px0 + pw * 0.56, ow = pw * 0.44;
    R(ox0, py0, ow, ph, '#e7d2a6');
    R(ox0, py0, ow, 3, '#a87a4c');
    R(ox0, py0, 3, ph, '#8a6134');
    R(ox0 + ow - 3, py0, 3, ph, '#6b4527');
    for (let k = 1; k < 4; k++) R(ox0, py0 + Math.round(ph * k / 4), ow, 2, '#8a6134');
    R(ox0 + Math.round(ow / 2), py0, 2, ph, '#8a6134');
    /* 미닫이 손잡이 (금빛 원형) */
    ell(ox0 + ow * 0.5, py0 + ph * 0.52, 6, 6, '#3a2415');
    ell(ox0 + ow * 0.5, py0 + ph * 0.52, 4.4, 4.4, '#c9a24a');
    ell(ox0 + ow * 0.5 - 1, py0 + ph * 0.52 - 1, 2, 2, '#f2dc9c');

    /* 문턱 (문 아래 나무 발판 · 밝은 윗면) */
    R(dx - 6, dy + dh - 8, dw + 12, 8, '#3a2415');
    R(dx - 4, dy + dh - 10, dw + 8, 5, '#8a5c34');
    R(dx - 4, dy + dh - 10, dw + 8, 1, '#c4935c');
    R(dx - 8, dy + dh + 2, dw + 16, 4, 'rgba(20,10,6,.35)');
    /* 금빛 테두리 · 반짝임 */
    g.strokeStyle = 'rgba(255,214,140,.55)';
    g.lineWidth = 1;
    g.strokeRect(dx - 3.5, dy - 5.5, dw + 7, dh + 11);
    const sp = [[dx - 10, dy + 6], [dx + dw + 8, dy + 40], [dx - 8, dy + dh - 40], [dx + dw + 10, dy + dh - 16], [dx + dw * 0.5, dy - 12]];
    sp.forEach(([sx2, sy2], i) => {
      const t = 0.45 + 0.35 * ((i * 37) % 10) / 10;
      g.fillStyle = 'rgba(255,244,196,' + t.toFixed(2) + ')';
      R(sx2, sy2 - 3, 1, 7, 'rgba(255,244,196,' + t.toFixed(2) + ')');
      R(sx2 - 3, sy2, 7, 1, 'rgba(255,244,196,' + t.toFixed(2) + ')');
      R(sx2, sy2, 1, 1, '#fffdf0');
    });
    /* 문 옆 초롱 두 개 */
    [[dx - 16, dy + 30], [dx + dw + 16, dy + 30]].forEach(([lx, ly]) => {
      const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 34);
      halo.addColorStop(0, 'rgba(255,190,110,.46)');
      halo.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(lx, ly, 34, 0, 7); g.fill();
      R(lx, ly - 26, 1, 20, '#2a1a12');
      ell(lx, ly, 8, 11, '#e0563c');
      R(lx - 8, ly - 2, 16, 1, 'rgba(150,40,24,.35)');
      R(lx - 1, ly - 14, 2, 4, '#2a1a12');
      lanterns.push({ x: lx, y: ly, r: 8 });
    });
    /* 이름표 : 문 위 */
    R(dx + 22, dy - 40, dw - 44, 22, '#2a160c');
    R(dx + 24, dy - 38, dw - 48, 18, '#f3d79a');
    R(dx + 24, dy - 38, dw - 48, 1, '#fff6d8');
    g.fillStyle = '#5a2a10';
    g.font = '700 11px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('바깥으로', dx + dw / 2, dy - 29);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    areas.door = { x: dx - 14, y: dy - 46, w: dw + 28, h: dh + 30 };
    areas.doorSay = { x: dx + dw / 2, y: dy + dh - 20 };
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

  /* 바닥에 고정으로 그리던 가구를 모두 비웠다 (완전한 빈 다다미방) */
  const solids = [
    { x: 0, y: 0, w: W, h: FLOOR_Y + 26 },
    { x: 0, y: FLOOR_Y, w: 28, h: H - FLOOR_Y },
    { x: W - 28, y: FLOOR_Y, w: 28, h: H - FLOOR_Y },
    { x: 0, y: H - 36, w: W, h: 36 }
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

  /* ── 다실 입구 문 (아래 가운데) : 여기로만 다실에 들어간다 ── */
  const DOOR = { x: 1096, y: 1100, w: 132, h: 134 };
  /* 입구 앞 안전 구역(결계) : 널찍하게 (가로 430 · 세로 274) — 요괴가 들어오지 못하는 피난처 */
  const SAFE = { x: 950, y: 948, w: 430, h: 274 };
  (function outDoor() {
    const dx = DOOR.x, dy = DOOR.y, dw = DOOR.w, dh = DOOR.h;
    /* 문 뒤 황금빛 */
    const aura = g.createRadialGradient(dx + dw / 2, dy + dh * 0.55, 6, dx + dw / 2, dy + dh * 0.55, 120);
    aura.addColorStop(0, 'rgba(255,206,124,.30)');
    aura.addColorStop(0.5, 'rgba(255,174,84,.14)');
    aura.addColorStop(1, 'rgba(255,150,50,0)');
    g.fillStyle = aura;
    g.beginPath(); g.ellipse(dx + dw / 2, dy + dh * 0.55, 120, 118, 0, 0, 7); g.fill();
    /* 문틀 */
    R(dx - 8, dy - 10, dw + 16, dh + 10, '#160d08');
    R(dx - 5, dy - 7, dw + 10, dh + 7, '#5a3820');
    R(dx - 2, dy - 4, dw + 4, dh + 4, '#7d5530');
    R(dx, dy, dw, 12, '#6b4527');
    R(dx, dy, dw, 2, '#9a6c3e');
    R(dx, dy, 10, dh, '#6b4527');
    R(dx, dy, 2, dh, '#9a6c3e');
    R(dx + dw - 10, dy, 10, dh, '#5a3820');
    /* 문짝 : 격자 + 따뜻한 종이 불빛 */
    const px = dx + 10, py = dy + 14, pw = dw - 20, ph = dh - 20;
    const paper = g.createLinearGradient(0, py, 0, py + ph);
    paper.addColorStop(0, '#fff4d8');
    paper.addColorStop(0.5, '#f4e2ba');
    paper.addColorStop(1, '#e2c898');
    g.fillStyle = paper;
    g.fillRect(px, py, pw, ph);
    for (let yy = py + 6; yy < py + ph - 4; yy += 5) R(px + 2, yy, pw - 4, 1, 'rgba(176,146,102,.14)');
    for (let k = 1; k < 5; k++) R(px, py + Math.round(ph * k / 5), pw, 2, '#8a6134');
    for (let k = 1; k < 3; k++) R(px + Math.round(pw * k / 3), py, 2, ph, '#8a6134');
    R(px, py, 3, ph, '#7a4f2c');
    R(px + pw - 3, py, 3, ph, '#6b4527');
    /* 손잡이 · 문턱 */
    ell(dx + dw * 0.5, py + ph * 0.52, 5, 5, '#3a2415');
    ell(dx + dw * 0.5, py + ph * 0.52, 3.4, 3.4, '#c9a24a');
    R(dx - 6, dy + dh - 8, dw + 12, 6, '#3a2415');
    R(dx - 4, dy + dh - 10, dw + 8, 4, '#8a5c34');
    R(dx - 4, dy + dh - 10, dw + 8, 1, '#c4935c');
    /* 이름표 */
    R(dx + 30, dy - 36, dw - 60, 20, '#2a160c');
    R(dx + 32, dy - 34, dw - 64, 16, '#f3d79a');
    g.fillStyle = '#5a2a10';
    g.font = '700 10px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🏮 다실', dx + dw / 2, dy - 26);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    /* 문 옆 초롱 */
    [[dx - 18, dy + 24], [dx + dw + 18, dy + 24]].forEach(([lx, ly]) => {
      const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 40);
      halo.addColorStop(0, 'rgba(255,190,110,.45)');
      halo.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(lx, ly, 40, 0, 7); g.fill();
      R(lx, ly - 30, 1, 22, '#2a1a12');
      ell(lx, ly, 9, 12, '#e0563c');
      R(lx - 9, ly - 2, 18, 1, 'rgba(150,40,24,.35)');
      R(lx - 1, ly - 15, 2, 4, '#2a1a12');
      lanterns.push({ x: lx, y: ly, r: 9 });
    });
  })();

  /* ── 입구 앞 안전 구역 : 결계(빛 테두리) ── */
  (function safeZone() {
    const S = SAFE;
    const cx = S.x + S.w / 2, cy = S.y + S.h / 2;
    /* 바닥의 은은한 빛 */
    const gr = g.createRadialGradient(cx, cy + S.h * 0.18, 8, cx, cy + S.h * 0.18, S.w * 0.62);
    gr.addColorStop(0, 'rgba(255,232,170,.20)');
    gr.addColorStop(0.55, 'rgba(255,214,140,.10)');
    gr.addColorStop(1, 'rgba(255,200,110,0)');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(cx, cy + S.h * 0.16, S.w * 0.52, S.h * 0.44, 0, 0, 7); g.fill();
    /* 결계 테두리 : 둥근 사각 빛줄 */
    const rr = 26;
    const path = () => {
      g.beginPath();
      g.moveTo(S.x + rr, S.y);
      g.lineTo(S.x + S.w - rr, S.y);
      g.quadraticCurveTo(S.x + S.w, S.y, S.x + S.w, S.y + rr);
      g.lineTo(S.x + S.w, S.y + S.h - rr);
      g.quadraticCurveTo(S.x + S.w, S.y + S.h, S.x + S.w - rr, S.y + S.h);
      g.lineTo(S.x + rr, S.y + S.h);
      g.quadraticCurveTo(S.x, S.y + S.h, S.x, S.y + S.h - rr);
      g.lineTo(S.x, S.y + rr);
      g.quadraticCurveTo(S.x, S.y, S.x + rr, S.y);
      g.closePath();
    };
    g.save();
    path();
    g.strokeStyle = 'rgba(255,224,150,.55)';
    g.lineWidth = 3;
    g.shadowColor = 'rgba(255,206,120,.9)';
    g.shadowBlur = 12;
    g.stroke();
    g.restore();
    g.save();
    path();
    g.strokeStyle = 'rgba(255,248,214,.9)';
    g.lineWidth = 1;
    g.stroke();
    g.restore();
    /* 결계 부적 : 네 모서리 · 변 가운데 */
    const marks = [
      [S.x + rr, S.y + 2], [S.x + S.w / 2, S.y + 2], [S.x + S.w - rr, S.y + 2],
      [S.x + 2, cy], [S.x + S.w - 2, cy],
      [S.x + rr, S.y + S.h - 2], [S.x + S.w / 2, S.y + S.h - 2], [S.x + S.w - rr, S.y + S.h - 2]
    ];
    marks.forEach(([mx, my]) => {
      g.fillStyle = 'rgba(255,240,190,.85)';
      R(mx, my - 3, 2, 7, 'rgba(255,240,190,.85)');
      R(mx - 3, my, 8, 2, 'rgba(255,240,190,.85)');
      g.fillStyle = 'rgba(255,255,236,.95)';
      g.fillRect(mx, my, 2, 2);
    });
    /* 안전 구역 글자 */
    g.fillStyle = 'rgba(38,24,12,.55)';
    g.fillRect(S.x + 12, S.y + 10, 74, 20);
    g.fillStyle = 'rgba(255,238,190,.92)';
    g.font = '700 11px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText('🛡 안전 구역', S.x + 18, S.y + 21);
    g.textBaseline = 'alphabetic';
  })();

  /* ── 걸을 수 있는 곳 / 없는 곳 경계를 또렷하게 ── */
  (function edges() {
    /* 강물 : 둑 밝은 선 + 아래 그늘 (물에는 못 들어간다) */
    R(0, RIVER.y0 - 5, W, 3, 'rgba(196,226,250,.75)');
    R(0, RIVER.y0 - 2, W, 3, 'rgba(16,28,44,.75)');
    R(0, RIVER.y1 - 2, W, 4, 'rgba(12,20,32,.8)');
    R(0, RIVER.y1 + 2, W, 3, 'rgba(200,228,250,.5)');
    /* 물가 경계 : 못 들어가는 곳 표시 (작은 빗금) */
    for (let x = 0; x < W; x += 24) {
      R(x + 4, RIVER.y0 + 3, 12, 2, 'rgba(150,196,238,.28)');
      R(x + 4, RIVER.y1 - 6, 12, 2, 'rgba(150,196,238,.24)');
    }
    /* 다리 : 걸을 수 있는 널판 경계 */
    R(BRIDGE.x0 + 4, RIVER.y0 + 2, 2, RIVER.y1 - RIVER.y0 - 4, 'rgba(255,206,160,.55)');
    R(BRIDGE.x1 - 6, RIVER.y0 + 2, 2, RIVER.y1 - RIVER.y0 - 4, 'rgba(255,206,160,.55)');
    /* 건물 앞 : 접지 그늘 + 밝은 턱 */
    const shopBases = [[40, 300], [360, 260], [1480, 280], [1780, 260], [2060, 220]];
    shopBases.forEach(([x, w]) => {
      R(x, 428, w, 4, 'rgba(8,6,10,.55)');
      R(x, 424, w, 2, 'rgba(120,96,80,.45)');
    });
    /* 돌길과 마당 : 바깥 테두리 */
    R(26, RIVER.y1 + 4, 6, H - RIVER.y1 - 30, 'rgba(0,0,0,.35)');
    R(W - 32, RIVER.y1 + 4, 6, H - RIVER.y1 - 30, 'rgba(0,0,0,.35)');
    R(0, H - 30, W, 4, 'rgba(6,6,8,.55)');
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
  /* ── 걸을 수 있는 곳과 없는 곳 : 전통 나무 울타리 ──
     광장(아래 돌길) 좌·우·아래 외곽, 강가 좌우 둑, 다리 양옆, 다리 북쪽 막다른 곳을
     한눈에 보이는 나무 울타리로 이어 붙인다. 울타리 안쪽이 갈 수 있는 곳이다. */
  (function fences() {
    const D = '#3a2415', M = '#6b4527', L = '#9a6c3e', H = '#c9975c', SH = 'rgba(6,4,8,.42)';
    const POST = 46, POST_W = 7, FH = 30;
    function post(x, y) {
      g.fillStyle = M; g.fillRect(Math.round(x), Math.round(y - FH), POST_W, FH);
      g.fillStyle = L; g.fillRect(Math.round(x), Math.round(y - FH), 3, FH);
      g.fillStyle = H; g.fillRect(Math.round(x), Math.round(y - FH), 1, FH);
      g.fillStyle = D; g.fillRect(Math.round(x + POST_W - 2), Math.round(y - FH), 2, FH);
      g.fillStyle = L; g.fillRect(Math.round(x - 1), Math.round(y - FH - 3), POST_W + 2, 4);
      g.fillStyle = H; g.fillRect(Math.round(x - 1), Math.round(y - FH - 3), POST_W + 2, 1);
      g.fillStyle = D; g.fillRect(Math.round(x + 3), Math.round(y - FH), 1, FH);
    }
    function railH(x0, x1, y, thick) {
      g.fillStyle = SH; g.fillRect(Math.round(x0), Math.round(y + 1), Math.round(x1 - x0), 2);
      g.fillStyle = M; g.fillRect(Math.round(x0), Math.round(y), Math.round(x1 - x0), thick);
      g.fillStyle = L; g.fillRect(Math.round(x0), Math.round(y), Math.round(x1 - x0), 1);
    }
    /* 가로 울타리 : y 는 밑동, x0~x1 */
    function fenceH(x0, x1, y) {
      if (x1 - x0 < 12) return;
      g.fillStyle = SH; g.fillRect(Math.round(x0), Math.round(y - 2), Math.round(x1 - x0), 5);
      railH(x0, x1, y - 26, 5);
      railH(x0, x1, y - 15, 4);
      for (let x = x0 + 6; x < x1 - 8; x += 23) { g.fillStyle = 'rgba(38,20,10,.30)'; g.fillRect(Math.round(x), Math.round(y - 21), 1, 5); }
      for (let x = x0; x <= x1 - POST_W; x += POST) post(x, y);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(Math.round(x0), Math.round(y + 1), Math.round(x1 - x0), 2);
    }
    /* 세로 울타리 : x 는 밑동 기둥선, y0~y1 */
    function fenceV(x, y0, y1) {
      if (y1 - y0 < 12) return;
      g.fillStyle = SH; g.fillRect(Math.round(x - 2), Math.round(y0), 5, Math.round(y1 - y0));
      g.fillStyle = M; g.fillRect(Math.round(x - 26), Math.round(y0), 5, Math.round(y1 - y0));
      g.fillStyle = L; g.fillRect(Math.round(x - 26), Math.round(y0), 1, Math.round(y1 - y0));
      g.fillStyle = M; g.fillRect(Math.round(x - 15), Math.round(y0), 4, Math.round(y1 - y0));
      g.fillStyle = L; g.fillRect(Math.round(x - 15), Math.round(y0), 1, Math.round(y1 - y0));
      for (let y = y0 + 6; y < y1 - 8; y += 23) { g.fillStyle = 'rgba(38,20,10,.30)'; g.fillRect(Math.round(x - 21), Math.round(y), 5, 1); }
      for (let y = y0; y <= y1 - FH; y += POST) {
        g.fillStyle = D; g.fillRect(Math.round(x - 3), Math.round(y - 3), 13, POST_W + 6);
        g.fillStyle = M; g.fillRect(Math.round(x - 1), Math.round(y - 1), POST_W + 2, POST_W + 2);
        g.fillStyle = L; g.fillRect(Math.round(x - 1), Math.round(y - 1), POST_W + 2, 2);
      }
    }
    /* 아래 외곽 (다실 입구 문 자리는 비워 둔다) */
    fenceH(30, DOOR.x - 22, H - 30);
    fenceH(DOOR.x + DOOR.w + 22, W - 30, H - 30);
    /* 좌·우 외곽 */
    fenceV(36, RIVER.y1 + 26, H - 34);
    fenceV(W - 22, RIVER.y1 + 26, H - 34);
    /* 강가 좌우 둑 (다리 자리는 비운다) */
    fenceH(30, BRIDGE.x0 - 10, RIVER.y1 - 6);
    fenceH(BRIDGE.x1 + 10, W - 30, RIVER.y1 - 6);
    /* 다리 양옆 */
    fenceV(BRIDGE.x0 - 2, RIVER.y0 - 12, RIVER.y1 + 14);
    fenceV(BRIDGE.x1 + 2, RIVER.y0 - 12, RIVER.y1 + 14);
    /* 다리 북쪽 끝 (여관 앞 막다른 곳) */
    fenceH(BRIDGE.x0 + 6, BRIDGE.x1 - 6, 456);
    const sgx = (BRIDGE.x0 + BRIDGE.x1) / 2;
    g.fillStyle = '#2a160c'; g.fillRect(Math.round(sgx - 54), 414, 108, 22);
    g.fillStyle = '#efd9a8'; g.fillRect(Math.round(sgx - 51), 417, 102, 16);
    g.fillStyle = '#5a2a10';
    g.font = '700 10px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('여관 안으로는 들어갈 수 없어요', sgx, 426);
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
  })();

  return { cv, solids, windows: [], lanterns, board: null, plaque: null, door: DOOR, safe: SAFE, river: RIVER, bridge: BRIDGE };
}
