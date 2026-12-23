/* 솜이 아지트 · 센과 치히로 2D 도트 채팅월드 (v3)
   Cloudflare Worker + Durable Object (SQLite, Hibernation WebSocket)
   빌드 시 build.py가 아래 HTML 상수 자리에 클라이언트 HTML을 넣습니다. */

const HTML = __HTML__;

const WORLD = { minX: 30, maxX: 1130, minY: 392, maxY: 1216 };
const BOT_LINES = {
  haku: ['오늘도 조용하네…', '솜이야, 창밖에 기차가 지나가.', '밤 바다는 늘 같구나.'],
  dalgu: ['멍! 멍!', '꼬리 흔들흔들~', '같이 뛰어 놀자!'],
  koko: ['낫 낫!', '풀잎이 제일 좋아.', '사뿐사뿐…'],
  fubao: ['대나무 냠냠', '데굴데굴~', '안아 줘!'],
  chiikawa: ['와... 와앗!', '에헤헤...', '우와앙!'],
  hachiware: ['내가 도와줄게!', '뭔가 될 것 같아!', '안녕!'],
  usagi: ['우라!', '야하-!', '이야하-!'],
  chihiro: ['여기 진짜 신기하다!', '같이 다실 구경할래?', '솜이야, 반가워!'],
  lin: ['일할 시간이야!', '밥은 먹었어?', '또 왔구나, 꼬마야.'],
  noface: ['……', '아…아…', '금은 줄게.'],
  soot: ['짹짹!', '별사탕 줄게!', '부지런히 일하자!'],
  asrarada: ['안녕! 나는 아스라다야.', '10분만 놀다 갈게!', '여기 참 예쁘다 🌊'],
  gunppang: ['건빵이 왔어요!', '같이 놀자~', '냠냠, 별사탕 냄새가 나!' ]
};
/* 그릴 수 있는 그림(스프라이트) 크기 */
const ARTS = { haku: 202, chihiro: 182, lin: 206, noface: 212, soot: 82, girl1: 196, girl2: 196, boy1: 196, boy2: 196, asrarada: 196, gunppang: 196, dalgu: 86, koko: 78, fubao: 150, chiikawa: 104, hachiware: 104, usagi: 118, hamzzi: 92, tokki: 100, nyangi: 96, ppiyak: 84, gongryong: 104 };
const ART_NAME = { haku: '하쿠', chihiro: '치히로', lin: '린', noface: '가오나시', soot: '숯검댕이', girl1: '소녀', girl2: '소녀2', boy1: '소년', boy2: '소년2', asrarada: '아스라다', gunppang: '건빵이', dalgu: '달구', koko: '코코', fubao: '푸바오', chiikawa: '치이카와', hachiware: '하치와레', usagi: '우사기', hamzzi: '햄찌', tokki: '토끼', nyangi: '냥이', ppiyak: '삐약이', gongryong: '공룡이' };
/* AI 전용 방문 캐릭터 */
const AI_CHARS = { asrarada: { name: '아스라다', desc: '하늘색 ㅁ 피클' }, gunppang: { name: '건빵이', desc: '보들보들 크림 친구' } };
/* 하쿠가 다실을 돌아다니며 차례대로 알려 주는 이용 방법·규칙·팁 (순환 · 중복 없음) */
const HAKU_TIPS = [
  '다실 바닥에 떨어지는 별을 주워서 모아 봐!',
  '별이 5개 모이면 오른쪽 문으로 바깥 온천 거리에 언제든 나갈 수 있어!',
  '바깥엔 무서운 그림자 요괴가 있으니 금빛 안전 구역으로 피하렴.',
  '밤 거리 위에 가끔 뜨는 황금 별은 무려 별 3개짜리야!',
  '별을 모으면 [스킬]에서 가구로 방을 꾸미거나 친구를 부를 수 있어.',
  '왼쪽 별 배지를 누르면 비밀 가구까지 몇 개 남았는지 볼 수 있단다.',
  '[스킬] → [초대]에서 기차 티켓을 만들면 친구도 다실에 초대할 수 있어!',
  '잠든 친구한테 별을 선물할 수도 있어. 함께 나눠 보렴.',
  '[사진] 버튼을 누르면 이름표 없는 예쁜 기념사진을 찍을 수 있어!',
  '[스킬] → [방 꾸미기]에서 가구를 놓고 끌어서 옮길 수 있단다.',
  '설정에서 배경 음악을 켜고 끄거나 볼륨을 맞출 수 있어.',
  '나를 직접 누르면 언제든 다시 말을 걸 수 있단다.',
];
/* 스킬 목록 — 이솜·하쿠는 같은 자리의 [스킬] 하나로 모두 쓴다.
   목록에 보이지 않는 항목(hide)은 권한·[스킬 관리] 체크박스에서만 쓴다. */
const SKILLS = [
  { id: 'deco', name: '방 꾸미기', body: '가구를 만들고 옮기고 돌리고 회수해요.', sort: 1 },
  /* 친구 초대 · 사람 초대장 · AI 초대를 [초대] 하나로 합쳤다 */
  { id: 'invite', name: '초대', body: '사람 초대장 · AI 초대 · 원작 캐릭터를 한 창에서 불러요.', sort: 2, gate: ['friend', 'invite', 'ai'] },
  { id: 'kick', name: '강퇴', body: '접속자·잠자는 이용자를 내보내요.', sort: 5 },
  { id: 'myfriend', name: '나만의 친구', body: '내 사진으로 친구 1명을 만들어 따라다니게 해요.', sort: 6 },
  { id: 'movefriend', name: '잠자는 친구 옮기기', body: '잠자는(Zzz) 친구를 터치해 원하는 자리로 옮겨요.', sort: 6.5 },
  { id: 'stargift', name: '별 선물하기', body: '지금 접속한 친구·잠자는 친구에게 별을 선물해요.', sort: 6.7 },
  { id: 'starrain', name: '✨ 다실에 별 생성하기', body: '생성 주기·상한과 상관없이 다실 빈 바닥에 별을 1·3·5·10개 뿌려요.', sort: 6.8 },
  { id: 'admin', name: '전체 관리', body: '별 수치·별조종·이용자·스킬·소환·초대장·튜토리얼을 탭으로 관리해요.', sort: 9 },
  { id: 'bgm', name: 'BGM 올리기', body: '아지트 배경 음악을 바꿔요.', sort: 10 },
  /* 아래 4개는 [스킬] 목록에는 안 보이고, 이용자별 권한(스킬 관리 체크박스)과 서버 확인에만 쓰인다 */
  { id: 'friend', name: '친구 초대(내부)', body: '초대 창의 원작 캐릭터 카드 권한이에요.', sort: 2.1, hide: 1 },
  { id: 'ai', name: 'AI 초대(내부)', body: '초대 창의 AI 카드 · 예약 권한이에요.', sort: 2.2, hide: 1 },
  { id: 'star', name: '별 관리(내부)', body: '전체 관리 → 별조종 탭 권한이에요.', sort: 7, hide: 1 },
  { id: 'skilladmin', name: '스킬 관리(내부)', body: '전체 관리 → 스킬 탭 권한이에요.', sort: 8, hide: 1 }
];
const SKILL_ROLE = {
  somi: ['deco', 'friend', 'invite', 'ai', 'kick', 'myfriend', 'movefriend', 'stargift'],
  haku: ['deco', 'friend', 'invite', 'ai', 'kick', 'myfriend', 'movefriend', 'stargift', 'starrain', 'star', 'skilladmin', 'admin', 'bgm'],
  '': ['myfriend', 'stargift']
};
/* v24 : [다실 스킬 전체 이용자 공통 적용] 이 켜져 있으면 모든 이용자에게 함께 열어 주는 다실 기본 스킬 */
const ROOM_COMMON_SKILLS = ['deco', 'invite', 'kick', 'myfriend', 'movefriend', 'stargift'];
/* 기본 소환 캐릭터 (별 개수 차등) */
const DEFAULT_CHARS = [
  { id: 'soot', name: '숯검댕이', art: 'soot', cost: 3, sort: 1 },
  { id: 'chihiro', name: '치히로', art: 'chihiro', cost: 5, sort: 2 },
  { id: 'lin', name: '린', art: 'lin', cost: 7, sort: 3 },
  { id: 'noface', name: '가오나시', art: 'noface', cost: 10, sort: 4 },
  { id: 'dalgu', name: '달구', art: 'dalgu', cost: 4, sort: 5 },
  { id: 'koko', name: '코코', art: 'koko', cost: 6, sort: 6 },
  { id: 'fubao', name: '푸바오', art: 'fubao', cost: 8, sort: 7 },
  { id: 'chiikawa', name: '치이카와', art: 'chiikawa', cost: 5, sort: 8 },
  { id: 'hachiware', name: '하치와레', art: 'hachiware', cost: 6, sort: 9 },
  { id: 'usagi', name: '우사기', art: 'usagi', cost: 7, sort: 10 },
  /* v26 : 아이들 취향 소환 캐릭터 5종 */
  { id: 'hamzzi', name: '햄찌', art: 'hamzzi', cost: 4, sort: 11 },
  { id: 'tokki', name: '토끼', art: 'tokki', cost: 5, sort: 12 },
  { id: 'nyangi', name: '냥이', art: 'nyangi', cost: 6, sort: 13 },
  { id: 'ppiyak', name: '삐약이', art: 'ppiyak', cost: 3, sort: 14 },
  { id: 'gongryong', name: '공룡이', art: 'gongryong', cost: 8, sort: 15 }
];
/* 별사탕(콘페이토) 리스폰 규칙 */
const STAR = { maxLive: 30, perHour: 5, per12h: 15, per24h: 30, minGap: 60000, inviteCost: 5, inviteHours: 48 };
/* AI 한 번 방문 = 10분. 그 사이에는 같은 토큰으로 다시 들어와도 된다 */
const AI_VISIT_MS = 10 * 60000;
/* 창밖 바다기차 : 접속자가 있을 때만 서버가 한 편씩 띄운다 (1편당 1인 1회) */
const TRAIN = { dur: 12000, gapMin: 100000, gapMax: 240000 };
/* 봇이 걷지 못하는 자리 (방의 벽 · 고정 가구) : 클라이언트 MAP.solids 와 같은 값 */
const SOLIDS = [
  { x: 0, y: 0, w: 1160, h: 406 },
  { x: 0, y: 380, w: 28, h: 880 },
  { x: 1132, y: 380, w: 28, h: 880 },
  { x: 0, y: 1224, w: 1160, h: 36 }
];
const FURN_SOLID = { cushion: [70, 30], table: [150, 40], plant: [44, 26], shelf: [108, 32], lamp: [26, 22], bear: [34, 20], drawers: [96, 30], snack: [98, 34], dragon: [52, 26], footbath: [98, 30], doghouse: [116, 30], bowl: [56, 14], xmas_tree: [56, 26], leaf_park: [78, 26],
  /* v26(11) : 아이들 놀이 가구 — 탈 수 있는 것(ride)은 별을 주고 사서 다실에 놓는다 */
  viking: [150, 40], carousel: [128, 40], slide: [70, 30], swing: [110, 26], ballpool: [96, 30], sandbox: [110, 34], trampoline: [90, 30] };
/* v26 : 타고 놀 수 있는 가구 — 터치하면 올라타고 움직이면 내린다 */
const RIDE_FURN = ['cushion', 'viking', 'carousel', 'slide', 'swing', 'trampoline'];
/* v26 : 탈 수 있는 놀이 가구 가격(별) — 하쿠는 무료 */
const FURN_PRICE = { viking: 20, carousel: 25, slide: 12, swing: 10, trampoline: 15 };
/* v36 : 달구·코코 친밀도 — 밥·먹이를 줄 때마다 쌓이는 경험치 (다실 하나에 함께 쌓인다)
   한 번 먹이면 +10, 30마다 한 단계(최대 10단계). 같은 아이에게 연달아 주면 25초 쉰다. */
const PET_LOVE_STEP = 10;
const PET_LOVE_UNIT = 30;
const PET_LOVE_MAX_LV = 10;
const PET_FEED_COOL = 25000;
/* v42 : 다실의 달구는 1마리 공용 펫 — 레벨은 이 공용 키 하나에 모아 저장한다 */
const DOG_SHARED_KEY = "dalgu";
/* 바깥 맵(밤의 온천 거리) 경계 — v16 4640×2520 → v42 : 6560×3560 (면적 2배, 이동 가능 6420×2144) */
const OUT = { minX: 70, maxX: 6490, minY: 1296, maxY: 3440, W: 6560, H: 3560 };
const OUT_RIVER = { y0: 1272, y1: 2150 };
const OUT_BRIDGE = { x0: 2800, x1: 4160 };
/* v19 : 안전 구역은 가로(rx) × 세로(ry) 타원 — 다실 입구 문턱(문 아래 끝 + 여백)을
   타원의 '아래 끝'으로 고정해, 크기를 키워도 문에서 떨어지지 않고 위·양옆으로만 넓어진다. */
const OUT_DOOR = { x: 3280, y: 3180, w: 136, h: 140 };   /* 다실 입구 문 (map.js OUT2.DOOR 와 같은 값) */
const SAFE_EDGE = 18;
const OUT_SAFE = { cx: 3280, cy: 2928, r: 410, rx: 410, ry: 410 };
function applySafeGeom(rx, ry) {
  /* v47 : 상한 해제 — 최소 1px 안전선만 둔다 */
  const X = Math.max(1, Math.round(Number(rx) || 410));
  const Y = Math.max(1, Math.round(Number(ry) || 410));
  OUT_SAFE.rx = X; OUT_SAFE.ry = Y; OUT_SAFE.r = Math.max(X, Y);
  OUT_SAFE.cx = 3280;
  OUT_SAFE.cy = Math.round(OUT_DOOR.y + OUT_DOOR.h + SAFE_EDGE - Y);
}
applySafeGeom(410, 410);
const OUT_BOSS = { x: 5030, y: 2540 };             /* 옛 중간 보스 자리 (정예가 고르게 퍼진 뒤로는 '기본 자리'로만 쓴다) */
/* v22 : 필드 테마 구역 — src/field-themes.json 을 build.py 가 map.js 와 '똑같은 값'으로 넣는다.
   여기 solids 하나가 곧 화면의 충돌·별 생성 제외·요괴 이동 제외와 100% 같은 목록이다. */
const THEMES = __THEME_JSON__;
const THEME_SOLIDS = (THEMES && Array.isArray(THEMES.solids)) ? THEMES.solids : [];
const OUT_ENTRY = { x: 3280, y: 3250 };            /* 바깥으로 나왔을 때 서는 자리 (다실 입구 문 앞) */
/* 바깥에서 걸을 수 없는 자리 — 클라이언트 map.js 의 buildOutside solids 와 같은 값 */
const OUT_SOLIDS = (() => {
  const a = [];
  /* 가장자리 */
  a.push({ x: 0, y: 0, w: 52, h: 3560 }, { x: 6508, y: 0, w: 52, h: 3560 }, { x: 0, y: 3508, w: 6560, h: 52 });
  /* 상점가·목욕탕 (위쪽 건물) */
  const shops = [
    { x: 70, w: 520, h: 420 }, { x: 640, w: 460, h: 360 }, { x: 1140, w: 480, h: 400 }, { x: 1660, w: 360, h: 350 },
    { x: 4550, w: 440, h: 380 }, { x: 5040, w: 440, h: 360 }, { x: 5530, w: 460, h: 400 }, { x: 6040, w: 430, h: 380 }
  ];
  for (const s of shops) a.push({ x: s.x, y: 1272 - s.h + 80, w: s.w, h: s.h - 80 });
  a.push({ x: 0, y: 0, w: 6560, h: 1272 });
  a.push({ x: 2060, y: 792, w: 2440, h: 480 });
  /* v24(12) : 상단 강·다리·연못 물 공간을 모두 없애 일반 땅(몬스터 출현 구역)으로 바꿨다 */
  /* 노점 */
  for (const [sx, sy] of [[620, 2795], [2005, 2925], [4408, 2430], [2827, 3306], [4352, 3405], [1272, 3390], [5480, 3410], [1900, 2450]]) {
    a.push({ x: sx - 108, y: sy - 104, w: 216, h: 36 });
  }
  /* v22 : 테마 구역 장애물 (돌담·대나무·도리이 기둥·고목·바위) — v24 : 연못 물영역 제거, 모두 일반 땅 */
  for (const s of THEME_SOLIDS) if (s.t !== 'pond') a.push({ x: s.x, y: s.y, w: s.w, h: s.h });
  /* 돌초롱 */
  for (const [sx, sy] of [[2400, 2543], [4240, 2543], [2290, 3306], [4352, 3306], [1668, 2543], [4892, 3220], [860, 2640], [5730, 2680]]) {
    a.push({ x: sx - 24, y: sy - 116, w: 48, h: 52 });
  }
  /* 거리 입간판 — map.js 의 gx=2150, gy=2741 과 같은 자리 (x=gx-92, y=gy-184) */
  a.push({ x: 2058, y: 2557, w: 184, h: 60 });
  return a;
})();
/* 바깥 별 · 몬스터 기본값 (하쿠가 [관리] → [🌉 필드] 에서 바꾼다) */
const OUT_RULES = { gate: 3, dailyCap: 20, normal: 18, gold: 2, max: 20, respawnMs: 15000 };
/* v24(12) : 필드 몬스터 출현·순찰 구역 — 상단 옛 강·다리·연못 자리까지 포함해 필드 전역을 덮는다 */
const FIELD_ZONES = [
  { x0: 210, x1: 2450, y0: 2190, y1: 3175 },   /* 1 서쪽 대나무·돌담 */
  { x0: 2320, x1: 4180, y0: 1300, y1: 2145 },  /* 2 북서 · 옛 강 서쪽 */
  { x0: 4180, x1: 6300, y0: 1300, y1: 2145 },  /* 3 북동 · 옛 강 동쪽 */
  { x0: 4130, x1: 6300, y0: 2150, y1: 3100 },  /* 4 동쪽 광장 */
  { x0: 850, x1: 5655, y0: 3175, y1: 3440 }    /* 5 남쪽 기찻길 전망 */
];
/* v22 : 몬스터 종류 레지스트리 — 새 몬스터를 여기 한 줄 더하면
   [🐾 소환] 의 '짖을 몬스터' 체크박스와 서버 짖기 판정이 자동으로 따라온다. */
const MONSTER_KINDS = [
  { id: 'shadow', label: '그림자 요괴', icon: '👹', kinds: ['mon'] },
  { id: 'elite', label: '벼락 도깨비', icon: '⚡', kinds: ['elite', 'boss'] },
  { id: 'lantern', label: '붉은 초롱 귀신', icon: '🏮', kinds: ['lantern'] }
];
const FIELD_DEFAULT = {
  monSpeed: 42, monDetect: 520, monShow: 1, monCount: 6, monStar: 1, monScale: 100,
  bossSpeed: 30, bossDetect: 560, bossCount: 2, bossStar: 2, bossShow: 1, bossScale: 100,
  /* v20 : 탐지 범위를 가로×세로 타원으로 · 중심 오프셋 · 벼락 차오름 시간 */
  monDetectRx: 520, monDetectRy: 520, monDetectOffX: 0, monDetectOffY: 0,
  bossDetectRx: 560, bossDetectRy: 560, bossDetectOffX: 0, bossDetectOffY: 0,
  bossChargeSec: 2,
  trainMin: 5, trainStar: 1,
  charSpeed: 78,
  starMax: 20, starCap: 20, starRespawn: 15, starOn: 1,
  /* v27(15) : 정예 보너스 별 — 주기(초) · 한 알에 든 개수 · 사라지기까지(초) */
  /* v46 : 도깨비 보너스 별 뿌리기 ON/OFF · 초롱 귀신 보너스 별 뿌리기 ON/OFF 와 주기·개수·유지 시간 */
  eliteStarOn: 1, eliteStarSec: 20, eliteStarN: 3, eliteStarLife: 15,
  lanternStarOn: 1, lanternStarSec: 25, lanternStarN: 2, lanternStarLife: 15,
  /* v21 : 필드 배경음 기본 볼륨(%) — 은은하게 35% 에서 시작한다 */
  fieldBgmVol: 35,
  /* v24 : 축지법 — 이동 속도 배율(배) · 지속 시간(초) · 몬스터 탐지 테두리 표시 ON/OFF */
  galeSpeed: 1.8, galeSec: 5, detectRingOn: 1,
  /* v25 : MONSTER_KINDS 종류별 탐지 테두리 표시 ON/OFF (전체 detectRingOn 과 함께 판정) */
  detectRingKinds: { shadow: 1, elite: 1, lantern: 1 },
  /* v44 : 🏮 붉은 초롱 귀신 — 둥둥 떠다니는 원거리 불씨 탄환 몬스터 */
  lanternSpeed: 26, lanternDetectRx: 440, lanternCount: 2, lanternStar: 1, lanternScale: 100,
  lanternRange: 260, lanternShotSpeed: 240, lanternCoolSec: 2,
  /* v24 : 필드 입장 규칙 — 입장 최소 별 개수 · 입장 횟수 제한 없음(기본) · 하루 최대 · 별 0개 강제 귀환 */
  entryMinStars: 5, entryUnlimited: 1, entryDailyMax: 5, zeroRescue: 1,
  /* v21 : 달구 산책 — 목줄 최대 길이 = 탐지 반지름(px) · 점선 테두리 · 목줄 지속(초) */
  dogRange: 140, dogRingOn: 1, dogWalkSec: 120,
  /* v22 : 목줄 쿨타임(초) · 짖을 수 있는 몬스터 종류 (레지스트리 MONSTER_KINDS 순서) */
  dogCoolSec: 60, dogBarkKinds: { shadow: 1, elite: 1, lantern: 1 },
  /* v26 : 달구 레벨업(1~10) — 레벨별 필요 별·이동 속도(px/s)·목줄/탐지 가로(px) */
  dogLvCost: [2, 3, 4, 5, 6, 8, 10, 13, 16],
  dogLvSpeed: [175, 185, 196, 208, 220, 233, 247, 262, 278, 295],
  dogLvRange: [140, 158, 176, 196, 218, 242, 268, 296, 326, 360],
  /* v18 : 다실·필드 가로 시야(px) · 안전지대 반지름 · 안전지대 밖 별 최소 거리 */
  roomView: 860, outView: 1160, safeR: 410, safeRx: 170, safeRy: 170, starGap: 120,
  /* v20 : 안전지대 둘레로 요괴가 들어오지 못하는 여백(px) */
  safeYokaiBuffer: 60,
  /* v18 : 몬스터 탐지 원 색 (테두리 hex · 내부 hex — 내부는 반투명으로 깐다) */
  monEdge: '#c6ccda', monFill: '#8fa0bd', bossEdge: '#60a0ff', bossFill: '#6a7cff',
  skills: {
    teleport: { price: 1, count: 3, show: 1 },
    return: { price: 1, count: 1, show: 1 },
    invis: { price: 2, count: 1, show: 1 },
    gale: { price: 2, count: 1, show: 1 }
  }
};
/* 각 설정값의 허용 범위 [최소, 최대] */
const FIELD_BOUNDS = {
  /* v47 : 상한 해제 — 하쿠가 입력한 수치는 최소 안전선(0/1/0.1)만 지키고 그대로 저장한다 (상한 999999 = 사실상 무제한) */
  monSpeed: [1, 999999], monDetect: [1, 999999], monShow: [0, 1], monCount: [1, 999999], monStar: [1, 999999], monScale: [1, 999999],
  bossSpeed: [1, 999999], bossDetect: [1, 999999], bossCount: [0, Infinity], bossStar: [1, Infinity], bossShow: [0, 1], bossScale: [1, 999999],
  monDetectRx: [1, 999999], monDetectRy: [1, 999999], monDetectOffX: [-999999, 999999], monDetectOffY: [-999999, 999999],
  bossDetectRx: [1, 999999], bossDetectRy: [1, 999999], bossDetectOffX: [-999999, 999999], bossDetectOffY: [-999999, 999999],
  trainMin: [1, 999999], trainStar: [1, 999999], charSpeed: [1, 999999],
  starMax: [1, 999999], starCap: [1, 999999], starRespawn: [1, 999999], starOn: [0, 1],
  /* v46 : 도깨비·초롱 귀신 보너스 별 뿌리기 ON/OFF · 주기·개수·유지 시간 (v47 : 상한 해제) */
  eliteStarOn: [0, 1], eliteStarSec: [1, 999999], eliteStarN: [1, 999999], eliteStarLife: [1, 999999],
  lanternStarOn: [0, 1], lanternStarSec: [1, 999999], lanternStarN: [1, 999999], lanternStarLife: [1, 999999],
  roomView: [1, 999999], outView: [1, 999999], safeR: [1, 999999], starGap: [0, 999999],
  safeRx: [1, 999999], safeRy: [1, 999999], safeYokaiBuffer: [0, 999999],
  bossChargeSec: [0.1, 999999],
  fieldBgmVol: [0, 999999],
  galeSec: [1, 999999], detectRingOn: [0, 1],
  entryMinStars: [0, 999999], entryUnlimited: [0, 1], entryDailyMax: [1, 999999], zeroRescue: [0, 1],
  /* v44 : 🏮 붉은 초롱 귀신 */
  lanternSpeed: [1, 999999], lanternDetectRx: [1, 999999], lanternCount: [0, Infinity], lanternStar: [1, Infinity], lanternScale: [1, 999999],
  lanternRange: [1, 999999], lanternShotSpeed: [1, 999999], lanternCoolSec: [0.1, 999999],
  dogRange: [1, 999999], dogRingOn: [0, 1], dogWalkSec: [1, 999999], dogCoolSec: [0, 999999]
};
/* v24 : 축지법 이동 속도 배율(소수점 1자리 · 1.1 ~ 5.0배) */
const GALE_SPEED_MIN = 0.1, GALE_SPEED_MAX = 999999;   /* v47 : 상한 해제 */
/* v18 : 색 설정 키 (hex 검사) */
const FIELD_COLORS = { monEdge: 1, monFill: 1, bossEdge: 1, bossFill: 1 };
/* v20 : 소수점 1자리 설정값 (낙뢰 차오름 시간) */
const dec1 = (v, d, lo, hi) => {
  const n = Math.round(Number(v) * 10) / 10;
  if (!Number.isFinite(n) || n <= 0) return d;
  return Math.max(lo, Math.min(hi, n));
};
/* v20 : 달구 목줄 — v21 부터 최대 길이·탐지 반지름은 [🌉 필드] 설정(fieldRules().dogRange)에서 온다 */
/* v22 : 모든 원/타원 범위는 가로(px)만 정한다 — 세로는 250:150 = 1:0.6 으로 자동 */
const ELL = 0.6;
const ellRy = (rx) => Math.max(24, Math.round((Number(rx) || 0) * ELL));
/* v21 : 요괴와 캐릭터(하쿠·이용자) 중심 사이 최소 거리(px) — 몸이 겹치지 않게 */
const YOKAI_BODY_GAP = 56;
/* v45 : 종류를 합친 통합 추격 상한 — 어떤 종류든 합쳐 플레이어 1명당 동시 추격 최대 2마리.
   tickYokai(정예·일반)와 tickLanterns(초롱 귀신)가 하나의 chaseCount 맵을 공유한다. */
const CHASE_CAP = 2;
/* v22 : 요괴끼리(일반·정예)도 몸이 겹쳐 통과하지 않게 유지하는 최소 거리 */
const MON_GAP = 48;
const FIELD_SKILL_IDS = ['teleport', 'return', 'invis', 'gale'];
const FSKILL_NAME = { teleport: '질풍', return: '귀환', invis: '투명', gale: '축지법' };
/* v21 : 필드 기본 배경음 (downloads/field_bgm.mp3 · build.py 가 base64 로 넣는다) */
const FIELD_BGM_B64 = "__FIELD_BGM_B64__";
let _fieldBgmBytes = null;
function fieldBgmDefault() {
  if (_fieldBgmBytes) return _fieldBgmBytes;
  if (!FIELD_BGM_B64 || FIELD_BGM_B64.charAt(0) === '_') return null;
  try {
    const bin = atob(FIELD_BGM_B64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 255;
    _fieldBgmBytes = out;
  } catch (e) { _fieldBgmBytes = null; }
  return _fieldBgmBytes;
}
/* 내장 필드 BGM 응답 — iOS·사파리 <audio> 가 Range 요청을 보내므로 그대로 처리한다 */
function fieldBgmResponse(request) {
  const bytes = fieldBgmDefault();
  const base = {
    "content-type": "audio/mpeg",
    "cache-control": "public, max-age=86400",
    "accept-ranges": "bytes",
    "access-control-allow-origin": "*"
  };
  if (!bytes) return new Response("no bgm", { status: 404, headers: { "cache-control": "no-store" } });
  const range = request.headers.get("range");
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end = m && m[2] ? parseInt(m[2], 10) : bytes.byteLength - 1;
    if (!(start >= 0)) start = 0;
    if (end >= bytes.byteLength) end = bytes.byteLength - 1;
    if (start > end) return new Response("range", { status: 416, headers: { ...base, "content-range": "bytes */" + bytes.byteLength } });
    const slice = bytes.slice(start, end + 1);
    return new Response(slice, {
      status: 206,
      headers: { ...base, "content-length": String(slice.byteLength), "content-range": "bytes " + start + "-" + end + "/" + bytes.byteLength }
    });
  }
  return new Response(bytes, { headers: { ...base, "content-length": String(bytes.byteLength) } });
}
/* v24(13) : 필드 입장 규칙 — 입장 최소 별 개수(기본 5) · 입장 횟수 제한 없음(기본) · 별 0개 강제 귀환 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    /* /bgm.mp3 : 배경 음악 정적 자산 경로 (Durable Object 가 Range 요청까지 처리해 준다) */
    /* v21 : 내장 필드 BGM 은 Durable Object 를 거치지 않고 바로 돌려준다 (요청·대기 없이 즉시) */
    if (url.pathname === "/bgm-field.mp3") return fieldBgmResponse(request);
    if (url.pathname === "/ws" || url.pathname.startsWith("/api/") || url.pathname === "/bgm.mp3" || url.pathname === "/field-bgm.mp3") {
      const id = env.AGIT_ROOM.idFromName("sen-chihiro-agit-main");
      return env.AGIT_ROOM.get(id).fetch(request);
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(HTML, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-cache, no-store, must-revalidate"
        }
      });
    }
    if (url.pathname === "/health") return new Response("ok");
    return new Response("Not Found", { status: 404 });
  }
};

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPw(nick, pw) {
  const data = new TextEncoder().encode("somi|" + nick + "|" + pw + "|agit");
  return hex(await crypto.subtle.digest("SHA-256", data));
}

function makeCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  const r = crypto.getRandomValues(new Uint8Array(6));
  for (let i = 0; i < 6; i++) s += A[r[i] % A.length];
  return s;
}

const SPAWN = [[520, 760], [760, 920], [330, 700], [620, 560], [300, 920], [900, 700], [520, 1080], [980, 560]];

export class AgitRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    /* 무료 플랜은 "하루 10만 행 쓰기"가 계정 전체 한도라, 꼭 필요한 순간에만 쓴다 */
    this.botLive = new Map();   /* id -> {x,y,dir,tx,ty,next} (메모리로만 움직임) */
    this.posLive = new Map();   /* nick -> {x,y,dir,walking,ts} */
    /* v17 : 0.8초 알람 루프에서 DB 를 전혀 읽지 않도록 메모리 사본을 둔다.
       (무료 플랜 '하루 10만 행' 한도 차단 — 규칙·가구·봇·필드 인원·별 통계) */
    this._frCache = null;       /* fieldRules 메모리 사본 (저장할 때만 갱신) */
    this._srCache = null;       /* starRules 메모리 사본 */
    this._furnCache = null;     /* 가구 목록 사본 (가구가 바뀔 때만 무효화) */
    this._botRows = null;       /* 봇 목록 사본 (봇이 바뀔 때만 무효화) */
    this._botRowsAt = 0;
    this._outSet = null;        /* 바깥(필드)에 나가 있는 닉네임 (Set) */
    this._eliteZoneOrder = null; /* v32 : 정예 자리를 뽑을 때 쓸 테마 구역 순서 (배치마다 새로 섞는다) */
    this._sleepSet = new Set(); /* 자고 있는 닉네임 (봇이 쫓아가지 않게) */
    this._star = { live: null, last: 0, born: [], src: {} };  /* 별 개수·생성 시각 메모리 카운터 */
    this._aiLive = new Map();   /* AI 방문 만료 시각 (메모리) */
    this._spotted = new Set();  /* 지금 몬스터가 나를 보고 있는 닉네임 */
    this._seatLive = null;      /* 방석에 앉아 있는 닉네임 (없으면 DB 에서 한 번만 읽는다) */
    this._seasonDone = false;   /* v23 : 계절 가구(🎄 크리스마스 트리) 씨앗을 한 번만 심었는지 */
    try { this.initSchema(); } catch (e) { this.initErr = (e && (e.stack || e.message)) || String(e); console.error("initSchema(생성) 실패: " + this.initErr); }
  }

  sql() {
    return this.ctx.storage.sql;
  }

  initSchema() {
    const sql = this.ctx.storage.sql;
    /* 이미 최신 스키마면 아무것도 쓰지 않는다 (콜드 스타트마다 쓰던 것을 없앰) */
    const has = sql.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'players'").toArray()[0];
    let ver = 0;
    if (has) {
      try {
        const m = sql.exec("SELECT v FROM schema_meta WHERE id = 1").toArray()[0];
        ver = m ? m.v : 0;
      } catch (e) { ver = 0; }
    }
    /* v26 보완3 : 스키마 판을 16 으로 올렸다 — 판이 낮은 기존 DB 에서도
       DEFAULT_CHARS(아이들 소환 5종) INSERT 가 반드시 한 번은 실행되게 한다 */
    if (has && ver >= 16) return;
    sql.exec(
      "CREATE TABLE IF NOT EXISTS players (nick TEXT PRIMARY KEY, pw TEXT NOT NULL, prof TEXT NOT NULL, " +
        "x REAL DEFAULT 520, y REAL DEFAULT 760, dir TEXT DEFAULT 'down', walking INTEGER DEFAULT 0, " +
        "sleeping INTEGER DEFAULT 0, sid TEXT DEFAULT '', role TEXT DEFAULT '', ts INTEGER DEFAULT 0)"
    );
    sql.exec("CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, nick TEXT, txt TEXT, ts INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS bots (id TEXT PRIMARY KEY, char TEXT, x REAL, y REAL, dir TEXT DEFAULT 'down', walking INTEGER DEFAULT 0, mode TEXT DEFAULT 'bot', controlled INTEGER DEFAULT 0, sleeping INTEGER DEFAULT 0, ts INTEGER DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS furniture (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, x REAL, y REAL, rot INTEGER DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS bgm_meta (id INTEGER PRIMARY KEY, mime TEXT, size INTEGER, ver INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS bgm_chunk (idx INTEGER PRIMARY KEY, data BLOB)");
    /* v3 새 표 */
    sql.exec("CREATE TABLE IF NOT EXISTS chars (id TEXT PRIMARY KEY, name TEXT, art TEXT, cost INTEGER DEFAULT 3, sort INTEGER DEFAULT 0, ts INTEGER DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS stars (id INTEGER PRIMARY KEY AUTOINCREMENT, x REAL, y REAL, born INTEGER, taken INTEGER DEFAULT 0, by TEXT DEFAULT '', taken_ts INTEGER DEFAULT 0, src TEXT DEFAULT 'timer')");
    sql.exec("CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, by TEXT, ts INTEGER, used INTEGER DEFAULT 0, used_by TEXT DEFAULT '', revoked INTEGER DEFAULT 0, refunded INTEGER DEFAULT 0, expires INTEGER)");
    sql.exec("CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, nick TEXT, txt TEXT, ts INTEGER)");
    /* v4 : 기차 한 편당 한 사람 한 번 */
    sql.exec("CREATE TABLE IF NOT EXISTS train_take (tid TEXT, nick TEXT, ts INTEGER, PRIMARY KEY (tid, nick))");
    /* v5 : 스킬 · 이용자별 스킬 권한 · AI 방문 예약 · 나만의 친구 */
    sql.exec("CREATE TABLE IF NOT EXISTS skills (id TEXT PRIMARY KEY, name TEXT, body TEXT, ready INTEGER DEFAULT 0, sort INTEGER DEFAULT 0, ts INTEGER DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS user_skills (nick TEXT, skill TEXT, onoff INTEGER DEFAULT 1, PRIMARY KEY (nick, skill))");
    sql.exec("CREATE TABLE IF NOT EXISTS ai_invites (token TEXT PRIMARY KEY, ai TEXT, by TEXT, at INTEGER, day TEXT, used INTEGER DEFAULT 0, canceled INTEGER DEFAULT 0, visits INTEGER DEFAULT 0, ts INTEGER DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS my_friends (nick TEXT PRIMARY KEY, name TEXT, img TEXT, scale REAL DEFAULT 1, ts INTEGER DEFAULT 0)");
    /* v25 : 오류제보 — 화면 캡처 + 내용. 하쿠/아스라다가 관리자 키로 조회한다. */
    sql.exec("CREATE TABLE IF NOT EXISTS bug_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT DEFAULT '', nickname TEXT DEFAULT '', scene TEXT DEFAULT '', note TEXT DEFAULT '', screenshot_data TEXT DEFAULT '', status TEXT DEFAULT 'open', created_at INTEGER DEFAULT 0)");
    /* v6 : 오프닝 튜토리얼 · 바깥(밖) 상태 · 세계 기억 */
    sql.exec("CREATE TABLE IF NOT EXISTS world_meta (k TEXT PRIMARY KEY, v TEXT)");
    /* v26 : 달구 레벨(주인별 1~10) — 레벨이 오르면 이동 속도·목줄(탐지) 반지름이 함께 자란다 */
    sql.exec("CREATE TABLE IF NOT EXISTS dog_levels (owner TEXT PRIMARY KEY, lv INTEGER DEFAULT 1, ts INTEGER DEFAULT 0)");
    /* v36 : 반려 친구 친밀도 — 달구·코코에게 밥·먹이를 줄 때마다 쌓이는 경험치 (아이별 한 칸) */
    try { sql.exec("CREATE TABLE IF NOT EXISTS pet_love (art TEXT PRIMARY KEY, love INTEGER DEFAULT 0, ts INTEGER DEFAULT 0)"); } catch (e) {}
    /* 기존 DB 에 v3 열을 더한다 */
    const add = [
      ["players", "stars", "INTEGER DEFAULT 0"],
      ["players", "away", "INTEGER DEFAULT 0"],
      ["players", "sleep_ts", "INTEGER DEFAULT 0"],
      ["players", "facing", "TEXT DEFAULT 'right'"],
      ["bots", "name", "TEXT DEFAULT ''"],
      ["bots", "art", "TEXT DEFAULT ''"],
      ["bots", "owner", "TEXT DEFAULT ''"],
      ["bots", "cost", "INTEGER DEFAULT 0"],
      ["bots", "tx", "REAL DEFAULT 0"],
      ["bots", "ty", "REAL DEFAULT 0"],
      ["bots", "next_ts", "INTEGER DEFAULT 0"],
      ["chars", "img", "TEXT DEFAULT ''"],
      ["chars", "facing", "TEXT DEFAULT 'right'"],
      ["chars", "scale", "REAL DEFAULT 1"],
      ["chars", "left_img", "TEXT DEFAULT ''"],
      ["chars", "right_img", "TEXT DEFAULT ''"],
      ["bots", "ai_until", "INTEGER DEFAULT 0"],
      ["bots", "sleeping", "INTEGER DEFAULT 0"],
      ["players", "tut", "INTEGER DEFAULT 0"],
      ["players", "rel", "TEXT DEFAULT ''"],
      ["players", "zone", "TEXT DEFAULT ''"],
      ["players", "out_ban", "INTEGER DEFAULT 0"],
      ["players", "out_gain", "INTEGER DEFAULT 0"],
      ["players", "out_day", "TEXT DEFAULT ''"],
      ["players", "out_trips", "INTEGER DEFAULT 0"],
      ["players", "out_trip_day", "TEXT DEFAULT ''"],
      ["chars", "back_img", "TEXT DEFAULT ''"],
      ["chat", "zone", "TEXT DEFAULT ''"],
      ["ai_invites", "cost", "INTEGER DEFAULT 0"],
      ["ai_invites", "until_ts", "INTEGER DEFAULT 0"],
      ["players", "field_skills", "TEXT DEFAULT ''"],
      ["players", "seated", "TEXT DEFAULT ''"]
    ];
    for (const [t, c, d] of add) {
      try { sql.exec("ALTER TABLE " + t + " ADD COLUMN " + c + " " + d); } catch (e) {}
    }
    /* v8 : 다실을 완전한 빈방으로 — 예전에 저장돼 있던 기본 가구를 모두 비운다 */
    if (has && ver < 8) {
      try { sql.exec("DELETE FROM furniture"); } catch (e) {}
    }
    for (const c of DEFAULT_CHARS) {
      sql.exec("INSERT OR IGNORE INTO chars (id, name, art, cost, sort, ts) VALUES (?,?,?,?,?,?)", c.id, c.name, c.art, c.cost, c.sort, 0);
    }
    sql.exec("INSERT OR IGNORE INTO bots (id, char, x, y, dir, walking, mode, controlled, ts) VALUES ('haku','haku',860,700,'down',0,'bot',0,0)");
    try { sql.exec("UPDATE bots SET art = char WHERE art = '' OR art IS NULL"); } catch (e) {}
    sql.exec("CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY, v INTEGER)");
    sql.exec("INSERT OR REPLACE INTO schema_meta (id, v) VALUES (1, 16)");
  }

  /* 콜드 스타트에서 스키마 만들기가 한도·일시 오류로 실패해도, 살아 있는 인스턴스가
     영영 옛 스키마로 남지 않도록 요청이 올 때마다 한 번씩 다시 시도한다 */
  retryInit() {
    if (!this.initErr) return;
    try { this.initSchema(); this.initErr = null; console.log("initSchema 재시도 성공"); } catch (e) { this.initErr = (e && (e.stack || e.message)) || String(e); console.error("initSchema(재시도) 실패: " + this.initErr); }
  }
  /* 살아 있는 인스턴스(웜)가 옛 스키마로 남아 새 기본 캐릭터·열이 안 보이는 일이 없도록,
     요청이 올 때 스키마 판을 확인하고 낮으면 한 번 올린다 */
  ensureSchema() {
    try {
      const row = this.sql().exec("SELECT v FROM schema_meta WHERE id = 1").toArray()[0];
      if (!row || (row.v || 0) < 16) this.initSchema();
    } catch (e) {}
  }

  /* ── v23 : 계절 가구 씨앗 ──
     다실 바닥에 🎄 크리스마스 트리 한 그루를 심는다.
     · world_meta('xmas_tree_seed') 로 한 번만 심는다 (재배포·콜드스타트에도 한 그루 그대로)
     · 이미 트리가 있으면(하쿠가 옮기거나 지운 뒤 다시 심지 않도록) 아무것도 하지 않는다
     · 접속 세션을 밀어내지 않는다 — 웹소켓과 무관한 저장소 쓰기만 한다
     · 인스턴스마다 메모리 플래그로 한 번만 확인한다 (무료 플랜 읽기·쓰기 아끼기) */
  ensureSeason() {
    if (this._seasonDone) return;
    this._seasonDone = true;
    try {
      const done = this.sql().exec("SELECT v FROM world_meta WHERE k = 'xmas_tree_seed'").toArray()[0];
      if (done) return;
      const has = this.sql().exec("SELECT id FROM furniture WHERE type = 'xmas_tree'").toArray()[0];
      if (!has) {
        const furn = this.furnList();
        /* 문(오른쪽 위)과 기존 가구를 피해 따뜻한 구석부터 살핀다 */
        const cands = [[160, 1152], [208, 604], [932, 1150], [560, 1176], [884, 664], [412, 1150], [712, 1152], [180, 900], [980, 900]];
        let spot = null;
        for (const [x, y] of cands) {
          if (this.freeSpot(x, y, furn)) { spot = { x, y }; break; }
        }
        if (!spot) spot = this.randomSpot(furn, 0, 0, 0, 0);
        this.sql().exec("INSERT INTO furniture (type, x, y, rot) VALUES ('xmas_tree', ?, ?, 0)", spot.x, spot.y);
        this.furnChanged();
        console.log("xmas_tree 씨앗 심기 " + Math.round(spot.x) + "," + Math.round(spot.y));
        this.broadcast({ t: "furn", list: this.furnList() });
      }
      this.sql().exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('xmas_tree_seed', ?)", String(Date.now()));
    } catch (e) { console.error("ensureSeason 실패: " + ((e && (e.stack || e.message)) || e)); }
  }

  /* ── v36 : 코코 풀잎 놀이터 씨앗 ──
     다실에 🍀 풀잎 화분 한 자리를 처음 한 번만 놓는다 (코코가 올라타 놀 자리).
     · world_meta('leaf_park_seed') 로 한 번만 — 재배포·콜드스타트에도 한 자리 그대로
     · 이미 풀잎이 있으면(하쿠가 옮기거나 지운 뒤 다시 놓지 않도록) 아무것도 하지 않는다
     · 문·기존 가구와 겹치지 않는 빈 바닥을 골라 놓는다 */
  ensureGarden() {
    if (this._gardenDone) return;
    this._gardenDone = true;
    try {
      const done = this.sql().exec("SELECT v FROM world_meta WHERE k = 'leaf_park_seed'").toArray()[0];
      if (done) return;
      const has = this.sql().exec("SELECT id FROM furniture WHERE type = 'leaf_park'").toArray()[0];
      if (!has) {
        const furn = this.furnList();
        const cands = [[212, 700], [936, 700], [300, 1152], [840, 1152], [560, 620], [620, 1148], [420, 1040], [700, 980]];
        let spot = null;
        for (const [x, y] of cands) {
          if (this.freeSpot(x, y, furn)) { spot = { x, y }; break; }
        }
        if (!spot) spot = this.randomSpot(furn, 0, 0, 0, 0);
        this.sql().exec("INSERT INTO furniture (type, x, y, rot) VALUES ('leaf_park', ?, ?, 0)", spot.x, spot.y);
        this.furnChanged();
        console.log("leaf_park 씨앗 심기 " + Math.round(spot.x) + "," + Math.round(spot.y));
        this.broadcast({ t: "furn", list: this.furnList() });
      }
      this.sql().exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('leaf_park_seed', ?)", String(Date.now()));
    } catch (e) { this._gardenErr = String((e && (e.stack || e.message)) || e); console.error("ensureGarden 실패: " + this._gardenErr); }
  }

  async fetch(request) {
    this.retryInit();
    this.ensureSchema();
    this.ensureSeason();
    this.ensureGarden();
    const url = new URL(request.url);
    if (url.pathname === "/bgm-field.mp3") return fieldBgmResponse(request);
    if (url.pathname === "/api/bgm" || url.pathname === "/bgm.mp3") {
      if (request.method === "POST") return this.putBgm(request);
      return this.getBgm(request);
    }
    /* v18 : 필드 전용 배경 음악 (다실 BGM 과 따로 올리고 지운다) */
    if (url.pathname === "/api/field-bgm" || url.pathname === "/field-bgm.mp3") {
      if (request.method === "POST") return this.putBgm(request, "field");
      if (request.method === "DELETE") return this.delBgm("field");
      return this.getBgm(request, "field");
    }
    if (url.pathname === "/api/status") return this.json(this.worldStatus());
    if (url.pathname === "/api/invite-check") return this.json(this.inviteCheck(url.searchParams.get("code") || ""));
    if (url.pathname === "/api/ai-invites") return this.json({ ok: true, list: this.aiPending() });
    if (url.pathname === "/api/ai-visit") return this.json(this.aiLookup(url.searchParams.get("token") || ""));
    /* v25(8) : 오류제보 — 접수(POST) · 관리자 목록/이미지 조회(GET) · 확인 처리(ACK) */
    if (url.pathname === "/api/bug-report" && request.method === "POST") return this.bugReportCreate(request);
    if (url.pathname === "/api/bug-reports") {
      if (request.method === "GET") return this.bugReportList(request, url);
      if (request.method === "PATCH" || request.method === "POST") return this.bugReportUpdate(request, url);
      return this.json({ ok: false, error: "method" });
    }
    if (url.pathname === "/api/bug-reports/ack" && request.method === "POST") return this.bugReportAck(request);
    /* v44 : 현재 필드에서 잠들어 있거나 접속이 끊긴 캐릭터를 다실로 일괄 소환 (관리자) */
    if (url.pathname === "/api/admin/recall-field-sleep" && request.method === "POST") return this.recallFieldSleep(request);
    if (url.pathname === "/api/bug-report-image" && request.method === "GET") return this.bugReportImage(request, url, 0);
    const bugImgPath = /^\/api\/bug-reports\/(\d+)\/image$/.exec(url.pathname);
    if (bugImgPath && request.method === "GET") return this.bugReportImage(request, url, Number(bugImgPath[1]) || 0);
    if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
      return new Response("expected websocket", { status: 426 });
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /* ── 배경 음악 : Range 요청까지 지원해야 iOS·사파리 <audio> 가 재생한다 ── */
  async putBgm(request, which) {
    const buf = await request.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > 12 * 1024 * 1024) {
      return new Response(JSON.stringify({ ok: false, error: "size" }), { status: 400, headers: { "content-type": "application/json" } });
    }
    const sql = this.sql();
    const field = which === "field";
    const TM = field ? "field_bgm_meta" : "bgm_meta";
    const TC = field ? "field_bgm_chunk" : "bgm_chunk";
    if (field) {
      /* v18 : 필드 BGM 표는 처음 올릴 때 만든다 (콜드 스타트마다 쓰지 않게) */
      try {
        sql.exec("CREATE TABLE IF NOT EXISTS field_bgm_meta (id INTEGER PRIMARY KEY, mime TEXT, size INTEGER, ver INTEGER)");
        sql.exec("CREATE TABLE IF NOT EXISTS field_bgm_chunk (idx INTEGER PRIMARY KEY, data BLOB)");
      } catch (e) {}
    }
    const mime = request.headers.get("content-type") || "audio/mpeg";
    sql.exec("DELETE FROM " + TC);
    const CH = 400 * 1024;
    let idx = 0;
    for (let off = 0; off < buf.byteLength; off += CH) {
      const piece = buf.slice(off, Math.min(buf.byteLength, off + CH));
      sql.exec("INSERT INTO " + TC + " (idx, data) VALUES (?, ?)", idx++, piece);
    }
    const ver = Date.now();
    sql.exec("INSERT OR REPLACE INTO " + TM + " (id, mime, size, ver) VALUES (1, ?, ?, ?)", mime, buf.byteLength, ver);
    if (field) {
      this._fbgmVer = ver;
      this.broadcast({ t: "field_bgm", v: ver });
    } else this.broadcast({ t: "bgm", v: ver });
    return new Response(JSON.stringify({ ok: true, size: buf.byteLength, ver }), { headers: { "content-type": "application/json" } });
  }

  /* v18 : 필드 BGM 지우기 (다시 다실 BGM 을 쓴다) */
  delBgm(which) {
    const field = which === "field";
    try {
      if (field) {
        this.sql().exec("DELETE FROM field_bgm_chunk");
        this.sql().exec("DELETE FROM field_bgm_meta");
      } else {
        this.sql().exec("DELETE FROM bgm_chunk");
        this.sql().exec("DELETE FROM bgm_meta");
      }
    } catch (e) {}
    if (field) {
      this._fbgmVer = 0;
      this.broadcast({ t: "field_bgm", v: 0 });
    } else this.broadcast({ t: "bgm", v: 0 });
    return new Response(JSON.stringify({ ok: true, ver: 0 }), { headers: { "content-type": "application/json" } });
  }

  /* v18 : 지금 등록된 필드 BGM 버전 (0 = 없음) */
  fieldBgmVer() {
    if (this._fbgmVer !== undefined) return this._fbgmVer;
    let v = 0;
    try {
      const m = this.sql().exec("SELECT ver FROM field_bgm_meta WHERE id = 1").toArray()[0];
      if (m) v = Number(m.ver) || 0;
    } catch (e) { v = 0; }
    this._fbgmVer = v;
    return v;
  }

  bgmBytes(which) {
    const field = which === "field";
    const TM = field ? "field_bgm_meta" : "bgm_meta";
    const TC = field ? "field_bgm_chunk" : "bgm_chunk";
    let meta = null, chunks = [];
    try {
      meta = this.sql().exec("SELECT mime, size, ver FROM " + TM + " WHERE id = 1").toArray()[0];
      if (!meta) return null;
      chunks = this.sql().exec("SELECT data FROM " + TC + " ORDER BY idx ASC").toArray();
    } catch (e) { return null; }
    let total = 0;
    for (const c of chunks) total += c.data.byteLength;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(new Uint8Array(c.data), off);
      off += c.data.byteLength;
    }
    return { meta, out };
  }

  getBgm(request, which) {
    const b = this.bgmBytes(which);
    if (!b) return new Response("no bgm", { status: 404, headers: { "cache-control": "no-store" } });
    const { meta, out } = b;
    const mime = meta.mime || "audio/mpeg";
    const range = request.headers.get("range");
    const base = {
      "content-type": mime,
      /* ?v=버전 주소로만 받으므로 오래 캐시해도 안전하다 (5.2MB 를 매번 다시 받지 않게) */
      "cache-control": "public, max-age=31536000, immutable",
      "accept-ranges": "bytes",
      "access-control-allow-origin": "*"
    };
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : out.byteLength - 1;
      if (!(start >= 0)) start = 0;
      if (end >= out.byteLength) end = out.byteLength - 1;
      if (start > end) return new Response("range", { status: 416, headers: { ...base, "content-range": "bytes */" + out.byteLength } });
      const slice = out.slice(start, end + 1);
      return new Response(slice, {
        status: 206,
        headers: { ...base, "content-length": String(slice.byteLength), "content-range": "bytes " + start + "-" + end + "/" + out.byteLength }
      });
    }
    return new Response(out, { headers: { ...base, "content-length": String(out.byteLength) } });
  }

  send(ws, obj) {
    try {
      if (ws.readyState === 1) ws.send(JSON.stringify(obj));
    } catch (e) {}
  }

  broadcast(obj, except) {
    const msg = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) {
      if (except && ws === except) continue;
      try {
        if (ws.readyState === 1) ws.send(msg);
      } catch (e) {}
    }
  }

  /* ── 22번 : 다실(zone '')과 바깥(zone 'out')을 서로 보이지 않는 두 세계로 나눈다 ── */
  zoneMap() {
    /* v17 : 0.8초마다 player 표를 읽지 않도록 메모리 사본으로 만든다 */
    const m = new Map();
    for (const nick of this.outNicks()) m.set(nick, "out");
    return m;
  }
  zoneOfNick(nick) {
    if (!nick) return "";
    return this.outNicks().has(nick) ? "out" : "";
  }
  /* 같은 장면에 있는 화면에만 보낸다 (다실 이벤트는 다실 사람에게만 · 바깥 이벤트는 바깥 사람에게만) */
  broadcastZone(zone, obj, except) {
    const msg = JSON.stringify(obj);
    const zm = this.zoneMap();
    for (const ws of this.ctx.getWebSockets()) {
      if (except && ws === except) continue;
      const a = this.me(ws);
      if (!a || !a.nick) continue;
      if ((zm.get(a.nick) || "") !== (zone || "")) continue;
      try {
        if (ws.readyState === 1) ws.send(msg);
      } catch (e) {}
    }
  }
  wsZone(ws, zm) {
    const a = this.me(ws);
    if (!a || !a.nick) return null;
    const z = zm ? zm.get(a.nick) : undefined;
    return typeof z === "string" ? z : this.zoneOfNick(a.nick);
  }

  /* 하쿠만 보는 테스트 캐릭터의 움직임·대사는 하쿠 세션에만 보낸다 */
  sendBot(id, obj) {
    /* v17 : 봇 표를 매번 읽지 않는다 (메모리 사본) */
    const b = this.botRows().find((r) => r.id === id);
    if (b && b.mode === "test") {
      for (const ws of this.ctx.getWebSockets()) {
        const a = this.me(ws);
        if (a && a.sid && a.sid === b.owner) this.send(ws, obj);
      }
      return;
    }
    this.broadcast(obj);
  }

  sendTo(nick, obj) {
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (a && a.nick === nick) this.send(ws, obj);
    }
  }

  /* ── 조회 ── */
  roster() {
    return this.sql()
      .exec("SELECT nick, prof, x, y, dir, walking, sleeping, role, COALESCE(zone,'') AS zone FROM players WHERE COALESCE(away,0) = 0 ORDER BY ts ASC")
      .toArray()
      .map((r) => ({
        nick: r.nick,
        prof: JSON.parse(r.prof),
        x: r.x,
        y: r.y,
        dir: r.dir,
        walking: !!r.walking,
        sleeping: !!r.sleeping,
        role: r.role || "",
        zone: r.zone || ""
      }));
  }

  allBots() {
    return this.sql()
      .exec("SELECT id, char, name, art, x, y, dir, walking, mode, controlled, owner, cost, COALESCE(ai_until,0) AS ai_until, COALESCE(sleeping,0) AS sleeping FROM bots ORDER BY ts ASC, id ASC")
      .toArray()
      .map((r) => ({
        id: r.id, char: r.art || r.char, name: r.name || ART_NAME[r.art || r.char] || r.char,
        x: r.x, y: r.y, dir: r.dir, walking: !!r.walking, mode: r.mode, controlled: !!r.controlled,
        owner: r.owner || "", cost: r.cost || 0, aiUntil: r.ai_until || 0, sleeping: !!r.sleeping
      }))
      .map((b) => {
        const st = this.botLive.get(b.id);
        return st ? { ...b, x: st.x, y: st.y, dir: st.dir, walking: st.walking } : b;
      });
  }

  /* 하쿠가 소환한 테스트 캐릭터는 하쿠 본인 화면(세션)에만 보인다 */
  botListFor(a) {
    return this.allBots().filter((b) => (b.mode === "test" ? !!(a && a.sid && b.owner === a.sid) : true));
  }

  syncBots() {
    this.botsChanged();
    const adminList = this.allBots().filter((b) => b.id !== "haku");
    const zm = this.zoneMap();
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (!a) continue;
      /* 바깥 필드에 나가 있는 사람에게는 다실 봇 목록을 보내지 않는다 */
      if ((zm.get(a.nick) || "") !== "") continue;
      const list = this.botListFor(a).filter((b) => !(b.mode === "ai" && b.owner === a.sid));
      this.send(ws, { t: "bots", list });
      if (a.role === "haku") this.send(ws, { t: "admin_bots", list: adminList });
    }
  }

  charList() {
    return this.sql()
      .exec("SELECT id, name, art, cost, COALESCE(img,'') AS img, COALESCE(back_img,'') AS back_img, COALESCE(left_img,'') AS left_img, COALESCE(right_img,'') AS right_img, COALESCE(facing,'right') AS facing, COALESCE(scale,1) AS scale FROM chars ORDER BY sort ASC, ts ASC")
      .toArray()
      .map((c) => ({
        id: c.id, name: c.name, art: c.art, cost: c.cost,
        img: c.img || "", back: c.back_img || "", left: c.left_img || "", right: c.right_img || "",
        facing: c.facing || "right", scale: c.scale || 1
      }));
  }

  furnList() {
    /* v17 : 가구는 거의 바뀌지 않는다 — 메모리 사본을 쓴다 (가구가 바뀔 때만 무효화) */
    if (this._furnCache) return this._furnCache;
    this._furnCache = this.sql().exec("SELECT id, type, x, y, rot FROM furniture ORDER BY id ASC").toArray();
    return this._furnCache;
  }
  furnChanged() {
    this._furnCache = null;
  }

  starList() {
    return this.sql()
      .exec("SELECT id, x, y, born FROM stars WHERE taken = 0 AND taken_ts = 0 AND COALESCE(src,'') NOT IN ('out','gold') ORDER BY id ASC")
      .toArray()
      .map((s) => ({ id: s.id, x: s.x, y: s.y, born: s.born }));
  }

  /* ── v6 : 바깥 별 · 오프닝 상태 ── */
  outList() {
    const list = this.sql()
      .exec("SELECT id, x, y, born, src FROM stars WHERE taken = 0 AND taken_ts = 0 AND COALESCE(src,'') IN ('out','gold') ORDER BY id ASC")
      .toArray()
      .map((s) => ({ id: s.id, x: s.x, y: s.y, gold: s.src === "gold" }));
    /* v27(15) : 정예가 뿌린 보너스 별은 DB 행 없이 메모리에서 합쳐 보낸다 */
    for (const b of this.bonusList()) list.push({ id: "b" + b.seq, x: b.x, y: b.y, gold: true, bonus: true, val: b.val, until: b.until });
    return list;
  }
  /* v27(15) : 정예 ⚡ 벼락 도깨비의 보너스 별 — DB 행을 만들지 않고 메모리에만 둔다.
     (무료 Durable Objects 하루 10만 행 한도를 건드리지 않으려는 것)
     · 정예마다 eliteStarSec 초마다 한 번, 몸에서 튀어나오듯 가까운 자리에 생긴다
     · 별 한 알에 eliteStarN 개가 들어 있고, eliteStarLife 초가 지나면 스스로 사라진다 */
  bonusList(now) {
    const t = now || Date.now();
    if (!Array.isArray(this.bonusStars)) this.bonusStars = [];
    if (this.bonusStars.length) this.bonusStars = this.bonusStars.filter((b) => b.until > t);
    return this.bonusStars;
  }
  spawnBonusStar(e, now, valOpt, lifeSecOpt) {
    const R = this.fieldRules();
    /* v46 : 초롱 귀신 보너스 별은 lanternStarN·lanternStarLife 값을 인자로 넘겨 받는다 */
    const lifeSec = lifeSecOpt === undefined ? R.eliteStarLife : lifeSecOpt;
    const nOpt = valOpt === undefined ? R.eliteStarN : valOpt;
    /* v47 : 보너스 별 개수·유지 시간 상한 해제 — 최소 1개·1초만 보장 */
    const life = Math.max(1, Number(lifeSec) || 15) * 1000;
    const val = Math.max(1, Math.floor(Number(nOpt) || 3));
    let x = 0, y = 0, ok = false;
    for (let k = 0; k < 40 && !ok; k++) {
      const a = Math.random() * Math.PI * 2, d = 46 + Math.random() * 84;
      const cx = e.x + Math.cos(a) * d, cy = e.y + Math.sin(a) * d * 0.75;
      if (!this.fieldFree(cx, cy, 14)) continue;
      if (this.inFieldSafe(cx, cy, 0)) continue;
      x = Math.round(cx); y = Math.round(cy); ok = true;
    }
    if (!ok) {
      const s = this.fieldStarSpot(false);
      if (!s) return null;
      x = s.x; y = s.y;
    }
    if (!Array.isArray(this.bonusStars)) this.bonusStars = [];
    this.bonusSeq = (this.bonusSeq || 0) + 1;
    const b = { seq: this.bonusSeq, x, y, val, born: now, until: now + life };
    this.bonusStars.push(b);
    this.outBroadcast({ t: "elite_bonus", id: "b" + b.seq, x, y, val, life, ex: Math.round(e.x), ey: Math.round(e.y) });
    return b;
  }
  bonusTick(now) {
    if (!Array.isArray(this.bonusStars)) this.bonusStars = [];
    const R = this.fieldRules();
    /* v46 : ⚡ 벼락 도깨비 보너스 별 뿌리기 ON/OFF — eliteStarOn 이 0이면 새 별을 만들지 않는다 */
    if (Number(R.eliteStarOn) !== 0) {
      const sec = Math.max(1, Number(R.eliteStarSec) || 20) * 1000;
      for (const e of (this.elites || [])) {
        if (!(e.bonusAt > 0)) e.bonusAt = now + 1500;
        if (now < e.bonusAt) continue;
        e.bonusAt = now + sec;
        this.spawnBonusStar(e, now);
      }
    }
    /* v46 : 🏮 붉은 초롱 귀신 보너스 별 — lanternStarOn 이 켜져 있으면 초롱마다
       lanternStarSec 초마다 몸 주변 빈 바닥에 val=lanternStarN · life=lanternStarLife 초짜리 별을 튀어내고,
       기존 bonusStars 배열·elite_bonus 브로드캐스트·줍기·소멸 게이지를 그대로 쓴다 */
    if (Number(R.lanternStarOn) !== 0) {
      /* v47 : 초롱 보너스 별 주기·개수·유지 시간 상한 해제 */
      const lsec = Math.max(1, Number(R.lanternStarSec) || 25) * 1000;
      const lval = Math.max(1, Math.floor(Number(R.lanternStarN) || 2));
      const llife = Math.max(1, Number(R.lanternStarLife) || 15);
      for (const l of (this.lanterns || [])) {
        if (!(l.bonusAt > 0)) l.bonusAt = now + 1500;
        if (now < l.bonusAt) continue;
        l.bonusAt = now + lsec;
        this.spawnBonusStar(l, now, lval, llife);
      }
    }
    const before = this.bonusStars.length;
    this.bonusStars = this.bonusStars.filter((b) => b.until > now);
    if (before !== this.bonusStars.length) this.outBroadcast({ t: "out_stars", list: this.outList() });
  }
  /* ── v17 : 바깥에 나가 있는 사람 — 메모리 사본 ──
     (player 표를 0.8초마다 읽지 않도록, 장면 이동·종료 때만 갱신한다) */
  outNicks() {
    if (this._outSet) return this._outSet;
    const set = new Set();
    const rows = this.sql().exec("SELECT nick, x, y, dir FROM players WHERE COALESCE(zone,'') = 'out' AND COALESCE(away,0) = 0").toArray();
    for (const r of rows) {
      set.add(r.nick);
      if (!this.posLive.has(r.nick)) this.posLive.set(r.nick, { x: r.x, y: r.y, dir: r.dir || "down", walking: 0, ts: 0 });
    }
    this._outSet = set;
    return set;
  }
  outAdd(nick) {
    if (!nick) return;
    this.outNicks().add(nick);
  }
  outDel(nick) {
    if (!nick) return;
    if (this._outSet) this._outSet.delete(nick);
    else this.outNicks().delete(nick);
    /* v32 : 마지막 사람이 필드에서 나가면(귀환·강제 귀환·접속 끊김 포함) 요괴·정예 자리를 비워 둔다.
       다음에 들어온 사람이 새 랜덤 자리에서 만난다. */
    if (this.outOnlineOthers("") === 0) this.fieldResetMonsters();
  }
  /* v32 : 나 말고 '지금 접속 중이면서' 필드(zone === 'out')에 나와 있는 사람 수.
     · 접속이 끊겨 잠든 사람의 DB 행(zone='out')이나 자는 사람은 세지 않는다
     · 한 명이라도 남아 있으면 몬스터 자리를 그대로 둬서 모두가 같은 자리를 본다 */
  outOnlineOthers(exclude) {
    const here = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (a && a.nick) here.add(a.nick);
    }
    let n = 0;
    for (const nick of this.outNicks()) {
      if (nick === exclude) continue;
      if (this._sleepSet && this._sleepSet.has(nick)) continue;
      if (!here.has(nick)) continue;
      n++;
    }
    return n;
  }
  /* v32 : 필드 몬스터 자리 모두 비우기 — 일반 요괴·정예(⚡ 벼락 도깨비)·정예 보너스 별까지 지운다.
     DB 는 건드리지 않고 메모리만 비우므로 다음 ensureYokai() 가 새 랜덤 자리로 다시 배치한다. */
  fieldResetMonsters() {
    this.yokai = [];
    this.elites = [];
    this.lanterns = [];
    this.lanternShots = [];
    this.bonusStars = [];
    this._eliteZoneOrder = null;   /* 정예 구역 순서도 다시 섞는다 */
  }
  /* v38 : 필드 첫 입장 때 일반 별도 모두 비운다.
     예전에는 기존 별이 DB에 그대로 남아 있어 간격 로직이 적용될 기회가 없었고,
     뭉쳐 있던 별이 재입장해도 똑같이 보였다. 비운 뒤 ensureOutStars() 가
     맵 크기에 비례한 간격 기준으로 처음부터 골고루 다시 깐다. */
  fieldResetStars() {
    try {
      this.sql().exec("DELETE FROM stars WHERE taken = 0 AND taken_ts = 0 AND COALESCE(src,'') IN ('out','gold')");
    } catch (e) {}
    this.bonusStars = [];
  }
  /* v25(3) : 필드 별 생성 좌표 — 이용자가 실제로 걸어갈 수 있는 곳(fieldFree)만 고른다.
     · 랜덤 재추첨(최대 200번)으로 벽·바위·장식물·경계·안전지대 밖 빈 땅을 찾고
     · 그래도 없으면 격자 전수 탐색으로 반드시 걸을 수 있는 좌표를 고른다(안전 폴백).
     fieldFree(r=14) 는 클라이언트 walkable(반폭 7·반높이 3)보다 넉넉히 좁은 판정이라
     별이 장애물 안쪽에 생기는 일이 없다. */
  fieldStarSpot(gold) {
    const R = this.fieldRules();
    const gap = Math.max(0, R.starGap || 0);
    const okAt = (x, y) => this.fieldFree(x, y, 14) && !this.inFieldSafe(x, y, gap);
    /* v37 : 별도 골고루 퍼지게 — 기존 필드 별들과 가장 멀리 떨어진 후보를 고른다.
       맵 크기와 별 개수에 비례한 목표 간격을 쓰고, 최고 간격 85% 이상 후보 중 랜덤으로 골라
       생성될 때마다 위치가 달라진다. */
    let taken = [];
    try {
      taken = this.sql().exec("SELECT x, y FROM stars WHERE taken = 0 AND taken_ts = 0 AND COALESCE(src,'') IN ('out','gold')").toArray();
    } catch (e) { taken = []; }
    if (Array.isArray(this.bonusStars)) taken = taken.concat(this.bonusStars);
    const gapS = this.spreadGap(Math.max(R.starMax || 1, taken.length + 1), 0.55);
    const pickStar = () => {
      let x, y;
      if (gold) {
        x = OUT.minX + 70 + Math.random() * (OUT.maxX - OUT.minX - 140);
        y = OUT_RIVER.y0 + 100 + Math.random() * (OUT_RIVER.y1 - OUT_RIVER.y0 - 180);
      } else {
        x = OUT.minX + 70 + Math.random() * (OUT.maxX - OUT.minX - 140);
        y = OUT.minY + 40 + Math.random() * (OUT.maxY - OUT.minY - 80);
      }
      return okAt(x, y) ? { x: Math.round(x), y: Math.round(y) } : null;
    };
    if (!gold) {
      /* v41 : 별도 동적 구역 쿼터 — 별이 가장 적은 구역부터, 구역 안에서
         커버리지(빈틈 최소화)와 최소 간격을 함께 보고 깐다. */
      const zones = this.layoutZones(Math.max(R.starMax || 1, taken.length + 1));
      const counts = zones.map(() => 0);
      for (const t of taken) counts[this.cellIndexOf(t, zones)]++;
      const order = zones.map((z, i) => i).sort((a, b) => counts[a] - counts[b] || Math.random() - 0.5);
      const minPair = Math.min(120, this.spreadGap(Math.max(R.starMax || 1, taken.length + 1), 0.35));
      for (const zi of order) {
        const pt = this.zonePick(zones[zi], gap, 14, taken, okAt, minPair);
        if (pt) return pt;
      }
    }
    const spread = this.spreadPick(pickStar, taken, [gapS, gapS * 0.7], 96);
    if (spread) return spread;
    /* 안전 폴백 1 : 격자 탐색 (안전지대 밖 · 걸을 수 있는 땅) */
    const spots = [];
    for (let y = OUT.minY + 30; y <= OUT.maxY - 30; y += 48) {
      for (let x = OUT.minX + 30; x <= OUT.maxX - 30; x += 48) {
        if (okAt(x, y)) spots.push([x, y]);
      }
    }
    if (spots.length) {
      const scored = spots.map((p) => ({ p, md: this.spotGap({ x: p[0], y: p[1] }, taken) })).sort((a, b) => b.md - a.md);
      const pool = scored.filter((o) => o.md >= scored[0].md * 0.85);
      const p = pool[Math.floor(Math.random() * pool.length)].p;
      return { x: p[0], y: p[1] };
    }
    /* 안전 폴백 2 : 그래도 없으면 걸을 수 있는 곳만이라도(안전지대 제한 해제) */
    for (let y = OUT.minY + 30; y <= OUT.maxY - 30; y += 36) {
      for (let x = OUT.minX + 30; x <= OUT.maxX - 30; x += 36) {
        if (this.fieldFree(x, y, 14)) return { x, y };
      }
    }
    return null;
  }
  outSpawn(gold) {
    /* v18 : 안전지대(결계) 밖 최소 거리(starGap) 안에는 별을 만들지 않는다 */
    /* v24(12) : 상단 물 공간이 사라져 — 별도 필드 전체(상단 새 구역 포함)에 깔린다 */
    /* v25(3) : 걸어갈 수 없는 좌표에는 절대 생성하지 않는다 */
    const spot = this.fieldStarSpot(gold);
    if (!spot) return false;
    this.sql().exec("INSERT INTO stars (x, y, born, taken, by, taken_ts, src) VALUES (?,?,?,0,'',0,?)", spot.x, spot.y, Date.now(), gold ? "gold" : "out");
    this.starBorn(Date.now(), gold ? "gold" : "out");
    return true;
  }
  /* v26(5) : 이동 불가 좌표(바위·건물·경계)에 남아 있는 필드 별을 일괄 제거.
     한 번만 돌면 되므로 인스턴스 메모리 플래그로 표시해 무료 D1 쓰기를 아낀다. */
  pruneBlockedStars() {
    if (this._prunedStars) return 0;
    this._prunedStars = true;
    let n = 0;
    try {
      const rows = this.sql().exec("SELECT id, x, y FROM stars WHERE taken = 0 AND taken_ts = 0 AND COALESCE(src,'') IN ('out','gold')").toArray();
      for (const s of rows) {
        if (this.fieldFree(s.x, s.y, 14)) continue;
        this.sql().exec("DELETE FROM stars WHERE id = ?", s.id);
        n++;
      }
      /* v27(15) : 예전에 자동으로 깔리던 여러 개짜리(금색) 별은 이제 만들지 않는다 — 한 번 걷어 낸다 */
      const golds = this.sql().exec("SELECT id FROM stars WHERE taken = 0 AND taken_ts = 0 AND COALESCE(src,'') = 'gold'").toArray();
      for (const s of golds) {
        this.sql().exec("DELETE FROM stars WHERE id = ?", s.id);
        n++;
      }
    } catch (e) {}
    if (n) this.broadcastZone("", { t: "stars", list: this.outList() });
    return n;
  }
  ensureOutStars() {
    const R = this.fieldRules();
    /* v26(5) : 장애물·이동 불가 좌표에 남아 있던 예전 별을 한 번 걷어 낸다 */
    this.pruneBlockedStars();
    /* v18 : 하쿠가 필드 별 자동 생성을 껐으면(starOn=0) 새로 깔지 않는다 */
    if (!R.starOn) return this.outList();
    /* v27(15) : 자동으로 깔리는 필드 별은 모두 1개짜리 — 여러 개짜리 별은 정예가 뿌린다 */
    const list = this.outList().filter((s) => !s.bonus);
    for (let i = list.length; i < R.starMax; i++) this.outSpawn(false);
    /* v38 : 옛 보스 자리 별 뭉침(ensureBossStars) 제거 — 별은 필드 전역에 골고루만 깔린다 */
    return this.outList();
  }
  /* 한 사람의 장면 이동(다실 ↔ 바깥)을 다른 화면들에 알린다 (하쿠는 조용히 · 채팅 알림 없이) */
  zoneAnnounce(nick, zone, pos, except) {
    const row = this.sql().exec("SELECT x, y, dir, prof, COALESCE(role,'') AS role, sleeping FROM players WHERE nick = ?", nick).toArray()[0];
    if (!row) return;
    let prof = null;
    try { prof = JSON.parse(row.prof); } catch (e) { prof = null; }
    this.broadcast({
      t: "zone", nick, zone: zone || "",
      x: pos && typeof pos.x === "number" ? pos.x : row.x,
      y: pos && typeof pos.y === "number" ? pos.y : row.y,
      dir: pos && pos.dir ? pos.dir : (row.dir || "down"),
      walking: 0, sleeping: row.sleeping ? 1 : 0, role: row.role || "", prof
    }, except);
  }
  /* ── v43 : 필드('out')에서 잠들 때는 무조건 다실 안전 자리로 돌아와 잔다 ──
     (예전에는 zone='out' 인 채로 sleeping=1 이 되어 바깥 필드에 잠든 모습이 남았다)
     · 다실의 빈 자리 : findEntrySpot(다른 사람·봇·가구와 겹치지 않는 자리), 실패하면 SPAWN[0] */
  roomReturnSpot(nick) {
    let spot = null;
    try { spot = this.findEntrySpot(this.sql(), null, nick); } catch (e) { spot = null; }
    if (!spot || !Number.isFinite(Number(spot.x)) || !Number.isFinite(Number(spot.y))) spot = { x: SPAWN[0][0], y: SPAWN[0][1] };
    return { x: Math.round(Number(spot.x)), y: Math.round(Number(spot.y)) };
  }
  /* 필드에 있던 사람을 다실 빈 자리로 되돌려 잠재운다.
     opts = { sid, clearSid, away, except, announce, fieldGone }
     · sid 를 주면 DB 의 지금 세션 sid 가 같을 때만 처리한다
     · DB : zone='' · seated='' · x,y=다실 자리 · dir='down' · walking=0 · sleeping=1 · sleep_ts
     · 필드("out") 화면에는 gone (필드에서 사라짐)
     · 다실("") 화면에는 zone(다실 좌표·sleeping:1) + sleep (그 자리에서 Zzz) — announce:false 면 생략
     · posLive·outNicks·_sleepSet·invis·gale 정리
     반환: 옮긴 다실 좌표 {x,y} (필드에 없었으면 null) */
  returnFieldToRoomSleep(nick, opts) {
    const o = opts || {};
    const sql = this.sql();
    const cur = sql.exec("SELECT sid, COALESCE(zone,'') AS zone FROM players WHERE nick = ?", nick).toArray()[0];
    if (!cur) return null;
    if (o.sid !== undefined && cur.sid !== o.sid) return null;
    if ((cur.zone || "") !== "out") return null;
    const now = Date.now();
    const spot = this.roomReturnSpot(nick);
    sql.exec(
      "UPDATE players SET zone = '', seated = '', x = ?, y = ?, dir = 'down', walking = 0, sleeping = 1, sleep_ts = ?, sid = CASE WHEN ? THEN '' ELSE sid END, away = CASE WHEN ? THEN 1 ELSE COALESCE(away,0) END WHERE nick = ?",
      spot.x, spot.y, now, o.clearSid ? 1 : 0, o.away ? 1 : 0, nick
    );
    this.posLive.set(nick, { x: spot.x, y: spot.y, dir: "down", walking: 0, ts: now });
    this.outDel(nick);
    this._sleepSet.add(nick);
    if (this.invis) delete this.invis[nick];
    if (this.gale) delete this.gale[nick];
    /* 필드 화면 : 그 사람이 필드에서 사라진다 (강퇴처럼 따로 퇴장 알림을 보내는 경로는 fieldGone:false) */
    if (o.fieldGone !== false) this.broadcastZone("out", { t: "gone", nick }, o.except);
    if (o.announce !== false) {
      const p = sql.exec("SELECT prof, COALESCE(role,'') AS role FROM players WHERE nick = ?", nick).toArray()[0];
      let prof = null;
      try { prof = p ? JSON.parse(p.prof) : null; } catch (e) { prof = null; }
      this.broadcastZone("", { t: "zone", nick, zone: "", x: spot.x, y: spot.y, dir: "down", walking: 0, sleeping: 1, role: (p && p.role) || "", prof }, o.except);
      this.broadcastZone("", { t: "sleep", nick }, o.except);
    }
    return spot;
  }
  /* v16 : 필드에서 몬스터에게 맞았을 때 별 차감 (서버 권위 · 별 0개면 귀환) */
  fieldDamage(nick, dmg, boss) {
    const cur = this.sql().exec("SELECT COALESCE(stars,0) AS stars, COALESCE(zone,'') AS zone FROM players WHERE nick = ?", nick).toArray()[0];
    if (!cur || cur.zone !== "out") return;
    const r = this.sql().exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", nick).toArray()[0] || {};
    if (r.role === "haku") return;
    if (!this.hitAt) this.hitAt = new Map();
    const nowH = Date.now();
    if (nowH - (this.hitAt.get(nick) || 0) < 700) return;
    this.hitAt.set(nick, nowH);
    /* v28(20) : 별 공격력 상한 없음 — 최소 1 이상 정수만 보장 */
    const n = Math.max(1, Math.floor(Number(dmg) || 1));
    const stars = Math.max(0, (cur.stars || 0) - n);
    const R = this.fieldRules();
    /* v24 : 별 0개가 되면 강제 귀환(하쿠가 구해줌) — 하쿠가 [필드] 설정에서 끌 수 있다 */
    if (stars <= 0 && Number(R.zeroRescue)) {
      this.sql().exec("UPDATE players SET stars = ?, zone = '', out_ban = 0 WHERE nick = ?", stars, nick);
      this.outDel(nick);
      this.zoneAnnounce(nick, "", null);
      this.sendTo(nick, { t: "out_rescue", total: stars, ban: 0 });
      this.sendTo(nick, { t: "out_state", zone: "in", list: this.outList(), stars, ban: 0, players: this.roster(), chat: this.recentChat("") });
    } else {
      this.sql().exec("UPDATE players SET stars = ? WHERE nick = ?", stars, nick);
      this.sendTo(nick, { t: "out_hit_ok", total: stars, n, boss: boss ? 1 : 0 });
    }
    this.pushRank();
  }

  outBroadcastDog(id, obj) {
    this.broadcastZone("", obj);
  }
  outBroadcast(obj) {
    for (const nick of this.outNicks()) this.sendTo(nick, obj);
  }
  outTick() {
    const now = Date.now();
    const R = this.fieldRules();
    if (!R.starOn) return;   /* v18 : 필드 별 자동 생성 OFF */
    if (now - (this.outNext || 0) < R.starRespawn * 1000) return;
    const live = this.starLiveOut();
    if (live >= R.starMax) return;
    this.outNext = now;
    /* v27(15) : 자동 별은 1개짜리만 — 보너스 별은 정예 몬스터가 만든다 */
    this.outSpawn(false);
    this.outBroadcast({ t: "out_stars", list: this.outList() });
  }
  nextKstMidnight() {
    const now = Date.now();
    const day = Math.floor((now + 9 * 3600000) / 86400000);
    return (day + 1) * 86400000 - 9 * 3600000;
  }

  noteList() {
    return this.sql().exec("SELECT id, nick, txt, ts FROM notes ORDER BY id DESC LIMIT 40").toArray().reverse();
  }

  rankList() {
    /* v16 : 하쿠(관리자)와 [테스트] 계정은 별순위 집계에서 뺀다 (테스트의 별은 본인 화면에만) */
    /* v48 : 별순위 옆 접속중/로그아웃 시간 표시 — 접속 중이면 sleeping=0·away=0(로그인 때 sleep_ts=0 으로 지운다),
       로그아웃하면 sleeping=1·sleep_ts=로그아웃 시각. last_ts 는 sleep_ts 가 없으면 마지막 ts(로그인 시각)를 쓴다 */
    return this.sql().exec("SELECT nick, COALESCE(stars,0) AS stars, COALESCE(sleeping,0) AS sleeping, COALESCE(away,0) AS away, COALESCE(NULLIF(sleep_ts,0), COALESCE(ts,0)) AS last_ts FROM players WHERE (COALESCE(away,0) = 0 OR COALESCE(stars,0) > 0) AND COALESCE(role,'') NOT IN ('haku','test','ai') ORDER BY stars DESC, nick ASC LIMIT 20").toArray()
      .map((r) => ({ nick: r.nick, stars: r.stars, online: !(r.sleeping || r.away), lastTs: Number(r.last_ts || 0) }));
  }

  inviteList(nick) {
    return this.sql()
      .exec("SELECT code, by, ts, used, used_by, revoked, refunded, expires FROM invites WHERE by = ? ORDER BY ts DESC LIMIT 20", nick)
      .toArray();
  }

  counts() {
    const all = this.allBots();
    const bots = all.filter((b) => b.id !== "haku" && b.mode !== "test" && b.mode !== "ai" && !b.controlled).length;
    const ai = all.filter((b) => b.mode === "ai" && !b.sleeping).length;
    const humans = this.humans();
    let online = 0;
    if (humans.length) {
      const rows = this.sql()
        .exec("SELECT nick, sleeping, COALESCE(role,'') AS role FROM players WHERE nick IN (" + humans.map(() => "?").join(",") + ")", ...humans)
        .toArray();
      /* 하쿠(관리자)는 접속해 있어도 '지금접속자' 수에 넣지 않는다 */
      for (const r of rows) if (!r.sleeping && r.role !== "haku") online++;
    }
    const sleepTotal = this.sql().exec("SELECT COUNT(*) AS c FROM players WHERE sleeping = 1 AND COALESCE(away,0) = 0").toArray()[0].c;
    return { bots, online, sleeping: sleepTotal, ai };
  }

  pushCounts() {
    this.broadcast({ t: "counts", c: this.counts() });
    /* v48 : 접속·로그아웃·수면처럼 인원이 바뀔 때 별순위의 접속중/로그아웃 시간도 함께 갱신한다 */
    try { this.pushRank(); } catch (e) {}
  }

  bgmVer() {
    const r = this.sql().exec("SELECT ver FROM bgm_meta WHERE id = 1").toArray()[0];
    return r ? r.ver : 0;
  }

  /* ── v5 : HTTP 도우미 · 세계 상태 · 초대장 검사 · AI 예약 ── */
  json(obj) {
    return new Response(JSON.stringify(obj), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" } });
  }

  worldStatus() {
    const somi = this.sql().exec("SELECT nick FROM players WHERE COALESCE(role,'') = 'somi'").toArray()[0];
    const furn = this.furnList();
    return { ok: true, somi: !!somi, players: this.sql().exec("SELECT COUNT(*) AS c FROM players WHERE COALESCE(away,0) = 0").toArray()[0].c, ai: this.counts().ai, inviteCost: this.starRules().inviteCost, furn: furn.length, xmas: furn.some((f) => f.type === "xmas_tree"), leaf: furn.some((f) => f.type === "leaf_park"), spread: 45, fieldSpread: this.fieldSpreadStats() };
  }

  inviteCheck(code) {
    const c = String(code || "").trim().toUpperCase().slice(0, 12);
    if (!c) return { ok: false, code: "invite_need" };
    const inv = this.sql().exec("SELECT * FROM invites WHERE code = ?", c).toArray()[0];
    if (!inv || inv.used || inv.revoked || inv.expires < Date.now()) return { ok: false, code: "invite_bad" };
    return { ok: true, code: inv.code, by: inv.by, expires: inv.expires };
  }

  /* ── v25(8) : 오류제보 API ──
     POST /api/bug-report        : 누구나(로그인 전 포함) 접수 — 화면 캡처 + 내용
     GET  /api/bug-reports       : 관리자 목록 (x-admin-pin 또는 ?key=)
     GET  /api/bug-report-image  : 관리자 이미지 원본
     POST /api/bug-reports/ack   : 확인 처리(status done/open) */
  kstStamp(ts) {
    const d = new Date((Number(ts) || Date.now()) + 9 * 3600000);
    return d.toISOString().slice(0, 19).replace("T", " ") + " KST";
  }
  bugAdminOk(request, url) {
    const env = this.env || {};
    const want = String(env.BUG_REPORT_KEY || env.ADMIN_PIN || "7706");
    const h = request.headers || new Headers();
    let got = h.get("x-admin-pin") || h.get("x-bug-key") || h.get("x-bug-report-key") || "";
    if (!got) {
      const auth = h.get("authorization") || "";
      if (/^Bearer\s+/i.test(auth)) got = auth.replace(/^Bearer\s+/i, "").trim();
    }
    if (!got && url) got = url.searchParams.get("key") || url.searchParams.get("pin") || "";
    return String(got) === want;
  }
  bugReportCreate(request) {
    const cl = Number(request.headers.get("content-length") || 0);
    if (cl > 2200000) return new Response(JSON.stringify({ ok: false, error: "too_large" }), { status: 413, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    return request.text().then((raw) => {
      if (raw.length > 2200000) return new Response(JSON.stringify({ ok: false, error: "too_large" }), { status: 413, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      let b = null;
      try { b = JSON.parse(raw || "{}"); } catch (e) { b = null; }
      if (!b || typeof b !== "object") return this.json({ ok: false, error: "bad_json" });
      let shot = String(b.screenshot_data || "").trim();
      if (shot && !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(shot)) {
        if (/^[A-Za-z0-9+/=\s]+$/.test(shot)) shot = "data:image/jpeg;base64," + shot.replace(/\s+/g, "");
        else shot = "";
      }
      if (shot.length > 2000000) return new Response(JSON.stringify({ ok: false, error: "image_too_large" }), { status: 413, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      const note = String(b.note || "").trim().slice(0, 2000);
      if (!note && !shot) return this.json({ ok: false, error: "empty" });
      const userId = String(b.user_id || b.nickname || "").trim().slice(0, 64);
      const nickname = String(b.nickname || b.user_id || "").trim().slice(0, 32) || "익명";
      const scene = String(b.scene || "").trim().slice(0, 120);
      const now = Date.now();
      try {
        this.sql().exec("INSERT INTO bug_reports (user_id, nickname, scene, note, screenshot_data, status, created_at) VALUES (?,?,?,?,?,'open',?)", userId, nickname, scene, note, shot, now);
        const id = Number(this.sql().exec("SELECT last_insert_rowid() AS id").toArray()[0].id);
        return this.json({ ok: true, id, status: "open", created_at: now, created_at_kst: this.kstStamp(now) });
      } catch (e) {
        console.error("bug_report 저장 실패: " + ((e && (e.stack || e.message)) || e));
        return this.json({ ok: false, error: "save_failed" });
      }
    });
  }
  bugReportList(request, url) {
    if (!this.bugAdminOk(request, url)) return new Response(JSON.stringify({ ok: false, error: "auth" }), { status: 401, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    const sql = this.sql();
    const idp = Number(url.searchParams.get("id") || 0);
    if (idp > 0) {
      const r = sql.exec("SELECT id, user_id, nickname, scene, note, screenshot_data, status, created_at FROM bug_reports WHERE id = ?", idp).toArray()[0];
      if (!r) return new Response(JSON.stringify({ ok: false, error: "not_found" }), { status: 404, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      const shot = r.screenshot_data || "";
      return this.json({ ok: true, item: {
        id: r.id, user_id: r.user_id || "", nickname: r.nickname || "", scene: r.scene || "", note: r.note || "",
        status: r.status || "open", created_at: r.created_at || 0, created_at_kst: this.kstStamp(r.created_at),
        has_screenshot: !!shot, image_path: "/api/bug-report-image?id=" + r.id, screenshot_data: shot
      } });
    }
    let status = String(url.searchParams.get("status") || "open").toLowerCase();
    if (status !== "open" && status !== "done" && status !== "all") status = "open";
    const limit = Math.max(1, Math.min(200, Math.floor(Number(url.searchParams.get("limit") || 50)) || 50));
    const includeImage = url.searchParams.get("include_image") === "1" || url.searchParams.get("include_image") === "true";
    const where = status === "all" ? "" : " WHERE status = ?";
    const args = status === "all" ? [] : [status];
    const total = Number(sql.exec("SELECT COUNT(*) AS c FROM bug_reports" + where, ...args).toArray()[0].c) || 0;
    const cols = "id, user_id, nickname, scene, note, status, created_at, COALESCE(LENGTH(screenshot_data),0) AS shot_len" + (includeImage ? ", screenshot_data" : "");
    const rows = sql.exec("SELECT " + cols + " FROM bug_reports" + where + " ORDER BY created_at DESC, id DESC LIMIT ?", ...args, limit).toArray();
    const items = rows.map((r) => {
      const shot = includeImage ? (r.screenshot_data || "") : "";
      const item = {
        id: r.id, user_id: r.user_id || "", nickname: r.nickname || "", scene: r.scene || "", note: r.note || "",
        status: r.status || "open", created_at: r.created_at || 0, created_at_kst: this.kstStamp(r.created_at),
        has_screenshot: (r.shot_len || 0) > 0, image_path: "/api/bug-report-image?id=" + r.id
      };
      if (includeImage) item.screenshot_data = shot;
      return item;
    });
    return this.json({ ok: true, status, total, count: items.length, items, server_time: Date.now(), server_time_kst: this.kstStamp(Date.now()) });
  }
  bugReportImage(request, url, pathId) {
    if (!this.bugAdminOk(request, url)) return new Response(JSON.stringify({ ok: false, error: "auth" }), { status: 401, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    const id = pathId || Number(url.searchParams.get("id") || 0);
    if (!(id > 0)) return new Response(JSON.stringify({ ok: false, error: "id" }), { status: 400, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    const r = this.sql().exec("SELECT screenshot_data FROM bug_reports WHERE id = ?", id).toArray()[0];
    if (!r) return new Response(JSON.stringify({ ok: false, error: "not_found" }), { status: 404, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    const raw = String(r.screenshot_data || "");
    const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/.exec(raw);
    if (!m) return new Response(JSON.stringify({ ok: false, error: "no_image" }), { status: 404, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    let bytes;
    try {
      const bin = atob(m[2]);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch (e) { return new Response(JSON.stringify({ ok: false, error: "bad_image" }), { status: 500, headers: { "content-type": "application/json; charset=utf-8" } }); }
    return new Response(bytes, { headers: { "content-type": m[1], "cache-control": "no-store", "content-length": String(bytes.byteLength), "content-disposition": "inline; filename=\"bug-report-" + id + ".jpg\"" } });
  }
  bugReportAck(request) {
    if (!this.bugAdminOk(request, null)) return new Response(JSON.stringify({ ok: false, error: "auth" }), { status: 401, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    return request.json().catch(() => null).then((b) => {
      if (!b || typeof b !== "object") return this.json({ ok: false, error: "bad_json" });
      const ids = (Array.isArray(b.ids) ? b.ids : (b.id ? [b.id] : [])).map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
      const st = b.status === "open" ? "open" : (b.status === "done" || !b.status ? "done" : "");
      if (!ids.length || !st) return this.json({ ok: false, error: "ids" });
      let n = 0;
      for (const id of ids) {
        try { this.sql().exec("UPDATE bug_reports SET status = ? WHERE id = ?", st, id); n++; } catch (e) {}
      }
      return this.json({ ok: true, updated: n, status: st, ids });
    });
  }
  /* ── v44 : 현재 필드('out')에서 잠든 캐릭터 일괄 다실 소환 ──
     · 대상 : DB zone='out' 이면서 (sleeping=1 이거나 현재 접속 중인 소켓이 없는 사람)
     · 지금 필드에서 깨어서 접속 중인 사람은 건드리지 않는다
     · returnFieldToRoomSleep 으로 다실 빈 자리(findEntrySpot)로 옮기고 잠재운다
     · x-admin-pin 7706 (ADMIN_PIN) 인증 — bugReportAck 와 동일 */
  recallFieldSleep(request) {
    if (!this.bugAdminOk(request, null)) return new Response(JSON.stringify({ ok: false, error: "auth" }), { status: 401, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    let rows = [];
    try {
      rows = this.sql().exec("SELECT nick, COALESCE(sleeping,0) AS sleeping, COALESCE(away,0) AS away FROM players WHERE COALESCE(zone,'') = 'out'").toArray();
    } catch (e) { rows = []; }
    const online = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (a && a.nick && ws.readyState === 1) online.add(a.nick);
    }
    const moved = [], skipped = [];
    for (const r of rows) {
      const nick = r.nick;
      if (!nick) continue;
      const isOnline = online.has(nick);
      /* 필드에서 깨어 있고 접속 중이면 소환하지 않는다 */
      if (isOnline && !Number(r.sleeping)) { skipped.push(nick); continue; }
      const spot = this.returnFieldToRoomSleep(nick, { clearSid: !isOnline, away: Number(r.away) ? 1 : 0, announce: true });
      if (spot) moved.push({ nick, x: spot.x, y: spot.y });
    }
    try { this.pushCounts(); } catch (e) {}
    return this.json({ ok: true, count: moved.length, nicks: moved.map((m) => m.nick), moved, skipped });
  }
  bugReportUpdate(request, url) {
    if (!this.bugAdminOk(request, url)) return new Response(JSON.stringify({ ok: false, error: "auth" }), { status: 401, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    const id = Number(url.searchParams.get("id") || 0);
    const st = url.searchParams.get("status") === "open" ? "open" : "done";
    if (!(id > 0)) return this.json({ ok: false, error: "id" });
    try { this.sql().exec("UPDATE bug_reports SET status = ? WHERE id = ?", st, id); } catch (e) { return this.json({ ok: false, error: "save_failed" }); }
    return this.json({ ok: true, id, status: st });
  }

  kstDay(ts) {
    return new Date(ts + 9 * 3600000).toISOString().slice(0, 10);
  }

  aiRows(where, ...args) {
    return this.sql()
      .exec("SELECT token, ai, by, at, day, used, canceled, visits, COALESCE(cost,0) AS cost FROM ai_invites" + (where ? " WHERE " + where : "") + " ORDER BY at ASC, ts ASC", ...args)
      .toArray()
      .map((r) => ({ token: r.token, ai: r.ai, name: (AI_CHARS[r.ai] || {}).name || r.ai, by: r.by, at: r.at, day: r.day, used: r.used, canceled: r.canceled, cost: r.cost, used_ts: r.used }));
  }

  aiPending() {
    return this.aiRows("used = 0 AND canceled = 0 AND at > ?", Date.now() - 6 * 3600000);
  }

  aiListFor(nick) {
    return this.aiRows("by = ? AND at > ?", nick, Date.now() - 24 * 3600000);
  }

  aiLookup(token) {
    const t = String(token || "").trim();
    const r = t ? this.sql().exec("SELECT token, ai, by, at, day, used, canceled, COALESCE(until_ts,0) AS until_ts FROM ai_invites WHERE token = ?", t).toArray()[0] : null;
    if (!r) return { ok: false, code: "ai_none" };
    return { ok: true, token: r.token, ai: r.ai, name: (AI_CHARS[r.ai] || {}).name || r.ai, by: r.by, at: r.at, used: r.used, canceled: r.canceled, until: r.until_ts || 0 };
  }

  /* ── 스킬 : 이용자별 권한 ── */
  skillsAll() {
    const custom = this.sql().exec("SELECT id, name, body, ready, sort FROM skills ORDER BY sort ASC, ts ASC").toArray();
    return SKILLS.map((s) => ({ id: s.id, name: s.name, body: s.body, ready: 1, sort: s.sort, hide: s.hide || 0, gate: s.gate || null }))
      .concat(custom.map((c) => ({ id: c.id, name: c.name, body: c.body, ready: c.ready ? 1 : 0, sort: c.sort, custom: 1, hide: 0, gate: null })))
      .sort((a, b) => a.sort - b.sort);
  }

  /* v24 : 다실(기본) 스킬 전체 이용자 공통 적용 — world_meta('room_skill_common') */
  roomSkillCommon() {
    if (this._rsc !== undefined) return this._rsc;
    let v = 0;
    try {
      const row = this.sql().exec("SELECT v FROM world_meta WHERE k = 'room_skill_common'").toArray()[0];
      v = row && String(row.v) === '1' ? 1 : 0;
    } catch (e) { v = 0; }
    this._rsc = v;
    return v;
  }
  roomSkillCommonSet(on) {
    this._rsc = on ? 1 : 0;
    try { this.sql().exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('room_skill_common', ?)", this._rsc ? '1' : '0'); } catch (e) {}
    return this._rsc;
  }
  /* v26(3) : 공통 1세트 — 다실 기본 스킬을 한 번에 켜고 끄는 값 (기본 모두 ON) */
  roomSkillCommonMap() {
    if (this._rscm) return this._rscm;
    const out = {};
    for (const id of ROOM_COMMON_SKILLS) out[id] = 1;
    try {
      const row = this.sql().exec("SELECT v FROM world_meta WHERE k = 'room_skill_common_set'").toArray()[0];
      if (row && row.v) {
        const j = JSON.parse(row.v);
        for (const id of ROOM_COMMON_SKILLS) if (j && j[id] !== undefined) out[id] = Number(j[id]) ? 1 : 0;
      }
    } catch (e) {}
    this._rscm = out;
    return out;
  }
  skillOn(nick, role, sid) {
    /* v26(3) : 전체 적용이 켜져 있으면 이용자별 목록 대신 '공통 1세트'만 본다 */
    if (role !== "ai" && this.roomSkillCommon() && ROOM_COMMON_SKILLS.includes(sid)) return this.roomSkillCommonMap()[sid] ? 1 : 0;
    const row = this.sql().exec("SELECT onoff FROM user_skills WHERE nick = ? AND skill = ?", nick, sid).toArray()[0];
    if (row) return row.onoff ? 1 : 0;
    /* v24 : 공통 적용이 켜져 있으면 이용자별 설정이 없는 다실 기본 스킬을 모두에게 열어 준다 */
    if (role !== "ai" && this.roomSkillCommon() && ROOM_COMMON_SKILLS.includes(sid)) return 1;
    const base = SKILL_ROLE[role] || SKILL_ROLE[""];
    if (base.includes(sid)) return 1;
    const isCustom = !!this.sql().exec("SELECT id FROM skills WHERE id = ?", sid).toArray()[0];
    if (isCustom && (role === "haku" || role === "somi")) return 1;
    return 0;
  }

  mySkills(nick, role) {
    return this.skillsAll()
      .filter((s) => !s.hide && (s.gate ? s.gate.some((g) => this.skillOn(nick, role, g)) : this.skillOn(nick, role, s.id)))
      .map((s) => ({ id: s.id, name: s.name, body: s.body, ready: s.ready, on: 1, custom: s.custom || 0 }));
  }

  skillMatrix() {
    const users = this.sql().exec("SELECT nick, COALESCE(role,'') AS role FROM players ORDER BY role DESC, nick ASC").toArray();
    const skills = this.skillsAll();
    return {
      common: this.roomSkillCommon(),
      commonSet: this.roomSkillCommonMap(),
      commonIds: ROOM_COMMON_SKILLS.slice(),
      skills,
      users: users.map((u) => ({ nick: u.nick, role: u.role, on: skills.reduce((o, s) => { o[s.id] = this.skillOn(u.nick, u.role, s.id); return o; }, {}) }))
    };
  }

  pushSkills() {
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (!a) continue;
      const row = this.sql().exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", a.nick).toArray()[0] || {};
      const role = row.role || a.role || "";
      this.send(ws, { t: "skills", list: this.mySkills(a.nick, role) });
      if (role === "haku") this.send(ws, { t: "skill_matrix", data: this.skillMatrix() });
    }
  }

  /* ── 나만의 친구 (이용자 1명당 1명) ── */
  myFriends() {
    return this.sql().exec("SELECT nick, name, COALESCE(img,'') AS img, COALESCE(scale,1) AS scale FROM my_friends ORDER BY ts ASC").toArray();
  }

  friendArt(nick) {
    return "mf-" + nick;
  }

  spawnFriend(nick) {
    const f = this.sql().exec("SELECT nick, name FROM my_friends WHERE nick = ?", nick).toArray()[0];
    const p = this.sql().exec("SELECT x, y FROM players WHERE nick = ?", nick).toArray()[0];
    if (!f || !p) return;
    this.sql().exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", nick);
    const art = this.friendArt(nick);
    const spot = this.randomSpot(this.furnList(), p.x, p.y, 26, 54);
    this.sql().exec(
      "INSERT INTO bots (id, char, name, art, x, y, dir, walking, mode, controlled, owner, cost, ts, tx, ty, next_ts) VALUES (?,?,?,?,?,?,?,0,'myfriend',0,?,0,?,0,0,0)",
      "fr-" + nick, art, f.name, art, spot.x, spot.y, "down", nick, Date.now()
    );
  }

  recentChat(zone) {
    const z = zone || "";
    let rows;
    try {
      rows = this.sql()
        .exec("SELECT nick, txt, ts FROM chat WHERE COALESCE(zone,'') = ? ORDER BY id DESC LIMIT 120", z)
        .toArray();
    } catch (e) {
      rows = this.sql().exec("SELECT nick, txt, ts FROM chat ORDER BY id DESC LIMIT 120").toArray();
    }
    return rows.reverse();
  }

  /* ── 창밖 바다기차 ── */
  trainPayload() {
    const t = this.trainState;
    if (!t) return null;
    if (Date.now() - t.t0 > TRAIN.dur) return null;
    return { id: t.id, wi: t.wi, t0: t.t0, dur: TRAIN.dur };
  }

  maybeTrain() {
    const now = Date.now();
    if (this.trainState && now - this.trainState.t0 < TRAIN.dur) return;
    if (!this.humans().length) return;
    const R = this.fieldRules();
    /* v16 : 지나가기 10초 전에 다실 안 모두에게 미리 알린다 (공개 예고) */
    if (this.trainNext && !this._soonAt && this.trainNext - now <= 10500 && this.trainNext - now > 500) {
      this._soonAt = this.trainNext;
      this.broadcastZone("", { t: "train_soon", at: this.trainNext });
    }
    if (now < (this.trainNext || 0)) return;
    const wi = Math.floor(Math.random() * 3);
    this.trainState = { id: "T" + now.toString(36), wi, t0: now };
    const gap = Math.max(1, R.trainMin) * 60000;
    this.trainNext = now + TRAIN.dur + gap + Math.random() * Math.min(30000, gap * 0.25);
    this._soonAt = 0;
    this.broadcastZone("", { t: "train", id: this.trainState.id, wi, t0: now, dur: TRAIN.dur });
  }

  /* 하쿠 관리 : 전체 이용자 상태 */
  adminUsers() {
    const humans = new Set(this.humans());
    return this.sql()
      .exec("SELECT nick, COALESCE(role,'') AS role, sleeping, COALESCE(away,0) AS away, COALESCE(stars,0) AS stars, COALESCE(tut,0) AS tut, COALESCE(rel,'') AS rel, COALESCE(zone,'') AS zone, ts FROM players WHERE COALESCE(role,'') <> 'test'")
      .toArray()
      .map((r) => ({
        nick: r.nick,
        role: r.role || "",
        stars: r.stars || 0,
        tut: r.tut || 0,
        rel: r.rel || "",
        zone: r.zone || "",
        state: r.away ? "away" : (r.sleeping ? "sleeping" : (humans.has(r.nick) ? "online" : "offline")),
        ts: r.ts || 0
      }))
      .sort((a, b) => {
        const rank = (s) => (s === "online" ? 0 : s === "sleeping" ? 1 : s === "offline" ? 2 : 3);
        return rank(a.state) - rank(b.state) || a.nick.localeCompare(b.nick);
      });
  }

  attach(ws, nick, sid, role) {
    try {
      ws.serializeAttachment({ nick, sid, role: role || "" });
    } catch (e) {}
  }

  me(ws) {
    try {
      const a = ws.deserializeAttachment();
      return a && a.nick ? a : null;
    } catch (e) {
      return null;
    }
  }

  humans() {
    const seen = new Map();
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (a && a.nick) seen.set(a.nick, a);
    }
    return [...seen.keys()];
  }

  /* v17 : 지금 깨어 있는 접속자와 그 자리 (봇의 먹이감·목줄·친구 따라가기용) — DB 없이 메모리로 */
  liveHumans() {
    const out = [];
    for (const nick of this.humans()) {
      if (this._sleepSet.has(nick)) continue;
      const p = this.posLive.get(nick);
      if (p) out.push({ nick, x: p.x, y: p.y });
    }
    return out;
  }
  /* v17 : 봇 표의 메모리 사본 (봇이 바뀔 때만 무효화) */
  botRows() {
    const now = Date.now();
    if (this._botRows && now - this._botRowsAt < 300000) return this._botRows;
    this._botRows = this.sql().exec("SELECT id, art, char, x, y, dir, walking, controlled, mode, owner, tx, ty, next_ts, COALESCE(sleeping,0) AS sleeping FROM bots").toArray();
    this._botRowsAt = now;
    return this._botRows;
  }
  botsChanged() {
    this._botRows = null;
    this._botRowsAt = 0;
  }

  async ensureAlarm() {
    /* v16 : 누가 들어오면 45초 뒤로 잡혀 있던 알람도 곧바로 당긴다
       (들어오자마자 봇·몬스터가 움직이게) */
    const cur = await this.ctx.storage.getAlarm();
    const now = Date.now();
    if (cur === null || cur > now + 2500) await this.ctx.storage.setAlarm(now + 600 + Math.random() * 400);
  }

  welcomePayload(nick, prof, x, y, role, isSomi, extra) {
    const row = this.sql().exec("SELECT COALESCE(stars,0) AS stars, COALESCE(tut,0) AS tut, COALESCE(rel,'') AS rel, COALESCE(out_ban,0) AS out_ban, COALESCE(out_gain,0) AS out_gain, COALESCE(out_day,'') AS out_day, COALESCE(out_trips,0) AS out_trips, COALESCE(out_trip_day,'') AS out_trip_day, COALESCE(seated,'') AS seated FROM players WHERE nick = ?", nick).toArray()[0];
    const a = this.me(extra) || { nick, sid: "" };
    return {
      t: "welcome",
      you: { nick, prof, x, y, role, stars: row ? row.stars : 0 },
      tut: row ? (role === "haku" || role === "ai" ? 1 : row.tut) : 1,
      rel: row ? row.rel : "",
      outBan: 0,
      outGain: row ? row.out_gain : 0,
      outDay: row ? row.out_day : "",
      outTrips: row ? (row.out_trip_day === this.kstDay(Date.now()) ? (row.out_trips || 0) : 0) : 0,
      outTripMax: Number(this.fieldRules().entryUnlimited) ? 0 : this.fieldRules().entryDailyMax,
      players: this.roster(),
      bots: this.botListFor(a),
      chat: this.recentChat(this.zoneOfNick(nick)),
      furn: this.furnList(),
      stars: this.starList(),
      notes: this.noteList(),
      chars: this.charList(),
      invites: role === "somi" || role === "haku" ? this.inviteList(nick) : [],
      rank: this.rankList(),
      counts: this.counts(),
      train: this.trainPayload(),
      skills: this.mySkills(nick, role),
      skillMatrix: role === "haku" ? this.skillMatrix() : null,
      myFriends: this.myFriends(),
      aiInvites: role === "somi" || role === "haku" ? this.aiListFor(nick) : [],
      aiPending: role === "haku" ? this.aiPending() : [],
      field: this.fieldRules(),
      fieldSkills: this.fieldSkillsOf(nick),
      seated: row ? (row.seated || "") : "",
      /* v36 : 달구·코코 친밀도 (아이별 경험치) */
      petLove: this.petLoveAll(),
      meta: { somi: isSomi, bgm: this.bgmVer(), fieldBgm: this.fieldBgmVer(), starRules: { ...this.starRules(), out: OUT_RULES, outGate: OUT_RULES.gate }, field: this.fieldRules(), aiChars: AI_CHARS, out: { W: OUT.W, H: OUT.H, safe: OUT_SAFE, entry: OUT_ENTRY, boss: OUT_BOSS } }
    };
  }

  /* ── 걷기 ── */
  freeSpot(x, y, furn) {
    for (const s of SOLIDS) {
      if (x + 12 > s.x && x - 12 < s.x + s.w && y + 8 > s.y && y - 8 < s.y + s.h) return false;
    }
    for (const f of furn || []) {
      const d = FURN_SOLID[f.type];
      if (!d) continue;
      let w = d[0], h = d[1];
      if (f.rot % 2) { const t = w; w = h; h = t; }
      const bx = f.x - w / 2, by = f.y - h;
      if (x + 12 > bx && x - 12 < bx + w && y + 8 > by && y - 8 < f.y) return false;
    }
    return true;
  }

  /* v36 : 특수 이동(밥·먹이·풀잎)으로 자리를 옮겼을 때 일반 걷기 상태(tx·ty)도 같은 자리로 맞춘다.
     (예전에는 달구가 밥그릇으로 걸어간 뒤 일반 걷기가 옛 tx·ty 로 순간이동시키는 일이 있었다) */
  botPlace(st, x, y) {
    st.x = x; st.y = y; st.tx = x; st.ty = y;
  }
  /* v36 : (x,y) 가 막혔으면 그 둘레의 걸을 수 있는 빈 자리를 찾는다 (밥·먹이 자리 잡기용) */
  freeNear(x, y, furn, maxR) {
    const inRoom = (px, py) => px >= WORLD.minX + 16 && px <= WORLD.maxX - 16 && py >= WORLD.minY + 14 && py <= WORLD.maxY - 10;
    if (inRoom(x, y) && this.freeSpot(x, y, furn)) return { x, y };
    for (let r = 18; r <= (maxR || 90); r += 16) {
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + r * 0.1;
        const nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r * 0.8;
        if (!inRoom(nx, ny)) continue;
        if (this.freeSpot(nx, ny, furn)) return { x: nx, y: ny };
      }
    }
    return null;
  }
  randomSpot(furn, nearX, nearY, minD, maxD) {
    for (let i = 0; i < 16; i++) {
      let x, y;
      if (nearX) {
        const ang = Math.random() * Math.PI * 2;
        const d = minD + Math.random() * (maxD - minD);
        x = Math.max(WORLD.minX + 40, Math.min(WORLD.maxX - 40, nearX + Math.cos(ang) * d));
        y = Math.max(WORLD.minY + 30, Math.min(WORLD.maxY - 20, nearY + Math.sin(ang) * d * 0.8));
      } else {
        x = WORLD.minX + 40 + Math.random() * (WORLD.maxX - WORLD.minX - 80);
        y = WORLD.minY + 40 + Math.random() * (WORLD.maxY - WORLD.minY - 70);
      }
      if (this.freeSpot(x, y, furn)) return { x, y };
    }
    const sp = SPAWN[Math.floor(Math.random() * SPAWN.length)];
    return { x: sp[0], y: sp[1] };
  }

  /* v24 : 지킴이 봇(하쿠 NPC)이 서 있는 자리 — 하쿠 로그인·입장 시 이 좌표 그대로 입장한다.
     NPC 봇은 메모리(botLive)에서 돌아다니므로 화면에 보이는 현재 자리를 먼저 쓰고, 없으면 DB 저장 자리를 쓴다. */
  hakuNpcSpot(sql) {
    const st = this.botLive && this.botLive.get("haku");
    if (st && Number.isFinite(Number(st.x)) && Number.isFinite(Number(st.y))) return { x: Number(st.x), y: Number(st.y), dir: st.dir || 'down' };
    let r = null;
    try { r = (sql || this.sql()).exec("SELECT x, y, dir FROM bots WHERE id = 'haku'").toArray()[0]; } catch (e) { r = null; }
    const x = r && Number.isFinite(Number(r.x)) ? Number(r.x) : 860;
    const y = r && Number.isFinite(Number(r.y)) ? Number(r.y) : 700;
    return { x, y, dir: (r && r.dir) || 'down' };
  }
  /* v24 : 다실 입장 자리 — 다른 접속자·NPC·가구와 겹치지 않는 빈 좌표를 찾는다.
     prefer(지난 자리) 가 비어 있으면 그대로, 막혔으면 그 둘레 → SPAWN → 방 안 빈 곳 순으로 찾는다. */
  findEntrySpot(sql, prefer, exceptNick) {
    const furn = this.furnList();
    const crowd = [];
    try {
      for (const r of sql.exec("SELECT x, y FROM players WHERE COALESCE(away,0) = 0 AND nick <> ?", exceptNick || "").toArray()) crowd.push({ x: Number(r.x) || 0, y: Number(r.y) || 0 });
      for (const r of sql.exec("SELECT x, y FROM bots WHERE COALESCE(mode,'') <> 'test'").toArray()) crowd.push({ x: Number(r.x) || 0, y: Number(r.y) || 0 });
    } catch (e) {}
    const gap = 44;
    const ok = (x, y) => this.freeSpot(x, y, furn) && !crowd.some((o) => Math.hypot(o.x - x, o.y - y) < gap);
    if (prefer && Number.isFinite(Number(prefer.x)) && Number.isFinite(Number(prefer.y))) {
      const px = Number(prefer.x), py = Number(prefer.y);
      if (ok(px, py)) return { x: Math.round(px), y: Math.round(py) };
      for (let rad = 44; rad <= 240; rad += 22) {
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + rad * 0.13;
          const x = Math.max(WORLD.minX + 20, Math.min(WORLD.maxX - 20, px + Math.cos(a) * rad));
          const y = Math.max(WORLD.minY + 20, Math.min(WORLD.maxY - 16, py + Math.sin(a) * rad * 0.8));
          if (ok(x, y)) return { x: Math.round(x), y: Math.round(y) };
        }
      }
    }
    const cand = SPAWN.map((sp) => {
      let mg = 9999;
      for (const o of crowd) mg = Math.min(mg, Math.hypot(o.x - sp[0], o.y - sp[1]));
      return { x: sp[0], y: sp[1], mg };
    }).sort((a, b) => b.mg - a.mg);
    for (const c of cand) if (ok(c.x, c.y)) return { x: c.x, y: c.y };
    for (let i = 0; i < 120; i++) {
      const x = WORLD.minX + 30 + Math.random() * (WORLD.maxX - WORLD.minX - 60);
      const y = WORLD.minY + 30 + Math.random() * (WORLD.maxY - WORLD.minY - 50);
      if (ok(x, y)) return { x: Math.round(x), y: Math.round(y) };
    }
    return { x: cand[0].x, y: cand[0].y };
  }

  /* ── 봇 : 방 전체를 넓게 돌아다니고, 가까이 왔다가 멈춘다 ──
     무료 플랜 쓰기 한도를 지키려고 움직임은 메모리에서만 계산하고 DB에는 쓰지 않는다 */
  botState(b) {
    let st = this.botLive.get(b.id);
    if (!st) {
      const now = Date.now();
      /* 캐릭터마다 다른 시계로 출발한다 — 모두 같은 박자로 걷고 멈추지 않게 */
      st = {
        x: b.x, y: b.y, dir: b.dir || "down", walking: !!b.walking,
        tx: b.x, ty: b.y,
        nextAt: now + 300 + Math.random() * 3200,  /* 첫 출발 시점을 캐릭터마다 흩뜨린다 */
        nextTarget: null,
        stride: "rest",
        legEndAt: 0
      };
      this.botLive.set(b.id, st);
    }
    return st;
  }

  /* 두 지점 사이가 가구·벽에 막히지 않는지 (직선 통로 검사) */
  pathFree(x0, y0, x1, y1, furn) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / 22));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (!this.freeSpot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, furn)) return false;
    }
    return true;
  }

  /* 다실 전역에서 걸을 수 있는 목표 지점 고르기
     far  : 방 끝까지 시원하게 걷는 장거리 순찰 (130~260px)
     short: 몇 걸음만 옮기는 짧은 이동 (25~60px) */
  legTarget(st, furn, want, host) {
    for (let i = 0; i < 24; i++) {
      let ang, dd = want;
      if (host && i < 12) {
        const base = Math.atan2(host.y - st.y, host.x - st.x);
        ang = base + (Math.random() - 0.5) * 0.9;
        const hd = Math.hypot(host.x - st.x, host.y - st.y);
        dd = Math.min(dd, Math.max(70, hd - 60 - Math.random() * 70));
      } else {
        ang = Math.random() * Math.PI * 2;
      }
      const ex = Math.max(WORLD.minX + 34, Math.min(WORLD.maxX - 34, st.x + Math.cos(ang) * dd));
      const ey = Math.max(WORLD.minY + 26, Math.min(WORLD.maxY - 18, st.y + Math.sin(ang) * dd * 0.95));
      if (Math.hypot(ex - st.x, ey - st.y) < 18) continue;
      if (!this.pathFree(st.x, st.y, ex, ey, furn)) continue;
      return { x: ex, y: ey };
    }
    return null;
  }
  /* 다음 걸음을 미리 예약한다 — 알람 주기와 상관없이 캐릭터마다 다른 시각에 출발
     (걸음 목적지와 지연(dl)을 함께 보내 클라이언트가 그 시각에 스스로 걷기 시작한다) */
  scheduleNext(b, st, furn, host, speed, now, delay) {
    const r = Math.random();
    const mode = r < 0.30 ? "short" : r < 0.46 ? "gaze" : "far";
    if (mode === "gaze") {
      /* 오래 서서 구경하기 */
      st.stride = "rest";
      st.nextTarget = null;
      st.nextAt = now + delay + 3000 + Math.random() * 6000;
      return;
    }
    const want = mode === "far" ? 130 + Math.random() * 110 : 25 + Math.random() * 35;
    const near = mode === "far" && host && Math.random() < 0.35 ? host : null;
    const p = this.legTarget(st, furn, want, near);
    if (!p) {
      st.stride = "rest";
      st.nextTarget = null;
      st.nextAt = now + delay + 900 + Math.random() * 1100;
      return;
    }
    st.stride = mode;
    st.nextTarget = p;
    st.nextAt = now + delay;
    st.dir = Math.abs(p.x - st.x) > Math.abs(p.y - st.y) ? (p.x < st.x ? "left" : "right") : (p.y < st.y ? "up" : "down");
    this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0,
                         gx: p.x, gy: p.y, dl: Math.max(0, Math.round(st.nextAt - now)) });
    if (Math.random() < 0.1) {
      let txt;
      if ((b.art || b.char) === "haku" && b.mode !== "ai") {
        const i = this.hakuTipIdx() % HAKU_TIPS.length;
        this.hakuTipSet(i + 1);
        txt = HAKU_TIPS[i];
      } else {
        const lines = BOT_LINES[b.art || b.char] || ["…"];
        txt = lines[Math.floor(Math.random() * lines.length)];
      }
      this.sendBot(b.id, { t: "bot_say", id: b.id, txt });
    }
  }


  moveBots(furn) {
    const humans = this.liveHumans();
    this._dogWalk = [];      /* v20 : 이번 틱에 목줄을 맨 달구 목록 */
    const list = this.botRows();
    const now = Date.now();
    /* 지난 틱과의 시간 차 — 서버도 클라이언트와 같은 속도로 걸어가기 위해 */
    const botDt = Math.min(4, Math.max(0.4, (now - (this._botTick || now - 3000)) / 1000));
    this._botTick = now;
    /* v36 : 달구·코코 걷기 계산이 이 값을 먼저 쓴다 — 반복문 앞에서 한 번만 정한다
       (예전에는 아래에서 const 로 선언해, 달구가 밥그릇·집으로 걸을 때 TDZ 오류가 났다) */
    const dt = botDt;
    for (const b of list) {
      if (b.controlled) continue;
      if (b.sleeping) continue; /* 잠든 캐릭터는 움직이지 않는다 */
      if (b.mode === "ai") continue; /* AI 방문 캐릭터는 손님이 직접 조종 */
      const art = b.art || b.char;
      const st = this.botState(b);
      /* 나만의 친구 : 주인을 따라다니고, 가까우면 대기한다 */
      if (b.mode === "myfriend") {
        const own = humans.find((h) => h.nick === b.owner);
        if (!own) continue;
        const dx0 = own.x - st.x, dy0 = own.y - st.y;
        const d0 = Math.hypot(dx0, dy0);
        if (d0 > 74) {
          const step = Math.min(d0 - 58, 70);
          let nx = st.x + dx0 / d0 * step, ny = st.y + dy0 / d0 * step;
          if (!this.freeSpot(nx, ny, furn)) {
            nx = st.x; ny = st.y + (dy0 > 0 ? step : -step);
            if (!this.freeSpot(nx, ny, furn)) { nx = st.x; ny = st.y; }
          }
          if (nx !== st.x || ny !== st.y) {
            const dir0 = Math.abs(nx - st.x) > Math.abs(ny - st.y) ? (nx < st.x ? "left" : "right") : (ny < st.y ? "up" : "down");
            st.x = nx; st.y = ny; st.dir = dir0; st.walking = true;
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: nx, y: ny, d: dir0, w: 1 });
          }
        } else if (st.walking) {
          st.walking = false;
          this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
        }
        continue;
      }
      /* v16 : 달구 — 부르면 1분 따라오고 · 산책은 목줄로 2분 · 밥그릇으로 가서 먹고 · 달구집에서 쉰다 */
      if (art === "dalgu") {
        const nowT = Date.now();
        if (st.restUntil && nowT < st.restUntil) { st.walking = false; continue; }
        if (st.restUntil && nowT >= st.restUntil) {
          st.restUntil = 0;
          this.broadcastZone("", { t: "bot_rest", id: b.id, on: 0 });
        }
        if (st.eatingUntil && nowT < st.eatingUntil) { st.walking = false; continue; }
        if (st.eatingUntil && nowT >= st.eatingUntil) {
          /* v36 : 다 먹으면 밥그릇 앞에서 일어난다 (먹는 자세 해제) */
          st.eatingUntil = 0;
          this.outBroadcastDog(id, { t: "dog_state", id, walk: 0, feed: 0 });
        }
        if (st.go) {
          const dx = st.go.x - st.x, dy = st.go.y - st.y, d = Math.hypot(dx, dy);
          if (d < 24) {
            if (st.go.feed) {
              st.eatingUntil = nowT + 9000;
              /* v36 : 밥을 다 먹은 순간 — 하트·기분 좋은 한마디·친밀도 + */
              st.feedCoolUntil = nowT + PET_FEED_COOL;
              this.outBroadcastDog(b.id, { t: "dog_state", id: b.id, walk: 0, feed: 1, nick: st.feedBy || "" });
              this.petHappy(b.id, "dalgu", st.feedFood || "밥", st.feedBy || "");
              st.feedFood = "";
            } else if (st.go.house) {
              st.restUntil = nowT + 20000;
              this.broadcastZone("", { t: "bot_rest", id: b.id, on: 1, x: st.go.x, y: st.go.y });
              this.sendBot(b.id, { t: "bot_say", id: b.id, txt: "쿠울… (집에 들어가 한 바퀴 돌고 머리를 내밀어 쉰다)" });
            }
            st.go = null; st.walking = false;
            this.botPlace(st, st.x, st.y);
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
            continue;
          }
          const step = Math.min(d, 62 * dt);
          const ux = dx / d, uy = dy / d;
          /* 가구 모서리에 걸리면 멈추지 말고 축 단위로 비켜 가며 간다 */
          let nx = st.x, ny = st.y, moved = false;
          for (const [tx2, ty2] of [[st.x + ux * step, st.y + uy * step], [st.x + ux * step, st.y], [st.x, st.y + uy * step]]) {
            if (this.freeSpot(tx2, ty2, furn)) { nx = tx2; ny = ty2; moved = true; break; }
          }
          if (moved) {
            st.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
            this.botPlace(st, nx, ny);
            st.walking = true;
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: nx, y: ny, d: st.dir, w: 1 });
          } else {
            st.go = null; st.walking = false;
            this.botPlace(st, st.x, st.y);
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
          }
          continue;
        }
        if (st.follow) {
          if (nowT > st.follow.until) {
            st.follow = null; st.walking = false;
            /* v22 : 목줄이 시간이 다 돼 풀려도 쿨타임이 시작된다 */
            st.leashCoolUntil = Date.now() + this.dogCoolMs();
            this.broadcastZone("", { t: "dog_state", id: b.id, walk: 0 });
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
            continue;
          }
          const own = humans.find((h) => h.nick === st.follow.nick);
          /* v20 : 목줄을 맨 달구는 필드에서도 함께 다닌다 — 어느 사람이 목줄을 쥐었는지 기억해 둔다 */
          if (st.follow.leash && st.follow.until > nowT) {
            if (!this._dogWalk) this._dogWalk = [];
            this._dogWalk.push({ id: b.id, nick: st.follow.nick, until: st.follow.until });
          }
          /* 주인이 필드에 나가 있으면 방 안 달구는 제자리에서 기다린다 (필드 달구가 따로 따라간다) */
          if (!own || this.outNicks().has(st.follow.nick)) { st.walking = false; continue; }
          const leash = !!st.follow.leash;
          const dx2 = own.x - st.x, dy2 = own.y - st.y, d2 = Math.hypot(dx2, dy2);
          const gap = leash ? 72 : 64;
          const spd = leash ? 178 : 100;    /* v20 : 목줄을 맸을 때는 사람 속도에 뒤처지지 않게 */
          if (d2 > gap + 10) {
            const step = Math.min(d2 - gap, spd * dt);
            const ux = dx2 / d2, uy = dy2 / d2;
            /* v20 : 가구 모서리에 걸리면 멈추지 말고 축 단위로 비켜 가며 따라온다 (슬라이딩) */
            let nx = st.x, ny = st.y, moved = false;
            for (const [tx, ty] of [[st.x + ux * step, st.y + uy * step], [st.x + ux * step, st.y], [st.x, st.y + uy * step]]) {
              if (this.freeSpot(tx, ty, furn)) { nx = tx; ny = ty; moved = true; break; }
            }
            /* 그래도 막혔는데 줄이 최대 길이를 넘었으면 줄에 끌려 조금씩 당겨진다 */
            if (!moved && leash && d2 > this.dogLeashMax(st.follow && st.follow.nick)) {
              const pull = Math.min(d2 - this.dogLeashMax(st.follow && st.follow.nick), 5);
              nx = st.x + ux * pull; ny = st.y + uy * pull; moved = true;
            }
            if (moved) {
              st.dir = Math.abs(dx2) > Math.abs(dy2) ? (dx2 < 0 ? "left" : "right") : (dy2 < 0 ? "up" : "down");
              st.x = nx; st.y = ny; st.walking = true;
              this.sendBot(b.id, { t: "bot_move", id: b.id, x: nx, y: ny, d: st.dir, w: 1 });
            }
          } else if (st.walking) {
            st.walking = false;
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
          }
          continue;
        }
        /* 달구집이 있으면 가끔 들어가 한 바퀴 돌고 머리를 내밀어 쉰다 (집 앞 빈 자리까지 걷는다) */
        const house = furn.filter((f) => f.type === 'doghouse')[0];
        if (house && Math.random() < 0.03) {
          const hSpot = this.freeNear(house.x, house.y - 34, furn, 60);
          if (hSpot) { st.go = { x: hSpot.x, y: hSpot.y, house: 1 }; continue; }
        }
      }
      /* v36 : 코코 — 다실 풀잎(🍀) 놀이터에서 놀고, 먹이를 주면 그 잎 위로 올라가 먹는다 */
      if (art === "koko") {
        const nowK = Date.now();
        const leaf = furn.filter((f) => f.type === "leaf_park")[0];
        /* 먹는 중 : 제자리 */
        if (st.eatUntil && nowK < st.eatUntil) { st.walking = false; continue; }
        if (st.eatUntil && nowK >= st.eatUntil) {
          st.eatUntil = 0;
          st.perchUntil = Math.max(Number(st.perchUntil) || 0, nowK + 2500);
          this.sendBot(b.id, { t: "pet_state", id: b.id, eat: 0, perch: st.perchUntil > nowK ? 1 : 0 });
        }
        /* 풀잎 위에서 쉬는 중 : 제자리 */
        if (st.perchUntil && nowK < st.perchUntil) { st.walking = false; continue; }
        if (st.perchUntil && nowK >= st.perchUntil) {
          st.perchUntil = 0;
          if (st.leaf) {
            /* 풀잎에서 사뿐 내려온다 */
            this.botPlace(st, st.leaf.x, st.leaf.y + 34);
            st.walking = false;
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
            st.leaf = null;
          }
          this.sendBot(b.id, { t: "pet_state", id: b.id, perch: 0, eat: 0 });
          st.nextAt = nowK + 400 + Math.random() * 900;
        }
        if (st.go) {
          const dxk = st.go.x - st.x, dyk = st.go.y - st.y,
            dk = Math.hypot(dxk, dyk);
          if (dk < 20) {
            const goal = st.go;
            st.go = null; st.walking = false;
            if (goal.leaf && leaf) {
              /* 풀잎 위로 올라간다 — 화분 위에 앉은 모습으로 그린다 */
              st.leaf = { x: leaf.x, y: leaf.y };
              this.botPlace(st, leaf.x, leaf.y + 2);
              this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
              this.sendBot(b.id, { t: "pet_state", id: b.id, perch: 1 });
            }
            if (goal.feed) {
              st.eatUntil = nowK + 9000;
              st.feedCoolUntil = nowK + 9000 + PET_FEED_COOL;
              this.sendBot(b.id, { t: "pet_state", id: b.id, eat: 1, perch: goal.leaf ? 1 : 0 });
              this.petHappy(b.id, "koko", st.feedFood || "먹이", st.feedBy || "");
              st.feedFood = "";
            } else if (goal.leaf) {
              st.perchUntil = nowK + 11000 + Math.random() * 5000;
              this.sendBot(b.id, { t: "bot_say", id: b.id, txt: "낫 낫! (풀잎 위는 폭신폭신해~)" });
            } else {
              st.nextAt = nowK + 1000 + Math.random() * 1600;
            }
            continue;
          }
          const step = Math.min(dk, 52 * dt);
          const uxk = dxk / dk, uyk = dyk / dk;
          let nx = st.x, ny = st.y, moved = false;
          for (const [tx3, ty3] of [[st.x + uxk * step, st.y + uyk * step], [st.x + uxk * step, st.y], [st.x, st.y + uyk * step]]) {
            if (this.freeSpot(tx3, ty3, furn)) { nx = tx3; ny = ty3; moved = true; break; }
          }
          if (moved) {
            st.dir = Math.abs(dxk) > Math.abs(dyk) ? (dxk < 0 ? "left" : "right") : (dyk < 0 ? "up" : "down");
            this.botPlace(st, nx, ny);
            st.walking = true;
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: nx, y: ny, d: st.dir, w: 1 });
          } else {
            st.go = null; st.walking = false;
            this.botPlace(st, st.x, st.y);
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
          }
          continue;
        }
        /* 풀잎이 있으면 그 둘레에서 놀거나, 가끔 잎 위로 올라간다 */
        if (leaf && now >= (Number(st.nextAt) || 0) && !st.nextTarget) {
          const r = Math.random();
          if (r < 0.20) { st.go = { x: leaf.x, y: leaf.y + 34, leaf: 1 }; continue; }
          if (r < 0.72) {
            const ax = leaf.x + (Math.random() * 130 - 65), ay = leaf.y + 16 + Math.random() * 54;
            const freespot = this.freeSpot(ax, ay, furn) && this.pathFree(st.x, st.y, ax, ay, furn);
            if (freespot) { st.go = { x: ax, y: ay }; continue; }
          }
        }
      }
      const host = humans.length ? humans[Math.floor(Math.random() * humans.length)] : null;
      const speed = art === "soot" ? 54 : art === "noface" ? 26 : 44;
      /* 걷는 중 : 서버도 같은 속도로 전진 (클라이언트는 목적지까지 이어서 걷는다) */
      if (st.walking) {
        const dx = st.tx - st.x, dy = st.ty - st.y, d = Math.hypot(dx, dy);
        if (now >= st.legEndAt || d < 3) {
          st.x = st.tx; st.y = st.ty; st.walking = false;
          this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
          /* 도착 : 잠깐 쉬었다가(장거리는 짧게, 단거리는 길게) 다음 걸음을 예약 */
          const rest = st.stride === "far" ? 1200 + Math.random() * 2600 : 3200 + Math.random() * 5800;
          this.scheduleNext(b, st, furn, host, speed, now, rest);
        } else {
          const step = Math.min(d, speed * dt);
          const nx = st.x + dx / d * step, ny = st.y + dy / d * step;
          if (this.freeSpot(nx, ny, furn)) {
            st.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
            st.x = nx; st.y = ny;
          } else {
            /* 막히면 이번 걸음은 접고 잠깐 뒤 새 목표 */
            st.walking = false;
            this.scheduleNext(b, st, furn, host, speed, now, 420 + Math.random() * 700);
            this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 0 });
          }
        }
        continue;
      }
      /* 아직 내 출발 시각 전 (캐릭터마다 박자가 다르다) */
      if (st.nextAt && now < st.nextAt) continue;
      /* 구경이 끝났거나 아직 계획이 없다 : 다음 행동을 잡는다 */
      if (!st.nextTarget) {
        this.scheduleNext(b, st, furn, host, speed, now, 200 + Math.random() * 900);
        continue;
      }
      /* 예약한 걸음 출발 */
      st.tx = st.nextTarget.x; st.ty = st.nextTarget.y;
      st.nextTarget = null;
      st.walking = true;
      st.legEndAt = Math.max(now, st.nextAt) + Math.hypot(st.tx - st.x, st.ty - st.y) / speed * 1000;
      /* 출발 알림 : 목적지는 이미 예약 메시지로 갔으므로 위치를 되돌리지 않는다 */
      this.sendBot(b.id, { t: "bot_move", id: b.id, x: st.x, y: st.y, d: st.dir, w: 1, gx: st.tx, gy: st.ty, dl: 0 });
    }
  }

  /* ── v16 : 필드 설정 (하쿠 [관리] → [🌉 필드]) ──
     world_meta('field_rules') 에 저장 — 재배포·재시작 후에도 유지된다. */
  fieldRules() {
    /* v17 : 0.8초 틱에서 world_meta 를 읽지 않도록 메모리 사본을 둔다 */
    if (this._frCache) return this._frCache;
    let saved = null;
    try {
      const row = this.sql().exec("SELECT v FROM world_meta WHERE k = 'field_rules'").toArray()[0];
      if (row && row.v) saved = JSON.parse(row.v);
    } catch (e) { saved = null; }
    const D = FIELD_DEFAULT;
    const base = saved && typeof saved === 'object' ? saved : {};
    const num = (v, d, lo, hi) => {
      const n = Math.floor(Number(v));
      if (!Number.isFinite(n)) return d;
      return Math.max(lo, Math.min(hi, n));
    };
    const sk = base.skills && typeof base.skills === 'object' ? base.skills : {};
    const one = (id, d) => {
      const o = sk[id] && typeof sk[id] === 'object' ? sk[id] : {};
      /* v24 : 필드스킬은 무조건 1회 사용으로 고정 (예전 count 값은 무시) */
      return { price: num(o.price, d.price, 0, 999999), count: 1, show: num(o.show, d.show === undefined ? 1 : d.show, 0, 1) };
    };
    const col = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d);
    const out = { skills: {
      teleport: one('teleport', D.skills.teleport),
      return: one('return', D.skills.return),
      invis: one('invis', D.skills.invis),
      gale: one('gale', D.skills.gale)
    } };
    /* v46 : eliteStarOn·lanternStarOn·lanternStarSec·lanternStarN·lanternStarLife 도 FIELD_BOUNDS 를 통해 자동 반영 */
    for (const k of Object.keys(FIELD_BOUNDS)) {
      const [lo, hi] = FIELD_BOUNDS[k];
      out[k] = num(base[k], D[k], lo, hi);
    }
    for (const k of Object.keys(FIELD_COLORS)) out[k] = col(base[k], D[k]);
    /* v19 : 안전지대 가로만 저장되어 있으면 그 값을 쓰고, 세로는 v22 부터 0.6 으로 자동 */
    if (base.safeRx === undefined && base.safeR !== undefined) out.safeRx = out.safeR;
    /* v20 : 예전 단일 탐지 반지름(monDetect·bossDetect)만 저장돼 있으면 가로가 그 값을 이어받는다 */
    if (base.monDetectRx === undefined) out.monDetectRx = out.monDetect;
    if (base.bossDetectRx === undefined) out.bossDetectRx = out.bossDetect;
    /* v22 : 모든 원/타원 — 가로만 정하고 세로는 250:150(1:0.6) 으로 자동 (DB 에 예전 세로값이 있어도 덮어쓴다) */
    out.safeRy = ellRy(out.safeRx);
    out.monDetectRy = ellRy(out.monDetectRx);
    out.bossDetectRy = ellRy(out.bossDetectRx);
    /* v44 : 초롱 귀신 탐지 세로(0.6 비율) · 쿨타임(0.1초 단위) */
    out.lanternDetectRy = ellRy(out.lanternDetectRx);
    out.lanternCoolSec = dec1(base.lanternCoolSec, D.lanternCoolSec, 0.1, 999999);
    out.dogRy = ellRy(out.dogRange);
    /* v22 : 달구가 짖을 몬스터 종류 — 레지스트리(MONSTER_KINDS) 순서 그대로 저장·전달 */
    out.dogBarkKinds = {};
    const barkSrc = (base.dogBarkKinds && typeof base.dogBarkKinds === 'object') ? base.dogBarkKinds : {};
    for (const k of MONSTER_KINDS) out.dogBarkKinds[k.id] = num(barkSrc[k.id], (D.dogBarkKinds && D.dogBarkKinds[k.id]) || 0, 0, 1);
    /* v26 : 달구 레벨별 수치(별·속도·범위) — 9개(별)·10개(속도·범위)를 기본값으로 채워 둔다 */
    const arrN = (v, d, lo, hi) => d.map((dv, i) => {
      const n = Math.floor(Number(Array.isArray(v) ? v[i] : NaN));
      return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dv;
    });
    out.dogLvCost = arrN(base.dogLvCost, D.dogLvCost, 1, 999999);
    out.dogLvSpeed = arrN(base.dogLvSpeed, D.dogLvSpeed, 1, 999999);
    out.dogLvRange = arrN(base.dogLvRange, D.dogLvRange, 1, 999999);
    out.dogLvMax = out.dogLvSpeed.length;
    /* v25 : 종류별 탐지 테두리 표시 — 기본 ON, 레지스트리 순서대로 저장·전달 */
    out.detectRingKinds = {};
    const rkSrc = (base.detectRingKinds && typeof base.detectRingKinds === 'object') ? base.detectRingKinds : {};
    for (const k of MONSTER_KINDS) out.detectRingKinds[k.id] = num(rkSrc[k.id], (D.detectRingKinds && D.detectRingKinds[k.id]) === undefined ? 1 : D.detectRingKinds[k.id], 0, 1);
    /* v20 : 낙뢰 차오름 시간은 소수점 1자리까지 (0.5 ~ 10.0초) */
    out.bossChargeSec = dec1(base.bossChargeSec, D.bossChargeSec, 0.1, 999999);
    /* v24 : 축지법 속도 배율은 소수점 1자리까지 (1.1 ~ 5.0배) */
    out.galeSpeed = dec1(base.galeSpeed, D.galeSpeed, GALE_SPEED_MIN, GALE_SPEED_MAX);
    /* 판정·요괴 진입·별 생성이 모두 이 타원을 본다 */
    applySafeGeom(out.safeRx, out.safeRy);
    this._frCache = out;
    return out;
  }
  fieldRulesSet(r) {
    const R = this.fieldRules();
    const src = r && typeof r === 'object' ? r : {};
    const num = (v, d, lo, hi) => {
      const n = Math.floor(Number(v));
      if (!Number.isFinite(n)) return d;
      return Math.max(lo, Math.min(hi, n));
    };
    const next = {};
    /* v46 : eliteStarOn·lanternStarOn·lanternStarSec·lanternStarN·lanternStarLife 도 FIELD_BOUNDS 를 통해 자동 저장 */
    for (const k of Object.keys(FIELD_BOUNDS)) {
      const [lo, hi] = FIELD_BOUNDS[k];
      next[k] = num(src[k], R[k], lo, hi);
    }
    const sk = src.skills && typeof src.skills === 'object' ? src.skills : {};
    const one = (id) => {
      const o = sk[id] && typeof sk[id] === 'object' ? sk[id] : {};
      const d = R.skills[id] || { price: 0, count: 1, show: 1 };
      /* v24 : 필드스킬은 무조건 1회 사용으로 고정 */
      return { price: num(o.price, d.price, 0, 999999), count: 1, show: num(o.show, d.show === undefined ? 1 : d.show, 0, 1) };
    };
    next.skills = { teleport: one('teleport'), return: one('return'), invis: one('invis'), gale: one('gale') };
    const col = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d);
    for (const k of Object.keys(FIELD_COLORS)) next[k] = col(src[k], R[k]);
    next.bossChargeSec = dec1(src.bossChargeSec, R.bossChargeSec, 0.1, 999999);
    next.galeSpeed = dec1(src.galeSpeed, R.galeSpeed, GALE_SPEED_MIN, GALE_SPEED_MAX);
    /* v22 : 세로는 저장하지 않는다 — 가로에서 0.6 으로 다시 계산해 넣는다 */
    next.safeRy = ellRy(next.safeRx);
    next.monDetectRy = ellRy(next.monDetectRx);
    next.bossDetectRy = ellRy(next.bossDetectRx);
    /* v44 : 초롱 귀신 탐지 세로(0.6 비율) · 쿨타임(0.1초 단위) */
    next.lanternDetectRy = ellRy(next.lanternDetectRx);
    next.lanternCoolSec = dec1(src.lanternCoolSec, R.lanternCoolSec, 0.1, 999999);
    next.dogRy = ellRy(next.dogRange);
    /* v26 : 달구 레벨 수치 — 배열이면 그대로, 아니면 지금 값을 유지한다 */
    const arrKeep = (v, cur, d, lo, hi) => d.map((dv, i) => {
      const n = Math.floor(Number(Array.isArray(v) ? v[i] : NaN));
      if (Number.isFinite(n)) return Math.max(lo, Math.min(hi, n));
      const c = Math.floor(Number(Array.isArray(cur) ? cur[i] : NaN));
      return Number.isFinite(c) ? c : dv;
    });
    next.dogLvCost = arrKeep(src.dogLvCost, R.dogLvCost, FIELD_DEFAULT.dogLvCost, 1, 999999);
    next.dogLvSpeed = arrKeep(src.dogLvSpeed, R.dogLvSpeed, FIELD_DEFAULT.dogLvSpeed, 1, 999999);
    next.dogLvRange = arrKeep(src.dogLvRange, R.dogLvRange, FIELD_DEFAULT.dogLvRange, 1, 999999);
    next.dogBarkKinds = {};
    const barkSrc = (src.dogBarkKinds && typeof src.dogBarkKinds === 'object') ? src.dogBarkKinds : null;
    for (const k of MONSTER_KINDS) {
      const d = (R.dogBarkKinds && R.dogBarkKinds[k.id]) || 0;
      next.dogBarkKinds[k.id] = barkSrc ? num(barkSrc[k.id], d, 0, 1) : d;
    }
    /* v25 : MONSTER_KINDS 종류별 탐지 테두리 표시 */
    next.detectRingKinds = {};
    const rkSrc = (src.detectRingKinds && typeof src.detectRingKinds === 'object') ? src.detectRingKinds : null;
    for (const k of MONSTER_KINDS) {
      const d = (R.detectRingKinds && R.detectRingKinds[k.id] === undefined) ? 1 : Number((R.detectRingKinds || {})[k.id] === undefined ? 1 : R.detectRingKinds[k.id]);
      next.detectRingKinds[k.id] = rkSrc ? num(rkSrc[k.id], d, 0, 1) : d;
    }
    this.sql().exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('field_rules', ?)", JSON.stringify(next));
    /* 메모리 사본을 버리고, 몬스터 수·탐지 범위가 바뀌었을 수 있으니 다시 배치한다 */
    this._frCache = null;
    this.yokai = null; this.elites = null;
    this.lanterns = null; this.lanternShots = [];
    /* v18 : 안전지대·시야가 바뀌면 몬스터 자리 후보(권역)도 다시 계산한다 */
    this._fzSpots = null;
    return this.fieldRules();
  }
  fieldPayload() {
    return { t: 'field_rules', rules: this.fieldRules(), stats: this.fieldStats() };
  }
  fieldStats() {
    const live = this.starLiveOut();
    const list = Array.isArray(this.yokai) ? this.yokai : [];
    return { mon: list.filter((y) => y.kind !== 'elite' && y.kind !== 'boss').length, live, elite: (this.elites || []).length, boss: (this.elites || []).length, lantern: (this.lanterns || []).length };
  }

  /* ── v16 : 필드 몬스터 — 서버가 좌표를 계산해 모두에게 같은 위치를 보낸다 ──
     DB 에는 쓰지 않는다 (메모리 + 웹소켓만). 사람이 필드에 없으면 놀린다. */
  fieldFree(x, y, r) {
    const hw = r || 13, hh = (r || 13) * 0.62;
    if (x < OUT.minX + hw || x > OUT.maxX - hw || y < OUT.minY || y > OUT.maxY) return false;
    for (const s of OUT_SOLIDS) {
      if (x + hw > s.x && x - hw < s.x + s.w && y + hh > s.y && y - hh < s.y + s.h) return false;
    }
    return true;
  }
  inFieldSafe(x, y, pad) {
    /* v19 : 클라이언트(inSafeZone)와 똑같은 타원 판정 — 화면의 결계 밖은 안전하지 않다 */
    const S = OUT_SAFE;
    const p2 = pad || 0;
    const rx = (S.rx || S.r) + p2, ry = (S.ry || S.r) + p2;
    const nx = (x - S.cx) / rx, ny = (y - S.cy) / ry;
    return nx * nx + ny * ny < 1;
  }
  /* v20 : 안전지대 요괴 접근 금지 여백 — 요괴 쪽 판정은 항상 이 여백을 더한 타원을 쓴다 */
  yokaiPad(extra) {
    const b = Number(this.fieldRules().safeYokaiBuffer) || 0;
    return Math.max(b, extra || 0);
  }
  /* v20 : 어쩌다 타원 안으로 들어온 요괴는 경계 밖으로 밀어낸다 (여백 0이면 결계 경계까지) */
  yokaiPushOut(y) {
    const S = OUT_SAFE;
    const b = Number(this.fieldRules().safeYokaiBuffer) || 0;
    const rx = (S.rx || S.r) + b, ry = (S.ry || S.r) + b;
    if (rx <= 0 || ry <= 0) return false;
    const nx = (y.x - S.cx) / rx, ny = (y.y - S.cy) / ry;
    const d = Math.hypot(nx, ny);
    if (d >= 1) return false;
    if (d < 1e-4) { y.x = S.cx; y.y = S.cy + ry * 1.02; return true; }
    y.x = S.cx + (nx / d) * rx * 1.02;
    y.y = S.cy + (ny / d) * ry * 1.02;
    return true;
  }
  outHumans() {
    /* v17 : 필드 인원·좌표를 메모리에서 바로 (DB 읽기 없음) */
    const out = [];
    for (const nick of this.outNicks()) {
      const live = this.posLive.get(nick);
      if (live) out.push({ nick, x: live.x, y: live.y });
    }
    return out;
  }
  fieldZoneSpots(zi) {
    if (!this._fzSpots) this._fzSpots = [];
    if (this._fzSpots[zi]) return this._fzSpots[zi];
    /* v24(12) : 상단 옛 강·연못 자리까지 몬스터 출현 구역에 포함 */
    const zones = FIELD_ZONES;
    const z = zones[((zi % zones.length) + zones.length) % zones.length];
    const arr = [];
    for (let x = z.x0; x <= z.x1; x += 64) {
      for (let y = z.y0; y <= z.y1; y += 64) {
        if (this.fieldFree(x, y, 15) && !this.inFieldSafe(x, y, this.yokaiPad(30))) arr.push([x, y]);
      }
    }
    this._fzSpots[zi] = arr;
    return arr;
  }
  /* v35 : 필드 구역 순서 — 배치 한 판마다 한 번 섞어 쓰고, 새 판이면 다시 섞는다.
     예전에는 `i % FIELD_ZONES.length` 로 늘 같은 순서(서→북서→북동→동→남)에 차례로 놓여
     재입장해도 같은 자리 패턴이 반복됐다. */
  fieldZoneOrder() {
    const n = FIELD_ZONES.length;
    if (!Array.isArray(this._zoneOrder) || this._zoneOrder.length !== n) {
      const ord = [];
      for (let i = 0; i < n; i++) ord.push(i);
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = ord[i]; ord[i] = ord[j]; ord[j] = t;
      }
      this._zoneOrder = ord;
    }
    return this._zoneOrder;
  }
  /* v35 : 구역 사각형 안의 '걸을 수 있고 안전지대 밖' 랜덤 좌표 (연속값 — 격자에 붙지 않는다) */
  zoneRandSpot(zi, pad, rad) {
    const n = FIELD_ZONES.length;
    const z = FIELD_ZONES[((zi % n) + n) % n];
    if (!z) return null;
    const x = Math.round(z.x0 + Math.random() * (z.x1 - z.x0));
    const y = Math.round(z.y0 + Math.random() * (z.y1 - z.y0));
    if (!this.fieldFree(x, y, rad || 15)) return null;
    if (this.inFieldSafe(x, y, this.yokaiPad(pad))) return null;
    return { x, y };
  }
  /* v35 : 구역 자리가 다 찼을 때 쓰는 마지막 폴백 — 필드 전체에서 '걸을 수 있고 안전지대 밖' 랜덤 좌표.
     (예전에는 안전지대 안인 OUT_ENTRY 앞자리로 떨어뜨려 결계 안에 요괴가 서기도 했다.) */
  /* v39 : 맵 크기에 비례한 가장자리 여백 — '가장 먼 자리'만 고르면 모서리·구석으로
     몰리므로, 후보 자체를 안쪽에서 뽑는다. 맵이 커지면 여백도 함께 커진다. */
  fieldInset(scale) {
    const w = Math.max(1, OUT.maxX - OUT.minX), h = Math.max(1, OUT.maxY - OUT.minY);
    const s = Math.max(0, Number(scale) || 0);
    return {
      x: Math.round(Math.max(120, Math.min(w * 0.24, w * 0.10 * s))),
      y: Math.round(Math.max(90, Math.min(h * 0.30, h * 0.15 * s)))
    };
  }
  fieldEdgeDist(p) {
    return Math.min(p.x - OUT.minX, OUT.maxX - p.x, p.y - OUT.minY, OUT.maxY - p.y);
  }
  fieldRandSpot(pad, rad, insetScale) {
    const ins = insetScale ? this.fieldInset(insetScale) : { x: 40, y: 40 };
    const x = Math.round(OUT.minX + ins.x + Math.random() * Math.max(1, OUT.maxX - OUT.minX - ins.x * 2));
    const y = Math.round(OUT.minY + ins.y + Math.random() * Math.max(1, OUT.maxY - OUT.minY - ins.y * 2));
    if (!this.fieldFree(x, y, rad || 15)) return null;
    if (this.inFieldSafe(x, y, this.yokaiPad(pad))) return null;
    return { x, y };
  }
  /* v35 : 후보 한 점에서 가장 가까운 기존 자리까지의 거리 */
  spotGap(p, taken) {
    let md = 1e9;
    for (const o of taken) {
      const ox = (o && o.x !== undefined) ? o.x : (o ? o[0] : 0);
      const oy = (o && o.y !== undefined) ? o.y : (o ? o[1] : 0);
      const d = Math.hypot(ox - p.x, oy - p.y);
      if (d < md) md = d;
    }
    return md;
  }
  /* v37 : 맵 크기와 마릿수에 비례한 목표 간격 — 맵이 넓어지면 간격도 넓어지고,
     좁아지거나 마릿수가 많으면 그만큼 좁아진다. */
  spreadGap(count, factor) {
    const area = Math.max(1, (OUT.maxX - OUT.minX) * (OUT.maxY - OUT.minY));
    const ideal = Math.sqrt(area / Math.max(1, count || 1));
    return Math.max(70, Math.round(ideal * (factor || 0.55)));
  }
  /* v37 : 후보를 여러 개 뽑아 이미 놓인 것들과 가장 멀리 떨어진 자리를 고른다.
     매번 같은 모서리로만 몰리지 않게, 최고 간격의 85% 이상인 후보들 중에서는 랜덤으로 골라
     들어갈 때마다 위치가 달라진다. gaps 는 목표 간격부터 점점 완화되는 목록이다. */
  spreadPick(pick, taken, gaps, tries, edgeCap) {
    const cands = [];
    const total = Math.max(tries || 32, 48);
    const gap0 = gaps && gaps.length ? gaps[0] : 0;
    for (let k = 0; k < total; k++) {
      const c = pick();
      if (!c) continue;
      const md = this.spotGap(c, taken);
      /* v39 : 목표 간격을 넘긴 뒤에는 더 멀리 가는 것보다 가장자리에서 떨어진 자리를
         우대한다. 안 그러면 가장 먼 자리가 늘 구석이라 정예가 구석에 박힌다. */
      const score = edgeCap
        ? Math.min(md, gap0 * 1.15) + Math.min(this.fieldEdgeDist(c), edgeCap) * 0.45
        : md;
      cands.push({ c, md, score });
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.score - a.score);
    const bestD = cands[0].score;
    const floor = edgeCap ? bestD * 0.85 : Math.max(bestD * 0.85, Math.min(gap0, bestD));
    const pool = cands.filter((o) => o.score >= floor);
    return pool[Math.floor(Math.random() * pool.length)].c;
  }
  /* v41 : 동적 구역 분할 — 테두리 컷 없이 이동 가능 영역 전체를 나눈다.
     마릿수·별 개수와 맵 가로세로 비에서 행 수와 행별 구역 수를 자동 계산하므로
     8마리면 4열×2행, 16마리면 6/5/5, 맵 크기가 바뀌어도 같은 규칙으로 퍼진다.
     구역 수는 정확히 count 개라 빈 구역이 생기지 않고, 행마다 폭을 나눠
     필드 전체(하단 밴드 포함)를 빠짐없이 덮는다. */
  layoutZones(count) {
    const w = OUT.maxX - OUT.minX, h = OUT.maxY - OUT.minY;
    const n = Math.max(1, Math.floor(count) || 1);
    const aspect = w / Math.max(1, h);
    const colsT = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * aspect / 1.5))));
    const rows = Math.max(1, Math.min(n, Math.round(n / colsT)));
    const base = Math.floor(n / rows), rem = n % rows;
    const zones = [];
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const cols = base + (r < rem ? 1 : 0);
      const y0 = OUT.minY + h * r / rows, y1 = OUT.minY + h * (r + 1) / rows;
      for (let c = 0; c < cols; c++) {
        const x0 = OUT.minX + w * c / cols, x1 = OUT.minX + w * (c + 1) / cols;
        zones.push({ x0, x1, y0, y1, col: c, row: r, cols, rows, cw: x1 - x0, ch: y1 - y0, idx: idx++ });
      }
    }
    return zones;
  }
  spreadCells(count) { return this.layoutZones(count); }
  cellIndexOf(pt, cells) {
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (pt.x >= c.x0 && pt.x < c.x1 && pt.y >= c.y0 && pt.y < c.y1) return i;
    }
    let bi = 0, bd = 1e18;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i], d = Math.hypot((c.x0 + c.x1) / 2 - pt.x, (c.y0 + c.y1) / 2 - pt.y);
      if (d < bd) { bd = d; bi = i; }
    }
    return bi;
  }
  shuffleArr(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  /* 이동 가능 영역 샘플 — 커버리지(빈틈 반경) 계산 기준. 맵 크기에 비례한 간격. */
  walkSamples() {
    const key = OUT.minX + "," + OUT.maxX + "," + OUT.minY + "," + OUT.maxY;
    if (this._walkSamples && this._walkKey === key) return this._walkSamples;
    const step = Math.max(36, Math.min(72, Math.round(Math.min(OUT.maxX - OUT.minX, OUT.maxY - OUT.minY) / 24)));
    const pts = [];
    for (let y = OUT.minY + step / 2; y < OUT.maxY; y += step)
      for (let x = OUT.minX + step / 2; x < OUT.maxX; x += step)
        if (this.fieldFree(x, y, 14) && !this.inFieldSafe(x, y, this.yokaiPad(30))) pts.push({ x, y });
    this._walkSamples = pts; this._walkKey = key;
    return pts;
  }
  /* 빈틈 반경: 이동 가능 지점에서 가장 가까운 배치점까지의 최대 거리 */
  coverageGap(pts) {
    if (!pts.length) return null;
    let mx = 0;
    for (const s of this.walkSamples()) {
      let md = 1e9;
      for (const q of pts) { const d = Math.hypot(q.x - s.x, q.y - s.y); if (d < md) md = d; }
      if (md > mx) mx = md;
    }
    return Math.round(mx);
  }
  /* 구역 안에서 자리 고르기 — 후보를 구역 전체에서 뽑고(테두리 제외 없음),
     커버리지 빈틈을 가장 줄이면서 최소 간격을 지키는 후보를 우대한다. */
  zonePick(zone, pad, rad, taken, okFn, minPair) {
    const ok = okFn || ((x, y) => this.fieldFree(x, y, rad || 15) && !this.inFieldSafe(x, y, this.yokaiPad(pad)));
    /* 커버리지는 자기 구역(+반 칸 여유) 샘플만 본다 — 전역으로 재면
       먼 반대쪽 모서리가 지배해 자리가 구역 가장자리로 밀린다. */
    const allSamples = this.walkSamples();
    const samples = allSamples.filter((sm) => sm.x >= zone.x0 - zone.cw * 0.5 && sm.x <= zone.x1 + zone.cw * 0.5 && sm.y >= zone.y0 - zone.ch * 0.5 && sm.y <= zone.y1 + zone.ch * 0.5);
    const baseNear = samples.map((sm) => this.spotGap(sm, taken));
    const gap = minPair || 0;
    let best = null, bestScore = -1e18;
    for (let k = 0; k < 96; k++) {
      const x = Math.round(zone.x0 + Math.random() * Math.max(1, zone.cw));
      const y = Math.round(zone.y0 + Math.random() * Math.max(1, zone.ch));
      if (!ok(x, y)) continue;
      const md = this.spotGap({ x, y }, taken);
      let mx = 0;
      for (let i = 0; i < samples.length; i++) {
        const d = Math.hypot(samples[i].x - x, samples[i].y - y);
        const near = Math.min(baseNear[i], d);
        if (near > mx) mx = near;
      }
      const score = -mx + Math.min(md, Math.max(gap, 1)) * 0.35 - (md < gap ? (gap - md) * 2 : 0) + Math.random() * 24;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    return best;
  }
  cellPick(cell, pad, rad, taken, okFn) { return this.zonePick(cell, pad, rad, taken, okFn, 0); }
  /* 운영 확인용 집계 — 개인정보 없이 마릿수·최소 쌍 거리·사분면 분포만 */
  fieldSpreadStats() {
    try {
      const mons = (this.yokai || []).concat(this.elites || [], this.lanterns || []);
      let stars = [];
      try { stars = this.sql().exec("SELECT x, y FROM stars WHERE taken = 0 AND taken_ts = 0 AND COALESCE(src,'') IN ('out','gold')").toArray(); } catch (e) {}
      const minPair = (pts) => {
        let m = null;
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
          const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
          if (m === null || d < m) m = d;
        }
        return m === null ? null : Math.round(m);
      };
      const quad = (pts) => {
        const q = [0, 0, 0, 0], mx = (OUT.minX + OUT.maxX) / 2, my = (OUT.minY + OUT.maxY) / 2;
        for (const pt of pts) q[(pt.x >= mx ? 1 : 0) + (pt.y >= my ? 2 : 0)]++;
        return q;
      };
      const zoneCounts = (pts, total) => {
        if (!total) return [];
        const zones = this.layoutZones(total), c = zones.map(() => 0);
        for (const pt of pts) c[this.cellIndexOf(pt, zones)]++;
        return c;
      };
      const density330 = (pts) => {
        let mx = 0;
        for (const pt of pts) {
          let n = 0;
          for (const q of pts) if (Math.hypot(q.x - pt.x, q.y - pt.y) <= 330) n++;
          if (n > mx) mx = n;
        }
        return mx;
      };
      const R = this.fieldRules();
      return { mon: (this.yokai || []).length, elite: (this.elites || []).length, lantern: (this.lanterns || []).length, stars: stars.length,
        monMinPair: minPair(mons), starMinPair: minPair(stars), monQuad: quad(mons), starQuad: quad(stars),
        monZones: zoneCounts(mons, Math.max(mons.length, (R.monCount || 0) + (R.bossCount || 0))),
        starZones: zoneCounts(stars, Math.max(stars.length, R.starMax || 0)),
        monMaxGap: this.coverageGap(mons), starMaxGap: this.coverageGap(stars),
        monDensity330: density330(mons), starDensity330: density330(stars) };
    } catch (e) { return null; }
  }

  ensureYokai() {
    const R = this.fieldRules();
    if (!Array.isArray(this.yokai)) this.yokai = [];
    if (!Array.isArray(this.elites)) this.elites = [];
    if (!Array.isArray(this.lanterns)) this.lanterns = [];
    const want = Math.max(0, R.monCount);
    const wantE = Math.max(0, R.bossCount);
    const wantL = Math.max(0, Number(R.lanternCount) || 0);
    const total = Math.max(1, want + wantE + wantL);
    this.yokai = this.yokai.filter((y) => y.kind !== 'boss' && y.kind !== 'elite' && y.kind !== 'lantern');
    this.elites = this.elites.filter((e) => e.kind === 'elite');
    this.lanterns = this.lanterns.filter((e) => e.kind === 'lantern');
    while (this.yokai.length > want) this.yokai.pop();
    while (this.elites.length > wantE) this.elites.pop();
    while (this.lanterns.length > wantL) this.lanterns.pop();
    let id = 0;
    for (const y of this.yokai) y.id = 'y' + (id++);
    let eid = 0;
    for (const e of this.elites) e.id = 'e' + (eid++);
    let lid = 0;
    for (const l of this.lanterns) l.id = 'l' + (lid++);
    if (this.elites.length === 0) this._eliteZoneOrder = null;
    /* v41 : 동적 구역 쿼터 배치 — 구역 수 = 마릿수라 빈 구역이 없고,
       정예는 서로 반대쪽 절반 구역에 강제하며, 구역 안에서는 커버리지와
       최소 간격을 함께 보고 자리를 고른다. 각 몬스터는 자기 구역을 받아
       그 구역 전체를 순찰한다. v44 : 초롱 귀신도 같은 구역 배치를 공유한다. */
    /* v45 : 종류별 전역 분산 — 빈 구역을 고를 때 자기 종류(sameKindHomes)와 가장 멀고
       전체(takenAll)와도 먼 구역을 우선한다. 같은 종류끼리 사분면·전역으로 최대한
       떨어지게 배치하고, 구역 안 자리도 minPair 를 0.68 로 높여 이웃 구역과 붙지 않게 한다. */
    const zones = this.layoutZones(total);
    const minPair = this.spreadGap(total, 0.68);
    const occupied = new Set();
    for (const e of this.elites) { e.zoneIdx = this.cellIndexOf(e.home || e, zones); e.zoneRect = zones[e.zoneIdx]; occupied.add(e.zoneIdx); }
    for (const y of this.yokai) { y.zoneIdx = this.cellIndexOf(y.home || y, zones); y.zoneRect = zones[y.zoneIdx]; occupied.add(y.zoneIdx); }
    for (const l of this.lanterns) { l.zoneIdx = this.cellIndexOf(l.home || l, zones); l.zoneRect = zones[l.zoneIdx]; occupied.add(l.zoneIdx); }
    let freeZones = zones.map((z, i) => i).filter((i) => !occupied.has(i));
    const takenAll = this.elites.map((e) => e.home || { x: e.x, y: e.y })
      .concat(this.yokai.map((y) => y.home || { x: y.x, y: y.y }))
      .concat(this.lanterns.map((l) => l.home || { x: l.x, y: l.y }));
    /* v45 : 후보 구역 중 자기 종류와 가장 멀고 + 전체와도 먼 구역을 고른다 */
    const pickFarZone = (pool, sameKindHomes) => {
      let best = null, bestScore = -1e18;
      for (const i of pool) {
        const c = { x: (zones[i].x0 + zones[i].x1) / 2, y: (zones[i].y0 + zones[i].y1) / 2 };
        const dSame = sameKindHomes.length ? Math.min(4000, this.spotGap(c, sameKindHomes)) : 0;
        const dAll = takenAll.length ? Math.min(4000, this.spotGap(c, takenAll)) : 0;
        const score = dSame * 1.2 + dAll + Math.random() * 120;
        if (score > bestScore) { bestScore = score; best = i; }
      }
      return best;
    };
    const needE = wantE - this.elites.length;
    for (let k = 0; k < needE; k++) {
      const sameE = this.elites.map((e) => e.home || e);
      const zi = pickFarZone(freeZones, sameE);
      freeZones = freeZones.filter((i) => i !== zi);
      const home = (zi !== null && this.zonePick(zones[zi], 80, 26, takenAll, null, minPair))
        || this.eliteAnyHome(takenAll, total) || { x: OUT_BOSS.x, y: OUT_BOSS.y };
      takenAll.push(home);
      this.elites.push({
        id: 'e' + (wantE - needE + k), kind: 'elite', x: home.x, y: home.y, tx: home.x, ty: home.y, dir: 'down', walking: false,
        chase: false, alert: 0, next: 0, home: { x: home.x, y: home.y }, step: Math.random() * 6,
        charge: 0, target: '', strikeAt: 0, zoneIdx: zi, zoneRect: zi !== null ? zones[zi] : null
      });
    }
    /* v45 : 🏮 붉은 초롱 귀신 — 일반 요괴보다 먼저 빈 구역을 잡아 같은 종류끼리 최대한
       떨어지게 배치한다(남은 구역 랜덤 배정으로 몰리던 문제 해결). 부족하면 필드 전역 폴백. */
    const needL = wantL - this.lanterns.length;
    for (let k = 0; k < needL; k++) {
      const sameL = this.lanterns.map((l) => l.home || l);
      const zi = pickFarZone(freeZones, sameL);
      freeZones = freeZones.filter((i) => i !== zi);
      const p = (zi !== null && this.zonePick(zones[zi], 36, 16, takenAll, null, minPair))
        || this.spreadPick(() => this.fieldRandSpot(36, 16, 0.3), takenAll, [90], 96, 200)
        || { x: OUT_ENTRY.x + 260, y: OUT_ENTRY.y - 160 };
      takenAll.push(p);
      this.lanterns.push({
        id: 'l' + (wantL - needL + k), kind: 'lantern', x: p.x, y: p.y, tx: p.x, ty: p.y, dir: 'down', walking: false,
        chase: false, alert: 0, next: 0, stuck: 0, side: k % 2 ? 1 : -1, step: Math.random() * 6,
        home: { x: p.x, y: p.y }, zoneIdx: zi, zoneRect: zi !== null ? zones[zi] : null, target: '', coolAt: 0
      });
    }
    /* v45 : 일반 요괴는 남은 빈 구역에 배치 (minPair 0.68 로 구역 가장자리 붙음 방지) */
    const yokaiZones = this.shuffleArr(freeZones.slice());
    const needY = want - this.yokai.length;
    for (let k = 0; k < needY; k++) {
      const zi = yokaiZones.length ? yokaiZones.shift() : null;
      const p = (zi !== null && this.zonePick(zones[zi], 30, 15, takenAll, null, minPair))
        || this.spreadPick(() => this.fieldRandSpot(30, 15, 0.3), takenAll, [90], 96, 200)
        || { x: OUT_ENTRY.x, y: OUT_ENTRY.y - 200 };
      takenAll.push(p);
      this.yokai.push({ id: 'y' + (want - needY + k), kind: 'mon', zone: -1, x: p.x, y: p.y, tx: p.x, ty: p.y, dir: 'down', walking: false, chase: false, alert: 0, next: 0, stuck: 0, side: k % 2 ? 1 : -1, step: Math.random() * 6, home: { x: p.x, y: p.y }, zoneIdx: zi, zoneRect: zi !== null ? zones[zi] : null });
    }
    return this.yokai;
  }
  /* v39 : 정예 자리 — 맵 크기에 비례한 안쪽 여백 안에서, 일반 요괴·다른 정예와
     간격을 지키며 고른다 (구역 고정 없음, 구석 회피). */
  eliteHomePick(idx, taken, total) {
    const gapE = this.spreadGap(Math.max(1, total || taken.length + 1), 0.7);
    return this.spreadPick(() => this.fieldRandSpot(80, 26, 1), taken, [gapE, gapE * 0.6], 128, gapE);
  }
  /* 안쪽 후보에서 못 찾았을 때의 폴백 — 여백을 줄이되 가장자리 우대는 유지한다 */
  eliteAnyHome(taken, total) {
    const gapE = this.spreadGap(Math.max(1, total || taken.length + 1), 0.7);
    return this.spreadPick(() => this.fieldRandSpot(80, 26, 0.45), taken, [gapE * 0.6, 90], 128, gapE * 0.7);
  }
  /* v39 : 순찰 목표 후보 채점 — 다른 요괴·정예의 현재 자리와 순찰 목표, 정예 홈을
     모두 피하고, 가장자리에서도 떨어진 자리를 우대한다. */
  patrolPick(y, cands, gap) {
    const others = [];
    for (const o of (this.yokai || []).concat(this.elites || [], this.lanterns || [])) {
      if (o === y) continue;
      others.push({ x: o.x, y: o.y });
      if (o.tx !== undefined && o.ty !== undefined) others.push({ x: o.tx, y: o.ty });
      if (o.home) others.push(o.home);
    }
    const scored = cands.map((c) => ({
      c,
      score: Math.min(this.spotGap(c, others), gap) + Math.min(this.fieldEdgeDist(c), gap * 0.7) * 0.35
    })).sort((a, b) => b.score - a.score);
    if (!scored.length) return null;
    const pool = scored.filter((o) => o.score >= scored[0].score * 0.85);
    return pool[Math.floor(Math.random() * pool.length)].c;
  }
  yokaiPickTarget(y) {
    const total = Math.max(1, (this.yokai || []).length + (this.elites || []).length + (this.lanterns || []).length);
    const elite = y.kind === 'boss' || y.kind === 'elite' || y.kind === 'lantern';
    if (!y.zoneRect) {
      const zones = this.layoutZones(total);
      y.zoneIdx = this.cellIndexOf(y.home || y, zones);
      y.zoneRect = zones[y.zoneIdx];
    }
    if (!y.home) y.home = { x: y.x, y: y.y };
    /* v41 : 좁은 원판 순찰 폐기 — 맡은 구역 전체(이동 가능 영역)에서 목표를 뽑고,
       다른 몬스터와 멀고 지금 자리에서도 떨어진 곳(오래 빈 쪽)을 우대한다. */
    const z = y.zoneRect;
    const gap = this.spreadGap(total, elite ? 0.7 : 0.55);
    const cands = [];
    for (let i = 0; i < 80; i++) {
      const c = { x: Math.round(z.x0 + Math.random() * Math.max(1, z.cw)), y: Math.round(z.y0 + Math.random() * Math.max(1, z.ch)) };
      if (!this.fieldFree(c.x, c.y, elite ? 18 : 15)) continue;
      if (this.inFieldSafe(c.x, c.y, this.yokaiPad(elite ? 40 : 30))) continue;
      cands.push(c);
    }
    const others = [];
    for (const o of (this.yokai || []).concat(this.elites || [], this.lanterns || [])) {
      if (o === y) continue;
      others.push({ x: o.x, y: o.y });
      if (o.tx !== undefined && o.ty !== undefined) others.push({ x: o.tx, y: o.ty });
    }
    const scored = cands.map((c) => ({
      c,
      score: Math.min(this.spotGap(c, others), gap) + Math.min(Math.hypot(c.x - y.x, c.y - y.y), gap) * 0.4 + Math.random() * 30
    })).sort((a2, b2) => b2.score - a2.score);
    if (scored.length) {
      const pool = scored.filter((o) => o.score >= scored[0].score * 0.85);
      const c = pool[Math.floor(Math.random() * pool.length)].c;
      y.tx = c.x; y.ty = c.y;
      y.next = Date.now() + (elite ? 3200 : 2600) + Math.random() * 4200;
      return;
    }
    y.next = Date.now() + 2200;
  }
  tickYokai(dt) {
    const R = this.fieldRules();
    const humans = this.outHumans();
    this.ensureYokai();
    const now = Date.now();
    /* v27(15) : 정예 보너스 별 — 정해진 주기마다 정예 몸에서 튀어나오고, 시간이 지나면 사라진다 */
    try { this.bonusTick(now); } catch (e) {}
    const all = this.yokai.concat(this.elites || [], this.lanterns || []);
    /* 투명 상태인 사람은 몬스터가 보지 못한다 */
    const visible = humans.filter((h) => !(this.invis && this.invis[h.nick] > now));
    /* v17 : 지금 '나를 보고 있는' 사람 목록 (투명 버튼 활성 조건에 쓴다) */
    const spotted = new Set();
    /* v41 : 1인 동시 추격 상한 — v45 : 종류를 합친 공통 chaseCount 로 '플레이어 1명당 최대
       CHASE_CAP(2)마리'까지만 추격한다. 정예·일반·초롱 귀신이 같은 chaseCount 맵을 공유하므로
       이미 2마리가 추격 중이면 나머지(초롱 포함)는 추격하지 않고 순찰을 유지한다.
       리시는 자기 구역 + 동적 여백으로 축소한다. */
    const chaseAssign = new Map();
    const chaseCount = new Map();
    {
      const zonePad = (y) => y.zoneRect ? Math.max(50, Math.min(140, Math.min(y.zoneRect.cw, y.zoneRect.ch) * 0.16)) : this.spreadGap(Math.max(1, all.length), 0.5);
      const inLeash = (y, pt) => {
        if (!y.zoneRect) return Math.hypot(y.x - (y.home ? y.home.x : y.x), y.y - (y.home ? y.home.y : y.y)) <= this.spreadGap(Math.max(1, all.length), 0.8);
        const z = y.zoneRect, pad = zonePad(y);
        return y.x >= z.x0 - pad && y.x <= z.x1 + pad && y.y >= z.y0 - pad && y.y <= z.y1 + pad
          && pt.x >= z.x0 - pad && pt.x <= z.x1 + pad && pt.y >= z.y0 - pad && pt.y <= z.y1 + pad;
      };
      for (const h of visible) {
        if (this.inFieldSafe(h.x, h.y, 0)) continue;
        const cand = [];
        for (const y of all) {
          if (y.kind === 'lantern') continue;   /* v44 : 초롱 귀신은 tickLanterns 에서 같은 chaseCount 를 보고 추격한다 */
          if (y.fleeUntil && now < y.fleeUntil) continue;
          const elite = y.kind === 'boss' || y.kind === 'elite';
          const rx = Math.max(1, (elite ? R.bossDetectRx : R.monDetectRx) || (elite ? R.bossDetect : R.monDetect));
          const ry = Math.max(1, (elite ? R.bossDetectRy : R.monDetectRy) || (elite ? R.bossDetect : R.monDetect));
          const ex = y.x + (elite ? (R.bossDetectOffX || 0) : (R.monDetectOffX || 0));
          const ey = y.y + (elite ? (R.bossDetectOffY || 0) : (R.monDetectOffY || 0));
          const hx = h.x - ex, hy = h.y - ey;
          const nd = (hx * hx) / (rx * rx) + (hy * hy) / (ry * ry);
          if (nd >= 1) continue;
          if (!inLeash(y, h)) continue;
          cand.push({ y, nd });
        }
        /* v45 : 종류를 가리지 않고 가까운 순으로 채우되, 합쳐서 CHASE_CAP(2)마리까지만 추격 */
        cand.sort((a2, b2) => a2.nd - b2.nd);
        for (const c of cand) {
          if ((chaseCount.get(h.nick) || 0) >= CHASE_CAP) break;
          if (chaseAssign.has(c.y)) continue;
          chaseAssign.set(c.y, h);
          chaseCount.set(h.nick, (chaseCount.get(h.nick) || 0) + 1);
        }
      }
    }
    for (const y of all) {
      if (y.kind === 'lantern') continue;   /* v44 : 초롱 귀신은 tickLanterns 전용 로직 */
      const elite = y.kind === 'boss' || y.kind === 'elite';
      /* v20 : 달구에게 짖혀 겁먹은 요괴는 💦 를 띄우고 달구·사람 반대 방향으로 도망간다 (추격·공격 중단) */
      if (y.fleeUntil && now < y.fleeUntil) {
        const src = this.fieldDog || y.fleeFrom || { x: y.x - 1, y: y.y };
        let ax = y.x - src.x, ay = y.y - src.y;
        let ad = Math.hypot(ax, ay);
        if (ad < 1) { ax = -1; ay = 0; ad = 1; }
        const sp = (elite ? R.bossSpeed : R.monSpeed) * 1.7;
        const step = Math.min(sp * Math.max(0.05, dt), 420);
        const nx0 = y.x + ax / ad * step, ny0 = y.y + ay / ad * step;
        if (this.fieldFree(nx0, ny0, 14) && !this.inFieldSafe(nx0, ny0, this.yokaiPad(10))) { y.x = nx0; y.y = ny0; }
        else {
          const px = -ay / ad, py = ax / ad;
          const nx1 = y.x + px * step, ny1 = y.y + py * step;
          const nx2 = y.x - px * step, ny2 = y.y - py * step;
          if (this.fieldFree(nx1, ny1, 14) && !this.inFieldSafe(nx1, ny1, this.yokaiPad(10))) { y.x = nx1; y.y = ny1; }
          else if (this.fieldFree(nx2, ny2, 14) && !this.inFieldSafe(nx2, ny2, this.yokaiPad(10))) { y.x = nx2; y.y = ny2; }
        }
        y.dir = Math.abs(ax) > Math.abs(ay) ? (ax < 0 ? 'left' : 'right') : (ay < 0 ? 'up' : 'down');
        y.walking = true; y.step += dt * 7;
        y.chase = false; y.charge = 0; y.target = '';
        continue;
      }
      /* v20 : 탐지 범위 = 가로 × 세로 타원 (중심 오프셋 적용) — 클라이언트가 그리는 타원과 같은 공식 */
      const rx = Math.max(1, (elite ? R.bossDetectRx : R.monDetectRx) || (elite ? R.bossDetect : R.monDetect));
      const ry = Math.max(1, (elite ? R.bossDetectRy : R.monDetectRy) || (elite ? R.bossDetect : R.monDetect));
      const ex = y.x + (elite ? (R.bossDetectOffX || 0) : (R.monDetectOffX || 0));
      const ey = y.y + (elite ? (R.bossDetectOffY || 0) : (R.monDetectOffY || 0));
      const target = chaseAssign.get(y) || null;
      if (target) spotted.add(target.nick);
      if (target && !y.chase) { y.chase = true; y.alert = now + 1600; }
      else if (!target && y.chase) { y.chase = false; this.yokaiPickTarget(y); }
      if (elite && target) {
        /* v22 : 원거리 카이팅 — 정예는 코앞붙지 않고 사거리(최소 110px ~ 탐지 반경 60%)를 지키며 서서 번개를 모은다 */
        const keep = Math.max(110, Math.min(130, rx * 0.6));
        const ddx = target.x - y.x, ddy = target.y - y.y;
        const d0 = Math.hypot(ddx, ddy) || 1;
        if (d0 < keep - 18) {
          /* 너무 가까움 — 살짝 뒤로 물러난다 */
          y.tx = y.x - (ddx / d0) * 70; y.ty = y.y - (ddy / d0) * 70; y.kite = 1;
        } else if (d0 > keep + 30) {
          /* 아직 먼 — 사거리까지 다가간다 */
          y.tx = target.x; y.ty = target.y; y.kite = 0;
        } else {
          /* v41 : 사거리 안 — 제자리 정지 대신 좌우로 이동하며 차징 (경계 줄서기 방지) */
          const idx2 = parseInt(String(y.id).replace(/\D/g, ''), 10) || 0;
          const side = ((Math.floor(now / 1400) + idx2) % 2) ? 1 : -1;
          y.tx = y.x + (-ddy / d0) * 90 * side; y.ty = y.y + (ddx / d0) * 90 * side; y.kite = 0;
        }
      } else if (y.chase && target) {
        /* v40 : 추격 목표를 사람 몸 한 점이 아니라 개체마다 다른 각도로 벌린다 */
        const idx = parseInt(String(y.id).replace(/\D/g, ''), 10) || 0;
        const ang = idx * 2.39996 + (elite ? 0.7 : 0);
        y.tx = target.x + Math.cos(ang) * 105;
        y.ty = target.y + Math.sin(ang) * 78;
      }
      else if (elite) {
        if (now > y.next || Math.hypot(y.tx - y.x, y.ty - y.y) < 10) this.yokaiPickTarget(y);
      } else if (now > y.next || Math.hypot(y.tx - y.x, y.ty - y.y) < 10) {
        this.yokaiPickTarget(y);
      }
      const sp = elite ? R.bossSpeed : R.monSpeed;
      const rad = elite ? 22 : 14;
      const dx = y.tx - y.x, dy = y.ty - y.y, dd = Math.hypot(dx, dy);
      if (dd > 1) {
        const step = Math.min(dd, sp * dt);
        const ux = dx / dd, uy = dy / dd;
        let nx = y.x + ux * step, ny = y.y + uy * step;
        if (!this.fieldFree(nx, ny, rad) || this.inFieldSafe(nx, ny, this.yokaiPad(10))) {
          const px = -uy, py = ux;
          const opts = [[nx, y.y], [y.x, ny], [y.x + px * step * (y.side || 1), y.y + py * step * (y.side || 1)], [y.x - px * step * (y.side || 1), y.y - py * step * (y.side || 1)]];
          let moved = false;
          for (const [ox, oy] of opts) {
            if (this.fieldFree(ox, oy, 14) && !this.inFieldSafe(ox, oy, this.yokaiPad(10))) { nx = ox; ny = oy; moved = true; break; }
          }
          if (!moved) {
            y.stuck = (y.stuck || 0) + 1;
            y.side = -(y.side || 1);
            if (y.stuck > 4) { y.stuck = 0; this.yokaiPickTarget(y); }
          }
        }
        y.x = nx; y.y = ny;
        y.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
        y.walking = true;
        y.step += dt * 6;
      } else y.walking = false;
      /* 정예 ⚡ 벼락 도깨비 : 발밑 붉은 경고 원이 차오르고, 꽉 차면 붉은 낙뢰 */
      if (elite) {
        if (target) {
          y.target = target.nick;
          /* v20 : 하쿠가 정한 '낙뢰 시간(초)' 동안 정확히 0% → 100% 로 차오른다 */
          y.charge = Math.min(1, (y.charge || 0) + dt / Math.max(0.1, R.bossChargeSec || 2));
          if (y.charge >= 1) {
            y.charge = 0;
            y.strikeAt = now;
            /* v26(2) : 맞은 사람 화면에 '별 -N' 이 또렷이 뜨도록 잃는 별 수를 함께 보낸다 */
            /* v28(20) : 별 공격력 상한 없음 — 최소 1 이상 정수만 보장하고 설정값 그대로 쓴다 */
            const lostN = Math.max(1, Math.floor(Number(R.bossStar) || 1));
            this.outBroadcast({ t: 'elite_strike', id: y.id, x: Math.round(target.x * 10) / 10, y: Math.round(target.y * 10) / 10, nick: target.nick, n: lostN });
            this.fieldDamage(target.nick, lostN, true);
          }
        } else {
          y.target = '';
          y.charge = 0;
        }
      }
    }
    /* v44 : 🏮 붉은 초롱 귀신 — 탐지·추격·불씨 탄환 발사, 그리고 탄환 이동·피격 판정
       v45 : chaseCount 를 넘겨 초롱 귀신도 통합 추격 상한(1명당 2마리)을 함께 지킨다 */
    this.tickLanterns(dt, now, humans, visible, spotted, chaseCount);
    this.tickLanternShots(dt, now, humans);
    this._spotted = spotted;
    /* v21 : 요괴가 캐릭터(하쿠·이용자) 몸과 겹치지 않게 36px 를 유지한다.
       요괴 쪽만 밀어내고 사람 좌표는 건드리지 않는다 (사람 자리는 화면이 정한 값을 지킨다).
       피격 판정은 화면에서 39px 로 먼저 확인하므로, 닿았을 때 별이 깎이는 규칙은 그대로다. */
    for (const y of all) {
      for (const h of humans) {
        const ox = y.x - h.x, oy = y.y - h.y;
        const od = Math.hypot(ox, oy);
        if (od >= YOKAI_BODY_GAP) continue;
        const ux = od < 0.001 ? 0 : ox / od, uy = od < 0.001 ? 1 : oy / od;
        const nx = h.x + ux * YOKAI_BODY_GAP, ny = h.y + uy * YOKAI_BODY_GAP;
        if (this.fieldFree(nx, ny, 14) && !this.inFieldSafe(nx, ny, this.yokaiPad(10))) { y.x = nx; y.y = ny; }
        else {
          /* 밀려날 자리가 벽·결계면 옆으로 비켜선다 */
          const px = -uy, py = ux;
          for (const s of [1, -1]) {
            const cx = h.x + px * YOKAI_BODY_GAP * s, cy = h.y + py * YOKAI_BODY_GAP * s;
            if (this.fieldFree(cx, cy, 14) && !this.inFieldSafe(cx, cy, this.yokaiPad(10))) { y.x = cx; y.y = cy; break; }
          }
        }
      }
    }
    /* v20 : 달구 목줄 — 필드 동행 · 가까운 요괴에게 짖어 쫓는다 */
    this.tickFieldDog(dt, now, humans);
    /* v20 : 안전지대 + 여백 안으로는 어떤 요괴도 들어오지 못한다 (들어왔으면 밀어낸다) */
    for (const y of all) this.yokaiPushOut(y);
    /* v41 : 요괴끼리 최소 간격 — v45 : 일반·정예·초롱 귀신 전체를 한 번에 묶어 이종 간에도
       최소 간격(Math.min(260, spreadGap(total, 0.45))) 이상 떨어지도록 밀어낸다 */
    const list = all;
    const SEP = Math.min(260, this.spreadGap(Math.max(1, list.length), 0.45));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const ox = b.x - a.x, oy = b.y - a.y;
        const od = Math.hypot(ox, oy) || 0.01;
        if (od >= SEP) continue;
        const push = Math.min((SEP - od) * 0.5, 90 * dt);
        const ux = ox / od, uy = oy / od;
        const ax = a.x - ux * push, ay = a.y - uy * push;
        const bx = b.x + ux * push, by = b.y + uy * push;
        if (this.fieldFree(ax, ay, 14) && !this.inFieldSafe(ax, ay, this.yokaiPad(8))) { a.x = ax; a.y = ay; }
        if (this.fieldFree(bx, by, 14) && !this.inFieldSafe(bx, by, this.yokaiPad(8))) { b.x = bx; b.y = by; }
      }
    }
  }
  /* ── v44 : 🏮 붉은 초롱 귀신 — 둥둥 떠다니며 탐지 범위 안의 플레이어에게 불씨 탄환을 쏜다 ──
     · 탐지 타원(가로 × 0.6 세로) 안 + 안전지대·투명·하쿠 무적·잠자는 사람 제외
     · 공격 사거리 안이면 공격 쿨타임마다 불씨 탄환 발사 */
  tickLanterns(dt, now, humans, visible, spotted, chaseCount) {
    const L = this.lanterns || [];
    if (!L.length) return;
    const R = this.fieldRules();
    const hakuSet = new Set(['하쿠']);
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (a && a.nick && a.role === 'haku') hakuSet.add(a.nick);
    }
    const sleepSet = this._sleepSet || new Set();
    const prey = (visible || humans || []).filter((h) => !hakuSet.has(h.nick) && !sleepSet.has(h.nick) && !this.inFieldSafe(h.x, h.y, 0));
    /* v47 : 하쿠 설정값을 그대로 쓴다 — 최소 안전선(1px·0.1초)만 둔다 */
    const rx = Math.max(1, Number(R.lanternDetectRx) || 440);
    const ry = Math.max(1, Number(R.lanternDetectRy) || ellRy(rx));
    const range = Math.max(1, Number(R.lanternRange) || 260);
    const spd = Math.max(1, Number(R.lanternSpeed) || 26);
    const cool = Math.max(100, (Number(R.lanternCoolSec) || 2) * 1000);
    const shotSpeed = Math.max(1, Number(R.lanternShotSpeed) || 240);
    const dmgN = Math.max(1, Math.floor(Number(R.lanternStar) || 1));
    /* v45 : 통합 추격 상한 맵(인자 없이 부를 때는 이번 호출 안에서만 공유) · 구역 이탈 리시 거리 */
    const countMap = (chaseCount instanceof Map) ? chaseCount : new Map();
    const totalAll = Math.max(1, (this.yokai || []).length + (this.elites || []).length + L.length);
    const leash = this.spreadGap(totalAll, 0.85);
    for (const y of L) {
      y.kind = 'lantern';
      /* 달구에게 짖혀 겁먹으면 다른 요괴처럼 도망간다 */
      if (y.fleeUntil && now < y.fleeUntil) {
        const src = this.fieldDog || y.fleeFrom || { x: y.x - 1, y: y.y };
        let ax = y.x - src.x, ay = y.y - src.y;
        let ad = Math.hypot(ax, ay);
        if (ad < 1) { ax = -1; ay = 0; ad = 1; }
        const step = Math.min(spd * 1.7 * Math.max(0.05, dt), 420);
        const nx0 = y.x + ax / ad * step, ny0 = y.y + ay / ad * step;
        if (this.fieldFree(nx0, ny0, 14) && !this.inFieldSafe(nx0, ny0, this.yokaiPad(10))) { y.x = nx0; y.y = ny0; }
        else {
          const px = -ay / ad, py = ax / ad;
          const nx1 = y.x + px * step, ny1 = y.y + py * step;
          const nx2 = y.x - px * step, ny2 = y.y - py * step;
          if (this.fieldFree(nx1, ny1, 14) && !this.inFieldSafe(nx1, ny1, this.yokaiPad(10))) { y.x = nx1; y.y = ny1; }
          else if (this.fieldFree(nx2, ny2, 14) && !this.inFieldSafe(nx2, ny2, this.yokaiPad(10))) { y.x = nx2; y.y = ny2; }
        }
        y.dir = Math.abs(ax) > Math.abs(ay) ? (ax < 0 ? 'left' : 'right') : (ay < 0 ? 'up' : 'down');
        y.walking = true; y.step += dt * 5;
        y.chase = false; y.target = '';
        continue;
      }
      /* v45 : 구역 이탈 복귀(리시) — 자기 zoneRect·home 에서 leash(0.85) 이상 멀어지면
         추격을 풀고 자기 구역(home)으로 복귀한다 */
      if (!y.home) y.home = { x: y.x, y: y.y };
      const zr = y.zoneRect;
      const zOut = zr ? Math.max(0, zr.x0 - y.x, y.x - zr.x1, zr.y0 - y.y, y.y - zr.y1) : 0;
      const homeD = Math.hypot(y.x - y.home.x, y.y - y.home.y);
      if (zOut > leash || homeD > leash) {
        y.chase = false; y.target = '';
        y.tx = zr ? Math.max(zr.x0 + 16, Math.min(zr.x1 - 16, y.home.x)) : y.home.x;
        y.ty = zr ? Math.max(zr.y0 + 16, Math.min(zr.y1 - 16, y.home.y)) : y.home.y;
      } else {
      /* 탐지 타원 안에서 가장 가까운 플레이어를 노린다 — v45 : 통합 상한에 걸린 사람은 제외 */
      let best = null, bd = 1e9;
      for (const h of prey) {
        if ((countMap.get(h.nick) || 0) >= CHASE_CAP) continue;
        const nx = (h.x - y.x) / rx, ny = (h.y - y.y) / ry;
        if (nx * nx + ny * ny >= 1) continue;
        const d = Math.hypot(h.x - y.x, h.y - y.y);
        if (d < bd) { bd = d; best = h; }
      }
      const target = best;
      if (target) {
        countMap.set(target.nick, (countMap.get(target.nick) || 0) + 1);
        spotted.add(target.nick);
      }
      if (target && !y.chase) { y.chase = true; y.alert = now + 1600; }
      else if (!target && y.chase) { y.chase = false; this.yokaiPickTarget(y); }
      if (target) {
        y.target = target.nick;
        const ddx = target.x - y.x, ddy = target.y - y.y, d0 = Math.hypot(ddx, ddy) || 1;
        /* 사거리 밖이면 다가가고, 사거리 안이면 좌우로 둥실거리며 자리 잡는다 */
        if (d0 > range * 0.92) { y.tx = target.x; y.ty = target.y; }
        else {
          const idx2 = parseInt(String(y.id).replace(/\D/g, ''), 10) || 0;
          const side = ((Math.floor(now / 1600) + idx2) % 2) ? 1 : -1;
          y.tx = y.x + (-ddy / d0) * 70 * side; y.ty = y.y + (ddx / d0) * 70 * side;
        }
        /* 공격 사거리 안 + 쿨타임이 차면 불씨 탄환 발사 */
        if (d0 <= range && now >= (y.coolAt || 0)) {
          y.coolAt = now + cool;
          const vx = (ddx / d0) * shotSpeed, vy = (ddy / d0) * shotSpeed;
          if (!Array.isArray(this.lanternShots)) this.lanternShots = [];
          this.lanternShotSeq = (this.lanternShotSeq || 0) + 1;
          const shot = { id: 'ls' + this.lanternShotSeq, x: y.x, y: y.y - 10, vx, vy, spd: shotSpeed, dmg: dmgN, born: now, until: now + 4000, owner: y.id, nick: target.nick };
          this.lanternShots.push(shot);
          this.outBroadcast({ t: 'lantern_fire', id: shot.id, x: Math.round(shot.x * 10) / 10, y: Math.round(shot.y * 10) / 10, vx: Math.round(vx * 10) / 10, vy: Math.round(vy * 10) / 10, spd: shotSpeed, from: y.id, nick: target.nick });
        }
      } else {
        y.target = '';
        if (now > y.next || Math.hypot(y.tx - y.x, y.ty - y.y) < 10) this.yokaiPickTarget(y);
      }
      }
      /* 둥실둥실 이동 — 벽·결계에 막히면 비켜 간다 */
      const dx = y.tx - y.x, dy = y.ty - y.y, dd = Math.hypot(dx, dy);
      if (dd > 1) {
        const step = Math.min(dd, spd * dt);
        const ux = dx / dd, uy = dy / dd;
        let nx = y.x + ux * step, ny = y.y + uy * step;
        if (!this.fieldFree(nx, ny, 16) || this.inFieldSafe(nx, ny, this.yokaiPad(10))) {
          const px = -uy, py = ux;
          const opts = [[nx, y.y], [y.x, ny], [y.x + px * step * (y.side || 1), y.y + py * step * (y.side || 1)], [y.x - px * step * (y.side || 1), y.y - py * step * (y.side || 1)]];
          let moved = false;
          for (const [ox, oy] of opts) {
            if (this.fieldFree(ox, oy, 16) && !this.inFieldSafe(ox, oy, this.yokaiPad(10))) { nx = ox; ny = oy; moved = true; break; }
          }
          if (!moved) {
            y.stuck = (y.stuck || 0) + 1;
            y.side = -(y.side || 1);
            if (y.stuck > 4) { y.stuck = 0; this.yokaiPickTarget(y); }
          }
        }
        y.x = nx; y.y = ny;
        y.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
        y.walking = true;
        y.step += dt * 4;
      } else y.walking = false;
    }
  }
  /* 불씨 탄환 — 설정된 탄환 속도로 날아가 플레이어 몸(반지름 22px)에 닿으면 별을 깎는다 */
  tickLanternShots(dt, now, humans) {
    const shots = this.lanternShots;
    if (!Array.isArray(shots) || !shots.length) return;
    const hakuSet = new Set(['하쿠']);
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.me(ws);
      if (a && a.nick && a.role === 'haku') hakuSet.add(a.nick);
    }
    const sleepSet = this._sleepSet || new Set();
    const keep = [];
    for (const s of shots) {
      if (now >= s.until) continue;
      const x0 = s.x, y0 = s.y;
      const nx = x0 + s.vx * dt, ny = y0 + s.vy * dt;
      /* 벽·장애물·안전지대에 닿으면 소멸 */
      if (!this.fieldFree(nx, ny, 8) || this.inFieldSafe(nx, ny, 0)) {
        this.outBroadcast({ t: 'lantern_burst', id: s.id, x: Math.round(nx), y: Math.round(ny), hit: 0, nick: '', n: 0 });
        continue;
      }
      /* 이동 구간(x0,y0 → nx,ny)과 사람 몸의 최근접 거리로 피격 판정 (고속 터널링 방지) */
      let hit = null;
      for (const h of (humans || [])) {
        if (sleepSet.has(h.nick) || hakuSet.has(h.nick)) continue;   /* 잠자는 사람·하쿠 무적 제외 */
        if (this.inFieldSafe(h.x, h.y, 0)) continue;
        if (this.invis && this.invis[h.nick] > now) continue;          /* 투명 제외 */
        const dx = nx - x0, dy = ny - y0;
        const l2 = dx * dx + dy * dy || 1;
        let t = ((h.x - x0) * dx + (h.y - y0) * dy) / l2;
        t = Math.max(0, Math.min(1, t));
        const cx = x0 + dx * t, cy = y0 + dy * t;
        if (Math.hypot(h.x - cx, h.y - cy) <= 22) { hit = h; break; }
      }
      if (hit) {
        this.outBroadcast({ t: 'lantern_burst', id: s.id, x: Math.round(hit.x * 10) / 10, y: Math.round(hit.y * 10) / 10, hit: 1, nick: hit.nick, n: Math.max(1, Math.floor(Number(s.dmg) || 1)) });
        this.lanternDamage(hit.nick, s.dmg);
        continue;
      }
      s.x = nx; s.y = ny;
      keep.push(s);
    }
    this.lanternShots = keep;
  }
  /* 초롱 귀신 불씨 피격 — 별 차감·0개면 강제 귀환 (fieldDamage 와 같은 규칙, 연타 제한 없음) */
  lanternDamage(nick, dmg) {
    const cur = this.sql().exec("SELECT COALESCE(stars,0) AS stars, COALESCE(zone,'') AS zone FROM players WHERE nick = ?", nick).toArray()[0];
    if (!cur || cur.zone !== "out") return;
    const r = this.sql().exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", nick).toArray()[0] || {};
    if (r.role === "haku") return;
    const n = Math.max(1, Math.floor(Number(dmg) || 1));
    const stars = Math.max(0, (cur.stars || 0) - n);
    const R = this.fieldRules();
    if (stars <= 0 && Number(R.zeroRescue)) {
      this.sql().exec("UPDATE players SET stars = ?, zone = '', out_ban = 0 WHERE nick = ?", stars, nick);
      this.outDel(nick);
      this.zoneAnnounce(nick, "", null);
      this.sendTo(nick, { t: "out_rescue", total: stars, ban: 0 });
      this.sendTo(nick, { t: "out_state", zone: "in", list: this.outList(), stars, ban: 0, players: this.roster(), chat: this.recentChat("") });
    } else {
      this.sql().exec("UPDATE players SET stars = ? WHERE nick = ?", stars, nick);
      this.sendTo(nick, { t: "out_hit_ok", total: stars, n, boss: 0, lantern: 1 });
    }
    this.pushRank();
  }
  /* v20 : 달구 목줄 — 필드에서도 함께 다니며, 사람 곁에 가까이 온 요괴에게 멍멍 짖어 쫓는다 */
  /* v21 : 목줄 최대 길이 = 하쿠가 정한 dogRange (실내 봇 달구도 같은 값을 쓴다) */
  /* v26 : 달구 레벨 — 주인별 1~10. 레벨이 오르면 이동 속도·목줄(탐지) 범위가 자란다 */
  dogLvCfg() {
    const R = this.fieldRules();
    return {
      cost: Array.isArray(R.dogLvCost) ? R.dogLvCost : FIELD_DEFAULT.dogLvCost,
      speed: Array.isArray(R.dogLvSpeed) ? R.dogLvSpeed : FIELD_DEFAULT.dogLvSpeed,
      range: Array.isArray(R.dogLvRange) ? R.dogLvRange : FIELD_DEFAULT.dogLvRange
    };
  }
  dogLvMap() {
    if (!this._dogLv) {
      /* 메모리 사본 — 레벨업할 때만 DB 를 다시 읽는다 (0.8초 틱에서 읽기 금지) */
      this._dogLv = new Map();
      try {
        for (const r of this.sql().exec("SELECT owner, lv FROM dog_levels").toArray()) this._dogLv.set(r.owner, Math.max(1, Math.min(10, Number(r.lv) || 1)));
      } catch (e) {}
    }
    return this._dogLv;
  }
  /* v42 : 다실의 달구는 1마리 공용 펫 — 어떤 키에 남아 있든 가장 높은 레벨을 공용 레벨로 본다.
     (예전에는 누른 사람/소유자 키가 갈려 사람마다 lv 가 달라 보였다) */
  dogSharedLv() {
    const m = this.dogLvMap();
    let mx = 1;
    for (const v of m.values()) {
      const n = Math.max(1, Math.min(10, Number(v) || 1));
      if (n > mx) mx = n;
    }
    const shared = Math.max(1, Math.min(10, Number(m.get(DOG_SHARED_KEY)) || 1));
    return Math.max(mx, shared);
  }
  dogLevelOf(nick) {
    if (!nick) return 1;
    /* v42 : 누가 보더라도 같은 레벨 — 공용 달구 레벨 하나만 돌려준다 */
    return this.dogSharedLv();
  }
  dogLevelSet(nick, lv) {
    if (!nick) return;
    if (!this._dogLv) this._dogLv = new Map();
    const n = Math.max(1, Math.min(10, lv || 1));
    this._dogLv.set(nick, n);
    try { this.sql().exec("INSERT INTO dog_levels (owner, lv, ts) VALUES (?,?,?) ON CONFLICT(owner) DO UPDATE SET lv = excluded.lv, ts = excluded.ts", nick, n, Date.now()); } catch (e) {}
  }
  dogLevelAll() {
    const m = this.dogLvMap();
    const out = {};
    for (const [k, v] of m) out[k] = v;
    out[DOG_SHARED_KEY] = this.dogSharedLv();
    return out;
  }
  /* ── v36 : 달구·코코 친밀도 ──
     밥·먹이를 줄 때마다 오르는 경험치. 무료 Durable Objects 한도를 지키려고
     메모리 사본을 먼저 읽고, 먹일 때만 한 줄을 쓴다 (틱마다 DB 읽기 없음). */
  petLoveAll() {
    if (!this._petLove) {
      this._petLove = new Map();
      try {
        this.sql().exec("CREATE TABLE IF NOT EXISTS pet_love (art TEXT PRIMARY KEY, love INTEGER DEFAULT 0, ts INTEGER DEFAULT 0)");
        for (const r of this.sql().exec("SELECT art, love FROM pet_love").toArray()) this._petLove.set(String(r.art || ''), Math.max(0, Math.floor(Number(r.love) || 0)));
      } catch (e) {}
    }
    const out = {};
    for (const [k, v] of this._petLove) out[k] = v;
    return out;
  }
  petLoveOf(art) {
    this.petLoveAll();
    return Math.max(0, Math.floor(Number((this._petLove && this._petLove.get(art)) || 0)));
  }
  petLoveLv(love) {
    return Math.max(1, Math.min(PET_LOVE_MAX_LV, 1 + Math.floor(Math.max(0, Number(love) || 0) / PET_LOVE_UNIT)));
  }
  petLoveAdd(art, add) {
    if (!art) return 0;
    const cur = this.petLoveOf(art);
    const next = Math.min(PET_LOVE_UNIT * PET_LOVE_MAX_LV, cur + Math.max(0, Math.floor(Number(add) || 0)));
    if (!this._petLove) this._petLove = new Map();
    this._petLove.set(art, next);
    try { this.sql().exec("INSERT INTO pet_love (art, love, ts) VALUES (?,?,?) ON CONFLICT(art) DO UPDATE SET love = excluded.love, ts = excluded.ts", art, next, Date.now()); } catch (e) {}
    return next;
  }
  /* 밥·먹이를 다 먹은 순간 — 하트 · 기분 좋은 한마디 · 친밀도 증가를 모두에게 알린다 */
  petHappy(id, art, food, who) {
    const kb = food || "";
    const lines = art === "koko"
      ? ["냠냠! (" + (kb || "벌레") + " 아주 맛있어!)", "낫 낫! (고마워!)", "사뿐사뿐… (배부르다!)"]
      : ["냠냠냠! (" + (kb || "밥") + " 맛있다!)", "멍멍! (또 줘!)", "꼬리 흔들흔들~ (최고야!)"];
    this.sendBot(id, { t: "bot_say", id, txt: lines[Math.floor(Math.random() * lines.length)] });
    this.sendBot(id, { t: "pet_heart", id, art, n: 3 + Math.floor(Math.random() * 2) });
    const before = this.petLoveOf(art);
    const after = this.petLoveAdd(art, PET_LOVE_STEP);
    const lv = this.petLoveLv(after);
    const up = this.petLoveLv(after) > this.petLoveLv(before);
    this.broadcast({ t: "pet_love", art, love: after, lv, up: up ? 1 : 0, by: who || "", food: kb });
    return { love: after, lv, up };
  }
  /* 주인의 달구 최대 레벨 수치 — 목줄/탐지 가로(px) · 이동 속도(px/s) — v42 : 공용 레벨 */
  dogLvRangeOf(nick) {
    const cfg = this.dogLvCfg();
    const lv = this.dogLevelOf(nick);
    return Math.max(1, Number(cfg.range[lv - 1]) || Number(this.fieldRules().dogRange) || 140);
  }
  dogLvSpeedOf(nick) {
    const cfg = this.dogLvCfg();
    const lv = this.dogLevelOf(nick);
    return Math.max(1, Number(cfg.speed[lv - 1]) || 175);
  }
  dogLeashMax(nick) {
    /* v26 : 주인 레벨의 범위를 우선 (레벨이 없으면 하쿠가 정한 기본 dogRange) */
    if (nick) return this.dogLvRangeOf(nick);
    const v = Number(this.fieldRules().dogRange);
    return Math.max(1, Number.isFinite(v) && v > 0 ? v : 140);
  }
  /* v22 : 달구가 짖을 수 있는 몬스터인가 — MONSTER_KINDS 레지스트리 + dogBarkKinds 설정.
     레지스트리에 새 몬스터가 추가되면 여기와 UI 체크박스가 함께 따라온다. */
  dogBarkOn(y) {
    if (!y) return false;
    const set = this.fieldRules().dogBarkKinds || {};
    const kind = y.kind === 'boss' ? 'elite' : y.kind;
    for (const k of MONSTER_KINDS) {
      if ((k.kinds || []).indexOf(kind) < 0) continue;
      return !!Number(set[k.id]);
    }
    return false;
  }
  /* v22 : 목줄 쿨타임(초) — 목줄이 풀린 뒤 이만큼 쉬어야 다시 맬 수 있다 */
  dogCoolMs() {
    const v = Number(this.fieldRules().dogCoolSec);
    return Math.max(0, Math.min(1800, Number.isFinite(v) ? v : 60)) * 1000;
  }
  tickFieldDog(dt, now, humans) {
    const walkers = this._dogWalk || [];
    let w = null;
    for (const d of walkers) { if (d.until > now) { w = d; break; } }
    const me = w ? humans.find((h) => h.nick === w.nick) : null;
    if (!w || !me) { this.fieldDog = null; return; }
    const R = this.fieldRules();
    /* v26 : 레벨에 따라 목줄(탐지) 범위가 자란다 */
    const dogR = this.dogLeashMax(w.nick);
    /* v22 : 탐지 범위는 가로(dogR) × 세로(dogR × 0.6) 타원 — 화면의 점선 타원과 같은 공식 */
    const dogRy = Math.max(24, Math.round(dogR * ELL));
    let fd = this.fieldDog;
    if (!fd || fd.nick !== w.nick) {
      let sx = me.x - 34, sy = me.y + 26;
      if (!this.fieldFree(sx, sy, 14)) { sx = me.x; sy = me.y + 6; }
      fd = this.fieldDog = { id: w.id, nick: w.nick, x: sx, y: sy, dir: 'down', walking: false, barkSeq: 0, barkAt: 0, tg: '' };
    }
    fd.id = w.id;
    /* 사람 곁 달구 탐지 타원 안에서 가장 가까운 요괴 한 마리를 노린다
       (v22 : 하쿠가 짖기로 한 종류만 · MONSTER_KINDS 레지스트리 기준) */
    let tg = null, td = 1e9;
    for (const y of (this.yokai || []).concat(this.elites || [], this.lanterns || [])) {
      if (!this.dogBarkOn(y)) continue;
      const ex = (y.x - me.x) / dogR, ey = (y.y - me.y) / dogRy;
      if (ex * ex + ey * ey >= 1) continue;
      const d = Math.hypot(y.x - me.x, y.y - me.y);
      if (d < td) { td = d; tg = y; }
    }
    /* 목표 : 요괴가 목줄 닿는 거리 안에 있으면 그쪽으로, 아니면 사람 곁으로 */
    let gx = me.x, gy = me.y;
    if (tg && Math.hypot(tg.x - me.x, tg.y - me.y) < dogR + 5) { gx = tg.x; gy = tg.y; }
    const dx = gx - fd.x, dy = gy - fd.y, dd = Math.hypot(dx, dy);
    /* v20 : 사람 속도(장갑)에 뒤처지지 않는 속도로 따라온다 · v26 : 달구 레벨 속도 */
    const spd = Math.max(120, Math.min(400, this.dogLvSpeedOf(w.nick)));
    if (dd > 26) {
      const step = Math.min(dd, spd * dt);
      const ux = dx / dd, uy = dy / dd;
      let nx = fd.x + ux * step, ny = fd.y + uy * step;
      if (!this.fieldFree(nx, ny, 14) || this.inFieldSafe(nx, ny, 8)) {
        if (this.fieldFree(fd.x + ux * step, fd.y, 14)) ny = fd.y;
        else if (this.fieldFree(fd.x, fd.y + uy * step, 14)) nx = fd.x;
        else { nx = fd.x; ny = fd.y; }
      }
      if (nx !== fd.x || ny !== fd.y) {
        fd.dir = Math.abs(nx - fd.x) > Math.abs(ny - fd.y) ? (nx < fd.x ? 'left' : 'right') : (ny < fd.y ? 'up' : 'down');
        fd.x = nx; fd.y = ny; fd.walking = true;
      } else fd.walking = false;
    } else fd.walking = false;
    /* 목줄 최대 길이 : 아무리 멀어도 사람 곁 dogRange(px) 안으로 당겨 둔다 */
    const bx = fd.x - me.x, by = fd.y - me.y, bd = Math.hypot(bx, by);
    if (bd > dogR) {
      fd.x = me.x + (bx / bd) * dogR;
      fd.y = me.y + (by / bd) * dogR;
    }
    fd.tg = tg ? tg.id : '';
    /* 짖기 : 목표 요괴가 목줄 닿는 거리에 들어오면 멍멍! (2.2초에 한 번) */
    if (tg) {
      const dT = Math.hypot(tg.x - fd.x, tg.y - fd.y);
      if (dT < dogR && now - (fd.barkAt || 0) > 2200) {
        fd.barkAt = now;
        fd.barkSeq = (fd.barkSeq || 0) + 1;
        tg.fleeUntil = now + 3500;
        tg.fleeFrom = { x: fd.x, y: fd.y };
        tg.chase = false; tg.charge = 0; tg.target = '';
        this.outBroadcast({ t: 'dog_bark', id: w.id, nick: w.nick, x: Math.round(fd.x), y: Math.round(fd.y) });
      }
    }
  }
  yokaiPayload() {
    const R = this.fieldRules();
    const pack = (y) => ({
      id: y.id, kind: y.kind === 'mon' ? 'mon' : (y.kind === 'lantern' ? 'lantern' : 'elite'), x: Math.round(y.x * 10) / 10, y: Math.round(y.y * 10) / 10,
      tx: Math.round(y.tx * 10) / 10, ty: Math.round(y.ty * 10) / 10,
      d: y.dir, w: y.walking ? 1 : 0, chase: y.chase ? 1 : 0, at: Math.max(0, y.alert || 0), step: y.step,
      ch: Math.round((y.charge || 0) * 100) / 100,
      chv: Math.round(100 / Math.max(0.1, R.bossChargeSec || 2)) / 100,   /* v20 : 초당 차오름 */
      tg: y.target || '',
      f: y.fleeUntil && y.fleeUntil > Date.now() ? Math.round(y.fleeUntil - Date.now()) : 0
    });
    const elites = (this.elites || []).map(pack);
    const shots = (this.lanternShots || []).map((s) => ({ id: s.id, x: Math.round(s.x * 10) / 10, y: Math.round(s.y * 10) / 10, vx: Math.round(s.vx * 10) / 10, vy: Math.round(s.vy * 10) / 10, spd: s.spd || 0, nick: s.nick || '' }));
    return {
      t: 'yokai',
      list: (this.yokai || []).map(pack),
      elite: elites,
      lanterns: (this.lanterns || []).map(pack),
      shots,
      boss: elites[0] || null,
      seen: [...(this._spotted || [])],
      rules: {
        monSpeed: R.monSpeed, bossSpeed: R.bossSpeed, monDetect: R.monDetect, bossDetect: R.bossDetect,
        monDetectRx: R.monDetectRx, monDetectRy: R.monDetectRy, monDetectOffX: R.monDetectOffX, monDetectOffY: R.monDetectOffY,
        bossDetectRx: R.bossDetectRx, bossDetectRy: R.bossDetectRy, bossDetectOffX: R.bossDetectOffX, bossDetectOffY: R.bossDetectOffY,
        /* v44 : 초롱 귀신 설정도 실시간 전달 */
        lanternSpeed: R.lanternSpeed, lanternDetectRx: R.lanternDetectRx, lanternDetectRy: R.lanternDetectRy,
        lanternRange: R.lanternRange, lanternShotSpeed: R.lanternShotSpeed, lanternStar: R.lanternStar,
        lanternCoolSec: R.lanternCoolSec, lanternScale: R.lanternScale,
        bossChargeSec: R.bossChargeSec,
        dogRange: R.dogRange, dogRingOn: R.dogRingOn,
        monShow: R.monShow, bossShow: R.bossShow, bossStar: R.bossStar, monStar: R.monStar, boss: OUT_BOSS, serverNow: Date.now()
      },
      dog: this.fieldDog ? {
        x: Math.round(this.fieldDog.x * 10) / 10, y: Math.round(this.fieldDog.y * 10) / 10,
        d: this.fieldDog.dir || 'down', w: this.fieldDog.walking ? 1 : 0,
        nick: this.fieldDog.nick || '', b: this.fieldDog.barkSeq || 0, tg: this.fieldDog.tg || ''
      } : null
    };
  }
  pushYokai() {
    this.outBroadcast(this.yokaiPayload());
  }

  /* ── v16 : 필드스킬 (순간이동 · 귀환 · 투명) — 산 횟수는 DB 에 남는다 ── */
  fieldSkillsOf(nick) {
    let o = {};
    try {
      const r = this.sql().exec("SELECT COALESCE(field_skills,'') AS f FROM players WHERE nick = ?", nick).toArray()[0];
      if (r && r.f) o = JSON.parse(r.f) || {};
    } catch (e) { o = {}; }
    return { teleport: Math.max(0, Number(o.teleport) || 0), return: Math.max(0, Number(o.return) || 0), invis: Math.max(0, Number(o.invis) || 0), gale: Math.max(0, Number(o.gale) || 0) };
  }
  fieldSkillsSet(nick, o) {
    try { this.sql().exec("UPDATE players SET field_skills = ? WHERE nick = ?", JSON.stringify(o), nick); } catch (e) {}
  }
  pushFieldSkills(nick) {
    this.sendTo(nick, { t: 'field_skills', list: this.fieldSkillsOf(nick) });
  }
  pushRank() {
    this.broadcast({ t: 'rank', list: this.rankList() });
  }

  /* ── v16 : 테스트 계정 (테스트 / 1111 / 별 999) · v29 : 접속할 때마다 999로 초기화 ── */
  async ensureTestAccount() {
    const ex = this.sql().exec("SELECT nick FROM players WHERE nick = '테스트'").toArray()[0];
    if (ex) {
      const r = this.sql().exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = '테스트'").toArray()[0];
      if (!r || r.role !== 'test') this.sql().exec("UPDATE players SET role = 'test', stars = 999, away = 1, sleeping = 1, sid = '' WHERE nick = '테스트'");
      return;
    }
    const pw = await hashPw('테스트', '1111');
    const prof = JSON.stringify({ kind: 'spr', spr: 'girl2', facing: 'right', role: 'test' });
    this.sql().exec(
      "INSERT OR IGNORE INTO players (nick, pw, prof, x, y, dir, walking, sleeping, sid, role, ts, stars, away, sleep_ts, facing) VALUES ('테스트',?,?,520,760,'down',0,1,'','test',?,999,1,0,'right')",
      pw, prof, Date.now()
    );
  }
  /* v29 : [테스트] 계정은 접속(로그인·재접속)할 때마다 별 999개로 초기화한다.
     접속 중 별 획득·사용·벼락 차감은 일반 규칙 그대로 — 무한 사용 우회는 없다. */
  resetTestStars(nick) {
    try { this.sql().exec("UPDATE players SET stars = 999 WHERE nick = ?", nick); } catch (e) {}
  }

  /* ── 별사탕 리스폰 ──
     v17 : 매 틱 SELECT COUNT(*) 대신 메모리 카운터를 쓴다 (무료 플랜 행 한도 차단) */
  recountStars() {
    const now = Date.now();
    const st = { live: 0, last: 0, born: [], src: {} };
    const rows = this.sql()
      .exec("SELECT born, taken, taken_ts, COALESCE(src,'') AS src FROM stars WHERE born > ? OR (taken = 0 AND taken_ts = 0)", now - 24 * 3600000)
      .toArray();
    for (const r of rows) {
      const field = r.src === "out" || r.src === "gold";
      /* v24 : born·last(생성 간격·시간당 한도)는 '다실 별'만 센다 — 필드 별(oun/gold) 탓에 다실 별이 막히지 않게 */
      if (!field) {
        if (r.born > now - 24 * 3600000) st.born.push(r.born);
        if (r.born > st.last) st.last = r.born;
      }
      if (!r.taken && !r.taken_ts) {
        st.live++;
        const k = field ? "out" : "room";
        st.src[k] = (st.src[k] || 0) + 1;
        if (r.src === "gold") st.src.gold = (st.src.gold || 0) + 1;
      }
    }
    st.born.sort((a, b) => a - b);
    this._star = st;
    return st;
  }
  starBorn(ts, src) {
    const st = this._star;
    if (!st || st.live === null) return;   /* 아직 세지 않았으면 다음 계산 때 함께 세진다 */
    const t = ts || Date.now();
    st.live++;
    const k = src === "out" || src === "gold" ? "out" : "room";
    st.src[k] = (st.src[k] || 0) + 1;
    if (src === "gold") st.src.gold = (st.src.gold || 0) + 1;
    /* v24 : 필드 별 생성은 다실 별 생성 간격·한도(born·last)에 섞지 않는다 */
    if (k !== "room") return;
    st.born.push(t);
    if (st.born.length > 400) st.born.shift();
    if (t > st.last) st.last = t;
  }
  starTaken(src) {
    const st = this._star;
    if (!st || st.live === null) return;
    if (st.live > 0) st.live--;
    const k = src === "out" || src === "gold" ? "out" : "room";
    if (st.src[k] > 0) st.src[k]--;
    if (src === "gold" && st.src.gold > 0) st.src.gold--;
  }
  starLiveRoom() {
    const st = this._star.live === null ? this.recountStars() : this._star;
    return st.src.room || 0;
  }
  starLiveOut() {
    const st = this._star.live === null ? this.recountStars() : this._star;
    return (st.src.out || 0) + (st.src.gold || 0);
  }
  starLiveGold() {
    const st = this._star.live === null ? this.recountStars() : this._star;
    return st.src.gold || 0;
  }
  starStats() {
    const now = Date.now();
    const st = this._star.live === null ? this.recountStars() : this._star;
    const born = st.born;
    while (born.length && born[0] < now - 24 * 3600000) born.shift();
    const q = (ms) => {
      const lim = now - ms;
      let c = 0;
      for (let i = born.length - 1; i >= 0; i--) { if (born[i] > lim) c++; else break; }
      return c;
    };
    return { now, live: st.src.room || 0, total: st.live || 0, h1: q(3600000), h12: q(12 * 3600000), h24: born.length, last: st.last || 0 };
  }

  /* 다실 바닥에 별을 n개까지 미리 깔아 준다 (처음 들어온 이용자용 · 생성 주기와 무관) */
  seedRoomStars(n) {
    const live = this.starLiveRoom();
    const want = Math.max(0, Math.min(5, Number(n) || 0) - live);
    if (!want) return;
    const furn = this.furnList();
    for (let i = 0; i < want; i++) {
      const spot = this.randomSpot(furn, 0, 0, 0, 0);
      this.sql().exec("INSERT INTO stars (x, y, born, taken, by, taken_ts, src) VALUES (?,?,?,0,'',0,'seed')", spot.x, spot.y, Date.now());
      this.starBorn(Date.now(), "seed");
    }
    this.broadcastZone("", { t: "stars", list: this.starList() });
  }

  /* 하쿠 팁 순환 인덱스 : 재시작해도 이어서 (world_meta) */
  hakuTipIdx() {
    if (this._tipIdx === undefined) {
      let v = 0;
      try {
        const row = this.sql().exec("SELECT v FROM world_meta WHERE k = 'haku_tip_idx'").toArray()[0];
        if (row) v = Math.max(0, Math.floor(Number(row.v) || 0));
      } catch (e) { v = 0; }
      this._tipIdx = v;
    }
    return this._tipIdx;
  }
  hakuTipSet(n) {
    this._tipIdx = n;
    try { this.sql().exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('haku_tip_idx', ?)", String(n)); } catch (e) {}
  }

  /* 별 생성 규칙 : world_meta('star_rules') 에 저장 · 없으면 기본값 */
  starRules() {
    /* v17 : 메모리 사본 — 별 생성 틱마다 world_meta 를 읽지 않는다 */
    if (this._srCache) return this._srCache;
    let saved = null;
    try {
      const row = this.sql().exec("SELECT v FROM world_meta WHERE k = 'star_rules'").toArray()[0];
      if (row && row.v) saved = JSON.parse(row.v);
    } catch (e) { saved = null; }
    const num = (v, d, lo, hi) => {
      const n = Math.floor(Number(v));
      if (!Number.isFinite(n)) return d;
      return Math.max(lo, Math.min(hi, n));
    };
    const base = saved && typeof saved === "object" ? saved : {};
    this._srCache = {
      maxLive: num(base.maxLive, STAR.maxLive, 1, 60),
      perHour: num(base.perHour, STAR.perHour, 1, 60),
      per12h: num(base.per12h, STAR.per12h, 1, 200),
      per24h: num(base.per24h, STAR.per24h, 1, 200),
      minGap: STAR.minGap,
      inviteCost: num(base.inviteCost, STAR.inviteCost, 0, 99),
      aiInviteCost: num(base.aiInviteCost, 0, 0, 99),
      inviteHours: STAR.inviteHours
    };
    return this._srCache;
  }
  starRulesSet(r) {
    const R = this.starRules();
    const num = (v, d, lo, hi) => {
      const n = Math.floor(Number(v));
      if (!Number.isFinite(n)) return d;
      return Math.max(lo, Math.min(hi, n));
    };
    const next = {
      maxLive: num(r && r.maxLive, R.maxLive, 1, 60),
      perHour: num(r && r.perHour, R.perHour, 1, 60),
      per12h: num(r && r.per12h, R.per12h, 1, 200),
      per24h: num(r && r.per24h, R.per24h, 1, 200),
      inviteCost: num(r && r.inviteCost, R.inviteCost, 0, 99),
      aiInviteCost: num(r && r.aiInviteCost, R.aiInviteCost, 0, 99)
    };
    this.sql().exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('star_rules', ?)", JSON.stringify(next));
    this._srCache = null;
    return this.starRules();
  }
  /* 관리 화면용 : 규칙 + 실시간 통계 */
  starRulesPayload() {
    const R = this.starRules();
    const st = this.starStats();
    return { t: "star_rules", rules: R, stats: { h1: st.h1, h12: st.h12, h24: st.h24, live: st.live, last: st.last } };
  }

  spawnStar(force, src) {
    const R = this.starRules();
    const st = this.starStats();
    /* v24 : 다실 별만 센다 (필드 별 개수·생성 시각은 다실 자동 생성을 막지 않는다) */
    if (st.live >= R.maxLive) return null;
    if (st.h1 >= R.perHour || st.h12 >= R.per12h || st.h24 >= R.per24h) return null;
    if (st.last && st.now - st.last < R.minGap) return null;
    if (!force) {
      const elapsed = st.last ? st.now - st.last : 1e9;
      const chance = Math.min(0.55, elapsed / (9 * 60000));
      if (Math.random() > chance) return null;
    }
    const spot = this.randomSpot(this.furnList(), 0, 0, 0, 0);
    this.sql().exec("INSERT INTO stars (x, y, born, taken, by, taken_ts, src) VALUES (?,?,?,0,'',0,?)", spot.x, spot.y, st.now, src || "timer");
    this.starBorn(st.now, src || "timer");
    const list = this.starList();
    this.broadcastZone("", { t: "stars", list });
    return list[list.length - 1];
  }

  /* ── 48시간 잠든 캐릭터 내보내기 · 초대장 만료 환불 ── */
  upkeep() {
    const now = Date.now();
    const gone = this.sql()
      .exec("SELECT nick FROM players WHERE sleeping = 1 AND COALESCE(away,0) = 0 AND COALESCE(NULLIF(sleep_ts, 0), ts) < ?", now - 48 * 3600000)
      .toArray();
    for (const g of gone) {
      const gz = this.zoneOfNick(g.nick);
      this.sql().exec("UPDATE players SET away = 1, sid = '' WHERE nick = ?", g.nick);
      this.broadcastZone(gz, { t: "away", nick: g.nick, why: "48h" });
    }
    if (gone.length) this.pushCounts();
    try { this.sql().exec("DELETE FROM train_take WHERE ts < ?", now - 3600000); } catch (e) {}
    /* v17 : 오래 전에 주워진 별 행은 지운다 (별 표가 커져 조회 행 수가 늘지 않게) */
    try { this.sql().exec("DELETE FROM stars WHERE taken = 1 AND taken_ts < ?", now - 3600000); } catch (e) {}
    const exp = this.sql()
      .exec("SELECT code, by FROM invites WHERE used = 0 AND revoked = 0 AND expires < ?", now)
      .toArray();
    for (const e of exp) {
      this.sql().exec("UPDATE invites SET revoked = 1, refunded = 1 WHERE code = ?", e.code);
      const byRow = this.sql().exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", e.by).toArray()[0];
      if (!byRow || byRow.role !== "haku") {
        const inviteCost = this.starRules().inviteCost;
        this.sql().exec("UPDATE players SET stars = COALESCE(stars,0) + ? WHERE nick = ?", inviteCost, e.by);
        this.sendTo(e.by, { t: "star_gain", n: inviteCost, why: "invite_expired" });
      }
      this.sendTo(e.by, { t: "invites", list: this.inviteList(e.by) });
    }
  }

  /* ── v17 : 알람은 '메모리 틱'과 '느린 손질'로 나뉜다 ──
     0.8초 틱에서는 DB(SQLite)를 절대 읽거나 쓰지 않는다 :
     봇·몬스터는 메모리에서만 움직이고 WebSocket 으로만 알린다.
     별 생성·정리·통계는 5분에 한 번만 DB 를 만진다. */
  async alarm() {
    const now = Date.now();
    /* v21 : 틱이 250ms 로 짧아져 하한을 0.05초로 낮춘다 (예전 0.3초 하한은 이동을 20% 빠르게 만들었다) */
    const dt = Math.min(1.5, Math.max(0.05, (now - (this._tickAt || now - 250)) / 1000));
    this._tickAt = now;
    /* ── 느린 손질(DB) : 5분에 한 번 ── */
    if (!this._slowAt || now - this._slowAt >= 5 * 60 * 1000) {
      this._slowAt = now;
      try {
        this.ensureTestOnce();
        this.upkeep();
        this.spawnStar(false, "timer");
        this.outTick();
        this.aiExpireAll();
      } catch (e) {
        console.error("slowTick 실패: " + ((e && e.message) || e));
      }
    }
    /* 접속자가 없으면 알람을 5분 넘게 느리게 돌린다 */
    let next = 300000 + Math.random() * 60000;
    try {
      this.aiExpireLive();
      const humans = this.humans();
      if (humans.length) {
        this.moveBots(this.furnList());
        if (now - (this._trainAt || 0) >= 12000) { this._trainAt = now; this.maybeTrain(); }
        const outs = this.outHumans();
        if (outs.length) {
          this.tickYokai(dt);
          this.pushYokai();
          next = 250 + Math.random() * 40;   /* v21 : 800ms → 약 250ms (초당 4회) */
        } else {
          next = 2400 + Math.random() * 600;
        }
      }
    } catch (e) {
      next = 5000;
    }
    await this.ctx.storage.setAlarm(Date.now() + next);
  }

  ensureTestOnce() {
    if (this._testSeeded) return;
    this._testSeeded = 1;
    this.ensureTestAccount().catch(() => { this._testSeeded = 0; });
  }
  /* 10분 방문이 끝난 AI 캐릭터는 그 자리에 누워 잠든다 */
  aiExpireAll() {
    const nowAi = Date.now();
    const dead = this.sql().exec("SELECT id FROM bots WHERE mode = 'ai' AND ai_until > 0 AND ai_until < ?", nowAi).toArray();
    if (!dead.length) return;
    this.sql().exec("UPDATE bots SET sleeping = 1, walking = 0, ai_until = 0, tx = 0, ty = 0 WHERE mode = 'ai' AND ai_until > 0 AND ai_until < ?", nowAi);
    for (const d of dead) this._aiLive.delete(d.id);
    this.syncBots();
    this.pushCounts();
  }
  /* 메모리에 적어 둔 AI 방문 만료 시각만 확인한다 (DB 없음, 만료될 때 한 번만 쓴다) */
  aiExpireLive() {
    if (!this._aiLive || !this._aiLive.size) return;
    const now = Date.now();
    const dead = [];
    for (const [id, until] of this._aiLive) if (until && until < now) dead.push(id);
    if (!dead.length) return;
    for (const id of dead) {
      this._aiLive.delete(id);
      this.sql().exec("UPDATE bots SET sleeping = 1, walking = 0, ai_until = 0, tx = 0, ty = 0 WHERE id = ?", id);
    }
    this.syncBots();
    this.pushCounts();
  }

  async webSocketMessage(ws, raw) {
    let m;
    try {
      m = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    } catch (e) {
      return;
    }
    if (!m || typeof m.t !== "string") return;
    const sql = this.sql();

    /* ── AI 전용 10분 방문 (초대장 없이 토큰만으로 들어온다) ── */
    if (m.t === "ai_login") {
      const lk = this.aiLookup(m.token);
      if (!lk.ok) return this.send(ws, { t: "ai_err", code: lk.code });
      if (lk.canceled) return this.send(ws, { t: "ai_err", code: "ai_canceled" });
      const now = Date.now();
      /* 10분 방문이 끝난 뒤에만 사용 완료로 막는다.
         방문 중에 네트워크가 끊겼거나 다시 들어오는 경우에는 같은 토큰으로 이어 쓴다 */
      if (lk.used && (!lk.until || now > lk.until)) return this.send(ws, { t: "ai_err", code: "ai_used" });
      if (now < lk.at - 3600000) return this.send(ws, { t: "ai_err", code: "ai_early", at: lk.at, name: lk.name });
      if (now > lk.at + 6 * 3600000) return this.send(ws, { t: "ai_err", code: "ai_late", at: lk.at, name: lk.name });
      /* 첫 입장이면 지금부터 10분, 10분 안의 재접속이면 남은 시간 그대로 (연장하지 않음) */
      const until = lk.used && lk.until > now ? lk.until : now + AI_VISIT_MS;
      if (lk.used) sql.exec("UPDATE ai_invites SET visits = visits + 1, until_ts = ? WHERE token = ?", until, lk.token);
      else sql.exec("UPDATE ai_invites SET used = 1, visits = visits + 1, until_ts = ? WHERE token = ?", until, lk.token);
      const sid = crypto.randomUUID();
      const botId = "ai-" + sid;
      /* 같은 AI가 이미 방에 있거나(깨어 있든 자고 있든) 자던 자리가 있으면 그 몸을 그대로 이어받는다 */
      const prev = sql.exec(
        "SELECT id, x, y FROM bots WHERE mode = 'ai' AND (art = ? OR (COALESCE(art,'') = '' AND char = ?)) ORDER BY COALESCE(sleeping,0) ASC, ts DESC",
        lk.ai, lk.ai
      ).toArray()[0];
      const spot = prev ? { x: prev.x, y: prev.y } : this.randomSpot(this.furnList(), 0, 0, 0, 0);
      if (prev) {
        /* 옛 연결이 아직 살아 있으면 그 몸은 새 연결이 이어받으므로 옛 소켓은 정리한다 */
        for (const other of this.ctx.getWebSockets()) {
          const oa = this.me(other);
          if (oa && oa.role === "ai" && "ai-" + oa.sid === prev.id) {
            try { this.send(other, { t: "replaced" }); } catch (e) {}
            try { other.close(4003, "ai_reconnect"); } catch (e) {}
          }
        }
        this.botLive.delete(prev.id);
        sql.exec(
          "UPDATE bots SET id = ?, char = ?, name = ?, art = ?, x = ?, y = ?, dir = 'down', walking = 0, controlled = 0, owner = ?, cost = 0, ts = ?, tx = 0, ty = 0, next_ts = 0, ai_until = ?, sleeping = 0 WHERE id = ?",
          botId, lk.ai, lk.name, lk.ai, spot.x, spot.y, sid, now, until, prev.id
        );
      } else {
        sql.exec(
          "INSERT INTO bots (id, char, name, art, x, y, dir, walking, mode, controlled, owner, cost, ts, tx, ty, next_ts, ai_until, sleeping) VALUES (?,?,?,?,?,?,?,0,'ai',0,?,0,?,0,0,0,?,0)",
          botId, lk.ai, lk.name, lk.ai, spot.x, spot.y, "down", sid, now, until
        );
      }
      this.attach(ws, lk.name, sid, "ai");
      this._aiLive.set(botId, until);
      const prof = { kind: "spr", spr: lk.ai, facing: "right", role: "ai" };
      const payload = this.welcomePayload(lk.name, prof, spot.x, spot.y, "ai", false, ws);
      payload.ai = { name: lk.name, ai: lk.ai, until, token: lk.token, at: lk.at };
      payload.bots = (payload.bots || []).filter((b) => b.id !== botId);
      this.send(ws, payload);
      this.syncBots();
      this.pushCounts();
      this.ensureAlarm();
      return;
    }

    if (m.t === "login" || m.t === "register") {
      const nickIn = String(m.nick || "").trim().slice(0, 12);
      const pw = String(m.pw || "").slice(0, 8);
      if (!nickIn || !/^\d{4}$/.test(pw)) return this.send(ws, { t: "err", code: "form" });
      /* 아지트 주인공(role='somi')은 닉네임과 무관하게 한 명뿐이다 */
      const somiRow = sql.exec("SELECT nick FROM players WHERE COALESCE(role,'') = 'somi'").toArray()[0];
      const isSomi = !!somiRow;
      /* 하쿠는 정해진 비밀번호 */
      if (nickIn === "하쿠" && pw !== "7706") return this.send(ws, { t: "err", code: "pw" });

      if (m.t === "register") {
        const nick = nickIn;
        const wantSomi = m.claimSomi === 1;
        /* 첫 주인공 가입 : 닉네임은 자유롭게 정하고, 초대장 없이 role='somi' 를 준다 */
        if (wantSomi && isSomi) return this.send(ws, { t: "err", code: "somi_taken" });
        /* 주인공도 '하쿠' 라는 이름은 쓸 수 없다 (관리자 계정과 섞이지 않게) */
        if (wantSomi && nick === "하쿠") return this.send(ws, { t: "err", code: "taken" });
        if (nick === "테스트") return this.send(ws, { t: "err", code: "taken" });
        if (!wantSomi && nick === "하쿠" && pw !== "7706") return this.send(ws, { t: "err", code: "pw" });
        const prof = m.prof && typeof m.prof === "object" ? m.prof : null;
        if (!prof) return this.send(ws, { t: "err", code: "form" });
        const needsInvite = !(wantSomi || nick === "하쿠");
        /* ① 초대장 검사 : 첫 이솜 · 하쿠 는 예외 */
        let inviteCode = "";
        if (needsInvite) {
          inviteCode = String(m.invite || "").trim().toUpperCase().slice(0, 12);
          if (!inviteCode) return this.send(ws, { t: "err", code: "invite_need" });
          const inv = sql.exec("SELECT * FROM invites WHERE code = ?", inviteCode).toArray()[0];
          if (!inv || inv.used || inv.revoked || inv.expires < Date.now()) return this.send(ws, { t: "err", code: "invite_bad" });
        }
        if (nick === "하쿠") { prof.role = "haku"; prof.kind = "spr"; prof.spr = "haku"; }
        if (wantSomi) prof.role = "somi";
        if (!prof.facing) prof.facing = "right";
        const profStr = JSON.stringify(prof);
        if (profStr.length > 1200000) return this.send(ws, { t: "err", code: "big" });
        const exists = sql.exec("SELECT nick FROM players WHERE nick = ?", nick).toArray()[0];
        if (exists) return this.send(ws, { t: "err", code: "taken" });
        const pwHash = await hashPw(nick, pw);
        /* v24 : 다른 캐릭터·NPC·가구와 겹치지 않는 빈 자리에서 시작한다 */
        let spot = this.findEntrySpot(sql, null, nick);
        if ((prof.role || "") === "haku") {
          /* v24 : 하쿠는 NPC 하쿠가 서 있던 좌표 그대로 입장 */
          const hs = this.hakuNpcSpot(sql);
          spot = { x: hs.x, y: hs.y };
        }
        const sid = crypto.randomUUID();
        sql.exec(
          "INSERT INTO players (nick, pw, prof, x, y, dir, walking, sleeping, sid, role, ts, stars, away, sleep_ts, facing) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0,0,?)",
          nick, pwHash, profStr, spot.x, spot.y, "down", 0, 0, sid, prof.role || "", Date.now(), prof.facing
        );
        if (inviteCode) sql.exec("UPDATE invites SET used = 1, used_by = ? WHERE code = ?", nick, inviteCode);
        if (wantSomi) sql.exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('isom_claimed', '1')");
        if (prof.role === "haku") {
          sql.exec("UPDATE bots SET controlled = 1 WHERE id = 'haku'");
          this.broadcastZone("", { t: "haku_ctl", on: true });
          this.broadcastZone("", { t: "bot_move", id: "haku", x: spot.x, y: spot.y, d: "down", w: 0 });
        }
        this.attach(ws, nick, sid, prof.role || "");
        this.seedRoomStars(3 + Math.floor(Math.random() * 3));
        const payload = this.welcomePayload(nick, prof, spot.x, spot.y, prof.role || "", true, ws);
        payload.newUser = true;
        this.send(ws, payload);
        /* 하쿠(관리자)의 입장은 다른 사람에게 알리지 않는다 */
        if (prof.role !== "haku" && nick !== "하쿠") {
          this.broadcastZone("", { t: "join", p: { nick, prof, x: spot.x, y: spot.y, dir: "down", sleeping: false, role: prof.role || "" } }, ws);
        }
        this.pushCounts();
        this.ensureAlarm();
        return;
      }

      /* login */
      let row = sql.exec("SELECT * FROM players WHERE nick = ?", nickIn).toArray()[0];
      /* v16 : [테스트] 계정 (비번 1111 · 별 999개) — 처음 들어올 때 만들어 둔다 */
      if (!row && nickIn === "테스트" && pw === "1111") {
        await this.ensureTestAccount();
        row = sql.exec("SELECT * FROM players WHERE nick = ?", nickIn).toArray()[0];
      }
      if (!row && nickIn === "하쿠" && pw === "7706") {
        /* 하쿠는 정해진 비밀번호로 바로 들어온다 (지킴이 봇과 같은 몸) */
        const hs = this.hakuNpcSpot(sql);
        const spot = [hs.x, hs.y];
        const pwHash0 = await hashPw("하쿠", "7706");
        sql.exec(
          "INSERT INTO players (nick, pw, prof, x, y, dir, walking, sleeping, sid, role, ts, stars, away, sleep_ts, facing) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0,0,'right')",
          "하쿠", pwHash0, JSON.stringify({ kind: "kit", kit: "boy2", hair: null, outfit: 240, role: "haku", facing: "right" }), spot[0], spot[1], "down", 0, 0, "", "haku", Date.now()
        );
        row = sql.exec("SELECT * FROM players WHERE nick = ?", "하쿠").toArray()[0];
      }
      if (!row) return this.send(ws, { t: "new", nick: nickIn, meta: { somi: isSomi, needInvite: nickIn !== "하쿠" } });
      const h = await hashPw(nickIn, pw);
      if (h !== row.pw) return this.send(ws, { t: "err", code: "pw" });
      const sid = crypto.randomUUID();
      /* 다시 들어오면 언제나 다실에서 시작한다 (바깥에서 앱을 닫았어도 zone 을 되돌린다) */
      sql.exec("UPDATE players SET sleeping = 0, away = 0, sleep_ts = 0, zone = '', sid = ?, ts = ? WHERE nick = ?", sid, Date.now(), nickIn);
      this.outDel(nickIn);
      this._sleepSet.delete(nickIn);
      for (const other of this.ctx.getWebSockets()) {
        const a = this.me(other);
        if (other !== ws && a && a.nick === nickIn) {
          this.send(other, { t: "replaced" });
          try { other.close(4001, "replaced"); } catch (e) {}
        }
      }
      const prof = JSON.parse(row.prof);
      const role = row.role || prof.role || "";
      /* v29 : [테스트] 계정은 접속할 때마다 별 999개로 초기화한다 (새로고침·재접속 포함)
         DB 와 welcome 의 you.stars 가 함께 999 가 되고, 접속 중 증감은 일반 규칙을 따른다 */
      if (role === "test") {
        this.resetTestStars(nickIn);
        row.stars = 999;
      }
      /* v24 : 하쿠는 NPC 하쿠가 서 있던 좌표 그대로 입장 */
      if (role === "haku") {
        const hs = this.hakuNpcSpot(sql);
        row.x = hs.x; row.y = hs.y; row.dir = hs.dir;
        sql.exec("UPDATE players SET x = ?, y = ?, dir = ? WHERE nick = ?", hs.x, hs.y, hs.dir, nickIn);
      } else {
        /* v24 : 이용자 입장·재접속 — 다른 캐릭터·NPC·가구와 겹치면 빈 자리를 찾아 스폰 */
        const es = this.findEntrySpot(sql, { x: row.x, y: row.y }, nickIn);
        if (es.x !== row.x || es.y !== row.y) {
          row.x = es.x; row.y = es.y;
          sql.exec("UPDATE players SET x = ?, y = ? WHERE nick = ?", es.x, es.y, nickIn);
        }
      }
      /* 돌아온 이용자의 나만의 친구를 다시 불러둔다 */
      this.spawnFriend(nickIn);
      /* 하쿠는 늘 원래 하쿠 모습(흰 기모노·남색 하카마) 그대로 */
      if (role === "haku") {
        prof.kind = "spr"; prof.spr = "haku"; prof.facing = prof.facing || "right"; prof.role = "haku";
        sql.exec("UPDATE players SET prof = ? WHERE nick = ?", JSON.stringify(prof), nickIn);
        /* 하쿠는 별을 쓰지도 받지도 않는다 : 보유 별은 늘 0 */
        sql.exec("UPDATE players SET stars = 0 WHERE nick = ?", nickIn);
      }
      /* 하쿠가 로그인하면 지난 세션의 테스트 캐릭터는 정리 */
      if (role === "haku") {
        sql.exec("DELETE FROM bots WHERE mode = 'test'");
        sql.exec("UPDATE bots SET controlled = 1 WHERE id = 'haku'");
        /* v16 : 다른 화면에서 하쿠가 사라지거나 깜빡이지 않도록
           (지킴이 봇 숨김 → 하쿠 사람 캐릭터 등장을 한 짝으로 알린다) */
        this.broadcastZone("", { t: "haku_ctl", on: true }, ws);
        this.broadcastZone("", { t: "join", p: { nick: nickIn, prof, x: row.x, y: row.y, dir: row.dir || "down", sleeping: false, role } }, ws);
        this.broadcastZone("", { t: "bot_move", id: "haku", x: row.x, y: row.y, d: row.dir, w: 0 }, ws);
      }
      this.attach(ws, nickIn, sid, role);
      /* 처음 들어온(오프닝 전) 이용자에게는 다실 바닥에 별 3~5개를 미리 깔아 준다 */
      if (!role || role === "somi" || role === "") {
        const tutRow = sql.exec("SELECT COALESCE(tut,0) AS tut FROM players WHERE nick = ?", nickIn).toArray()[0];
        if (tutRow && !tutRow.tut) this.seedRoomStars(3 + Math.floor(Math.random() * 3));
      }
      const payload = this.welcomePayload(nickIn, prof, row.x, row.y, role, isSomi, ws);
      this.send(ws, payload);
      this.broadcastZone("", { t: "prof", nick: nickIn, prof }, ws);
      if (role !== "haku" && nickIn !== "하쿠") this.broadcastZone("", { t: "wake", nick: nickIn, prof, x: row.x, y: row.y, role, zone: "" }, ws);
      this.syncBots();
      this.pushCounts();
      this.ensureAlarm();
      return;
    }

    const a = this.me(ws);
    if (!a) return;
    /* v24(14) : 모바일 좀비 연결 감지용 핑 — 받으면 즉시 퐁으로 답한다 */
    if (m.t === "ping") {
      this.send(ws, { t: "pong", ts: Date.now() });
      return;
    }
    const nick = a.nick;
    const row = sql.exec("SELECT role, COALESCE(stars,0) AS stars, COALESCE(zone,'') AS zone, COALESCE(out_ban,0) AS out_ban FROM players WHERE nick = ?", nick).toArray()[0] || {};
    const role = row.role || a.role || "";
    const isAdmin = role === "haku" || role === "somi";
    const hasSkill = (sid) => !!this.skillOn(nick, role, sid);

    /* ── v6 : 오프닝 튜토리얼 저장 · 초기화 (하쿠) ── */
    if (m.t === "tut_done") {
      const rel = String(m.rel || "").trim().slice(0, 12);
      sql.exec("UPDATE players SET tut = 1, rel = ? WHERE nick = ?", rel, nick);
      return;
    }
    if (m.t === "tut_reset") {
      if (role !== "haku") return;
      const target = String(m.nick || "").trim();
      if (!target) return;
      sql.exec("UPDATE players SET tut = 0 WHERE nick = ?", target);
      this.sendTo(target, { t: "tut_reset" });
      this.send(ws, { t: "admin_users", list: this.adminUsers() });
      return;
    }

    /* ── v6 : 바깥(밤의 온천 거리) 나가기 · 돌아오기 ── */
    if (m.t === "out_enter") {
      if (role === "ai") return;
      const cur = sql.exec("SELECT COALESCE(stars,0) AS stars, COALESCE(out_gain,0) AS gain, COALESCE(out_day,'') AS day, COALESCE(out_trips,0) AS trips, COALESCE(out_trip_day,'') AS trip_day FROM players WHERE nick = ?", nick).toArray()[0];
      if (!cur) return;
      const today = this.kstDay(Date.now());
      let gain = cur.day === today ? cur.gain : 0;
      let trips = cur.trip_day === today ? (cur.trips || 0) : 0;
      const FR = this.fieldRules();
      /* v24 : 필드 입장 규칙 — 입장 최소 별 개수(기본 5) · 입장 횟수 제한 없음(기본) · 0개 강제 귀환은 하쿠 [필드] 설정 */
      if (role !== "haku") {
        const need = Math.max(0, Number(FR.entryMinStars) || 0);
        if ((cur.stars || 0) < need) return this.send(ws, { t: "err", code: "stars", need, have: cur.stars || 0 });
        if (!Number(FR.entryUnlimited)) {
          const maxTrips = Math.max(1, Number(FR.entryDailyMax) || 1);
          if (trips >= maxTrips) return this.send(ws, { t: "err", code: "entry_limit", max: maxTrips, trips });
        }
      }
      if (role !== "haku") trips += 1;
      /* v32 : 나 말고 필드에 접속 중인 사람이 0명이면 요괴·정예 자리를 비우고 들어간다.
         (혼자 나갔다 들어올 때마다 새 랜덤 자리 · 여럿이 있으면 기존 자리 그대로) */
      const outOthersBefore = this.outOnlineOthers(nick);
      /* v38 : 필드에 아무도 없다가 첫 입장하면 요괴·정예뿐 아니라 일반 별도 비우고
         골고루 다시 깐다. 판정은 필드 기준이라 다실 인원은 무관하다. */
      /* v41 : 배치 방식이 바뀐 첫 입장에서는 다른 사람이 있어도 한 번 재배치한다
         v42 : 필드가 6560×3560 으로 넓어져(old 별·몬스터 좌표가 왼쪽 위에 몰림) 한 번 더 재배치 */
      let spreadMig = false;
      try {
        const mv = sql.exec("SELECT v FROM world_meta WHERE k = 'spread_ver'").toArray()[0];
        if (!mv || Number(mv.v) < 45) {
          spreadMig = true;
          sql.exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('spread_ver', '45')");
        }
      } catch (e) {}
      if (outOthersBefore === 0 || spreadMig) { this.fieldResetMonsters(); this.fieldResetStars(); }
      sql.exec("UPDATE players SET zone = 'out', out_gain = ?, out_day = ?, out_trips = ?, out_trip_day = ?, out_ban = 0, seated = '' WHERE nick = ?", gain, today, trips, today, nick);
      this.posLive.set(nick, { x: OUT_ENTRY.x, y: OUT_ENTRY.y, dir: "down", walking: 0, ts: Date.now() });
      this.outAdd(nick);
      this._sleepSet.delete(nick);
      const list = this.ensureOutStars();
      /* 나를 뺀 모두에게 '바깥으로 나왔다'를 알린다 — 같은 장면(zone)에 있는 사람끼리만 서로 보인다 */
      this.zoneAnnounce(nick, "out", { x: OUT_ENTRY.x, y: OUT_ENTRY.y, dir: "down" }, ws);
      this.send(ws, { t: "out_state", zone: "out", list, stars: cur.stars || 0, ban: 0, players: this.roster(), chat: this.recentChat("out"), field: this.fieldRules(), fieldSkills: this.fieldSkillsOf(nick), x: OUT_ENTRY.x, y: OUT_ENTRY.y, trips, tripMax: Number(FR.entryUnlimited) ? 0 : FR.entryDailyMax });
      this.send(ws, { t: "out_stars", list });
      /* 몬스터를 미리 배치하고 지금 위치를 보낸다 (모두 같은 자리에서 본다) */
      this.ensureYokai();
      this.send(ws, this.yokaiPayload());
      this.ensureAlarm();
      return;
    }
    if (m.t === "out_leave") {
      sql.exec("UPDATE players SET zone = '' WHERE nick = ?", nick);
      this.outDel(nick);
      if (this.invis) delete this.invis[nick];
      if (this.gale) delete this.gale[nick];
      this.zoneAnnounce(nick, "", null, ws);
      this.send(ws, { t: "out_state", zone: "in", list: this.outList(), stars: row.stars || 0, players: this.roster(), chat: this.recentChat("") });
      return;
    }
    if (m.t === "out_hit") {
      const cur = sql.exec("SELECT COALESCE(stars,0) AS stars, COALESCE(zone,'') AS zone FROM players WHERE nick = ?", nick).toArray()[0];
      if (!cur || cur.zone !== "out") return;
      if (role === "haku") return;   /* 하쿠는 깎이지 않는다 */
      /* v16 : 서버가 0.9초에 한 번만 깎는다 (연속 프레임 중복 차감 방지) */
      if (!this.hitAt) this.hitAt = new Map();
      const nowH = Date.now();
      if (nowH - (this.hitAt.get(nick) || 0) < 900) return;
      this.hitAt.set(nick, nowH);
      const R = this.fieldRules();
      const boss = m.kind === "boss" || m.kind === "elite";
      /* v28(20) : 별 공격력 상한 없음 — 최소 1 이상 정수만 보장 */
      const dmg = Math.max(1, Math.floor(Number(boss ? R.bossStar : R.monStar)) || 1);
      const stars = Math.max(0, (cur.stars || 0) - dmg);
      /* v24 : 별 0개가 되면 강제 귀환(하쿠가 구해줌) — 하쿠가 [필드] 설정에서 끌 수 있다 */
      if (stars <= 0 && Number(R.zeroRescue)) {
        sql.exec("UPDATE players SET stars = ?, zone = '', out_ban = 0 WHERE nick = ?", stars, nick);
        this.outDel(nick);
        this.zoneAnnounce(nick, "", null, ws);
        this.send(ws, { t: "out_rescue", total: stars, ban: 0 });
        this.send(ws, { t: "out_state", zone: "in", list: this.outList(), stars, ban: 0, players: this.roster(), chat: this.recentChat("") });
        this.pushRank();
      } else {
        sql.exec("UPDATE players SET stars = ? WHERE nick = ?", stars, nick);
        this.send(ws, { t: "out_hit_ok", total: stars, hits: Number(m.hits) || 1, n: dmg, boss: boss ? 1 : 0 });
        this.pushRank();
      }
      return;
    }
    if (m.t === "out_star_take") {
      if (role === "haku") return;   /* 하쿠는 별에 닿아도 줍지 않는다 */
      /* v17 : 투명(5초) 중에는 별을 줍지 않는다 */
      if (this.invis && this.invis[nick] > Date.now()) return;
      /* v27(15) : 정예 보너스 별은 메모리("b" + 번호)에서, 보통 별은 DB 에서 찾는다 */
      const raw = String(m.id === undefined || m.id === null ? "" : m.id);
      const bonusSeq = raw.charAt(0) === "b" ? (Number(raw.slice(1)) || 0) : 0;
      let want = 0;
      let st = null;
      if (bonusSeq) {
        const b = (this.bonusList() || []).find((x) => x.seq === bonusSeq);
        if (!b) return;
        /* v47 : 보너스 별 개수 상한 해제 */
        want = Math.max(1, Math.floor(Number(b.val) || 3));
      } else {
        const id = Number(raw) || 0;
        st = sql.exec("SELECT id, src FROM stars WHERE id = ? AND taken = 0 AND taken_ts = 0 AND COALESCE(src,'') IN ('out','gold')", id).toArray()[0];
        if (!st) return;
        want = st.src === "gold" ? 3 : 1;
      }
      const cur = sql.exec("SELECT COALESCE(stars,0) AS stars, COALESCE(zone,'') AS zone, COALESCE(out_gain,0) AS gain, COALESCE(out_day,'') AS day FROM players WHERE nick = ?", nick).toArray()[0];
      if (!cur || cur.zone !== "out") return;
      const today = this.kstDay(Date.now());
      let gain = cur.day === today ? cur.gain : 0;
      let got = want;
      /* v30(2) : 정예 보너스 별(bonusSeq)은 하루 바컸 한도(starCap) 확인·차감 대상에서 뺐다 —
         한도(기본 200개 등)를 다 콸아도 보너스 별은 언제나 그대로 주워진다. */
      if (role !== "haku" && !bonusSeq) {
        const cap = this.fieldRules().starCap;
        const left = cap - gain;
        if (left <= 0) {
          /* v16 : 오늘 몫을 다 모았으면 별을 없애지 않고 그대로 둔다 (가까이 가도 획득 불가) */
          const t = Date.now();
          if (t - (this.capAt ? (this.capAt.get(nick) || 0) : 0) > 2500) {
            this.capAt = this.capAt || new Map();
            this.capAt.set(nick, t);
            this.send(ws, { t: "out_cap", cap });
          }
          return;
        }
        got = Math.min(want, left);
      }
      const stars = (cur.stars || 0) + got;
      /* v30(2) : 보너스 별은 out_gain 에도 넣지 않는다 (일반 바깥 별 누적 규칙은 그대로) */
      if (!bonusSeq) gain += got;
      if (bonusSeq) {
        this.bonusStars = (this.bonusStars || []).filter((b) => b.seq !== bonusSeq);
      } else {
        sql.exec("UPDATE stars SET taken = 1, by = ?, taken_ts = ? WHERE id = ?", nick, Date.now(), st.id);
        this.starTaken(st.src);
      }
      sql.exec("UPDATE players SET stars = ?, out_gain = ?, out_day = ? WHERE nick = ?", stars, gain, today, nick);
      this.outBroadcast({ t: "out_stars", list: this.outList() });
      this.send(ws, { t: "star_gain", n: got, total: stars, why: "out" });
      this.pushRank();
      return;
    }

    /* ── v16 : 하쿠 필드 설정 조회·저장 ── */
    if (m.t === "field_rules") {
      if (role !== "haku") return;
      this.send(ws, this.fieldPayload());
      return;
    }
    if (m.t === "field_rules_set") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      const rules = this.fieldRulesSet(m.rules || {});
      this.broadcast({ t: "field_rules", rules });
      /* v47 : 필드 설정을 저장하면 별 상한(starMax)이 늘어난 만큼 필드 별을 즉시 채우고
         접속 중인 모든 필드 화면에 바로 알린다. field_rules_saved 의 stats 도 갱신된 뒤 값을 보낸다 */
      this.ensureOutStars();
      this.outBroadcast({ t: "out_stars", list: this.outList() });
      this.send(ws, { t: "field_rules_saved", rules, stats: this.fieldStats() });
      /* v19 : 새 설정으로 몬스터를 다시 배치하고, 접속 중인 모든 필드 화면에 즉시 밀어 준다
         (탐지 범위·표시를 바꾸면 새로고침 없이 점선 원 크기가 바로 따라온다) */
      this.ensureYokai();
      this.pushYokai();
      return;
    }
    /* ── v18 : 하쿠 필드 별 관리 (지금 뿌리기 · 모두 비우기) ── */
    if (m.t === "field_star_rain") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      /* v47 : 뿌릴 개수 상한 해제 — 최소 1개만 보장 */
      const n = Math.max(1, Math.floor(Number(m.n) || 10));
      let made = 0;
      for (let i = 0; i < n; i++) if (this.outSpawn(false)) made++;
      const list = this.outList();
      this.outBroadcast({ t: "out_stars", list });
      this.send(ws, { t: "field_star_done", what: "rain", n: made, live: list.length });
      return;
    }
    if (m.t === "field_star_clear") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      try { this.sql().exec("DELETE FROM stars WHERE taken = 0 AND taken_ts = 0 AND COALESCE(src,'') IN ('out','gold')"); } catch (e) {}
      this._star = { live: null, last: (this._star && this._star.last) || 0, born: (this._star && this._star.born) || [], src: {} };
      const list = this.outList();
      this.outBroadcast({ t: "out_stars", list });
      this.send(ws, { t: "field_star_done", what: "clear", n: 0, live: list.length });
      return;
    }
    /* ── v16 : 필드스킬 구매 · 사용 ── */
    if (m.t === "field_buy") {
      const id = String(m.id || "");
      const R = this.fieldRules();
      if (!R.skills[id]) return this.send(ws, { t: "err", code: "form" });
      const price = R.skills[id].price;
      /* v24 : 필드스킬은 한 번에 무조건 1회 사용으로 고정 */
      const cnt = 1;
      const cur = sql.exec("SELECT COALESCE(stars,0) AS stars FROM players WHERE nick = ?", nick).toArray()[0] || { stars: 0 };
      if (role !== "haku" && price > 0 && (cur.stars || 0) < price) return this.send(ws, { t: "err", code: "stars", need: price, have: cur.stars || 0 });
      if (role !== "haku" && price > 0) sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", price, nick);
      const have = this.fieldSkillsOf(nick);
      have[id] = (have[id] || 0) + cnt;
      this.fieldSkillsSet(nick, have);
      this.send(ws, { t: "field_skills", list: have });
      this.send(ws, { t: "field_buy_ok", id, name: FSKILL_NAME[id] || id, price, count: cnt, stars: Math.max(0, (cur.stars || 0) - (role === "haku" ? 0 : price)) });
      this.pushRank();
      return;
    }
    if (m.t === "field_use") {
      const id = String(m.id || "");
      const have = this.fieldSkillsOf(nick);
      if (!have[id]) return this.send(ws, { t: "field_use_no", id, list: have });
      if (row.zone !== "out") return this.send(ws, { t: "field_use_no", id, list: have });
      if (id === "teleport") {
        const x = Math.max(OUT.minX, Math.min(OUT.maxX, Number(m.x) || 0));
        const y = Math.max(OUT.minY, Math.min(OUT.maxY, Number(m.y) || 0));
        if (!this.fieldFree(x, y, 12)) return this.send(ws, { t: "field_use_no", id, list: have });
        have[id]--; this.fieldSkillsSet(nick, have);
        this.posLive.set(nick, { x, y, dir: row.dir || "down", walking: 0, ts: Date.now() });
        sql.exec("UPDATE players SET x = ?, y = ? WHERE nick = ?", x, y, nick);
        this.broadcastZone("out", { t: "move", nick, x, y, d: row.dir || "down", w: 0, zone: "out" }, ws);
        this.send(ws, { t: "field_use_ok", id, x, y, list: have });
        return;
      }
      if (id === "invis") {
        /* v17 : 몬스터에게 들킨 상태에서는 쓸 수 없다 */
        if (this._spotted && this._spotted.has(nick)) return this.send(ws, { t: "field_use_no", id, reason: "seen", list: have });
        have[id]--; this.fieldSkillsSet(nick, have);
        if (!this.invis) this.invis = {};
        this.invis[nick] = Date.now() + 5000;
        this.send(ws, { t: "field_use_ok", id, until: this.invis[nick], list: have });
        return;
      }
      if (id === "gale") {
        /* v24 : 💨 축지법 — 하쿠가 정한 지속 시간(초) 동안 이동 속도 배율(배) (배율은 화면이 계산) */
        have[id]--; this.fieldSkillsSet(nick, have);
        if (!this.gale) this.gale = {};
        const gr = this.fieldRules();
        const sec = Math.max(1, Math.floor(Number(gr.galeSec) || 5));
        this.gale[nick] = Date.now() + sec * 1000;
        this.send(ws, { t: "field_use_ok", id, until: this.gale[nick], galeSec: sec, galeSpeed: Number(gr.galeSpeed) || 1.8, list: have });
        return;
      }
      if (id === "return") {
        have[id]--; this.fieldSkillsSet(nick, have);
        if (this.invis) delete this.invis[nick];
        if (this.gale) delete this.gale[nick];
        sql.exec("UPDATE players SET zone = '' WHERE nick = ?", nick);
        this.outDel(nick);
        this.zoneAnnounce(nick, "", null, ws);
        this.send(ws, { t: "field_use_ok", id, list: have });
        this.send(ws, { t: "out_state", zone: "in", list: this.outList(), stars: row.stars || 0, ban: 0, players: this.roster(), chat: this.recentChat("") });
        return;
      }
      return;
    }
    /* ── v16 : 방석 앉기 ── */
    if (m.t === "seat") {
      const fid = String(m.furn || "");
      if (fid) {
        const f = sql.exec("SELECT id, type FROM furniture WHERE id = ?", Number(fid)).toArray()[0];
        if (!f || RIDE_FURN.indexOf(f.type) < 0) return this.send(ws, { t: "err", code: "no_floor" });
      }
      sql.exec("UPDATE players SET seated = ? WHERE nick = ?", fid, nick);
      if (!this._seatLive) this._seatLive = new Set();
      if (fid) this._seatLive.add(nick); else this._seatLive.delete(nick);
      this.broadcastZone(row.zone || "", { t: "seat", nick, furn: fid, zone: row.zone || "" });
      return;
    }
    /* ── v26 : 달구 레벨업 · 레벨 조회 ── */
    if (m.t === "dog_level_get") {
      this.send(ws, { t: "dog_levels", list: this.dogLevelAll(), cfg: this.dogLvCfg() });
      return;
    }
    if (m.t === "dog_levelup") {
      if (role === "ai") return;
      /* 내가 소환한 달구가 있어야 레벨업할 수 있다 */
      const dog = sql.exec("SELECT id, owner FROM bots WHERE art = 'dalgu' AND mode <> 'test'").toArray()[0];
      if (!dog) return this.send(ws, { t: "err", code: "dog_none" });
      const lv = this.dogLevelOf(nick);
      if (lv >= 10) return this.send(ws, { t: "err", code: "dog_max" });
      const cfg = this.dogLvCfg();
      const need = Math.max(1, Math.floor(Number(cfg.cost[lv - 1]) || 3));
      const stars = Number(row.stars) || 0;
      /* v42 : 하쿠(관리자)는 별이 0개여도 무료로 레벨업한다 (별 부족 체크·차감 생략) */
      const freeLv = role === "haku" || role === "admin";
      let spent = 0;
      if (!freeLv) {
        if (stars < need) return this.send(ws, { t: "err", code: "stars", need, have: stars });
        sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", need, nick);
        this.send(ws, { t: "stars_you", n: stars - need, spent: need });
        spent = need;
      }
      const nextLv = lv + 1;
      /* v42 : 공용 달구 — 누가 레벨업하든 공용 키('dalgu')·달구 소유자·누른 사람을 모두 같은 레벨로 올린다 */
      const ownerKey = String(dog.owner || "");
      this.dogLevelSet(DOG_SHARED_KEY, nextLv);
      this.dogLevelSet(nick, nextLv);
      if (ownerKey && ownerKey !== nick) this.dogLevelSet(ownerKey, nextLv);
      this.send(ws, { t: "dog_level", nick, lv: nextLv, prev: lv, spent, free: freeLv ? 1 : 0, cfg, owner: ownerKey, shared: DOG_SHARED_KEY });
      /* v42 : 실내("")와 필드("out") 모두에 전파 */
      this.broadcast({ t: "dog_level", nick, lv: nextLv, prev: lv, spent: 0, owner: ownerKey, shared: DOG_SHARED_KEY }, ws);
      return;
    }
    /* ── v16 : 소환 캐릭터 상호작용 (달구 산책·밥, 가오나시 별 뿌리기) ── */
    if (m.t === "bot_act") {
      const id = String(m.id || "");
      const act = String(m.act || "");
      const b = sql.exec("SELECT id, art, mode, owner FROM bots WHERE id = ?", id).toArray()[0];
      if (!b) return;
      const art = b.art;
      if (art === "dalgu") {
        const st = this.botLive.get(id) || {};
        if (act === "walk") {
          /* v22 : 목줄 쿨타임 — 풀린 뒤 하쿠가 정한 초만큼 쉬어야 다시 맬 수 있다 */
          const leftMs = Math.max(0, (Number((this.botLive.get(id) || {}).leashCoolUntil) || 0) - Date.now());
          if (leftMs > 0) {
            this.sendBot(id, { t: "bot_say", id, txt: "달구가 숨을 고르는 중이에요… (" + Math.ceil(leftMs / 1000) + "초 뒤에 목줄)" });
            this.send(ws, { t: "dog_state", id, walk: 0, cool: Math.ceil(leftMs / 1000) });
            return;
          }
          st.follow = { nick, until: Date.now() + (Math.max(1, Number(this.fieldRules().dogWalkSec) || 120)) * 1000, leash: 1 };
          this.botLive.set(id, st);
          this.sendBot(id, { t: "bot_say", id, txt: "멍멍! (목줄을 물고 따라갈게!)" });
          this.outBroadcastDog(id, { t: "dog_state", id, walk: 1, walkUntil: st.follow.until, nick });
          return;
        }
        if (act === "off") {
          /* v20 : 목줄 해제 — 실내·필드 어디서든 바로 풀린다 (v22 : 여기서부터 쿨타임 시작) */
          st.follow = null; st.walking = false;
          st.leashCoolUntil = Date.now() + this.dogCoolMs();
          this.botLive.set(id, st);
          this.sendBot(id, { t: "bot_say", id, txt: "멍… (목줄이 풀렸다!)" });
          this.outBroadcastDog(id, { t: "dog_state", id, walk: 0, nick });
          this.outBroadcast({ t: "dog_state", id, walk: 0, nick });
          return;
        }
        if (act === "feed") {
          /* v36 : 달구 밥·간식 주기 — 밥그릇이 있으면 그리로, 없으면 사람 곁 빈 바닥에서 먹는다 */
          const nowF = Date.now();
          const coolLeft = Math.max(0, (Number(st.feedCoolUntil) || 0) - nowF);
          if (coolLeft > 0) {
            this.sendBot(id, { t: "bot_say", id, txt: "멍… (아직 배불러! " + Math.ceil(coolLeft / 1000) + "초 뒤에 또 줘)" });
            return;
          }
          if ((Number(st.eatingUntil) || 0) > nowF) return;   /* 이미 먹는 중 */
          const furns = this.furnList();
          const bowl = furns.filter((f) => f.type === "bowl")[0];
          const my = this.posLive.get(nick) || null;
          let target = null;
          if (bowl) target = this.freeNear(bowl.x, bowl.y - 30, furns, 70) || this.freeNear(bowl.x, bowl.y + 24, furns, 70);
          else {
            const px = my ? my.x : st.x, py = my ? my.y : st.y;
            target = this.freeNear(px, py + 30, furns, 110) || this.freeNear(st.x, st.y, furns, 70);
          }
          if (!target) return this.send(ws, { t: "err", code: "no_floor" });
          st.go = { x: target.x, y: target.y, feed: 1 };
          st.feedBy = nick;
          st.feedFood = String(m.food || "");
          st.follow = null;
          st.walking = false;
          this.botLive.set(id, st);
          this.outBroadcastDog(id, { t: "dog_state", id, walk: 0, nick });
          this.sendBot(id, { t: "bot_say", id, txt: st.feedFood === "간식" ? "멍멍! (간식이다!)" : "멍! (밥이다!)" });
          return;
        }
        return;
      }
      if (art === "koko") {
        /* v36 : 코코 먹이 주기 — 풀잎 놀이터가 있으면 그 잎 위로 올라가 먹는다 */
        if (act === "feed") {
          const nowK = Date.now();
          const st = this.botLive.get(id) || {};
          const coolLeft = Math.max(0, (Number(st.feedCoolUntil) || 0) - nowK);
          if (coolLeft > 0) {
            this.sendBot(id, { t: "bot_say", id, txt: "낫… (아직 배불러! " + Math.ceil(coolLeft / 1000) + "초 뒤에 또 줘)" });
            return;
          }
          if ((Number(st.eatUntil) || 0) > nowK) return;   /* 이미 먹는 중 */
          const furns = this.furnList();
          const leaf = furns.filter((f) => f.type === "leaf_park")[0];
          const my = this.posLive.get(nick) || null;
          let target = null, onLeaf = false;
          if (leaf) {
            target = this.freeNear(leaf.x, leaf.y + 34, furns, 90);
            onLeaf = !!target;
          } else {
            const px = my ? my.x : st.x, py = my ? my.y : st.y;
            target = this.freeNear(px, py + 26, furns, 100) || this.freeNear(st.x, st.y, furns, 70);
          }
          if (!target) return this.send(ws, { t: "err", code: "no_floor" });
          st.go = { x: target.x, y: target.y, feed: 1, leaf: onLeaf ? 1 : 0 };
          st.feedBy = nick;
          st.feedFood = String(m.food || "");
          st.walking = false;
          this.botLive.set(id, st);
          this.sendBot(id, { t: "bot_say", id, txt: (st.feedFood || "먹이") + " 냄새가 나! (사뿐사뿐…)" });
          return;
        }
        /* 풀잎 놀이터로 놀러 가기 */
        if (act === "play") {
          const st = this.botLive.get(id) || {};
          const leaf = this.furnList().filter((f) => f.type === "leaf_park")[0];
          if (!leaf) {
            this.sendBot(id, { t: "bot_say", id, txt: "낫… (풀잎이 아직 없어)" });
            return;
          }
          const spot = this.freeNear(leaf.x, leaf.y + 34, this.furnList(), 90);
          if (!spot) return;
          st.go = { x: spot.x, y: spot.y, leaf: 1 };
          st.walking = false;
          this.botLive.set(id, st);
          this.sendBot(id, { t: "bot_say", id, txt: "낫 낫! (풀잎으로 간다!)" });
          return;
        }
        return;
      }
      if (art === "noface" && act === "star") {
        if (!this.noFaceAt) this.noFaceAt = new Map();
        const now = Date.now();
        const last = this.noFaceAt.get(id) || 0;
        if (now - last < 5 * 60000) {
          this.sendBot(id, { t: "bot_say", id, txt: "…… (아직 준비가 안 되었어… " + Math.ceil((5 * 60000 - (now - last)) / 60000) + "분 뒤에 올게.)" });
          return;
        }
        this.noFaceAt.set(id, now);
        const spot = this.randomSpot(this.furnList(), 0, 0, 0, 0);
        sql.exec("INSERT INTO stars (x, y, born, taken, by, taken_ts, src) VALUES (?,?,?,0,'',0,'rain')", spot.x, spot.y, now);
        this.starBorn(now, "rain");
        this.broadcastZone("", { t: "stars", list: this.starList() });
        this.sendBot(id, { t: "bot_say", id, txt: "…… (쨍그랑, 별을 하나 뿌렸어.)" });
        this.broadcastZone("", { t: "bot_act_ok", id, act: "star", name: "가오나시" });
        return;
      }
      return;
    }
    /* ── v16 : AI 방문 캐릭터가 대화 뒤 별 10~20개를 바닥에 뿌린다 ── */
    if (m.t === "ai_star_rain") {
      if (role !== "ai") return;
      const n = Math.max(10, Math.min(20, Math.floor(Number(m.n) || 0) || 12));
      const furn = this.furnList();
      const brow = sql.exec("SELECT x, y FROM bots WHERE id = ?", "ai-" + a.sid).toArray()[0];
      const base = brow ? { x: brow.x, y: brow.y } : (this.posLive.get("ai-" + a.sid) || { x: 560, y: 760 });
      for (let i = 0; i < n; i++) {
        const spot = this.randomSpot(furn, base.x, base.y, 30, 210);
        sql.exec("INSERT INTO stars (x, y, born, taken, by, taken_ts, src) VALUES (?,?,?,0,'',0,'ai')", spot.x, spot.y, Date.now());
        this.starBorn(Date.now(), "ai");
      }
      this.broadcastZone("", { t: "stars", list: this.starList() });
      this.broadcastZone("", { t: "ai_star_gift", name: a.nick, n });
      return;
    }

    /* ── AI 방문 캐릭터 조종 (AI 세션만) ── */
    if (m.t === "bot_ctl") {
      if (role !== "ai") return;
      const id = "ai-" + a.sid;
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY, Math.min(WORLD.maxY, Number(m.y) || 0));
      /* AI도 배치된 가구·벽을 통과하지 못한다 (클라이언트 보정의 서버 확인) */
      if (!this.freeSpot(x, y, this.furnList())) return;
      const dir = ["up", "down", "left", "right"].includes(m.d) ? m.d : "down";
      const walking = m.w ? 1 : 0;
      sql.exec("UPDATE bots SET x = ?, y = ?, dir = ?, walking = ?, ts = ? WHERE id = ?", x, y, dir, walking, Date.now(), id);
      this.broadcastZone("", { t: "bot_move", id, x, y, d: dir, w: walking }, ws);
      return;
    }

    /* ── 잠자는 친구 옮기기 : 잠든 사람·AI 캐릭터의 자리를 옮긴다 ── */
    if (m.t === "move_sleeper") {
      if (!hasSkill("movefriend")) return this.send(ws, { t: "err", code: "skill_off" });
      const target = String(m.nick || "").trim();
      const botId = String(m.bot || "").trim();
      if (!target && !botId) return;
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY, Math.min(WORLD.maxY, Number(m.y) || 0));
      if (!this.freeSpot(x, y, this.furnList())) return this.send(ws, { t: "err", code: "no_floor" });

      /* 1) 사람 캐릭터 */
      if (target) {
        const trow = sql.exec("SELECT nick, sleeping FROM players WHERE nick = ?", target).toArray()[0];
        if (trow && trow.sleeping) {
          sql.exec("UPDATE players SET x = ?, y = ?, walking = 0, ts = ? WHERE nick = ?", x, y, Date.now(), target);
          this.broadcastZone(this.zoneOfNick(target), { t: "move", nick: target, x, y, d: "down", w: 0 });
          this.send(ws, { t: "moved", name: target, x, y });
          return;
        }
      }
      /* 2) 잠든 AI 캐릭터 (bot) */
      if (botId) {
        const brow = sql.exec("SELECT id, name, COALESCE(sleeping,0) AS sleeping FROM bots WHERE id = ?", botId).toArray()[0];
        if (brow && brow.sleeping) {
          /* 잠든 캐릭터의 저장 좌표와 서버 이동 상태를 함께 옮긴다 */
          const bt = Date.now();
          sql.exec("UPDATE bots SET x = ?, y = ?, dir = 'down', walking = 0, tx = ?, ty = ?, ts = ? WHERE id = ?", x, y, x, y, bt, botId);
          const live = this.botLive.get(botId);
          if (live) { live.x = x; live.y = y; live.dir = "down"; live.walking = false; live.tx = x; live.ty = y; live.next = 0; }
          this.broadcastZone("", { t: "bot_move", id: botId, x, y, d: "down", w: 0 });
          this.syncBots();
          this.send(ws, { t: "moved", name: brow.name || "AI 친구", x, y });
          return;
        }
      }
      return this.send(ws, { t: "err", code: "not_sleeping" });
    }

    if (m.t === "move") {
      /* 앉아 있다가 움직이면 방석에서 일어난다
         (v17 : 앉은 사람이 없으면 UPDATE 를 보내지 않는다 — 걷는 동안의 헛쓰기 제거) */
      if (m.w) {
        if (this._seatLive === null) {
          try {
            this._seatLive = new Set(this.sql().exec("SELECT nick FROM players WHERE COALESCE(seated,'') <> ''").toArray().map((r) => r.nick));
          } catch (e) { this._seatLive = new Set(); }
        }
        if (this._seatLive.has(nick)) {
          this._seatLive.delete(nick);
          try { sql.exec("UPDATE players SET seated = '' WHERE nick = ?", nick); } catch (e) {}
        }
      }
      const B = row.zone === "out" ? OUT : WORLD;
      const x = Math.max(B.minX, Math.min(B.maxX, Number(m.x) || 0));
      const y = Math.max(B.minY, Math.min(B.maxY, Number(m.y) || 0));
      const dir = ["up", "down", "left", "right"].includes(m.d) ? m.d : "down";
      const walking = m.w ? 1 : 0;
      const now = Date.now();
      const last = this.posLive.get(nick) || { x: 0, y: 0, dir: "", walking: -1, ts: 0 };
      this.posLive.set(nick, { x, y, dir, walking, ts: now });
      this._sleepSet.delete(nick);
      if (row.zone === "out") this.outAdd(nick);
      /* 자리 저장은 10초에 한 번 + 방향·멈출 때만 (무료 플랜 쓰기 절약) */
      if (now - last.ts > 10000 || dir !== last.dir || (last.walking && !walking)) {
        sql.exec("UPDATE players SET x = ?, y = ?, dir = ?, walking = ?, ts = ? WHERE nick = ?", x, y, dir, walking, now, nick);
      }
      this.broadcastZone(row.zone || "", { t: "move", nick, x, y, d: dir, w: walking, zone: row.zone || "" }, ws);
      if (role === "haku") {
        const lb = this.posLive.get("bot:haku") || { ts: 0, dir: "", walking: -1 };
        this.posLive.set("bot:haku", { x, y, dir, walking, ts: now });
        if (now - lb.ts > 2000 || dir !== lb.dir || walking !== lb.walking) {
          sql.exec("UPDATE bots SET x = ?, y = ?, dir = ?, walking = ?, ts = ? WHERE id = 'haku'", x, y, dir, walking, now);
        }
        const hb = this.botLive.get("haku");
        if (hb) { hb.x = x; hb.y = y; hb.dir = dir; hb.walking = !!walking; }
      }
      return;
    }

    if (m.t === "chat") {
      const txt = String(m.txt || "").trim().slice(0, 120);
      if (!txt) return;
      const ts = Date.now();
      try { sql.exec("INSERT INTO chat (nick, txt, ts, zone) VALUES (?,?,?,?)", nick, txt, ts, row.zone || ""); }
      catch (e) { sql.exec("INSERT INTO chat (nick, txt, ts) VALUES (?,?,?)", nick, txt, ts); }
      sql.exec("DELETE FROM chat WHERE id <= (SELECT MAX(id) - 300 FROM chat)");
      this.broadcastZone(row.zone || "", { t: "chat", nick, txt, ts, zone: row.zone || "" });
      /* v16 : [달구야 이리와] 패시브 — 달구가 "멍멍" 하고 1분 붙어 다닌다 */
      const flat = txt.replace(/\s+/g, "");
      if (flat.indexOf("달구") >= 0 && (flat.indexOf("이리와") >= 0 || flat.indexOf("이리") >= 0)) {
        const dg = sql.exec("SELECT id FROM bots WHERE art = 'dalgu'").toArray()[0];
        if (dg) {
          const st = this.botLive.get(dg.id) || {};
          st.follow = { nick, until: Date.now() + 60000 };
          st.go = null; st.eatingUntil = 0;
          this.botLive.set(dg.id, st);
          this.sendBot(dg.id, { t: "bot_say", id: dg.id, txt: "멍멍! (달구가 신나게 달려와)" });
          this.broadcastZone("", { t: "dog_state", id: dg.id, follow: 1, followUntil: st.follow.until, nick });
        }
      }
      return;
    }

    if (m.t === "emote") {
      const e = String(m.e || "").slice(0, 4);
      if (!["❤️", "👋", "🎵", "😮", "⭐"].includes(e)) return;
      this.broadcastZone(row.zone || "", { t: "emote", nick, e, zone: row.zone || "" });
      return;
    }

    if (m.t === "bye") {
      if (role === "ai") {
        /* AI 방문 캐릭터도 그 자리에 누워 잠든다 */
        sql.exec("UPDATE bots SET sleeping = 1, walking = 0, ai_until = 0, tx = 0, ty = 0 WHERE mode = 'ai' AND id = ?", "ai-" + a.sid);
        this.syncBots();
        this.pushCounts();
        this.attach(ws, null, null, "");
        try { ws.close(1000, "bye"); } catch (e) {}
        return;
      }
      if (role === "haku") {
        /* 하쿠는 잠들지 않고 지킴이 봇으로 복귀 (row 는 away 로 숨겨 별 기록만 남긴다) */
        /* v43 : 하쿠가 필드에 있었으면 지킴이 봇도 다실 빈 자리로 돌아와 선다 */
        const fspot = this.returnFieldToRoomSleep(nick, { sid: a.sid, away: 1, clearSid: true, except: ws, announce: false });
        const r = fspot ? { x: fspot.x, y: fspot.y, dir: "down" } : sql.exec("SELECT x, y, dir FROM players WHERE nick = ?", nick).toArray()[0];
        if (!fspot) {
          sql.exec("UPDATE players SET sleeping = 1, away = 1, walking = 0, sid = '', sleep_ts = ? WHERE nick = ?", Date.now(), nick);
          this.outDel(nick); this._sleepSet.add(nick);
        }
        sql.exec("DELETE FROM bots WHERE mode = 'test'");
        sql.exec("UPDATE bots SET controlled = 0, x = ?, y = ?, dir = ?, walking = 0, tx = 0, ty = 0 WHERE id = 'haku'", r ? r.x : 860, r ? r.y : 700, r ? r.dir : "down");
        this.broadcastZone("", { t: "haku_ctl", on: false });
        this.broadcastZone("", { t: "bot_move", id: "haku", x: r ? r.x : 860, y: r ? r.y : 700, d: r ? r.dir : "down", w: 0 });
        this.broadcastZone("", { t: "gone", nick });
        this.syncBots();
        this.pushCounts();
        this.attach(ws, null, null, "");
        try { ws.close(1000, "bye"); } catch (e) {}
        this.ensureAlarm();
        return;
      }
      /* v17 : [테스트] 계정은 나가면 자는 몸(Zzz)을 전혀 남기지 않는다 */
      if (role === "test") {
        /* v43 : 필드에 있었으면 필드 화면에도 gone · zone 을 다실로 되돌린다 */
        const testOut = (row.zone || "") === "out";
        sql.exec("UPDATE players SET sleeping = 0, away = 1, walking = 0, sid = '', sleep_ts = 0, zone = '', seated = '' WHERE nick = ?", nick);
        this.outDel(nick); this._sleepSet.delete(nick);
        if (this.invis) delete this.invis[nick];
        if (this.gale) delete this.gale[nick];
        if (testOut) { this.broadcastZone("out", { t: "gone", nick }); this.posLive.delete(nick); }
        this.broadcastZone(this.zoneOfNick(nick), { t: "gone", nick });
        this.attach(ws, null, null, "");
        this.pushCounts();
        try { ws.close(1000, "bye"); } catch (e) {}
        return;
      }
      /* v43 : 필드('out')에서 로그아웃하면 무조건 다실 안전 자리로 돌아와 잠든다 */
      const fspot = this.returnFieldToRoomSleep(nick, { sid: a.sid, clearSid: true, except: ws });
      if (fspot) {
        sql.exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", nick);
        this.syncBots();
        this.attach(ws, null, null, "");
        this.pushCounts();
        try { ws.close(1000, "bye"); } catch (e) {}
        return;
      }
      sql.exec("UPDATE players SET sleeping = 1, walking = 0, sid = '', sleep_ts = ? WHERE nick = ? AND sid = ?", Date.now(), nick, a.sid);
      this.outDel(nick); this._sleepSet.add(nick);
      const pl = this.posLive.get(nick);
      if (pl) sql.exec("UPDATE players SET x = ?, y = ?, dir = ?, walking = 0 WHERE nick = ?", pl.x, pl.y, pl.dir, nick);
      sql.exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", nick);
      this.broadcastZone(this.zoneOfNick(nick), { t: "sleep", nick });
      this.syncBots();
      this.attach(ws, null, null, "");
      this.pushCounts();
      try { ws.close(1000, "bye"); } catch (e) {}
      return;
    }

    /* ── 내 캐릭터 바꾸기 (이솜·일반 이용자) ── */
    if (m.t === "prof_set") {
      if (role === "haku") return this.send(ws, { t: "err", code: "haku_fixed" });
      const prof = m.prof && typeof m.prof === "object" ? m.prof : null;
      if (!prof || !["kit", "face", "cut"].includes(prof.kind)) return this.send(ws, { t: "err", code: "form" });
      if (!prof.facing) prof.facing = "right";
      if (JSON.stringify(prof).length > 1200000) return this.send(ws, { t: "err", code: "big" });
      sql.exec("UPDATE players SET prof = ? WHERE nick = ?", JSON.stringify(prof), nick);
      this.broadcastZone(this.zoneOfNick(nick), { t: "prof", nick, prof });
      return;
    }

    /* ── 본인 계정(캐릭터) 삭제 : 탈퇴 ── */
    if (m.t === "unregister") {
      if (role === "haku") return this.send(ws, { t: "err", code: "protect" });
      if (role === "somi") sql.exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('isom_claimed', '0')");
      sql.exec("DELETE FROM notes WHERE nick = ?", nick);
      sql.exec("DELETE FROM players WHERE nick = ?", nick);
      sql.exec("DELETE FROM my_friends WHERE nick = ?", nick);
      sql.exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", nick);
      for (const other of this.ctx.getWebSockets()) {
        const oa = this.me(other);
        if (oa && oa.nick === nick) {
          this.send(other, { t: "unregistered" });
          this.attach(other, null, null, "");
          try { other.close(4004, "unregister"); } catch (e) {}
        }
      }
      this.broadcastZone(row.zone || "", { t: "gone", nick, why: "unregister" });
      this.pushCounts();
      return;
    }

    /* ── 하쿠 관리 : 별 수치 조회 · 수정 · 초기화 ── */
    if (m.t === "admin_stars") {
      if (role !== "haku") return;
      this.send(ws, { t: "admin_stars", list: this.adminUsers().filter((u) => u.role !== "haku") });
      return;
    }
    /* ── 하쿠 관리 : 별 생성 규칙 조회 · 저장 (즉시 적용) ── */
    if (m.t === "star_rules") {
      if (role !== "haku") return;
      this.send(ws, this.starRulesPayload());
      return;
    }
    if (m.t === "star_rules_set") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      this.starRulesSet(m.rules || {});
      const payload = this.starRulesPayload();
      /* 열려 있는 하쿠 화면 모두에 새 규칙을 알린다 */
      for (const other of this.ctx.getWebSockets()) {
        const oa = this.me(other);
        if (oa && oa.role === "haku") this.send(other, payload);
      }
      this.send(ws, { t: "star_rules_saved", rules: payload.rules, stats: payload.stats });
      return;
    }
    if (m.t === "star_set") {
      if (role !== "haku") return;
      const target = String(m.nick || "").trim();
      if (!target || target === "하쿠") return this.send(ws, { t: "err", code: "protect" });
      const n = Math.max(0, Math.min(99999, Math.floor(Number(m.n) || 0)));
      const ex = sql.exec("SELECT nick FROM players WHERE nick = ?", target).toArray()[0];
      if (!ex) return this.send(ws, { t: "err", code: "kick_none" });
      sql.exec("UPDATE players SET stars = ? WHERE nick = ?", n, target);
      this.sendTo(target, { t: "star_gain", total: n, why: "admin" });
      this.send(ws, { t: "admin_stars", list: this.adminUsers().filter((u) => u.role !== "haku") });
      this.pushRank();
      return;
    }

    /* ── 하쿠 관리 : 전체 이용자 목록 · 계정 삭제 ── */
    if (m.t === "admin_users") {
      if (role !== "haku") return;
      this.send(ws, { t: "admin_users", list: this.adminUsers() });
      return;
    }
    if (m.t === "admin_bots") {
      if (role !== "haku") return;
      this.send(ws, { t: "admin_bots", list: this.allBots().filter((b) => b.id !== "haku") });
      return;
    }
    if (m.t === "admin_invites") {
      if (role !== "haku") return;
      const list = sql.exec("SELECT code, by, ts, used, used_by, revoked, refunded, expires FROM invites ORDER BY ts DESC LIMIT 40").toArray();
      this.send(ws, { t: "admin_invites", list });
      return;
    }

    /* ── 하쿠 : 채팅 전체 비우기 (다실·바깥 모든 접속자 화면에서 즉시 지운다) ── */
    if (m.t === "chat_clear") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      sql.exec("DELETE FROM chat");
      this.broadcast({ t: "chat_clear" });
      return;
    }

    /* ── 하쿠 : 별 실시간 조종 (전부 삭제 · 원하는 개수 즉시 생성) ── */
    if (m.t === "star_clear") {
      if (role !== "haku") return;
      sql.exec("DELETE FROM stars WHERE taken = 0");
      this._star.live = 0; this._star.src = {};
      this.broadcastZone("", { t: "stars", list: this.starList() });
      return;
    }
    /* ── 하쿠 : [✨ 다실에 별 생성하기] 스킬 (생성 주기·일일 상한·최대 개수와 무관) ── */
    if (m.t === "star_rain") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      const n = Math.max(1, Math.min(10, Math.floor(Number(m.n) || 1)));
      const furn = this.furnList();
      for (let i = 0; i < n; i++) {
        const spot = this.randomSpot(furn, 0, 0, 0, 0);
        sql.exec("INSERT INTO stars (x, y, born, taken, by, taken_ts, src) VALUES (?,?,?,0,'',0,'rain')", spot.x, spot.y, Date.now());
        this.starBorn(Date.now(), "rain");
      }
      this.broadcastZone("", { t: "stars", list: this.starList() });
      this.send(ws, { t: "stars_spawned", n });
      return;
    }
    if (m.t === "star_spawn") {
      if (role !== "haku") return;
      const n = Math.max(1, Math.min(40, Math.floor(Number(m.n) || 1)));
      for (let i = 0; i < n; i++) {
        const spot = this.randomSpot(this.furnList(), 0, 0, 0, 0);
        sql.exec("INSERT INTO stars (x, y, born, taken, by, taken_ts, src) VALUES (?,?,?,0,'',0,'admin')", spot.x, spot.y, Date.now());
        this.starBorn(Date.now(), "admin");
      }
      this.broadcastZone("", { t: "stars", list: this.starList() });
      this.send(ws, { t: "stars_spawned", n });
      return;
    }

    /* ── 스킬 : 목록 · 이용자별 ON/OFF · 새 스킬 등록(준비중) ── */
    if (m.t === "skill_list") {
      this.send(ws, { t: "skills", list: this.mySkills(nick, role) });
      if (role === "haku") this.send(ws, { t: "skill_matrix", data: this.skillMatrix() });
      return;
    }
    if (m.t === "skill_toggle") {
      if (role !== "haku") return;
      const target = String(m.nick || "").trim();
      const sid = String(m.skill || "").trim();
      if (!target || !sid) return;
      const tr = sql.exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", target).toArray()[0];
      if (!tr) return this.send(ws, { t: "err", code: "kick_none" });
      if (sid === "skilladmin" && target === "하쿠") return this.send(ws, { t: "err", code: "protect" });
      sql.exec("INSERT INTO user_skills (nick, skill, onoff) VALUES (?,?,?) ON CONFLICT(nick, skill) DO UPDATE SET onoff = excluded.onoff", target, sid, m.on ? 1 : 0);
      this.pushSkills();
      return;
    }
    if (m.t === "skill_common_set") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      const on = this.roomSkillCommonSet(m.on ? 1 : 0);
      this.pushSkills();
      this.send(ws, { t: "skill_common_saved", on });
      return;
    }
    /* v26(3) : 다실 스킬 공통 1세트 — 전체 적용이 켜져 있을 때 이 한 세트가 모든 이용자에게 적용된다 */
    if (m.t === "skill_common_skill") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      const sid = String(m.skill || "").trim();
      if (!sid || ROOM_COMMON_SKILLS.indexOf(sid) < 0) return;
      const set = this.roomSkillCommonMap();
      set[sid] = m.on ? 1 : 0;
      try { this.sql().exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('room_skill_common_set', ?)", JSON.stringify(set)); } catch (e) {}
      this._rscm = set;
      this.pushSkills();
      return;
    }
    if (m.t === "skill_add") {
      if (role !== "haku") return;
      const name = String(m.name || "").trim().slice(0, 12);
      const body = String(m.body || "").trim().slice(0, 80);
      if (!name) return this.send(ws, { t: "err", code: "form" });
      const id = "sk" + Math.random().toString(36).slice(2, 7);
      sql.exec("INSERT INTO skills (id, name, body, ready, sort, ts) VALUES (?,?,?,0,?,?)", id, name, body, 30, Date.now());
      this.pushSkills();
      return;
    }

    /* ── 나만의 친구 1명 (사진 등록 · 주인 따라다니기 · 교체 · 회수) ── */
    if (m.t === "myfriend_set") {
      if (!hasSkill("myfriend")) return this.send(ws, { t: "err", code: "skill_off" });
      const name = String(m.name || "").trim().slice(0, 10);
      const img = typeof m.img === "string" && m.img.startsWith("data:image/") ? m.img : "";
      if (!name || !img) return this.send(ws, { t: "err", code: "form" });
      if (img.length > 700000) return this.send(ws, { t: "err", code: "big" });
      const scale = Math.max(0.5, Math.min(1, Number(m.scale) || 1)); /* 기본 캐릭터(196px) 이하로 제한 */
      sql.exec("INSERT INTO my_friends (nick, name, img, scale, ts) VALUES (?,?,?,?,?) ON CONFLICT(nick) DO UPDATE SET name = excluded.name, img = excluded.img, scale = excluded.scale, ts = excluded.ts", nick, name, img, scale, Date.now());
      this.spawnFriend(nick);
      this.broadcast({ t: "myfriends", list: this.myFriends() });
      this.syncBots();
      this.pushCounts();
      return;
    }
    if (m.t === "myfriend_del") {
      const target = role === "haku" && m.nick ? String(m.nick) : nick;
      sql.exec("DELETE FROM my_friends WHERE nick = ?", target);
      sql.exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", target);
      this.broadcast({ t: "myfriends", list: this.myFriends() });
      this.syncBots();
      this.pushCounts();
      return;
    }

    /* ── AI 예약 방문 (카드당 하루 2회 · 일회성 토큰) ── */
    if (m.t === "ai_reserve") {
      if (!hasSkill("ai")) return this.send(ws, { t: "err", code: "skill_off" });
      const ai = String(m.ai || "");
      if (!AI_CHARS[ai]) return this.send(ws, { t: "err", code: "form" });
      const at = Number(m.at) || 0;
      if (!at || at < Date.now() - 15 * 60000 || at > Date.now() + 7 * 24 * 3600000) return this.send(ws, { t: "err", code: "ai_time" });
      const day = this.kstDay(at);
      const c = sql.exec("SELECT COUNT(*) AS c FROM ai_invites WHERE by = ? AND ai = ? AND day = ? AND canceled = 0", nick, ai, day).toArray()[0].c;
      if (c >= 2) return this.send(ws, { t: "err", code: "ai_daymax" });
      /* AI 초대 별 개수 : 하쿠는 무료, 이솜·일반 친구는 하쿠가 정한 만큼 (0이면 무료) */
      const aiCost = role === "haku" ? 0 : this.starRules().aiInviteCost;
      const prow = sql.exec("SELECT COALESCE(stars,0) AS stars FROM players WHERE nick = ?", nick).toArray()[0];
      if (aiCost > 0 && (prow ? prow.stars : 0) < aiCost) return this.send(ws, { t: "err", code: "stars", need: aiCost, have: prow ? prow.stars : 0 });
      let token = "";
      for (let i = 0; i < 6; i++) {
        token = makeCode() + makeCode().slice(0, 4);
        if (!sql.exec("SELECT token FROM ai_invites WHERE token = ?", token).toArray()[0]) break;
      }
      sql.exec("INSERT INTO ai_invites (token, ai, by, at, day, used, canceled, visits, cost, ts) VALUES (?,?,?,?,?,0,0,0,?,?)", token, ai, nick, at, day, aiCost, Date.now());
      if (aiCost > 0) {
        sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", aiCost, nick);
        this.send(ws, { t: "star_gain", n: -aiCost, total: Math.max(0, (prow ? prow.stars : 0) - aiCost), why: "ai_invite" });
      }
      this.send(ws, { t: "ai_invites", list: this.aiListFor(nick) });
      if (role === "haku") this.send(ws, { t: "ai_pending", list: this.aiPending() });
      return;
    }
    if (m.t === "ai_list") {
      this.send(ws, { t: "ai_invites", list: this.aiListFor(nick) });
      if (role === "haku") this.send(ws, { t: "ai_pending", list: this.aiPending() });
      return;
    }
    if (m.t === "ai_cancel") {
      const token = String(m.token || "");
      const r = sql.exec("SELECT token, by, used, COALESCE(cost,0) AS cost FROM ai_invites WHERE token = ?", token).toArray()[0];
      if (!r) return this.send(ws, { t: "err", code: "ai_none" });
      if (r.by !== nick && role !== "haku") return this.send(ws, { t: "err", code: "ai_none" });
      if (r.used) return this.send(ws, { t: "err", code: "ai_used" });
      sql.exec("UPDATE ai_invites SET canceled = 1 WHERE token = ?", token);
      /* 방문 전에 취소하면 냈던 별을 돌려준다 */
      if (r.cost > 0) {
        sql.exec("UPDATE players SET stars = COALESCE(stars,0) + ? WHERE nick = ?", r.cost, r.by);
        this.sendTo(r.by, { t: "star_gain", n: r.cost, why: "ai_invite_cancel" });
      }
      this.sendTo(r.by, { t: "ai_invites", list: this.aiListFor(r.by) });
      if (role === "haku") this.send(ws, { t: "ai_pending", list: this.aiPending() });
      return;
    }
    if (m.t === "star_reset_all") {
      if (role !== "haku") return;
      const rows = sql.exec("SELECT nick FROM players WHERE COALESCE(stars,0) <> 0 AND COALESCE(role,'') <> 'haku'").toArray();
      sql.exec("UPDATE players SET stars = 0 WHERE COALESCE(role,'') <> 'haku'");
      for (const r of rows) this.sendTo(r.nick, { t: "star_gain", total: 0, why: "admin" });
      this.send(ws, { t: "admin_stars", list: this.adminUsers().filter((u) => u.role !== "haku") });
      return;
    }
    if (m.t === "admin_user_del") {
      if (role !== "haku") return;
      const target = String(m.nick || "").trim();
      if (!target) return;
      const ex = sql.exec("SELECT nick, COALESCE(role,'') AS role, COALESCE(zone,'') AS zone FROM players WHERE nick = ?", target).toArray()[0];
      if (!ex) return this.send(ws, { t: "err", code: "kick_none" });
      if (ex.role === "haku" || target === "하쿠") return this.send(ws, { t: "err", code: "kick_protect" });
      /* 주인공(role='somi') 계정은 '처음부터' 확인을 받고 지운다 (지우면 첫 가입 질문 상태로 돌아간다) */
      if (ex.role === "somi" && Number(m.resetSomi) !== 1) return this.send(ws, { t: "err", code: "kick_protect" });
      for (const other of this.ctx.getWebSockets()) {
        const oa = this.me(other);
        if (oa && oa.nick === target) {
          this.send(other, { t: "deleted", by: nick });
          this.attach(other, null, null, "");
          try { other.close(4003, "deleted"); } catch (e) {}
        }
      }
      this.outDel(target); this._sleepSet.delete(target);
      sql.exec("DELETE FROM notes WHERE nick = ?", target);
      sql.exec("DELETE FROM players WHERE nick = ?", target);
      sql.exec("DELETE FROM my_friends WHERE nick = ?", target);
      sql.exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", target);
      /* 주인공 계정을 지우면 '이솜이 맞나요?' 최초 확인 상태도 처음으로 돌린다 */
      if (ex.role === "somi") {
        sql.exec("INSERT OR REPLACE INTO world_meta (k, v) VALUES ('isom_claimed', '0')");
        sql.exec("DELETE FROM user_skills WHERE nick = ?", target);
      }
      this.broadcastZone((ex && ex.zone) || "", { t: "gone", nick: target, why: "deleted" });
      this.syncBots();
      this.pushCounts();
      this.send(ws, { t: "admin_users", list: this.adminUsers() });
      return;
    }

    /* ── 소환 · 해제 (하쿠 도감 / 이솜 친구 초대) ── */
    if (m.t === "bot_spawn") {
      if (!isAdmin) return;
      const cid = String(m.char || "");
      const c = sql.exec("SELECT id, name, art, cost, COALESCE(img,'') AS img FROM chars WHERE id = ?", cid).toArray()[0];
      if (!c) return;
      const art = c.art;
      if (!ARTS[art] && !c.img) return;
      /* 이미 소환된 캐릭터는 다른 사람도 중복 소환 불가 */
      const already = sql.exec("SELECT id FROM bots WHERE (art = ? OR char = ?) AND id <> 'haku'", art, art).toArray()[0];
      if (already) return this.send(ws, { t: "err", code: "dup", name: c.name });
      /* 하쿠가 소환한 캐릭터는 도감·친구 초대 어느 쪽이든 하쿠 본인 세션에만 보인다 */
      const hakuOnly = role === "haku";
      const free = hakuOnly;   /* 하쿠는 별을 쓰지 않는다 */
      const test = hakuOnly;
      if (!free) {
        if ((row.stars || 0) < c.cost) return this.send(ws, { t: "err", code: "stars", need: c.cost, have: row.stars || 0 });
        sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", c.cost, nick);
      }
      const base = sql.exec("SELECT x, y FROM players WHERE nick = ?", nick).toArray()[0] || { x: 560, y: 760 };
      const id = c.id + "-" + Math.random().toString(36).slice(2, 7);
      const spot = this.randomSpot(this.furnList(), base.x, base.y, 90, 170);
      sql.exec(
        "INSERT INTO bots (id, char, name, art, x, y, dir, walking, mode, controlled, owner, cost, ts, tx, ty, next_ts) VALUES (?,?,?,?,?,?,?,0,?,0,?,?,?,0,0,0)",
        id, art, c.name, art, spot.x, spot.y, "down", test ? "test" : "invite", a.sid || nick, c.cost, Date.now()
      );
      this.syncBots();
      this.pushCounts();
      this.send(ws, { t: "stars_you", n: free ? (row.stars || 0) : row.stars - c.cost, spent: 0 });
      this.ensureAlarm();
      return;
    }

    /* ── 하쿠 : AI 캐릭터(아스라다·건빵이) 즉시 테스트 소환 ── */
    if (m.t === "ai_test_spawn") {
      if (role !== "haku") return;
      const ai = String(m.ai || "");
      if (!AI_CHARS[ai]) return this.send(ws, { t: "err", code: "form" });
      const ex = sql.exec("SELECT id FROM bots WHERE (art = ? OR char = ?) AND mode = 'test'", ai, ai).toArray()[0];
      if (ex) {
        sql.exec("DELETE FROM bots WHERE id = ?", ex.id);
        this.syncBots();
        this.pushCounts();
        return;
      }
      const base = sql.exec("SELECT x, y FROM players WHERE nick = ?", nick).toArray()[0] || { x: 560, y: 760 };
      const spot = this.randomSpot(this.furnList(), base.x, base.y, 90, 170);
      const id = "ait-" + Math.random().toString(36).slice(2, 7);
      sql.exec(
        "INSERT INTO bots (id, char, name, art, x, y, dir, walking, mode, controlled, owner, cost, ts, tx, ty, next_ts) VALUES (?,?,?,?,?,?,?,0,'test',0,?,0,?,0,0,0)",
        id, ai, (AI_CHARS[ai] || {}).name || ai, ai, spot.x, spot.y, "down", a.sid || nick, Date.now()
      );
      this.syncBots();
      this.pushCounts();
      this.ensureAlarm();
      return;
    }

    if (m.t === "bot_remove") {
      if (!isAdmin) return;
      const id = String(m.id || "");
      if (id === "haku") return;
      const b = sql.exec("SELECT id, mode, owner FROM bots WHERE id = ?", id).toArray()[0];
      if (!b) return;
      sql.exec("DELETE FROM bots WHERE id = ?", id);
      /* 나만의 친구는 하쿠가 회수하면 친구 기록도 지운다 */
      if (b.mode === "myfriend" && b.owner) {
        sql.exec("DELETE FROM my_friends WHERE nick = ?", b.owner);
        this.broadcast({ t: "myfriends", list: this.myFriends() });
      }
      this.syncBots();
      this.pushCounts();
      return;
    }

    /* ── 방 꾸미기 (이솜 · 하쿠 관리자) ── */
    if (m.t === "furn_add" && isAdmin) {
      const type = String(m.type || "");
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY + 10, Math.min(WORLD.maxY, Number(m.y) || 0));
      /* v26(11) : 탈 수 있는 놀이 가구는 별을 주고 산다 (하쿠는 무료) */
      const price = FURN_PRICE[type] || 0;
      if (price > 0 && role !== "haku") {
        const stars = Number(row.stars) || 0;
        if (stars < price) return this.send(ws, { t: "err", code: "stars", need: price, have: stars });
        sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", price, nick);
        this.send(ws, { t: "stars_you", n: stars - price, spent: price });
      }
      sql.exec("INSERT INTO furniture (type, x, y, rot) VALUES (?,?,?,0)", type, x, y);
      this.furnChanged();
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_move" && isAdmin) {
      const x = Math.max(WORLD.minX, Math.min(WORLD.maxX, Number(m.x) || 0));
      const y = Math.max(WORLD.minY + 10, Math.min(WORLD.maxY, Number(m.y) || 0));
      sql.exec("UPDATE furniture SET x = ?, y = ? WHERE id = ?", x, y, Number(m.id) || 0);
      this.furnChanged();
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_rot" && isAdmin) {
      sql.exec("UPDATE furniture SET rot = ? WHERE id = ?", ((Number(m.rot) || 0) % 4 + 4) % 4, Number(m.id) || 0);
      this.furnChanged();
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }
    if (m.t === "furn_del" && isAdmin) {
      sql.exec("DELETE FROM furniture WHERE id = ?", Number(m.id) || 0);
      this.furnChanged();
      this.broadcast({ t: "furn", list: this.furnList() });
      return;
    }

    /* ── v23 : 하쿠가 이용자에게 가구 선물하기 (🎄 크리스마스 트리 등) ──
       다실 가구는 방 전체가 함께 쓰는 목록이라, 선물하면 그 사람 곁의 빈 바닥에 놓이고
       받는 사람 화면에는 반가운 알림이 뜬다. */
    if (m.t === "furn_gift" && isAdmin) {
      const type = String(m.type || "xmas_tree");
      if (!FURN_SOLID[type]) return this.send(ws, { t: "err", code: "form" });
      const to = String(m.nick || "").trim();
      let base = { x: 560, y: 900 };
      if (to) {
        const trow = sql.exec("SELECT nick, role, x, y FROM players WHERE nick = ?", to).toArray()[0];
        if (!trow) return this.send(ws, { t: "err", code: "kick_none" });
        if (trow.role === "haku" || to === "하쿠") return this.send(ws, { t: "err", code: "protect" });
        base = { x: trow.x || 560, y: trow.y || 900 };
      }
      const furn = this.furnList();
      const spot = this.randomSpot(furn, base.x, base.y, 70, 150);
      sql.exec("INSERT INTO furniture (type, x, y, rot) VALUES (?,?,?,0)", type, spot.x, spot.y);
      this.furnChanged();
      this.broadcast({ t: "furn", list: this.furnList() });
      /* 다실에 있는 모두에게 따뜻한 소식 · 받는 사람에게는 따로 한 번 더 */
      this.broadcastZone("", { t: "furn_gift", from: nick, to: to, type });
      if (to) this.sendTo(to, { t: "furn_gift_in", from: nick, type });
      this.send(ws, { t: "furn_gift_ok", to: to, type });
      return;
    }

    /* ── 별사탕 줍기 (하쿠는 별을 먹지 않는다) ── */
    if (m.t === "star_take") {
      if (role === "haku") return;
      const id = Number(m.id) || 0;
      const st = sql.exec("SELECT id, x, y FROM stars WHERE id = ? AND taken = 0 AND taken_ts = 0 AND COALESCE(src,'') NOT IN ('out','gold')", id).toArray()[0];
      if (!st) return;
      const p = sql.exec("SELECT x, y FROM players WHERE nick = ?", nick).toArray()[0];
      if (!p) return;
      /* 저장 좌표는 2초에 한 번만 갱신되므로, 지금 움직이고 있는 실제 위치로 판정한다 */
      const live = this.posLive.get(nick);
      const px0 = live ? live.x : (p.x || 0), py0 = live ? live.y : (p.y || 0);
      const dFeet = Math.hypot(px0 - st.x, py0 - st.y);
      const dBody = Math.hypot(px0 - st.x, (py0 - 46) - st.y);
      if (Math.min(dFeet, dBody) > 96) {
        /* 닿지 않았다 : 화면이 잠시 뒤 다시 시도할 수 있게 알려 준다 */
        return this.send(ws, { t: "star_miss", id });
      }
      sql.exec("UPDATE stars SET taken = 1, by = ?, taken_ts = ? WHERE id = ? AND taken = 0 AND taken_ts = 0", nick, Date.now(), id);
      this.starTaken("room");
      sql.exec("UPDATE players SET stars = COALESCE(stars,0) + 1 WHERE nick = ?", nick);
      const total = sql.exec("SELECT COALESCE(stars,0) AS s FROM players WHERE nick = ?", nick).toArray()[0].s;
      this.broadcastZone("", { t: "stars", list: this.starList() });
      this.broadcast({ t: "star_taken", id, nick, total });
      this.send(ws, { t: "star_gain", n: 1, total, why: "pick" });
      this.pushRank();
      return;
    }

    /* ── ⭐ 별 선물하기 : 접속자·잠자는 사람에게 별을 나눠 준다 ── */
    if (m.t === "star_gift") {
      if (role === "ai") return;
      const target = String(m.nick || "").trim();
      const n = Math.max(1, Math.min(99, Math.floor(Number(m.n) || 1)));
      if (!target || target === nick) return this.send(ws, { t: "err", code: "protect" });
      const trow = sql.exec("SELECT nick, COALESCE(role,'') AS role, sleeping, COALESCE(away,0) AS away FROM players WHERE nick = ?", target).toArray()[0];
      if (!trow || trow.away) return this.send(ws, { t: "err", code: "kick_none" });
      if (trow.role === "haku" || target === "하쿠") return this.send(ws, { t: "err", code: "protect" });
      const online = this.humans().includes(target);
      if (!online && !trow.sleeping) return this.send(ws, { t: "err", code: "gift_offline" });
      const free = role === "haku";          /* 하쿠는 보유 별과 상관없이 선물 */
      const cur = sql.exec("SELECT COALESCE(stars,0) AS s FROM players WHERE nick = ?", nick).toArray()[0] || { s: 0 };
      if (!free && cur.s < n) return this.send(ws, { t: "err", code: "stars", need: n, have: cur.s });
      sql.exec("UPDATE players SET stars = COALESCE(stars,0) + ? WHERE nick = ?", n, target);
      if (!free) sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", n, nick);
      const ttot = sql.exec("SELECT COALESCE(stars,0) AS s FROM players WHERE nick = ?", target).toArray()[0].s;
      const gtot = free ? 0 : sql.exec("SELECT COALESCE(stars,0) AS s FROM players WHERE nick = ?", nick).toArray()[0].s;
      this.sendTo(target, { t: "star_gift_in", from: nick, n, total: ttot });
      this.send(ws, { t: "star_gift_ok", name: target, n, total: gtot });
      this.pushCounts();
      this.pushRank();
      return;
    }

    /* ── 창밖 바다기차 보너스 : 한 편에 한 사람 한 번, 하쿠는 제외 ── */
    if (m.t === "train_bonus") {
      const tr = this.trainPayload();
      if (!tr || String(m.tid || "") !== tr.id) return this.send(ws, { t: "train_over" });
      if (role === "haku") return this.send(ws, { t: "train_no" });
      const dup = sql.exec("SELECT tid FROM train_take WHERE tid = ? AND nick = ?", tr.id, nick).toArray()[0];
      if (dup) return this.send(ws, { t: "train_already" });
      sql.exec("INSERT OR IGNORE INTO train_take (tid, nick, ts) VALUES (?,?,?)", tr.id, nick, Date.now());
      const tStar = Math.max(1, this.fieldRules().trainStar);
      sql.exec("UPDATE players SET stars = COALESCE(stars,0) + ? WHERE nick = ?", tStar, nick);
      const total = sql.exec("SELECT COALESCE(stars,0) AS s FROM players WHERE nick = ?", nick).toArray()[0].s;
      this.send(ws, { t: "train_ok", tid: tr.id, total, win: tr.wi, n: tStar });
      this.pushRank();
      return;
    }

    /* ── 현관 쪽지판(방명록) ── */
    if (m.t === "note_add") {
      const txt = String(m.txt || "").trim().slice(0, 60);
      if (!txt) return;
      sql.exec("INSERT INTO notes (nick, txt, ts) VALUES (?,?,?)", nick, txt, Date.now());
      sql.exec("DELETE FROM notes WHERE id <= (SELECT MAX(id) - 200 FROM notes)");
      this.broadcast({ t: "notes", list: this.noteList() });
      return;
    }

    /* ── 메모장 : 본인 글은 본인이, 하쿠는 모든 글 삭제 ── */
    if (m.t === "note_del") {
      const id = Number(m.id) || 0;
      const n = sql.exec("SELECT id, nick FROM notes WHERE id = ?", id).toArray()[0];
      if (!n) return;
      if (n.nick !== nick && role !== "haku") return this.send(ws, { t: "err", code: "note_perm" });
      sql.exec("DELETE FROM notes WHERE id = ?", id);
      this.broadcast({ t: "notes", list: this.noteList() });
      return;
    }

    /* ── 초대장 (이솜 · 하쿠) ── */
    if (m.t === "invite_new") {
      if (!isAdmin) return;
      /* 하쿠는 초대장을 무제한으로 만든다 (이솜·일반은 한 번에 3장까지) */
      if (role !== "haku") {
        const cur = sql.exec("SELECT COUNT(*) AS c FROM invites WHERE by = ? AND used = 0 AND revoked = 0", nick).toArray()[0].c;
        if (cur >= 3) return this.send(ws, { t: "err", code: "invite_max" });
      }
      const free = role === "haku";
      const inviteCost = this.starRules().inviteCost;
      if (!free && (row.stars || 0) < inviteCost) return this.send(ws, { t: "err", code: "stars", need: inviteCost, have: row.stars || 0 });
      let code = makeCode();
      for (let i = 0; i < 5; i++) {
        if (!sql.exec("SELECT code FROM invites WHERE code = ?", code).toArray()[0]) break;
        code = makeCode();
      }
      const now = Date.now();
      sql.exec("INSERT INTO invites (code, by, ts, used, used_by, revoked, refunded, expires) VALUES (?,?,?,0,'',0,0,?)", code, nick, now, now + STAR.inviteHours * 3600000);
      if (!free) sql.exec("UPDATE players SET stars = COALESCE(stars,0) - ? WHERE nick = ?", inviteCost, nick);
      this.send(ws, { t: "invites", list: this.inviteList(nick) });
      this.send(ws, { t: "invite_ok", code });
      this.send(ws, { t: "star_gain", n: free ? 0 : -inviteCost, total: free ? (row.stars || 0) : (row.stars || 0) - inviteCost, why: "invite_new" });
      return;
    }

    if (m.t === "invite_revoke") {
      if (!isAdmin) return;
      const code = String(m.code || "").trim().toUpperCase();
      const inv = sql.exec("SELECT * FROM invites WHERE code = ?", code).toArray()[0];
      if (!inv || inv.used || inv.revoked) return this.send(ws, { t: "err", code: "invite_gone" });
      /* 하쿠는 전체 초대장을 회수, 이용자는 자기 것만 */
      if (inv.by !== nick && role !== "haku") return this.send(ws, { t: "err", code: "invite_gone" });
      sql.exec("UPDATE invites SET revoked = 1, refunded = 1 WHERE code = ?", code);
      const issuerRow = sql.exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", inv.by).toArray()[0];
      const freeIssuer = !issuerRow || issuerRow.role === "haku";
      if (!freeIssuer) {
        const inviteCost = this.starRules().inviteCost;
        sql.exec("UPDATE players SET stars = COALESCE(stars,0) + ? WHERE nick = ?", inviteCost, inv.by);
        this.sendTo(inv.by, { t: "star_gain", n: inviteCost, why: "invite_revoke" });
      }
      this.sendTo(inv.by, { t: "invites", list: this.inviteList(inv.by) });
      if (role === "haku" && inv.by !== nick) this.send(ws, { t: "invite_revoked", code, by: inv.by });
      return;
    }

    /* ── 초대장 삭제 (이솜·하쿠) : 미사용은 별 환불, 사용·만료 기록도 정리 ── */
    if (m.t === "invite_del") {
      if (!isAdmin) return;
      const code = String(m.code || "").trim().toUpperCase();
      const inv = sql.exec("SELECT * FROM invites WHERE code = ?", code).toArray()[0];
      if (!inv) return this.send(ws, { t: "err", code: "invite_gone" });
      if (inv.by !== nick && role !== "haku") return this.send(ws, { t: "err", code: "invite_gone" });
      const unused = !inv.used && !inv.revoked;
      if (unused) {
        const issuerRow = sql.exec("SELECT COALESCE(role,'') AS role FROM players WHERE nick = ?", inv.by).toArray()[0];
        const freeIssuer = !issuerRow || issuerRow.role === "haku";
        if (!freeIssuer && !inv.refunded) {
          const inviteCost = this.starRules().inviteCost;
          sql.exec("UPDATE players SET stars = COALESCE(stars,0) + ? WHERE nick = ?", inviteCost, inv.by);
          this.sendTo(inv.by, { t: "star_gain", n: inviteCost, why: "invite_revoke" });
        }
      }
      sql.exec("DELETE FROM invites WHERE code = ?", code);
      this.sendTo(inv.by, { t: "invites", list: this.inviteList(inv.by) });
      if (role === "haku") this.send(ws, { t: "admin_invites", list: sql.exec("SELECT code, by, ts, used, used_by, revoked, refunded, expires FROM invites ORDER BY ts DESC LIMIT 40").toArray() });
      return;
    }

    /* ── 하쿠 : 소환 캐릭터 관리 ── */
    if (m.t === "char_cost") {
      if (role !== "haku") return;
      const id = String(m.id || "");
      const cost = Math.max(0, Math.min(99, Number(m.cost) || 0));
      sql.exec("UPDATE chars SET cost = ? WHERE id = ?", cost, id);
      this.broadcast({ t: "chars", list: this.charList() });
      return;
    }
    /* 여러 캐릭터의 별 개수를 한 번에 저장 ([💾 모두 저장]) · 초대장 생성 별 개수도 같이 */
    if (m.t === "char_costs") {
      if (role !== "haku") return;
      const list = Array.isArray(m.costs) ? m.costs : [];
      let n = 0;
      for (const it of list.slice(0, 200)) {
        const id = String((it && it.id) || "");
        if (!id) continue;
        const cost = Math.max(0, Math.min(99, Number(it && it.cost) || 0));
        sql.exec("UPDATE chars SET cost = ? WHERE id = ?", cost, id);
        n++;
      }
      let invite = null;
      let aiInvite = null;
      const patch = {};
      if (m.invite !== undefined && m.invite !== null) patch.inviteCost = m.invite;
      if (m.ai !== undefined && m.ai !== null) patch.aiInviteCost = m.ai;
      if (Object.keys(patch).length) {
        const rules = this.starRulesSet(patch);
        invite = rules.inviteCost;
        aiInvite = rules.aiInviteCost;
        this.broadcast({ t: "star_rules", rules });
      }
      this.broadcast({ t: "chars", list: this.charList() });
      this.send(ws, { t: "char_costs_ok", n, invite, aiInvite });
      return;
    }
    /* 초대장 생성에 드는 별 개수 (하쿠가 소환 탭에서 바꿈 · world_meta('star_rules') 에 저장) */
    if (m.t === "invite_cost") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      const rules = this.starRulesSet({ inviteCost: m.cost });
      /* 초대장 화면을 열어 둔 모든 사람에게 바로 반영 */
      this.broadcast({ t: "star_rules", rules });
      this.send(ws, { t: "invite_cost_ok", cost: rules.inviteCost });
      return;
    }
    /* AI 초대 1회에 드는 별 개수 */
    if (m.t === "ai_invite_cost") {
      if (role !== "haku") return this.send(ws, { t: "err", code: "protect" });
      const rules = this.starRulesSet({ aiInviteCost: m.cost });
      this.broadcast({ t: "star_rules", rules });
      this.send(ws, { t: "ai_invite_cost_ok", cost: rules.aiInviteCost });
      return;
    }
    if (m.t === "char_add") {
      if (role !== "haku") return;
      const name = String(m.name || "").trim().slice(0, 10);
      const cost = Math.max(0, Math.min(99, Number(m.cost) || 0));
      if (!name) return this.send(ws, { t: "err", code: "form" });
      /* 이미지 파일로 새 소환 캐릭터 만들기 (배경 제거·방향·크기는 클라이언트에서 다듬어 보낸다) */
      const img = typeof m.img === "string" && m.img.startsWith("data:image/") ? m.img : "";
      if (img) {
        const clean = (v) => (typeof v === "string" && v.startsWith("data:image/") ? v : "");
        const back = clean(m.back);
        const left = clean(m.left);
        const right = clean(m.right);
        if (img.length > 900000 || left.length > 900000 || right.length > 900000 || back.length > 900000) return this.send(ws, { t: "err", code: "big" });
        const id = "cm" + Math.random().toString(36).slice(2, 7);
        const facing = (left || right) ? "right" : (m.facing === "left" ? "left" : "right");
        const scale = Math.max(0.5, Math.min(2, Number(m.scale) || 1));
        sql.exec(
          "INSERT INTO chars (id, name, art, cost, sort, ts, img, facing, scale, left_img, right_img, back_img) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
          id, name, id, cost, 60, Date.now(), img, facing, scale, left, right, back
        );
        this.broadcast({ t: "chars", list: this.charList() });
        return;
      }
      const art = String(m.art || "");
      if (!ARTS[art] || art === "haku") return this.send(ws, { t: "err", code: "form" });
      const id = "c" + Math.random().toString(36).slice(2, 7);
      sql.exec("INSERT INTO chars (id, name, art, cost, sort, ts) VALUES (?,?,?,?,?,?)", id, name, art, cost, 50, Date.now());
      this.broadcast({ t: "chars", list: this.charList() });
      return;
    }
    if (m.t === "char_del") {
      if (role !== "haku") return;
      const id = String(m.id || "");
      if (DEFAULT_CHARS.some((c) => c.id === id)) return;
      const c = sql.exec("SELECT art FROM chars WHERE id = ?", id).toArray()[0];
      sql.exec("DELETE FROM chars WHERE id = ?", id);
      /* 그 캐릭터가 소환되어 있으면 함께 내린다 */
      if (c && c.art && c.art !== "haku") sql.exec("DELETE FROM bots WHERE char = ? AND id <> 'haku'", c.art);
      this.broadcast({ t: "chars", list: this.charList() });
      this.syncBots();
      this.pushCounts();
      return;
    }

    /* ── 강퇴 (이솜 · 하쿠) ── */
    if (m.t === "kick") {
      if (!isAdmin) return;
      const target = String(m.nick || "").trim();
      if (!target || target === nick) return;
      const trow = sql.exec("SELECT nick, COALESCE(role,'') AS role, COALESCE(zone,'') AS zone FROM players WHERE nick = ?", target).toArray()[0];
      if (target === "하쿠" || (trow && trow.role === "haku") || (trow && trow.role === "somi")) return this.send(ws, { t: "err", code: "kick_protect" });
      if (!trow) return this.send(ws, { t: "err", code: "kick_none" });
      /* v43 : 필드에 있던 사람을 강퇴해도 다실 빈 자리로 돌아온 뒤 잠든다 */
      const fspot = this.returnFieldToRoomSleep(target, { away: 1, clearSid: true, announce: false, fieldGone: false });
      if (fspot) {
        this.broadcastZone("", { t: "gone", nick: target, silent: 1 });
      } else {
        sql.exec("UPDATE players SET sleeping = 1, away = 1, walking = 0, sid = '', sleep_ts = ? WHERE nick = ?", Date.now(), target);
        this.outDel(target); this._sleepSet.add(target);
      }
      sql.exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", target);
      for (const other of this.ctx.getWebSockets()) {
        const oa = this.me(other);
        if (oa && oa.nick === target) {
          this.send(other, { t: "kicked", by: nick });
          try { other.close(4002, "kicked"); } catch (e) {}
        }
      }
      this.broadcastZone((trow && trow.zone) || "", { t: "away", nick: target, by: nick, why: "kick" });
      this.pushCounts();
      return;
    }
  }

  sleepSocket(ws) {
    const a = this.me(ws);
    if (!a || !a.nick) return;
    if (a.role === "test") {
      /* v17 : 연결이 끊겨도 자는 모습을 남기지 않는다 */
      /* v43 : 필드에 있었으면 필드 화면에도 gone · zone 을 다실로 되돌린다 */
      const testOut = this.zoneOfNick(a.nick) === "out";
      this.sql().exec("UPDATE players SET sleeping = 0, away = 1, walking = 0, sid = '', sleep_ts = 0, zone = '', seated = '' WHERE nick = ?", a.nick);
      this.outDel(a.nick); this._sleepSet.delete(a.nick);
      if (this.invis) delete this.invis[a.nick];
      if (this.gale) delete this.gale[a.nick];
      if (testOut) { this.broadcastZone("out", { t: "gone", nick: a.nick }); this.posLive.delete(a.nick); }
      this.broadcastZone(this.zoneOfNick(a.nick), { t: "gone", nick: a.nick });
      this.attach(ws, null, null, "");
      this.pushCounts();
      return;
    }
    /* AI 방문 세션도 일반 이용자처럼 그 자리에 누워 잠든다 (Zzz) */
    if (a.role === "ai") {
      this.sql().exec("UPDATE bots SET sleeping = 1, walking = 0, ai_until = 0, tx = 0, ty = 0 WHERE mode = 'ai' AND id = ?", "ai-" + a.sid);
      this.attach(ws, null, null, "");
      this.syncBots();
      this.pushCounts();
      return;
    }
    const row = this.sql().exec("SELECT sid, sleeping, role FROM players WHERE nick = ?", a.nick).toArray()[0];
    if (!row) return;
    if (row.sid !== a.sid) return; /* 다른 창이 이미 이어받은 세션 */
    if (!row.sleeping) {
      if (row.role === "haku") {
        /* v43 : 하쿠가 필드에 있었으면 지킴이 봇도 다실 빈 자리로 돌아와 선다 */
        const fspot = this.returnFieldToRoomSleep(a.nick, { sid: a.sid, away: 1, clearSid: true, except: ws, announce: false });
        const r = fspot ? { x: fspot.x, y: fspot.y, dir: "down" } : this.sql().exec("SELECT x, y, dir FROM players WHERE nick = ?", a.nick).toArray()[0];
        if (!fspot) {
          this.sql().exec("UPDATE players SET sleeping = 1, away = 1, walking = 0, sid = '', sleep_ts = ? WHERE nick = ?", Date.now(), a.nick);
          this.outDel(a.nick); this._sleepSet.add(a.nick);
        }
        this.sql().exec("DELETE FROM bots WHERE mode = 'test'");
        this.sql().exec("UPDATE bots SET controlled = 0, x = ?, y = ?, dir = ?, walking = 0, tx = 0, ty = 0 WHERE id = 'haku'", r ? r.x : 860, r ? r.y : 700, r ? r.dir : "down");
        this.broadcast({ t: "haku_ctl", on: false });
        this.broadcast({ t: "bot_move", id: "haku", x: r ? r.x : 860, y: r ? r.y : 700, d: r ? r.dir : "down", w: 0 });
        this.broadcastZone("", { t: "gone", nick: a.nick });
        this.syncBots();
        this.ensureAlarm();
      } else {
        /* v43 : 필드('out')에서 연결이 끊겨 잠들 때도 무조건 다실 안전 자리로 돌아와 잠든다 */
        const fspot = this.returnFieldToRoomSleep(a.nick, { sid: a.sid, except: ws });
        if (!fspot) {
          this.sql().exec("UPDATE players SET sleeping = 1, walking = 0, sleep_ts = ? WHERE nick = ?", Date.now(), a.nick);
          this.outDel(a.nick); this._sleepSet.add(a.nick);
          const pl = this.posLive.get(a.nick);
          if (pl) this.sql().exec("UPDATE players SET x = ?, y = ?, dir = ?, walking = 0 WHERE nick = ?", pl.x, pl.y, pl.dir, a.nick);
          this.sql().exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", a.nick);
          this.broadcastZone(this.zoneOfNick(a.nick), { t: "sleep", nick: a.nick });
        } else {
          this.sql().exec("DELETE FROM bots WHERE mode = 'myfriend' AND owner = ?", a.nick);
        }
        this.syncBots();
      }
      this.pushCounts();
    }
    this.attach(ws, null, null, "");
  }

  async webSocketClose(ws, code, reason, wasClean) {
    this.sleepSocket(ws);
    try { ws.close(code, reason); } catch (e) {}
  }

  async webSocketError(ws, error) {
    this.sleepSocket(ws);
  }
}
