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
   바깥 : 밤의 온천 거리 (v42 : 6560×3560 — 4640×2520 의 2배 넓이)
   위쪽은 상점가, 가운데는 흙·자갈 광장, 아래쪽은 노점 거리.
   다실 입구 앞은 큰 원형 안전 구역(결계)이다 — 안에는 장애물이 없다.
   ══════════════════════════════════════════════════════════════ */
/* v19 : 안전지대 — 가로 반지름(rx) × 세로 반지름(ry) 타원.
   다실 입구 문턱(문 아래 끝 + 여백)을 타원의 '아래 끝'으로 고정해,
   크기를 키워도 문에서 떨어지지 않고 위·양옆으로만 넓어진다. */
const SAFE_EDGE = 18;                 /* 문턱 바깥으로 조금 더 (문 앞을 감싼다) */
const SAFE_CX = 3280;                 /* 다실 입구 문 앞 (예전 결계 중심과 같은 자리) */
/* v22 : 필드 테마 구역 — build.py 가 src/field-themes.json 을 그대로 넣는다 (worker.js 의 충돌 목록과 100% 같은 값) */
const THEMES = __THEME_JSON__;
function safeGeom(rx, ry, doorBottom) {
  /* v47 : 안전지대 최소선을 1px 로 완화 (상한 해제와 같은 안전선) */
  const X = Math.max(1, Math.round(Number(rx) || 410));
  const Y = Math.max(1, Math.round(Number(ry) || 410));
  const bottom = (Number.isFinite(Number(doorBottom)) ? Number(doorBottom) : 3180 + 140) + SAFE_EDGE;
  return { cx: SAFE_CX, cy: Math.round(bottom - Y), rx: X, ry: Y, r: Math.max(X, Y) };
}
const OUT2 = {
  W: 6560, H: 3560,
  SKY: 1272,                      /* 밤하늘·상점가 높이 */
  RIVER: { y0: 1272, y1: 2150 },
  BRIDGE: { x0: 2800, x1: 4160 },
  DOOR: { x: 3280, y: 3180, w: 136, h: 140 },
  SAFE: safeGeom(410, 410),       /* 안전 구역 (가로×세로 타원 · 문턱에 붙어 있음) */
  BOSS: { x: 5030, y: 2540 }              /* 중간 보스 자리 (동쪽 광장) */
};
function buildOutside(W, H, FLOOR_Y) {
  const cv = mk(W, H);
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const rnd = (n) => { const s = Math.sin(n * 91.7 + 47.3) * 21873.13; return s - Math.floor(s); };
  const ell = (cx, cy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); };
  const solids = [];
  const lanterns = [];
  const SKYH = OUT2.SKY;
  const RIVER = OUT2.RIVER;
  const BRIDGE = OUT2.BRIDGE;
  const DOOR = OUT2.DOOR;
  const SAFE = OUT2.SAFE;

  /* ── 밤하늘 ── */
  const sky = g.createLinearGradient(0, 0, 0, SKYH);
  sky.addColorStop(0, '#0a1020');
  sky.addColorStop(0.55, '#14203a');
  sky.addColorStop(1, '#2a2a46');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, SKYH);
  for (let i = 0; i < 900; i++) {
    const x = rnd(i) * W, y = rnd(i + 50) * (SKYH - 120);
    const a = 0.22 + rnd(i + 7) * 0.6;
    R(x, y, 1.5, 1.5, 'rgba(226,236,255,' + a.toFixed(2) + ')');
  }
  /* 달 */
  ell(W * 0.78, 210, 104, 104, 'rgba(255,244,214,.16)');
  ell(W * 0.78, 210, 78, 78, '#f6efd2');
  ell(W * 0.78 - 20, 190, 17, 15, 'rgba(214,206,180,.55)');
  ell(W * 0.78 + 24, 232, 25, 19, 'rgba(214,206,180,.45)');
  /* 멀리 구름 */
  for (let i = 0; i < 8; i++) {
    const y = 120 + rnd(i + 3) * 520, x = rnd(i + 9) * W;
    ell(x, y, 220 + rnd(i) * 180, 26 + rnd(i + 1) * 16, 'rgba(70,90,130,.10)');
  }

  /* ── 위쪽 상점가 (여관 · 온천집) : 넓어진 거리에 맞춰 이어 붙인다 ── */
  R(0, SKYH - 300, W, 300, '#1a1420');
  const shops = [
    { x: 70, w: 520, h: 420, c: '#3a2a24', sign: '溫' },
    { x: 640, w: 460, h: 360, c: '#33262a', sign: '湯' },
    { x: 1140, w: 480, h: 400, c: '#302630', sign: '宿' },
    { x: 1660, w: 360, h: 350, c: '#342a26', sign: '茶' },
    { x: 4550, w: 440, h: 380, c: '#362a26', sign: '酒' },
    { x: 5040, w: 440, h: 360, c: '#2c2228', sign: '湯' },
    { x: 5530, w: 460, h: 400, c: '#302630', sign: '宿' },
    { x: 6040, w: 430, h: 380, c: '#342630', sign: '茶' }
  ];
  shops.forEach((s) => {
    const y = SKYH - s.h;
    R(s.x, y, s.w, s.h, s.c);
    R(s.x, y, s.w, 18, '#4a3a30');
    R(s.x + 14, y + 30, s.w - 28, 10, '#241a18');
    for (let k = 0; k < Math.floor(s.w / 140); k++) {
      const wx = s.x + 40 + k * 140, wy = y + 92;
      R(wx, wy, 84, 104, 'rgba(255,196,110,.82)');
      R(wx, wy, 84, 6, 'rgba(255,232,170,.9)');
      R(wx + 40, wy, 4, 104, 'rgba(120,60,20,.35)');
      R(wx, wy + 48, 84, 4, 'rgba(120,60,20,.28)');
      R(wx - 6, wy - 6, 96, 6, '#1c1210');
      const lx = wx + 42, ly = wy - 26;
      if (k % 2 === 0) {
        const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 60);
        halo.addColorStop(0, 'rgba(255,180,100,.38)');
        halo.addColorStop(1, 'rgba(255,150,70,0)');
        g.fillStyle = halo;
        g.beginPath(); g.arc(lx, ly, 60, 0, 7); g.fill();
        ell(lx, ly, 18, 24, '#e0563c');
        R(lx - 18, ly - 6, 36, 4, 'rgba(150,40,24,.4)');
        R(lx - 2, ly - 28, 4, 8, '#2a1a12');
        lanterns.push({ x: lx, y: ly, r: 18 });
      }
    }
    /* 지붕 */
    g.fillStyle = '#151018';
    g.beginPath();
    g.moveTo(s.x - 28, y + 8);
    g.lineTo(s.x + s.w / 2, y - 68);
    g.lineTo(s.x + s.w + 28, y + 8);
    g.closePath(); g.fill();
    R(s.x - 28, y + 4, s.w + 56, 16, '#221a20');
    /* 간판 */
    R(s.x + s.w - 112, y + 26, 68, 124, '#7a2418');
    R(s.x + s.w - 104, y + 34, 52, 108, '#e8d8b0');
    g.fillStyle = '#5a1a12';
    g.font = '700 40px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s.sign, s.x + s.w - 78, y + 88);
    /* 커다란 초롱 */
    const lx = s.x + 60, ly = y + 70;
    const halo = g.createRadialGradient(lx, ly, 4, lx, ly, 150);
    halo.addColorStop(0, 'rgba(255,170,90,.40)');
    halo.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(lx, ly, 150, 0, 7); g.fill();
    ell(lx, ly, 20, 27, '#e0563c');
    R(lx - 20, ly - 7, 40, 4, 'rgba(150,40,24,.4)');
    R(lx - 20, ly + 7, 40, 4, 'rgba(150,40,24,.4)');
    R(lx - 2, ly - 32, 4, 9, '#2a1a12');
    lanterns.push({ x: lx, y: ly, r: 20 });
    solids.push({ x: s.x, y: y + 80, w: s.w, h: s.h - 80 });
  });
  solids.push({ x: 0, y: 0, w: W, h: SKYH });

  /* ── 다리 건너 큰 목욕탕 (油屋) ── */
  (function bathhouse() {
    const x0 = 2060, x1 = 4500, base = SKYH - 24;
    const oy = SKYH - 900;               /* v42 : 하늘 높이가 커진 만큼 건물 높이를 그대로 내린다 */
    R(x0, 440 + oy, x1 - x0, base - (440 + oy), '#3a2028');
    R(x0, 440 + oy, x1 - x0, 12, '#5a3438');
    R(x0 + 24, 468 + oy, x1 - x0 - 48, base - (496 + oy), '#2a1620');
    /* 창문 불빛 (4줄) */
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 26; c++) {
        const wx = x0 + 92 + c * 88, wy = 500 + oy + r * 78;
        R(wx, wy, 50, 38, (r === 1 && c === 13) ? 'rgba(255,246,206,.95)' : 'rgba(255,196,110,.86)');
        R(wx, wy, 50, 3, 'rgba(255,238,180,.9)');
        R(wx + 24, wy, 2, 38, 'rgba(110,50,20,.32)');
        R(wx, wy + 18, 50, 1, 'rgba(110,50,20,.26)');
        R(wx - 4, wy - 4, 58, 3, '#1c1216');
        if (c % 2 === 0 && r === 3) {
          const lx = wx + 25, ly = wy - 20;
          ell(lx, ly, 11, 14, '#e0563c');
          R(lx - 11, ly - 3, 22, 3, 'rgba(150,40,24,.32)');
          R(lx - 2, ly - 20, 4, 7, '#2a1a12');
          lanterns.push({ x: lx, y: ly, r: 11 });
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
      g.fillRect(cx - half, y - 4, half * 2, 6);
    }
    roof((x0 + x1) / 2, 446 + oy, (x1 - x0) / 2 + 24, 68, '#22161c', '#4a3038');
    roof((x0 + x1) / 2, 352 + oy, (x1 - x0) / 2 - 140, 60, '#22161c', '#4a3038');
    roof((x0 + x1) / 2, 262 + oy, (x1 - x0) / 2 - 380, 56, '#22161c', '#4a3038');
    R((x0 + x1) / 2 - 6, 148 + oy, 12, 60, '#6a4a30');
    ell((x0 + x1) / 2, 140 + oy, 16, 16, '#c9a04a');
    /* 큰 간판 油屋 */
    const sx2 = (x0 + x1) / 2 + 430, sy2 = 640 + oy;
    R(sx2 - 52, sy2 - 104, 104, 208, '#7a2418');
    R(sx2 - 44, sy2 - 96, 88, 192, '#f0dcae');
    g.fillStyle = '#5a1a12';
    g.font = '700 52px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('油', sx2, sy2 - 52);
    g.fillText('屋', sx2, sy2 + 36);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    /* 입구 */
    R((x0 + x1) / 2 - 180, 700 + oy, 360, 200, '#1c1216');
    R((x0 + x1) / 2 - 156, 724 + oy, 312, 172, 'rgba(255,206,130,.55)');
    R((x0 + x1) / 2 - 156, 724 + oy, 312, 6, '#c9a86a');
    for (let x = (x0 + x1) / 2 - 120; x < (x0 + x1) / 2 + 120; x += 16) R(x, 732 + oy, 4, 160, 'rgba(120,60,24,.30)');
    [[-196, 740], [196, 740]].forEach(([dx, dy]) => {
      const lx = (x0 + x1) / 2 + dx, ly = dy + oy;
      const halo = g.createRadialGradient(lx, ly, 3, lx, ly, 130);
      halo.addColorStop(0, 'rgba(255,180,100,.38)');
      halo.addColorStop(1, 'rgba(255,150,70,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(lx, ly, 130, 0, 7); g.fill();
      R(lx - 4, ly - 52, 8, 30, '#2a1a12');
      ell(lx, ly, 22, 30, '#e0563c');
      R(lx - 20, ly - 28, 40, 4, '#7a2a18');
      R(lx - 20, ly + 24, 40, 4, '#7a2a18');
      lanterns.push({ x: lx, y: ly, r: 22 });
    });
    solids.push({ x: x0, y: 420 + oy, w: x1 - x0, h: 480 });
  })();

  /* ── v24(12) : 상단 강·붉은 다리 제거 → 몬스터 출현 구역(흙·자갈 광장) ── */
  (function topWild() {
    const y0 = RIVER.y0, y1 = RIVER.y1, hh = y1 - y0;
    const tg = g.createLinearGradient(0, y0, 0, y1);
    tg.addColorStop(0, '#252c26');
    tg.addColorStop(0.35, '#333d32');
    tg.addColorStop(1, '#444a3c');
    g.fillStyle = tg;
    g.fillRect(0, y0, W, hh);
    /* 흙·자갈 결 */
    for (let i = 0; i < 900; i++) {
      const x = rnd(i + 501) * W;
      const y = y0 + 6 + rnd(i + 607) * (hh - 12);
      const w = 10 + rnd(i + 31) * 34;
      ell(x, y, w, 3 + rnd(i + 7) * 4, i % 3 ? 'rgba(96,104,82,' + (0.10 + rnd(i + 3) * 0.16).toFixed(3) + ')' : 'rgba(28,34,28,' + (0.12 + rnd(i + 5) * 0.16).toFixed(3) + ')');
    }
    /* 마른 풀·이끼 숨 */
    for (let i = 0; i < 320; i++) {
      const x = rnd(i + 911) * W;
      const y = y0 + 14 + rnd(i + 977) * (hh - 24);
      if (i % 4 === 0) { R(x, y - 10, 1.6, 10, 'rgba(134,150,104,.55)'); ell(x, y - 11, 3.4, 3, 'rgba(168,176,120,.45)'); }
      else ell(x, y, 6 + rnd(i) * 10, 2.4 + rnd(i + 2) * 2.6, 'rgba(92,124,84,.30)');
    }
    /* 가운데 흙길 : 아래 돌길과 신사·상점 앞으로 이어진다 */
    const cxw = (BRIDGE.x0 + BRIDGE.x1) / 2;
    const pg = g.createLinearGradient(cxw - 300, 0, cxw + 300, 0);
    pg.addColorStop(0, 'rgba(142,124,100,0)');
    pg.addColorStop(0.2, 'rgba(142,124,100,.20)');
    pg.addColorStop(0.8, 'rgba(142,124,100,.20)');
    pg.addColorStop(1, 'rgba(142,124,100,0)');
    g.fillStyle = pg;
    g.fillRect(cxw - 300, y0, 600, hh);
    for (let i = 0; i < 120; i++) {
      const x = cxw - 250 + rnd(i + 77) * 500;
      const y = y0 + 10 + rnd(i + 131) * (hh - 20);
      ell(x, y, 12 + rnd(i) * 14, 5 + rnd(i + 1) * 4, 'rgba(160,146,124,.22)');
    }
    /* 아래 돌길과의 경계 흙둑 */
    R(0, y1 - 6, W, 12, 'rgba(18,16,12,.38)');
    R(0, y1 - 8, W, 2, 'rgba(196,186,160,.12)');
  })();

  /* ── 아래쪽 돌길 : 큰 판석 바닥 (벽처럼 보이지 않게 밝고 넓게) ── */
  R(0, RIVER.y1, W, H - RIVER.y1, '#57524a');
  const TW = 168, TH = 84;
  for (let y = RIVER.y1, row = 0; y < H; y += TH, row++) {
    const off = (row % 2) * (TW / 2);
    for (let x = -off; x < W; x += TW) {
      const v = rnd(x * 0.13 + y * 0.71);
      const c = v > 0.66 ? '#585349' : v > 0.33 ? '#565147' : '#544f46';
      R(x + 2, y + 2, TW - 4, TH - 4, c);
      /* 판석 이음선만 아주 옅게 (벽처럼 보이지 않게) */
      R(x + 2, y + 2, TW - 4, 1, 'rgba(198,188,170,.10)');
      R(x + 2, y + TH - 3, TW - 4, 1, 'rgba(22,18,14,.20)');
      for (let k = 0; k < 4; k++) {
        const px2 = x + 16 + rnd(x + k * 7 + y) * (TW - 32);
        const py2 = y + 14 + rnd(y + k * 11 + x) * (TH - 28);
        R(px2, py2, 2, 1, 'rgba(206,198,182,.12)');
        R(px2 + 2, py2 + 2, 1, 1, 'rgba(30,26,22,.16)');
      }
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = 240 + i * 190, y = RIVER.y1 + 110 + (i % 3) * 160;
    ell(x, y, 90, 22, 'rgba(140,170,200,.07)');
    ell(x, y, 44, 12, 'rgba(255,196,130,.06)');
  }
  /* 노점 · 입간판 */
  (function stalls() {
    const spots = [[620, 2795], [2005, 2925], [4408, 2430], [2827, 3306], [4352, 3405], [1272, 3390], [5480, 3410], [1900, 2450]];
    spots.forEach(([sx, sy], i) => {
      R(sx - 104, sy - 152, 208, 16, '#5a3a24');
      R(sx - 92, sy - 136, 8, 120, '#4a2c18');
      R(sx + 84, sy - 136, 8, 120, '#4a2c18');
      R(sx - 120, sy - 192, 240, 44, i % 2 ? '#7a2a20' : '#2a3a52');
      R(sx - 120, sy - 192, 240, 6, i % 2 ? '#a8443a' : '#3f5a7a');
      for (let x = sx - 112; x < sx + 108; x += 20) R(x, sy - 148, 4, 20, 'rgba(240,220,180,.35)');
      ell(sx, sy + 4, 108, 20, 'rgba(10,8,6,.30)');
      R(sx - 96, sy - 88, 192, 28, '#6b4527');
      R(sx - 96, sy - 88, 192, 4, '#8a5c34');
      for (let k = 0; k < 8; k++) ell(sx - 68 + k * 19, sy - 96, 10, 7, k % 2 ? '#e8d8b0' : '#c98a5a');
      ell(sx + 124, sy - 176, 14, 18, '#e0563c');
      lanterns.push({ x: sx + 124, y: sy - 176, r: 14 });
      solids.push({ x: sx - 108, y: sy - 104, w: 216, h: 36 });
    });
  })();
  /* 온천 김이 피어오른다 */
  for (let i = 0; i < 22; i++) {
    const x = 180 + i * 420, y = RIVER.y1 - 60 + (i % 3) * 120;
    const gr = g.createRadialGradient(x, y, 8, x, y, 180);
    gr.addColorStop(0, 'rgba(220,240,240,.10)');
    gr.addColorStop(1, 'rgba(200,230,230,0)');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(x, y, 180, 92, 0, 0, 7); g.fill();
  }
  /* ── 다리 앞 거리 : 초롱 줄 · 입간판 · 돌초롱 ── */
  (function street() {
    for (let bx = 120; bx < W - 80; bx += 1180) {
      R(bx, RIVER.y1 + 116, 720, 4, '#241810');
      for (let k = 0; k < 9; k++) {
        const lx = bx + 60 + k * 152, ly = RIVER.y1 + 148;
        const halo = g.createRadialGradient(lx, ly, 4, lx, ly, 92);
        halo.addColorStop(0, 'rgba(255,180,100,.30)');
        halo.addColorStop(1, 'rgba(255,150,70,0)');
        g.fillStyle = halo;
        g.beginPath(); g.arc(lx, ly, 92, 0, 7); g.fill();
        R(lx, RIVER.y1 + 116, 2, 16, '#2a1a12');
        ell(lx, ly, 12, 16, '#e8623e');
        R(lx - 12, ly - 4, 24, 2, 'rgba(150,40,24,.35)');
        lanterns.push({ x: lx, y: ly, r: 12 });
      }
    }
    [[2400, 2543], [4240, 2543], [2290, 3306], [4352, 3306], [1668, 2543], [4892, 3220], [860, 2640], [5730, 2680]].forEach(([sx, sy]) => {
      ell(sx, sy + 4, 32, 10, 'rgba(8,8,10,.34)');
      R(sx - 6, sy - 68, 12, 68, '#6a6660');
      R(sx - 22, sy - 92, 44, 26, '#7a766e');
      R(sx - 16, sy - 88, 32, 18, 'rgba(255,196,120,.65)');
      R(sx - 28, sy - 100, 56, 10, '#5a564e');
      R(sx - 20, sy - 120, 40, 12, '#6a6660');
      const halo = g.createRadialGradient(sx, sy - 80, 3, sx, sy - 80, 104);
      halo.addColorStop(0, 'rgba(255,190,110,.26)');
      halo.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(sx, sy - 80, 104, 0, 7); g.fill();
      lanterns.push({ x: sx, y: sy - 80, r: 16 });
      solids.push({ x: sx - 24, y: sy - 116, w: 48, h: 52 });
    });
    /* 거리 이름 입간판 */
    const gx = 2150, gy = 2741;
    ell(gx, gy + 4, 44, 12, 'rgba(8,8,10,.34)');
    R(gx - 8, gy - 112, 16, 116, '#4a2c18');
    R(gx - 92, gy - 184, 184, 80, '#2a160c');
    R(gx - 86, gy - 178, 172, 68, '#efd9a8');
    R(gx - 86, gy - 178, 172, 4, '#fff6dc');
    g.fillStyle = '#5a2a10';
    g.font = '700 24px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.fillText('온천 거리', gx, gy - 148);
    g.font = '700 16px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    g.fillStyle = '#8a5a2a';
    g.fillText('ゆ · 夜の街', gx, gy - 124);
    g.textAlign = 'left';
    solids.push({ x: gx - 92, y: gy - 184, w: 184, h: 60 });
  })();

  /* ── 다실 입구 문 (아래 가운데) : 여기로만 다실에 들어간다 ── */
  /* ── v22 : 필드 테마 구역 ──
     입구 정원 · 서쪽 대나무&돌담 · 동쪽 연못&나무다리 · 북쪽 붉은 신사&고목 · 남쪽 기찻길 전망.
     장애물은 THEMES.solids 하나만 본다 — worker.js 의 fieldFree·별 생성 제외와 100% 같은 값이다. */
  (function themes() {
    const T = THEMES || {};
    const items = Array.isArray(T.solids) ? T.solids : [];
    const zones = Array.isArray(T.zones) ? T.zones : [];
    const zoneOf = (id) => {
      for (const z of zones) if (z.id === id) return z;
      return null;
    };
    /* v24(12) : 연못·나무다리 제거 — 동쪽은 일반 땅(광장) */

    /* ── 1) 바닥 결 ── */
    const bam = zoneOf('bamboo');
    if (bam) {
      const gr = g.createLinearGradient(bam.x0, bam.y0, bam.x1, bam.y1);
      gr.addColorStop(0, 'rgba(58,92,82,.60)');
      gr.addColorStop(0.5, 'rgba(40,70,68,.46)');
      gr.addColorStop(1, 'rgba(34,56,62,.32)');
      g.fillStyle = gr;
      g.fillRect(bam.x0, bam.y0, bam.x1 - bam.x0, bam.y1 - bam.y0);
      for (let i = 0; i < 300; i++) {
        const x = bam.x0 + rnd(i * 3.1) * (bam.x1 - bam.x0);
        const y = bam.y0 + rnd(i * 7.7) * (bam.y1 - bam.y0);
        ell(x, y, 8 + rnd(i) * 16, 3 + rnd(i + 2) * 5, 'rgba(96,150,120,' + (0.05 + rnd(i + 5) * 0.10).toFixed(3) + ')');
      }
      /* 숨은 샛길 : 밝은 흙길 두 줄 */
      R(bam.x0 + 40, bam.y0 + 300, bam.x1 - bam.x0 - 80, 54, 'rgba(150,140,120,.10)');
      R(bam.x0 + 120, bam.y0 + 500, bam.x1 - bam.x0 - 200, 44, 'rgba(150,140,120,.08)');
    }
    const sh = zoneOf('shrine');
    if (sh) {
      R(sh.x0 + 60, sh.y0 + 8, sh.x1 - sh.x0 - 120, sh.y1 - sh.y0 - 16, 'rgba(198,188,166,.15)');
      for (let i = 0; i < 220; i++) {
        const x = sh.x0 + 60 + rnd(i * 2.3) * (sh.x1 - sh.x0 - 120);
        const y = sh.y0 + 8 + rnd(i * 5.1) * (sh.y1 - sh.y0 - 16);
        R(x, y, 2, 2, 'rgba(226,218,198,' + (0.10 + rnd(i + 3) * 0.18).toFixed(2) + ')');
      }
    }
    const gar = zoneOf('garden');
    if (gar) {
      const cxg = DOOR.x + DOOR.w / 2;
      for (let i = 0; i < 40; i++) {
        const t = i / 39;
        const y = DOOR.y + DOOR.h + 6 + t * (gar.y1 - DOOR.y - DOOR.h - 14);
        for (let k = -2; k <= 2; k++) {
          const x = cxg + k * 22 + (rnd(i * 3 + k) - 0.5) * 8;
          ell(x, y + (rnd(i + k) - 0.5) * 10, 11 + rnd(i + k * 2) * 5, 6 + rnd(i + k) * 3, 'rgba(150,140,126,.26)');
        }
      }
      ell(cxg, gar.y1 - 66, 190, 44, 'rgba(146,136,120,.18)');
      [[cxg - 176, DOOR.y + 120], [cxg + 176, DOOR.y + 120]].forEach(([lx, ly], i) => {
        const halo = g.createRadialGradient(lx, ly, 6, lx, ly, 130);
        halo.addColorStop(0, 'rgba(255,206,132,.32)');
        halo.addColorStop(1, 'rgba(255,160,60,0)');
        g.fillStyle = halo; g.beginPath(); g.arc(lx, ly, 130, 0, 7); g.fill();
        R(lx - 2, ly - 64, 4, 40, '#3a2415');
        ell(lx, ly - 22, 15, 20, i % 2 ? '#f0c070' : '#ffd89a');
        R(lx - 16, ly - 26, 32, 3, 'rgba(140,90,40,.45)');
        R(lx - 2, ly - 74, 4, 10, '#2a1a12');
        lanterns.push({ x: lx, y: ly - 22, r: 18 });
      });
    }

    /* ── 2) v24(12) : 동쪽 광장 — 옛 연못·나무다리 자리를 일반 땅으로 ── */
    (function eastPlaza() {
      const ez = zoneOf('east') || { x0: 4720, x1: 6250, y0: 2390, y1: 2940 };
      const ex0 = ez.x0, ex1 = ez.x1, ey0 = ez.y0, ey1 = ez.y1;
      const eg = g.createLinearGradient(ex0, ey0, ex0, ey1);
      eg.addColorStop(0, 'rgba(84,80,66,.34)');
      eg.addColorStop(0.5, 'rgba(94,88,70,.30)');
      eg.addColorStop(1, 'rgba(72,70,58,.22)');
      g.fillStyle = eg;
      g.fillRect(ex0, ey0, ex1 - ex0, ey1 - ey0);
      for (let i = 0; i < 260; i++) {
        const x = ex0 + rnd(i * 5.2 + 13) * (ex1 - ex0);
        const y = ey0 + 8 + rnd(i * 3.7 + 29) * (ey1 - ey0 - 16);
        ell(x, y, 10 + rnd(i + 4) * 16, 4 + rnd(i + 9) * 4, i % 3 ? 'rgba(126,118,98,.20)' : 'rgba(90,116,82,.26)');
      }
      for (let i = 0; i < 70; i++) {
        const x = ex0 + 20 + rnd(i * 2.9 + 7) * (ex1 - ex0 - 40);
        const y = ey0 + 16 + rnd(i * 6.1 + 3) * (ey1 - ey0 - 32);
        ell(x, y, 3 + rnd(i) * 4, 2 + rnd(i + 1) * 2, 'rgba(170,162,142,.30)');
      }
    })();

    /* ── 3) 장애물 (목록 그대로 그린다 — 충돌과 그림이 어긋나지 않게) ── */
    items.forEach((s, si) => {
      const x = s.x, y = s.y, w = s.w, h = s.h;
      if (s.t === 'pond') return;                   /* 물은 위에서 그렸다 */
      if (s.t === 'wall') {
        const long = w >= h;
        const n = Math.max(2, Math.round((long ? w : h) / 26));
        R(x - 3, y + h - 2, w + 6, 8, 'rgba(8,10,12,.38)');
        for (let i = 0; i < n; i++) {
          const sx0 = long ? x + (w / n) * i : x;
          const sy0 = long ? y : y + (h / n) * i;
          const ww = long ? w / n - 2 : w;
          const hh2 = long ? h : h / n - 2;
          R(sx0, sy0 + 1, ww, hh2, i % 2 ? '#7d7a70' : '#8e8b80');
          R(sx0, sy0 + 1, ww, 2, '#a7a49a');
          R(sx0, sy0 + hh2, ww, 2, 'rgba(20,22,20,.35)');
        }
        for (let i = 0; i < Math.max(2, Math.round((long ? w : h) / 40)); i++) {
          const mx = long ? x + rnd(si + i) * w : x + rnd(si + i) * w;
          const my = long ? y - 2 : y + rnd(si + i) * h;
          ell(mx, my, 6 + rnd(i) * 5, 3, 'rgba(96,140,92,.45)');
        }
      } else if (s.t === 'bamboo') {
        const cb = x + w / 2;
        for (let k = 0; k < 4; k++) {
          const bx = cb + (k - 1.5) * 8 + (rnd(si + k) - 0.5) * 6;
          const bh = 120 + rnd(si * 2 + k) * 90;
          R(bx - 2, y + h - bh, 4, bh, k % 2 ? '#5f8f52' : '#7aa85e');
          R(bx - 2, y + h - bh, 1.5, bh, 'rgba(200,235,170,.45)');
          for (let yy = y + h - bh + 18; yy < y + h; yy += 26) R(bx - 3, yy, 6, 2, 'rgba(40,70,40,.55)');
          for (let j = 0; j < 5; j++) {
            const ly2 = y + h - bh + 14 + j * 18;
            ell(bx + (j % 2 ? 12 : -12), ly2, 13, 4, 'rgba(110,170,110,.55)');
          }
        }
        ell(cb, y + h, 20, 7, 'rgba(10,16,12,.40)');
      } else if (s.t === 'torii') {
        R(x - 2, y, w + 4, h, '#8c231c');
        R(x + 2, y, w - 2, h, '#b8342a');
        R(x + 2, y, 3, h, '#d4533f');
        R(x - 6, y + h - 9, w + 12, 9, '#3a1a14');
        R(x - 6, y + h - 9, w + 12, 2, '#6d4230');
      } else if (s.t === 'tree') {
        const ct = x + w / 2;
        R(ct - 12, y - 110, 24, h + 110, '#3f2a1c');
        R(ct - 12, y - 110, 6, h + 110, '#5a3d28');
        for (let i = 0; i < 5; i++) R(ct - 26 - i * 4, y - 120 + i * 22, 16, 5, '#33220f');
        ell(ct, y - 150, 96, 74, 'rgba(30,60,50,.88)');
        ell(ct - 46, y - 130, 54, 44, 'rgba(38,72,58,.82)');
        ell(ct + 48, y - 136, 50, 42, 'rgba(34,64,52,.82)');
        ell(ct, y - 176, 62, 40, 'rgba(46,84,66,.82)');
        R(ct - 14, y - 52, 28, 4, 'rgba(230,214,180,.85)');
        R(ct - 8, y - 46, 16, 18, 'rgba(240,228,200,.60)');
      } else if (s.t === 'lantern') {
        const lx2 = x + w / 2, by2 = y + h;
        const halo = g.createRadialGradient(lx2, y + h / 2, 4, lx2, y + h / 2, 96);
        halo.addColorStop(0, 'rgba(255,214,140,.36)');
        halo.addColorStop(1, 'rgba(255,170,70,0)');
        g.fillStyle = halo; g.beginPath(); g.arc(lx2, y + h / 2, 96, 0, 7); g.fill();
        R(lx2 - 3, by2 - 16, 6, 16, '#605c54');
        R(lx2 - 7, by2 - 5, 14, 5, '#4e4a44');
        R(x + 2, y + 2, w - 4, h - 6, '#6e6a60');
        R(x + 2, y + 2, w - 4, 2, '#8f8b80');
        R(lx2 - 9, y - 6, 18, 8, '#57534b');
        ell(lx2, y + h / 2, 6, 6, '#ffdfa4');
        lanterns.push({ x: lx2, y: y + h / 2, r: 16 });
      } else if (s.t === 'rock') {
        ell(x + w / 2, y + h, w / 2 + 4, 8, 'rgba(8,10,12,.40)');
        ell(x + w / 2, y + h / 2, w / 2, h / 2, '#6a6862');
        ell(x + w * 0.4, y + h * 0.35, w / 4, h / 4, '#8a877e');
        R(x + w * 0.25, y + h * 0.2, w * 0.3, 3, 'rgba(230,226,214,.35)');
      } else if (s.t === 'bigrock' || s.t === 'medrock') {
        /* v26(10) : 눈에 확 띄는 큰 바위 · 중간 바위 — 이 모양 그대로가 이동 불가 구역이다
           v42 : 어두운 밤 바닥에서도 한눈에 장애물로 보이게 밝은 돌빛 + 진한 외곽선 + 밝은 윗면 하이라이트 */
        const big = s.t === 'bigrock';
        const cx = x + w / 2, by = y + h;
        const bw = w / 2, bh = h * 0.62;
        /* 바닥 그림자 */
        ell(cx, by - 2, bw + (big ? 12 : 8), big ? 14 : 10, 'rgba(4,6,10,.55)');
        /* 몸통 : 아래는 넓고 위는 좁은 둥근 바위 */
        const gr = g.createLinearGradient(0, y, 0, by);
        gr.addColorStop(0, big ? '#eef1f7' : '#f3f5fa');
        gr.addColorStop(0.42, big ? '#c6cddb' : '#d0d6e2');
        gr.addColorStop(0.78, big ? '#9ba4b6' : '#a8b1c2');
        gr.addColorStop(1, big ? '#6b7486' : '#7b8496');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(cx - bw, by - bh * 0.15);
        g.quadraticCurveTo(cx - bw * 1.02, by - bh * 0.95, cx - bw * 0.36, by - bh * 1.12);
        g.quadraticCurveTo(cx, by - bh * 1.3, cx + bw * 0.42, by - bh * 1.08);
        g.quadraticCurveTo(cx + bw * 1.02, by - bh * 0.9, cx + bw, by - bh * 0.15);
        g.quadraticCurveTo(cx, by + bh * 0.12, cx - bw, by - bh * 0.15);
        g.closePath();
        g.fill();
        /* 진한 외곽선 (rim) — 밝은 바위 몸통을 배경과 또렷하게 분리 */
        g.save();
        g.lineJoin = 'round';
        g.strokeStyle = '#0a0e16';
        g.lineWidth = big ? 5.5 : 4.5;
        g.stroke();
        g.strokeStyle = 'rgba(255,250,235,.5)';
        g.lineWidth = 1.4;
        g.stroke();
        g.restore();
        /* 윗면 밝은 결 · 하이라이트 */
        ell(cx - bw * 0.2, by - bh * 1.0, bw * 0.48, bh * 0.30, 'rgba(255,253,236,.72)');
        ell(cx - bw * 0.34, by - bh * 1.08, bw * 0.2, bh * 0.11, 'rgba(255,255,255,.9)');
        /* 이끼 */
        ell(cx + bw * 0.32, by - bh * 0.72, bw * 0.27, bh * 0.22, 'rgba(156,200,132,.58)');
        /* 갈라진 금 */
        g.save();
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(16,20,28,.68)';
        g.lineWidth = big ? 3 : 2;
        g.beginPath();
        g.moveTo(cx + bw * 0.06, by - bh * 1.06);
        g.lineTo(cx + bw * 0.18, by - bh * 0.62);
        g.lineTo(cx + bw * 0.04, by - bh * 0.22);
        g.stroke();
        if (big) {
          g.beginPath();
          g.moveTo(cx - bw * 0.52, by - bh * 0.80);
          g.lineTo(cx - bw * 0.30, by - bh * 0.46);
          g.stroke();
        }
        g.restore();
        /* 앞쪽 아래 능선 */
        ell(cx, by - bh * 0.06, bw * 0.96, bh * 0.22, 'rgba(16,20,28,.32)');
      }
    });
    /* 도리이 상인방 — 기둥 사이 위쪽으로 걸쳐 있어 사람은 그 밑으로 지나간다 */
    const tps = items.filter((s) => s.t === 'torii');
    if (tps.length >= 2) {
      let tx0 = tps[0].x, tx1 = tps[0].x + tps[0].w, ty0 = tps[0].y;
      for (const p of tps) { tx0 = Math.min(tx0, p.x); tx1 = Math.max(tx1, p.x + p.w); ty0 = Math.min(ty0, p.y); }
      tx0 -= 18; tx1 += 18;
      R(tx0, ty0 - 42, tx1 - tx0, 15, '#8c231c');
      R(tx0, ty0 - 42, tx1 - tx0, 4, '#c2452f');
      R(tx0 + 12, ty0 - 56, tx1 - tx0 - 24, 12, '#a82c22');
      R(tx0 - 8, ty0 - 60, tx1 - tx0 + 16, 8, '#6f1a15');
      R(tx0, ty0 - 27, tx1 - tx0, 4, 'rgba(0,0,0,.35)');
    }
    /* 남쪽 기찻길 전망 : 갈대·꽃밭·반딧불이 */
    const rail = zoneOf('rail');
    if (rail) {
      for (let i = 0; i < 170; i++) {
        const x = rail.x0 + rnd(i * 6.3) * (rail.x1 - rail.x0);
        const y = rail.y0 + 12 + rnd(i * 2.9) * (rail.y1 - rail.y0 - 14);
        if (rnd(i + 9) > 0.62) {
          R(x, y - 16, 1.6, 16, 'rgba(150,150,110,.55)');
          ell(x, y - 18, 3, 5, 'rgba(196,180,140,.55)');
        } else {
          R(x, y - 6, 1.4, 7, 'rgba(110,140,90,.55)');
          ell(x, y - 8, 2.6, 2.6, i % 3 ? 'rgba(226,150,190,.75)' : 'rgba(250,225,150,.75)');
        }
      }
      for (let i = 0; i < 46; i++) {
        const x = rail.x0 + rnd(i * 4.1) * (rail.x1 - rail.x0);
        const y = rail.y0 - 50 + rnd(i * 8.3) * 120;
        const halo = g.createRadialGradient(x, y, 1, x, y, 26);
        halo.addColorStop(0, 'rgba(236,255,170,' + (0.30 + rnd(i) * 0.35).toFixed(2) + ')');
        halo.addColorStop(1, 'rgba(180,240,120,0)');
        g.fillStyle = halo; g.beginPath(); g.arc(x, y, 26, 0, 7); g.fill();
        ell(x, y, 2.2, 2.2, 'rgba(240,255,200,.95)');
        lanterns.push({ x, y, r: 8 });
      }
    }

    /* ── 4) 충돌 목록 : THEMES.solids 그대로 (worker.js fieldFree 와 같은 값) — v24 : 물(pond) 제외 ── */
    items.forEach((s) => { if (s.t !== 'pond') solids.push({ x: s.x, y: s.y, w: s.w, h: s.h }); });
  })();

  (function outDoor() {
    const dx = DOOR.x, dy = DOOR.y, dw = DOOR.w, dh = DOOR.h;
    const aura = g.createRadialGradient(dx + dw / 2, dy + dh * 0.55, 8, dx + dw / 2, dy + dh * 0.55, 240);
    aura.addColorStop(0, 'rgba(255,206,124,.30)');
    aura.addColorStop(0.5, 'rgba(255,174,84,.14)');
    aura.addColorStop(1, 'rgba(255,150,50,0)');
    g.fillStyle = aura;
    g.beginPath(); g.ellipse(dx + dw / 2, dy + dh * 0.55, 240, 236, 0, 0, 7); g.fill();
    R(dx - 16, dy - 20, dw + 32, dh + 20, '#160d08');
    R(dx - 10, dy - 14, dw + 20, dh + 14, '#5a3820');
    R(dx - 4, dy - 8, dw + 8, dh + 8, '#7d5530');
    R(dx, dy, dw, 24, '#6b4527');
    R(dx, dy, dw, 4, '#9a6c3e');
    R(dx, dy, 20, dh, '#6b4527');
    R(dx, dy, 4, dh, '#9a6c3e');
    R(dx + dw - 20, dy, 20, dh, '#5a3820');
    const px = dx + 20, py = dy + 28, pw = dw - 40, ph = dh - 40;
    const paper = g.createLinearGradient(0, py, 0, py + ph);
    paper.addColorStop(0, '#fff4d8');
    paper.addColorStop(0.5, '#f4e2ba');
    paper.addColorStop(1, '#e2c898');
    g.fillStyle = paper;
    g.fillRect(px, py, pw, ph);
    for (let yy = py + 12; yy < py + ph - 8; yy += 10) R(px + 4, yy, pw - 8, 2, 'rgba(176,146,102,.14)');
    for (let k = 1; k < 5; k++) R(px, py + Math.round(ph * k / 5), pw, 4, '#8a6134');
    for (let k = 1; k < 3; k++) R(px + Math.round(pw * k / 3), py, 4, ph, '#8a6134');
    R(px, py, 6, ph, '#7a4f2c');
    R(px + pw - 6, py, 6, ph, '#6b4527');
    ell(dx + dw * 0.5, py + ph * 0.52, 10, 10, '#3a2415');
    ell(dx + dw * 0.5, py + ph * 0.52, 7, 7, '#c9a24a');
    R(dx - 12, dy + dh - 16, dw + 24, 12, '#3a2415');
    R(dx - 8, dy + dh - 20, dw + 16, 8, '#8a5c34');
    R(dx - 8, dy + dh - 20, dw + 16, 2, '#c4935c');
    R(dx + 60, dy - 72, dw - 120, 40, '#2a160c');
    R(dx + 64, dy - 68, dw - 128, 32, '#f3d79a');
    g.fillStyle = '#5a2a10';
    g.font = '700 22px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('🏮 다실', dx + dw / 2, dy - 50);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    [[dx - 36, dy + 48], [dx + dw + 36, dy + 48]].forEach(([lx, ly]) => {
      const halo = g.createRadialGradient(lx, ly, 4, lx, ly, 90);
      halo.addColorStop(0, 'rgba(255,190,110,.45)');
      halo.addColorStop(1, 'rgba(255,150,60,0)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(lx, ly, 90, 0, 7); g.fill();
      R(lx, ly - 60, 2, 44, '#2a1a12');
      ell(lx, ly, 18, 25, '#e0563c');
      R(lx - 18, ly - 4, 36, 2, 'rgba(150,40,24,.35)');
      R(lx - 2, ly - 32, 4, 8, '#2a1a12');
      lanterns.push({ x: lx, y: ly, r: 18 });
    });
  })();

  /* ── 입구 앞 안전 구역 : 타원 결계 (안에 장애물 없음 · 작은 팻말 없음) ──
     v19 : 가로 rx · 세로 ry 를 따로 쓰고, 아래 끝은 문턱에 고정된다. */
  (function safeZone() {
    const cx = SAFE.cx, cy = SAFE.cy;
    const rx = SAFE.rx || SAFE.r, ry = SAFE.ry || SAFE.r;
    const rMax = Math.max(rx, ry);
    const gr = g.createRadialGradient(cx, cy, 10, cx, cy, rMax);
    gr.addColorStop(0, 'rgba(255,232,170,.20)');
    gr.addColorStop(0.55, 'rgba(255,214,140,.11)');
    gr.addColorStop(0.9, 'rgba(255,206,120,.06)');
    gr.addColorStop(1, 'rgba(255,200,110,0)');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill();
    /* 결계 테두리 : 숨쉬는 금빛 타원 */
    g.save();
    g.strokeStyle = 'rgba(255,224,150,.55)';
    g.lineWidth = 8;
    g.shadowColor = 'rgba(255,206,120,.9)';
    g.shadowBlur = 26;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.stroke();
    g.restore();
    g.save();
    g.strokeStyle = 'rgba(255,248,214,.9)';
    g.lineWidth = 2.4;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,236,180,.36)';
    g.lineWidth = 2;
    g.beginPath(); g.ellipse(cx, cy, Math.max(6, rx - 26), Math.max(6, ry - 26), 0, 0, 7); g.stroke();
    g.restore();
    /* 결계 부적 : 타원 둘레 열두 곳 */
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      const mx = cx + Math.cos(a) * rx, my = cy + Math.sin(a) * ry;
      R(mx, my - 8, 4, 16, 'rgba(255,240,190,.85)');
      R(mx - 8, my, 16, 4, 'rgba(255,240,190,.85)');
      g.fillStyle = 'rgba(255,255,236,.95)';
      g.fillRect(mx, my, 3, 3);
    }
    /* 바닥에 은은한 문양 고리 */
    g.strokeStyle = 'rgba(255,226,160,.14)';
    g.lineWidth = 2;
    g.beginPath(); g.ellipse(cx, cy, rx * 0.62, ry * 0.62, 0, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(cx, cy, rx * 0.34, ry * 0.34, 0, 0, 7); g.stroke();
  })();

  /* ── 걸을 수 있는 곳 / 없는 곳 경계 ── v24(12) : 강가 라인 제거 ── */
  (function edges() {
    R(0, RIVER.y0 - 4, W, 6, 'rgba(16,20,16,.55)');
    R(52, RIVER.y0 + 8, 12, H - RIVER.y0 - 60, 'rgba(0,0,0,.35)');
    R(W - 64, RIVER.y0 + 8, 12, H - RIVER.y0 - 60, 'rgba(0,0,0,.35)');
    R(0, H - 60, W, 8, 'rgba(6,6,8,.55)');
  })();

  /* 가장자리 벽 · 비네트 */
  solids.push({ x: 0, y: 0, w: 52, h: H });
  solids.push({ x: W - 52, y: 0, w: 52, h: H });
  solids.push({ x: 0, y: H - 52, w: W, h: 52 });
  const vg = g.createLinearGradient(0, 0, 0, 320);
  vg.addColorStop(0, 'rgba(0,0,0,.45)');
  vg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, 320);
  const vg2 = g.createLinearGradient(0, H - 360, 0, H);
  vg2.addColorStop(0, 'rgba(0,0,0,0)');
  vg2.addColorStop(1, 'rgba(0,0,0,.45)');
  g.fillStyle = vg2;
  g.fillRect(0, H - 360, W, 360);
  const vg3 = g.createLinearGradient(0, 0, 240, 0);
  vg3.addColorStop(0, 'rgba(0,0,0,.40)');
  vg3.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg3;
  g.fillRect(0, 0, 240, H);
  const vg4 = g.createLinearGradient(W - 240, 0, W, 0);
  vg4.addColorStop(0, 'rgba(0,0,0,0)');
  vg4.addColorStop(1, 'rgba(0,0,0,.40)');
  g.fillStyle = vg4;
  g.fillRect(W - 240, 0, 240, H);

  /* ── 걸을 수 있는 곳과 없는 곳 : 전통 나무 울타리 ── */
  (function fences() {
    const D = '#3a2415', M = '#6b4527', L = '#9a6c3e', H2 = '#c9975c', SH = 'rgba(6,4,8,.42)';
    const POST = 92, POST_W = 14, FH = 58;
    function post(x, y) {
      g.fillStyle = M; g.fillRect(Math.round(x), Math.round(y - FH), POST_W, FH);
      g.fillStyle = L; g.fillRect(Math.round(x), Math.round(y - FH), 6, FH);
      g.fillStyle = H2; g.fillRect(Math.round(x), Math.round(y - FH), 2, FH);
      g.fillStyle = D; g.fillRect(Math.round(x + POST_W - 4), Math.round(y - FH), 4, FH);
      g.fillStyle = L; g.fillRect(Math.round(x - 2), Math.round(y - FH - 6), POST_W + 4, 8);
      g.fillStyle = H2; g.fillRect(Math.round(x - 2), Math.round(y - FH - 6), POST_W + 4, 2);
      g.fillStyle = D; g.fillRect(Math.round(x + 6), Math.round(y - FH), 2, FH);
    }
    function railH(x0, x1, y, thick) {
      g.fillStyle = SH; g.fillRect(Math.round(x0), Math.round(y + 2), Math.round(x1 - x0), 4);
      g.fillStyle = M; g.fillRect(Math.round(x0), Math.round(y), Math.round(x1 - x0), thick);
      g.fillStyle = L; g.fillRect(Math.round(x0), Math.round(y), Math.round(x1 - x0), 2);
    }
    function fenceH(x0, x1, y) {
      if (x1 - x0 < 24) return;
      g.fillStyle = SH; g.fillRect(Math.round(x0), Math.round(y - 4), Math.round(x1 - x0), 10);
      railH(x0, x1, y - 52, 10);
      railH(x0, x1, y - 30, 8);
      for (let x = x0 + 12; x < x1 - 16; x += 46) { g.fillStyle = 'rgba(38,20,10,.30)'; g.fillRect(Math.round(x), Math.round(y - 42), 2, 10); }
      for (let x = x0; x <= x1 - POST_W; x += POST) post(x, y);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(Math.round(x0), Math.round(y + 2), Math.round(x1 - x0), 4);
    }
    function fenceV(x, y0, y1) {
      if (y1 - y0 < 24) return;
      g.fillStyle = SH; g.fillRect(Math.round(x - 4), Math.round(y0), 10, Math.round(y1 - y0));
      g.fillStyle = M; g.fillRect(Math.round(x - 52), Math.round(y0), 10, Math.round(y1 - y0));
      g.fillStyle = L; g.fillRect(Math.round(x - 52), Math.round(y0), 2, Math.round(y1 - y0));
      g.fillStyle = M; g.fillRect(Math.round(x - 30), Math.round(y0), 8, Math.round(y1 - y0));
      g.fillStyle = L; g.fillRect(Math.round(x - 30), Math.round(y0), 2, Math.round(y1 - y0));
      for (let y = y0 + 12; y < y1 - 16; y += 46) { g.fillStyle = 'rgba(38,20,10,.30)'; g.fillRect(Math.round(x - 42), Math.round(y), 10, 2); }
      for (let y = y0; y <= y1 - FH; y += POST) {
        g.fillStyle = D; g.fillRect(Math.round(x - 6), Math.round(y - 6), 26, POST_W + 12);
        g.fillStyle = M; g.fillRect(Math.round(x - 2), Math.round(y - 2), POST_W + 4, POST_W + 4);
        g.fillStyle = L; g.fillRect(Math.round(x - 2), Math.round(y - 2), POST_W + 4, 4);
      }
    }
    /* 아래 외곽 (다실 입구 문 자리는 비워 둔다) */
    fenceH(60, DOOR.x - 60, H - 60);
    fenceH(DOOR.x + DOOR.w + 60, W - 60, H - 60);
    /* 좌·우 외곽 — v24(12) : 상단 새 땅까지 울타리 연장 */
    fenceV(72, RIVER.y0 + 24, H - 68);
    fenceV(W - 44, RIVER.y0 + 24, H - 68);
    /* v24(12) : 강가 좌우 둑·다리 양옆·다리 북쪽 막다른 울타리 제거 (물·다리 없음) */
    const sgx = (BRIDGE.x0 + BRIDGE.x1) / 2;
    g.fillStyle = '#2a160c'; g.fillRect(Math.round(sgx - 130), SKYH - 80, 260, 52);
    g.fillStyle = '#efd9a8'; g.fillRect(Math.round(sgx - 124), SKYH - 74, 248, 40);
    g.fillStyle = '#5a2a10';
    g.font = '700 22px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('여관 안으로는 들어갈 수 없어요', sgx, SKYH - 54);
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
  })();

  return { cv, solids, windows: [], lanterns, board: null, plaque: null, door: DOOR, safe: SAFE, river: RIVER, bridge: BRIDGE, boss: OUT2.BOSS };
}
