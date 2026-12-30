#!/usr/bin/env python3
"""공유 그림(og:image) 1200×630 PNG를 만든다 — public/og-image.png

Pretendard 가변 글꼴을 그대로 넣고, 화면과 같은 순백 #FFFFFF·먹 #111318·코발트 #1D4ED8 톤으로 그린다.
실행: python3 scripts/make-og-image.py
"""
from __future__ import annotations

import base64
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "src" / "assets" / "fonts" / "PretendardVariable.woff2"
OUT = ROOT / "public" / "og-image.png"


def browser_env() -> dict:
    env = dict(os.environ)
    extra = os.environ.get("CHROMIUM_LD_LIBRARY_PATH", "/workspace/.local/chromedeps-libs")
    if extra and Path(extra).is_dir():
        env["LD_LIBRARY_PATH"] = extra + (":" + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else "")
    return env

HTML = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<style>
@font-face { font-family: 'Pretendard'; src: url(data:font/woff2;base64,__FONT__) format('woff2-variations'); font-weight: 45 920; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1200px; height: 630px; background: #FFFFFF; }
body { font-family: 'Pretendard', sans-serif; color: #111318; padding: 54px 64px 46px; display: flex; flex-direction: column; justify-content: space-between; position: relative; }
.top { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #111318; padding-bottom: 18px; }
.brand { font-size: 34px; font-weight: 860; letter-spacing: -0.03em; }
.url { font-size: 19px; font-weight: 600; color: #4B5563; letter-spacing: 0.01em; }
h1 { font-size: 64px; font-weight: 850; line-height: 1.16; letter-spacing: -0.04em; margin-top: 26px; }
h1 mark { background: transparent; color: #1D4ED8; }
.sub { font-size: 23px; line-height: 1.5; color: #4B5563; margin-top: 16px; max-width: 1000px; font-weight: 500; word-break: keep-all; }
.stats { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; margin-top: 26px; }
.stat { background: #F4F6FA; border: 1px solid #E5E7EB; border-radius: 4px; padding: 18px 22px; }
.stat-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.stat-label { font-size: 20px; font-weight: 700; }
.stat-num { font-size: 30px; font-weight: 850; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }
.track { height: 12px; border-radius: 0; background: #E6EAF1; margin-top: 12px; overflow: hidden; }
.fill { display: block; height: 100%; border-radius: 0; }
.fill-ink { background: #111318; width: 75%; }
.fill-accent { background: #1D4ED8; width: 17%; }
.foot { display: flex; justify-content: space-between; align-items: center; font-size: 18px; color: #4B5563; font-weight: 600; border-top: 1px solid #E5E7EB; padding-top: 16px; }
</style>
</head>
<body>
  <div>
    <div class="top">
      <div class="brand">한치수</div>
      <div class="url">widefit · zmrdltl.github.io/widefit</div>
    </div>
    <h1>신용카드로 발볼 재고,<br><mark>발볼 넓은 사이즈</mark> 있는 신발만 골라 줘요</h1>
    <p class="sub">사진 한 장으로 발 길이·발볼을 재서, AI가 추천한 러닝화 30개 중 발볼 넓은 사이즈(2E·4E)가 확인된 8개만 골라요.</p>
    <div class="stats">
      <div class="stat">
        <div class="stat-head"><span class="stat-label">발볼·넓은 사이즈를 말한 답</span><span class="stat-num">75%</span></div>
        <div class="track"><span class="fill fill-ink"></span></div>
      </div>
      <div class="stat">
        <div class="stat-head"><span class="stat-label">2E·4E 폭 표기까지 말한 답</span><span class="stat-num">17%</span></div>
        <div class="track"><span class="fill fill-accent"></span></div>
      </div>
    </div>
  </div>
  <div class="foot">
    <span>출처: GenRank.com · 2026년 12월 27일 주 측정</span>
    <span>무료 웹앱 · 사진은 기기 안에서만 처리</span>
  </div>
</body>
</html>
"""


def main() -> None:
    html = HTML.replace("__FONT__", base64.b64encode(FONT.read_bytes()).decode("ascii"))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, env=browser_env())
        page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        page.set_content(html, wait_until="load")
        page.evaluate("() => document.fonts.ready.then(() => true)")
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT), clip={"x": 0, "y": 0, "width": 1200, "height": 630})
        browser.close()
    print(f"{OUT} · {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
