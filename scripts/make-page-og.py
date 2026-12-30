#!/usr/bin/env python3
"""주소별 공유 그림(og:image) 1200×630 PNG를 만든다 — public/og/<파일>

scripts/export-og-specs.mjs 가 스냅샷에서 만든 사양(scripts/.og-specs.json)을 읽어
모델·질문·발볼 등급·브랜드 페이지마다 제목·근거·측정 주가 다른 그림을 그린다.
루트 첫 화면은 public/og-image.png 를 그대로 쓴다.

실행:
  node scripts/export-og-specs.mjs
  python3 scripts/make-page-og.py
"""
from __future__ import annotations

import base64
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "src" / "assets" / "fonts" / "PretendardVariable.woff2"
SPECS = ROOT / "scripts" / ".og-specs.json"
OUT = ROOT / "public" / "og"


def browser_env() -> dict:
    env = dict(os.environ)
    extra = os.environ.get("CHROMIUM_LD_LIBRARY_PATH", "/workspace/.local/chromedeps-libs")
    if extra and Path(extra).is_dir():
        env["LD_LIBRARY_PATH"] = extra + (":" + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else "")
    return env


TEMPLATE = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<style>
@font-face { font-family: 'Pretendard'; src: url(data:font/woff2;base64,__FONT__) format('woff2-variations'); font-weight: 45 920; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1200px; height: 630px; background: #FFFFFF; }
body { font-family: 'Pretendard', sans-serif; color: #111318; padding: 50px 64px 42px; display: flex; flex-direction: column; justify-content: space-between; }
.top { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #111318; padding-bottom: 16px; }
.brand { font-size: 32px; font-weight: 860; letter-spacing: -0.03em; }
.url { font-size: 18px; font-weight: 600; color: #4B5563; letter-spacing: 0.01em; max-width: 760px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mid { margin-top: 22px; }
.overline { font-size: 20px; font-weight: 750; color: #1E40AF; letter-spacing: -0.01em; }
h1 { font-size: var(--title-size, 58px); font-weight: 850; line-height: 1.16; letter-spacing: -0.04em; margin-top: 12px; word-break: keep-all; }
.line1 { font-size: 24px; font-weight: 700; line-height: 1.42; color: #111318; margin-top: 20px; word-break: keep-all; }
.line2 { font-size: 20px; font-weight: 500; line-height: 1.45; color: #4B5563; margin-top: 10px; word-break: keep-all; }
.foot { display: flex; justify-content: space-between; align-items: center; font-size: 17px; color: #4B5563; font-weight: 600; border-top: 1px solid #E5E7EB; padding-top: 14px; gap: 18px; }
.foot span:last-child { white-space: nowrap; }
</style>
</head>
<body>
  <div>
    <div class="top">
      <div class="brand">한치수</div>
      <div class="url">__PATH__</div>
    </div>
    <div class="mid">
      <div class="overline">__OVERLINE__</div>
      <h1 style="--title-size: __TITLE_SIZE__px">__TITLE__</h1>
      <p class="line1">__LINE1__</p>
      <p class="line2">__LINE2__</p>
    </div>
  </div>
  <div class="foot">
    <span>__FOOT__</span>
    <span>무료 웹앱 · zmrdltl.github.io/widefit</span>
  </div>
</body>
</html>
"""


def esc(value: str) -> str:
    return (
        str(value or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def title_size(text: str) -> int:
    n = len(text)
    if n <= 16:
        return 62
    if n <= 26:
        return 52
    if n <= 36:
        return 44
    return 38


def main() -> None:
    specs = json.loads(SPECS.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    font_b64 = base64.b64encode(FONT.read_bytes()).decode("ascii")
    total = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, env=browser_env())
        page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        for spec in specs:
            html = (
                TEMPLATE.replace("__FONT__", font_b64)
                .replace("__PATH__", esc(spec["path"]))
                .replace("__OVERLINE__", esc(spec["overline"]))
                .replace("__TITLE__", esc(spec["title"]))
                .replace("__TITLE_SIZE__", str(title_size(spec["title"])))
                .replace("__LINE1__", esc(spec["line1"]))
                .replace("__LINE2__", esc(spec["line2"]))
                .replace("__FOOT__", esc(spec["foot"]))
            )
            page.set_content(html, wait_until="load")
            page.evaluate("() => document.fonts.ready.then(() => true)")
            page.wait_for_timeout(40)
            target = OUT / spec["file"]
            page.screenshot(path=str(target), clip={"x": 0, "y": 0, "width": 1200, "height": 630})
            total += target.stat().st_size
        browser.close()
    print(f"{OUT} · {len(specs)}장 · 합계 {total:,} bytes")


if __name__ == "__main__":
    main()
