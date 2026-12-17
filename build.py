#!/usr/bin/env python3
"""클라이언트 조각(sprites/map/art/app)을 index.html 에 넣고,
그 HTML 을 Worker 모듈 안에 넣어 dist/worker.js 를 만든다."""
import base64
import json
import pathlib

root = pathlib.Path(__file__).resolve().parent
src = root / "src"

# v22 : 필드 테마 구역(src/field-themes.json)을 map.js(그리기)와 worker.js(충돌·판정)에 똑같이 넣는다
themes = (src / "field-themes.json").read_text(encoding="utf-8").strip()

def with_themes(text):
    return text.replace("__THEME_JSON__", themes)

html = (src / "index.html").read_text(encoding="utf-8")
parts = {
    "__TUTFACE__": (src / "tutface.js").read_text(encoding="utf-8"),
    "__SPRITES__": (src / "sprites.js").read_text(encoding="utf-8"),
    "__V5SPR__": (src / "v5sprites.js").read_text(encoding="utf-8"),
    "__V6SPR__": (src / "v6sprites.js").read_text(encoding="utf-8"),
    "__V11SPR__": (src / "v11sprites.js").read_text(encoding="utf-8"),
    "__V26SPR__": (src / "v26sprites.js").read_text(encoding="utf-8"),
    "__MAP__": with_themes((src / "map.js").read_text(encoding="utf-8")),
    "__ART__": (src / "art.js").read_text(encoding="utf-8"),
    "__APP__": (src / "app.js").read_text(encoding="utf-8"),
}
for key, body in parts.items():
    if key not in html:
        raise SystemExit("index.html 에 %s 자리가 없습니다" % key)
    html = html.replace(key, body)

worker = with_themes((src / "worker.js").read_text(encoding="utf-8"))
if "__HTML__" not in worker:
    raise SystemExit("src/worker.js 에 __HTML__ 자리가 없습니다")

# v21 : 필드 기본 배경음(field_bgm.mp3)을 base64 로 worker 안에 넣는다 (별도 자산 업로드 없이 서빙)
if "__FIELD_BGM_B64__" not in worker:
    raise SystemExit("src/worker.js 에 __FIELD_BGM_B64__ 자리가 없습니다")
bgm = src / "field_bgm.mp3"
if bgm.exists():
    b64 = base64.b64encode(bgm.read_bytes()).decode("ascii")
    worker = worker.replace("__FIELD_BGM_B64__", b64)
    print("field_bgm.mp3", len(b64), "b64 chars")
else:
    print("field_bgm.mp3 없음 — 내장 필드 BGM 은 비워 둡니다")

out = worker.replace("__HTML__", json.dumps(html, ensure_ascii=False))
dist = root / "dist"
dist.mkdir(exist_ok=True)
(dist / "worker.js").write_text(out, encoding="utf-8")
print("index.html", len(html.encode("utf-8")), "bytes")
print("dist/worker.js", len(out.encode("utf-8")), "bytes")
