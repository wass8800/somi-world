#!/usr/bin/env python3
"""클라이언트 조각(sprites/map/art/app)을 index.html 에 넣고,
그 HTML 을 Worker 모듈 안에 넣어 dist/worker.js 를 만든다."""
import json
import pathlib

root = pathlib.Path(__file__).resolve().parent
src = root / "src"

html = (src / "index.html").read_text(encoding="utf-8")
parts = {
    "__TUTFACE__": (src / "tutface.js").read_text(encoding="utf-8"),
    "__SPRITES__": (src / "sprites.js").read_text(encoding="utf-8"),
    "__V5SPR__": (src / "v5sprites.js").read_text(encoding="utf-8"),
    "__V6SPR__": (src / "v6sprites.js").read_text(encoding="utf-8"),
    "__V11SPR__": (src / "v11sprites.js").read_text(encoding="utf-8"),
    "__MAP__": (src / "map.js").read_text(encoding="utf-8"),
    "__ART__": (src / "art.js").read_text(encoding="utf-8"),
    "__APP__": (src / "app.js").read_text(encoding="utf-8"),
}
for key, body in parts.items():
    if key not in html:
        raise SystemExit("index.html 에 %s 자리가 없습니다" % key)
    html = html.replace(key, body)

worker = (src / "worker.js").read_text(encoding="utf-8")
if "__HTML__" not in worker:
    raise SystemExit("src/worker.js 에 __HTML__ 자리가 없습니다")

out = worker.replace("__HTML__", json.dumps(html, ensure_ascii=False))
dist = root / "dist"
dist.mkdir(exist_ok=True)
(dist / "worker.js").write_text(out, encoding="utf-8")
print("index.html", len(html.encode("utf-8")), "bytes")
print("dist/worker.js", len(out.encode("utf-8")), "bytes")
