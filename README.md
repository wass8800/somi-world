# 🏮 이솜이 아지트 · 센과 치히로의 행방불명

이솜이와 아빠가 함께 노는 **2D 도트 채팅월드**. 스마트폰 세로 화면(390×844) 기준.

- **맵**: 센과 치히로 감성의 밤 다실 — 붉은 목조 기둥, 초롱 불빛, 다다미, 달빛과 바다 기차가 보이는 격자 창, 낮은 탁자와 찻주전자, 이불 자리, 숯검댕이.
- **캐릭터**: SD 대두(머리 55~60%) 정밀 도트 6종 + 내 사진으로 만들기(사람 형태 / 이미지 그대로).
- **이동**: 터치한 곳으로 걷기 + 좌하단 4방향 패드 + 방향키.
- **실시간**: Cloudflare Durable Object(SQLite) WebSocket(Hibernation) — 위치·방향·걷기 동기화, 머리 위 도트 말풍선, 하단 채팅 목록.
- **로그인**: 닉네임 + 4자리 비밀번호, 자동 로그인(localStorage). 나가면 그 자리에 **Zzz 잠자는 모습**으로 남고, 다시 들어오면 깨어납니다.

## 구성

| 파일 | 설명 |
| --- | --- |
| `src/index.html` | 클라이언트 (캔버스 도트 맵·캐릭터·UI·WebSocket) |
| `src/worker.js` | Worker + `AgitRoom` Durable Object |
| `build.py` | HTML을 Worker 모듈에 인라인해 `dist/worker.js` 생성 |
| `wrangler.toml` | 배포 설정 (무료 플랜 SQLite Durable Objects 마이그레이션) |

```bash
python3 build.py
wrangler deploy        # 또는 dist/worker.js 를 API로 업로드
```

무료 플랜에서 Durable Objects를 쓰려면 `wrangler.toml`의
`[[migrations]] new_sqlite_classes = ["AgitRoom"]` 이 반드시 필요합니다.
