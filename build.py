#!/usr/bin/env python3
"""클라이언트 HTML을 Worker 모듈 안에 넣어 dist/worker.js 를 만든다."""
import json
import pathlib

root = pathlib.Path(__file__).resolve().parent
html = (root / "src" / "index.html").read_text(encoding="utf-8")
worker = (root / "src" / "worker.js").read_text(encoding="utf-8")

if "__HTML__" not in worker:
    raise SystemExit("src/worker.js 에 __HTML__ 자리가 없습니다")

out = worker.replace("__HTML__", json.dumps(html, ensure_ascii=False))
dist = root / "dist"
dist.mkdir(exist_ok=True)
(dist / "worker.js").write_text(out, encoding="utf-8")
print("dist/worker.js", len(out.encode("utf-8")), "bytes")
