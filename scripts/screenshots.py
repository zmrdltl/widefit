#!/usr/bin/env python3
"""한치수 로컬 빌드(dist/) 헤드리스 검증 + 모바일 스크린샷.

하는 일
  1) dist/ 를 임시 로컬 HTTP 서버(127.0.0.1, 자동 포트)로 띄운다.
  2) Playwright Chromium(헤드리스)으로 390×844 뷰포트에서 페이지를 열고
     - 첫 화면 → 데모 사진으로 발 재기 → 교차표 → AI가 말하지 않은 것 → 매장 말하기 카드(복사)
     순서로 화면을 캡처한다 (screenshots/mobile-390x844-*.png).
  3) 콘솔 오류·페이지 오류·실패 요청을 모아 0건인지 확인한다.
  4) 320/360/390/430px 폭에서 가로 넘침(scrollWidth > innerWidth) 0건을 확인한다.
  5) 결과를 screenshots/report.json 으로 저장한다.

실행
  pip install playwright && python -m playwright install chromium
  # 이 머신처럼 Chromium이 요구하는 공유 라이브러리가 시스템에 없는 경우:
  CHROMIUM_LD_LIBRARY_PATH=/path/to/extra/libs python3 scripts/screenshots.py
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import socketserver
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = ROOT / "screenshots"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002
        pass


def serve_dist() -> tuple[socketserver.ThreadingTCPServer, int]:
    handler = functools.partial(QuietHandler, directory=str(DIST))
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


OVERFLOW_JS = """
() => {
  const vw = window.innerWidth;
  const doc = document.documentElement;
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
      bad.push({ tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) });
    }
  }
  return { vw, scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, bad: bad.slice(0, 10) };
}
"""


def main() -> int:
    try:
        from playwright.sync_api import sync_playwright
    except Exception as exc:  # noqa: BLE001
        print("playwright 가 필요합니다: pip install playwright && python -m playwright install chromium", exc)
        return 1

    OUT.mkdir(exist_ok=True)
    server, port = serve_dist()
    base = f"http://127.0.0.1:{port}/"
    report: dict = {"base": base, "viewport": "390x844", "console": [], "pageErrors": [], "failedRequests": []}

    env = dict(os.environ)
    ld = os.environ.get("CHROMIUM_LD_LIBRARY_PATH")
    if ld:
        env["LD_LIBRARY_PATH"] = ld + (":" + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else "")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, env=env)
        context = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            locale="ko-KR",
            timezone_id="Asia/Seoul",
            permissions=["clipboard-read", "clipboard-write"],
        )
        page = context.new_page()
        page.on("console", lambda m: report["console"].append({"type": m.type, "text": m.text}) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: report["pageErrors"].append(str(e)))
        page.on("requestfailed", lambda r: report["failedRequests"].append({"url": r.url, "error": r.failure}))
        page.on("response", lambda r: report["failedRequests"].append({"url": r.url, "error": f"HTTP {r.status}"}) if r.status >= 400 else None)

        page.goto(base, wait_until="networkidle")
        page.evaluate("() => document.fonts.ready.then(() => true)")
        # 캡처 중에는 부드러운 스크롤을 끈다(스크롤 완료 전 캡처 방지)
        page.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; }")
        page.wait_for_timeout(300)

        report["title"] = page.title()
        report["fontLoaded"] = page.evaluate("() => document.fonts.check('16px Pretendard')")
        report["meta"] = page.evaluate(
            """() => ({
              sourceLine: document.querySelector('.source-line')?.textContent.replace(/\\s+/g, ' ').trim(),
              mockBadgeHidden: document.querySelector('[data-meta="mockBadge"]')?.hidden,
              bodyHasSample: /샘플 데이터/.test(document.body.innerText),
              edition: document.querySelector('.masthead-meta')?.textContent.trim(),
            })"""
        )

        # 01 첫 화면
        page.screenshot(path=str(OUT / "mobile-390x844-01-first-screen.png"))
        # 헤더+히어로+01 발재기 시작까지 한 장 더 (스크롤 0, 844px 전체는 위와 같음)

        # 02 데모 사진으로 발 재기 (필터·후보 자동 선택)
        page.get_by_role("button", name="데모 사진으로 해보기").click()
        page.wait_for_function("() => document.querySelector('[data-out=\"length\"]')?.textContent === '268'", timeout=5000)
        page.wait_for_timeout(300)
        page.locator("#measure").scroll_into_view_if_needed()
        page.evaluate("() => document.getElementById('measure').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(200)
        report["measure"] = page.evaluate(
            """() => ({
              length: document.querySelector('[data-out="length"]')?.textContent,
              width: document.querySelector('[data-out="width"]')?.textContent,
              gradeChip: document.querySelector('[data-out="gradeChip"]')?.textContent,
              gradeDetail: document.querySelector('[data-out="gradeDetail"]')?.textContent.trim(),
              uncertainty: document.querySelector('[data-out="uncertainty"]')?.textContent.trim(),
              caption: document.querySelector('[data-out="caption"]')?.textContent.trim(),
              warningsHidden: document.querySelector('[data-out="warnings"]')?.hidden,
            })"""
        )
        page.screenshot(path=str(OUT / "mobile-390x844-02-measure-demo.png"))

        # 03 교차표 (내 발에 맞는 모델만 필터가 자동 적용됨)
        page.evaluate("() => document.getElementById('cross').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(200)
        report["cross"] = page.evaluate(
            """() => ({
              count: document.querySelector('[data-out="count"]')?.textContent.trim(),
              rows: document.querySelectorAll('.model-row').length,
              firstRow: document.querySelector('.model-row .model-name')?.textContent,
              firstWide: document.querySelector('.model-row .model-wide')?.textContent.replace(/\\s+/g, ' ').trim(),
              filterPressed: document.querySelector('[data-filter="mine"]')?.getAttribute('aria-pressed'),
              moreHidden: document.querySelector('[data-act="more"]')?.hidden,
            })"""
        )
        page.screenshot(path=str(OUT / "mobile-390x844-03-cross-table.png"))

        # 03b 전체 보기로 전환 (더 보기 버튼 확인)
        page.locator('[data-filter="all"]').click()
        page.wait_for_timeout(200)
        report["crossAll"] = page.evaluate(
            """() => ({
              count: document.querySelector('[data-out="count"]')?.textContent.trim(),
              rows: document.querySelectorAll('.model-row').length,
              moreLabel: document.querySelector('[data-act="more"]')?.textContent.trim(),
              moreHidden: document.querySelector('[data-act="more"]')?.hidden,
            })"""
        )
        page.locator('[data-act="more"]').scroll_into_view_if_needed()
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT / "mobile-390x844-03b-cross-table-all.png"))

        # 다시 필터로
        page.locator('[data-filter="mine"]').click()
        page.wait_for_timeout(150)

        # 04 AI가 말하지 않은 것 (+ 인용 출처 펼침)
        page.evaluate("() => document.getElementById('unspoken').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(200)
        report["unspoken"] = page.evaluate(
            """() => ({
              facts: [...document.querySelectorAll('.unspoken-fact')].map((li) => ({
                tag: li.querySelector('.fact-tag')?.textContent,
                stat: li.querySelector('.fact-stat')?.textContent,
                statement: li.querySelector('.fact-statement')?.textContent,
              })),
            })"""
        )
        page.screenshot(path=str(OUT / "mobile-390x844-04-unspoken.png"))
        page.locator(".citation-index summary").click()
        page.wait_for_timeout(200)
        page.locator(".citation-index").scroll_into_view_if_needed()
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT / "mobile-390x844-04b-citations.png"))

        # 05 매장 말하기 카드 + 복사
        page.evaluate("() => document.getElementById('card').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(200)
        report["card"] = page.evaluate(
            """() => ({
              measure: document.querySelector('[data-out="measure"]')?.textContent,
              size: document.querySelector('[data-out="size"]')?.textContent,
              say: document.querySelector('[data-out="say"]')?.textContent,
              fallback: document.querySelector('[data-out="fallback"]')?.textContent,
              checks: [...document.querySelectorAll('.talk-check')].map((li) => li.textContent.trim()),
            })"""
        )
        page.locator('[data-act="copy"]').click()
        page.wait_for_timeout(300)
        report["copy"] = page.evaluate(
            """() => ({
              buttonLabel: document.querySelector('[data-act="copy"]')?.textContent.trim(),
              state: document.querySelector('[data-act="copy"]')?.dataset.state,
              status: document.querySelector('[data-out="copyStatus"]')?.textContent.trim(),
              plainText: null,
            })"""
        )
        try:
            report["copy"]["plainText"] = page.evaluate("() => navigator.clipboard.readText()")
        except Exception as exc:  # noqa: BLE001
            report["copy"]["plainTextError"] = str(exc)
        page.screenshot(path=str(OUT / "mobile-390x844-05-store-card.png"))

        # 전체 페이지(390px 폭, 스크롤 전 길이)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT / "mobile-390x844-06-full-page.png"), full_page=True)

        # 폭별 넘침 검사 (측정 후 상태: 교차표 필터 행이 있는 화면)
        overflows = {}
        for width in (320, 360, 390, 430):
            page.set_viewport_size({"width": width, "height": 844})
            page.wait_for_timeout(250)
            res = page.evaluate(OVERFLOW_JS)
            overflows[str(width)] = res
        report["overflows"] = overflows

        # 320px 첫 화면 캡처 (최협폭 확인용)
        page.set_viewport_size({"width": 320, "height": 844})
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        page.screenshot(path=str(OUT / "mobile-320x844-07-narrow.png"))

        browser.close()

    server.shutdown()

    errors = [c for c in report["console"] if c["type"] == "error"]
    report["summary"] = {
        "consoleErrors": len(errors),
        "pageErrors": len(report["pageErrors"]),
        "failedRequests": len(report["failedRequests"]),
        "overflowMax": max(v["scrollWidth"] - v["innerWidth"] for v in report["overflows"].values()),
        "overflowBadElements": sum(len(v["bad"]) for v in report["overflows"].values()),
    }

    (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print("— 헤드리스 검증 요약 —")
    print("title:", report["title"])
    print("fontLoaded:", report["fontLoaded"], "| meta:", report["meta"])
    print("measure:", report["measure"])
    print("cross:", report["cross"])
    print("crossAll:", report["crossAll"])
    print("unspoken facts:", len(report["unspoken"]["facts"]))
    print("card:", report["card"])
    print("copy:", {k: v for k, v in report["copy"].items() if k != "plainText"})
    print("plainText:", (report["copy"].get("plainText") or "")[:200].replace("\n", " | "))
    print("summary:", report["summary"])
    for w, v in report["overflows"].items():
        print(f"  width {w}: scrollWidth={v['scrollWidth']} innerWidth={v['innerWidth']} bad={v['bad'][:3]}")

    ok = (
        report["summary"]["consoleErrors"] == 0
        and report["summary"]["pageErrors"] == 0
        and report["summary"]["failedRequests"] == 0
        and report["summary"]["overflowMax"] <= 0
        and report["measure"]["length"] == "268"
        and report["measure"]["width"] == "107"
        and report["measure"]["gradeChip"] == "2E · 넓음"
        and report["copy"]["buttonLabel"] == "복사됨"
        and report["meta"]["mockBadgeHidden"] is True
        and report["meta"]["bodyHasSample"] is False
    )
    print("RESULT:", "PASS" if ok else "CHECK")
    return 0 if ok else 2


if __name__ == "__main__":
    sys.exit(main())
