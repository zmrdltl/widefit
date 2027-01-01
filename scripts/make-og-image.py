#!/usr/bin/env python3
"""공유 그림(og:image) 1200×630 PNG를 만든다 — public/og-image.png

Pretendard 가변 글꼴을 그대로 넣고, 화면과 같은 순백 #FFFFFF·먹 #111318·코발트 #1D4ED8 톤으로 그린다.
실행: python3 scripts/make-og-image.py
"""
from __future__ import annotations

import base64
import json
import os
import re
import subprocess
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
h1 { font-size: 76px; font-weight: 890; line-height: 1.08; letter-spacing: -0.046em; }
h1 mark { background: transparent; color: #1D4ED8; }
.head { display:flex; align-items:center; justify-content:space-between; margin:28px 0; }
.shoe-print { width: 296px; color: #1D4ED8; }
h2 { font-size: 29px; font-weight: 780; letter-spacing:-.03em; }
.scale { display:grid; grid-template-columns: 70px 1fr 136px; gap: 12px; align-items: center; font-size: 30px; font-weight:800; margin-top:6px; }
.scale strong { text-align:right; font-variant-numeric:tabular-nums; }
.strip { display:flex; align-items:end; gap:6px; height:30px; }
.strip i { flex:1; height: 4px; background:#aeb5bf; }
.strip .lost { background:#1d4ed8; height:30px; }
.strip .kept { background:#111318; height:15px; }
.note { font-size:20px; color:#4b5563; font-weight:600; margin-top:14px; }
.foot { display: flex; justify-content: space-between; align-items: center; font-size: 18px; color: #4B5563; font-weight: 600; border-top: 1px solid #E5E7EB; padding-top: 16px; }
</style>
</head>
<body>
  <div>
    <div class="top">
      <div class="brand">한치수</div>
      <div class="url">widefit · zmrdltl.github.io/widefit</div>
    </div>
    <div class="head"><h1>내 발볼로 고르는<br><mark>AI 추천 러닝화</mark></h1>__SHOE__</div>
    <h2>폭 등급이 적힌 답만 보면 몇 개 치수에서 모델이 빠질까?</h2>
    <div id="scales"></div>
    <p class="note">남성 210~350mm · 5mm 간격 · 발볼 관련 답에서 범위 기록을 찾은 치수만 비교</p>
  </div>
  <div class="foot">
    <span id="source"></span>
    <span>무료 웹앱 · 사진은 기기 안에서만 처리</span>
  </div>
</body>
</html>
"""


def main() -> None:
    # 본문의 집계 함수와 러닝화 그림을 공유해 새 주에 숫자와 날짜가 남지 않게 한다.
    script = """
      import { readFileSync } from 'node:fs';
      import { sizeCoverage } from './scripts/lib/answer-fit.mjs';
      const data = JSON.parse(readFileSync('src/data/snapshot.json', 'utf8'));
      const rows = sizeCoverage(data);
      if (!rows) throw Error('답변과 기록을 대조할 수 없어요.');
      console.log(JSON.stringify({ week: data.meta.weekLabel, rows }));
    """
    data = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT, text=True))
    shoe = re.search(r'<svg class="shoe-print".*?</svg>', (ROOT / "index.html").read_text(), re.S)
    if not shoe:
        raise ValueError("첫 화면의 러닝화 그림을 찾지 못했어요.")
    html = HTML.replace("__FONT__", base64.b64encode(FONT.read_bytes()).decode("ascii"))
    html = html.replace("__SHOE__", shoe.group())
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, env=browser_env())
        page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        page.set_content(html, wait_until="load")
        page.evaluate("() => document.fonts.ready.then(() => true)")
        page.evaluate("""({week, rows}) => {
          document.getElementById("source").textContent = "출처: GenRank.com · " + week;
          for (const row of rows) {
            const line = document.createElement("div");
            line.className = "scale";
            const strip = document.createElement("span");
            strip.className = "strip";
            for (const point of row.sizes) {
              const tick = document.createElement("i");
              tick.className = point.missing.length ? "lost" : point.before ? "kept" : "";
              strip.append(tick);
            }
            const counts = document.createElement("strong");
            counts.textContent = row.comparable ? row.affected + " / " + row.comparable : "자료 없음";
            line.append(row.code, strip, counts);
            document.getElementById("scales").append(line);
          }
        }""", data)
        page.evaluate("document.fonts.ready")
        if page.evaluate("document.body.scrollHeight > 630 || document.body.scrollWidth > 1200"):
            raise RuntimeError("대표 공유 그림의 크기를 초과했어요.")
        page.screenshot(path=str(OUT), clip={"x": 0, "y": 0, "width": 1200, "height": 630})
        browser.close()
    print(f"{OUT} · {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
