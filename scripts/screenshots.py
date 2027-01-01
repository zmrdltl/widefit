#!/usr/bin/env python3
"""한치수 로컬 빌드(dist/) 헤드리스 검증 + 모바일·데스크톱 스크린샷.

하는 일
  1) dist/ 를 임시 로컬 HTTP 서버(127.0.0.1, 자동 포트)로 띄운다.
  2) Playwright Chromium(헤드리스)으로 390×844(모바일)에서 페이지를 열고
     첫 화면 → 인사이트 → 데모 사진으로 발 재기 → 교차표 → 구매 전 꼭 확인할 것
     → 매장 말하기 카드(저장·복사) → 찜 → 다시 오면 이어서 → 새로고침 유지
     → 모델 전용 주소(?model=) → 질문 전용 주소(?question=) → 오프라인 안내
     순서로 확인·캡처한다 (screenshots/mobile-390x844-*.png).
  3) 1440×900(데스크톱)에서 첫 화면·인사이트·교차표·카드·다시 오기 화면을 캡처한다
     (screenshots/desktop-1440x900-*.png).
  4) 콘솔 오류·페이지 오류·실패 요청 0건, 320/360/390/430px 가로 넘침 0건을 확인한다.
  5) 결과를 screenshots/report.json 으로 저장하고, 대표 컷을 docs/screenshots/ 에 복사한다.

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
import shutil
import socketserver
import sys
import threading
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = ROOT / "screenshots"
DOCS = ROOT / "docs" / "screenshots"

# screenshots/ 파일 → docs/screenshots/ 대표 파일
DOCS_COPY = {
    "mobile-390x844-01-first-screen.png": "01-first-screen.png",
    "mobile-390x844-02-measure-demo.png": "02-measure-demo.png",
    "mobile-390x844-03-cross-table.png": "03-cross-table.png",
    "mobile-390x844-04-unspoken.png": "04-unspoken.png",
    "mobile-390x844-04b-citations.png": "04b-citations.png",
    "mobile-390x844-05-store-card.png": "05-store-card.png",
    "mobile-390x844-06-insight.png": "06-insight.png",
    "mobile-390x844-07-revisit.png": "07-revisit.png",
    "mobile-390x844-08-model-page.png": "08-model-page.png",
    "mobile-390x844-09-question-page.png": "09-question-page.png",
    "mobile-390x844-10-offline-notice.png": "10-offline-notice.png",
    "mobile-390x844-11-ai-report.png": "11-ai-report.png",
    "mobile-390x844-12-evidence-drawer.png": "12-evidence-drawer.png",
    "mobile-390x844-14-slow-notice.png": "14-slow-notice.png",
    "mobile-390x844-15-week-diff.png": "15-week-diff.png",
    "mobile-390x844-16-brand-report.png": "16-brand-report.png",
    "mobile-390x844-17-error-notice.png": "17-error-notice.png",
    "mobile-390x844-18-fit.png": "18-fit.png",
    "mobile-390x844-19-proof.png": "19-proof.png",
    "mobile-390x844-20-question.png": "20-question.png",
    "mobile-390x844-21-discovery.png": "21-discovery.png",
    "mobile-390x844-22-watch.png": "22-watch.png",
    "mobile-390x844-23-sizes.png": "23-sizes.png",
    "mobile-390x844-24-return.png": "24-return.png",
    "mobile-390x844-25-cutoff.png": "25-cutoff.png",
    "mobile-390x844-26-unavailable.png": "26-unavailable.png",
    "fit-image.png": "27-image.png",
    "card-export.png": "card-export.png",
    "desktop-1440x900-01-first.png": "desktop-01-first.png",
    "desktop-1440x900-02-insight.png": "desktop-02-insight.png",
    "desktop-1440x900-03-cross.png": "desktop-03-cross-table.png",
    "desktop-1440x900-04-store-card.png": "desktop-04-store-card.png",
    "desktop-1440x900-05-revisit.png": "desktop-05-revisit.png",
}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002
        pass

    def translate_path(self, path):
        # dist/를 vite base('/widefit/') 아래에 올린 것처럼 제공한다.
        if path == "/widefit" or path.startswith("/widefit/"):
            path = path[len("/widefit"):] or "/"
        return super().translate_path(path)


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

# 1440×900 데스크톱 첫 화면 레이아웃 회귀 검사 — 2026-12-29 ecfcb3f의 .hero 그리드 깨짐(버튼 1001px 기둥) 재발 방지.
DESKTOP_LAYOUT_JS = """
() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = document.documentElement;
  const rect = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const btns = [...document.querySelectorAll('.hero-cta .btn')].map((e) => {
    const r = e.getBoundingClientRect();
    return { text: e.textContent.trim().slice(0, 30), left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  });
  const title = rect('.hero-title');
  const finding = rect('.hero-finding');
  const fit = rect('#fit');
  const cta = rect('.hero-cta');
  const example = rect('.hero-example');
  const jump = rect('.hero-jump');
  const overlaps = (a, b) => !!(a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
  const badEls = [];
  for (const el of document.querySelectorAll('body *')) {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) badEls.push({ tag: el.tagName.toLowerCase(), cls: (el.className || '').toString().slice(0, 50), left: Math.round(r.left), right: Math.round(r.right) });
  }
  const checks = {
    noHorizontalOverflow: doc.scrollWidth <= vw + 1 && badEls.length === 0,
    buttonsNotStretched: btns.length >= 2 && btns.every((b) => b.height >= 36 && b.height < 120 && b.width >= 80),
    buttonsInViewport: btns.every((b) => b.left >= 0 && b.right <= vw + 1 && b.top >= 0 && b.bottom <= vh + 1),
    titleInView: !!title && title.top >= 0 && title.left >= 0 && title.right <= vw && title.height < 400,
    fitInView: !!fit && fit.top >= 0 && fit.bottom <= vh + 1 && fit.left >= 0 && fit.right <= vw + 1,
    findingInView: !!finding && finding.top >= 0 && finding.left >= 0 && finding.right <= vw && finding.bottom <= vh + 1,
    ctaInView: !!cta && cta.top >= 0 && cta.left >= 0 && cta.right <= vw && cta.bottom <= vh + 1,
    exampleRightColumn: !!example && !!title && example.left >= title.right - 1 && example.right <= vw + 1 && example.width >= 280 && example.height >= 200,
    noOverlapCtaExample: !overlaps(cta, example),
    noOverlapJumpExample: !overlaps(jump, example),
    noOverlapFindingTitle: !overlaps(finding, title),
  };
  return { vw, vh, btns, title, finding, cta, example, jump, badEls: badEls.slice(0, 6), checks, pass: Object.values(checks).every(Boolean) };
}
"""


def main() -> int:
    import argparse

    parser = argparse.ArgumentParser(description='한치수 헤드리스 검증 + 스크린샷')
    parser.add_argument('--base-url', default=None, help='라이브 주소(예: https://zmrdltl.github.io/widefit/)를 주면 로컬 서버 대신 그 주소로 확인해요')
    args = parser.parse_args()

    try:
        from playwright.sync_api import sync_playwright
    except Exception as exc:  # noqa: BLE001
        print("playwright 가 필요합니다: pip install playwright && python -m playwright install chromium", exc)
        return 1

    OUT.mkdir(exist_ok=True)
    server = None
    if args.base_url:
        base = args.base_url if args.base_url.endswith('/') else args.base_url + '/'
    else:
        server, port = serve_dist()
        base = f"http://127.0.0.1:{port}/widefit/"
    report: dict = {"base": base, "viewport": "390x844", "console": [], "pageErrors": [], "failedRequests": []}

    env = dict(os.environ)
    ld = os.environ.get("CHROMIUM_LD_LIBRARY_PATH")
    if ld:
        env["LD_LIBRARY_PATH"] = ld + (":" + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else "")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, env=env, executable_path=os.environ.get("CHROMIUM_PATH"))
        context = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            locale="ko-KR",
            timezone_id="Asia/Seoul",
            permissions=["clipboard-read", "clipboard-write"],
            accept_downloads=True,
        )
        page = context.new_page()
        page.on("console", lambda m: report["console"].append({"type": m.type, "text": m.text}) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: report["pageErrors"].append(str(e)))
        page.on("requestfailed", lambda r: report["failedRequests"].append({"url": r.url, "error": r.failure}))
        page.on("response", lambda r: report["failedRequests"].append({"url": r.url, "error": f"HTTP {r.status}"}) if r.status >= 400 else None)

        page.goto(base, wait_until="networkidle")
        page.evaluate("() => document.fonts.ready.then(() => true)")
        page.wait_for_timeout(400)
        page.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; }")

        report["title"] = page.title()
        report["fontLoaded"] = page.evaluate("() => document.fonts.check('16px Pretendard')")
        report["meta"] = page.evaluate(
            """() => ({
              sourceLine: document.querySelector('.source-line')?.textContent.replace(/\\s+/g, ' ').trim(),
              mockBadgeHidden: document.querySelector('[data-meta="mockBadge"]')?.hidden,
              bodyHasSample: /샘플 데이터/.test(document.body.innerText),
              statusHidden: document.querySelector('#status-root')?.hidden,
              ogImage: document.querySelector('meta[property="og:image"]')?.content,
              canonical: document.querySelector('link[rel="canonical"]')?.href,
              genrankLinks: document.querySelectorAll('.genrank-link-list a').length,
            })"""
        )

        # 01 첫 화면 (히어로 + 인사이트 시작)
        page.screenshot(path=str(OUT / "mobile-390x844-01-first-screen.png"))

        # 내 사이즈 대조 — 실측값은 주간 스냅샷별로 달라지므로 UI와 실제 막대·목록이 맞는지 검사한다.
        fit = page.locator("#fit")
        code = fit.get_by_label("남성 발볼 옵션")
        size = fit.get_by_label("신발 사이즈")
        official = fit.get_by_role("checkbox")
        report["fit"] = {}
        # 저장된 치수와 URL은 건드리지 않고 별도 탭에서 시험한다.
        probe = browser.new_page(viewport={'width':390,'height':844}, device_scale_factor=2, locale='ko-KR', reduced_motion='reduce')
        probe.goto(base, wait_until="networkidle")
        probe.locator(".fit-image-toggle").click()
        with probe.expect_download() as exported:
            probe.locator(".ruler-download").click()
        exported.value.save_as(OUT / "fit-image.png")
        probe.locator(".fit-controls select").last.select_option("295")
        probe.locator("#fit").evaluate("el=>el.scrollIntoView({behavior:'instant'})")
        probe.screenshot(path=str(OUT / "mobile-390x844-25-cutoff.png"))
        probe.locator(".manual-entry summary").click()
        probe.locator("input[name=lengthMm]").fill("268")
        probe.locator("input[name=widthMm]").fill("96")
        probe.locator(".manual-entry button").click()
        probe.locator(".fit-unavailable").wait_for()
        probe.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        probe.screenshot(path=str(OUT / "mobile-390x844-26-unavailable.png"))
        probe.close()
        for width, mm, strict in [("2E", 270, False), ("2E", 270, True), ("4E", 270, False), ("2E", 320, False)]:
            code.select_option(width)
            size.select_option(str(mm))
            official.set_checked(strict)
            hits = fit.locator(".hit").count()
            total = hits + fit.locator(".miss").count()
            headline = fit.locator(".fit-response").inner_text()
            model_count = fit.locator(".fit-more li strong").count()
            expected = f"범위 일치 {model_count}종" if model_count else "범위 기록 없음"
            if expected not in fit.locator("h2").inner_text():
                raise AssertionError("첫 화면 모델 수가 전체 답변 목록과 달라요")
            expected_hits = f"{total}편 중 {hits}편" if hits else f"{total}편에 일치 모델이 없어요"
            if total and expected_hits not in headline:
                raise AssertionError(headline)
            report["fit"][f"{width}-{mm}-{strict}"] = [total, hits, fit.locator("li strong").count()]
        size.select_option("270")
        guide = fit.locator(".size-guide")
        guide.locator("summary").click()
        guide.evaluate("el => el.scrollIntoView({behavior:'instant'})")
        current_size = guide.locator("button[aria-current=true]")
        other_size = guide.locator("button:not([aria-current])")
        if current_size.count() and other_size.count():
            other_size.first.hover()
            colors = "(el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]"
            if current_size.evaluate(colors) == other_size.first.evaluate(colors):
                raise AssertionError("선택한 치수와 마우스를 올린 치수가 같게 보입니다")
            page.mouse.move(1, 1)
            guide.evaluate("el => el.scrollIntoView({behavior:'instant'})")
        page.screenshot(path=str(OUT / "mobile-390x844-23-sizes.png"))
        guide.locator("summary").click()
        discovery = fit.locator(".fit-discovery")
        discovery.locator("summary").click()
        switch = discovery.get_by_role("button")
        for index in [0, 1]:
            switch.nth(index).click()
            if switch.nth(index).get_attribute("aria-pressed") != "true" or switch.nth(1-index).get_attribute("aria-pressed") != "false":
                raise AssertionError("답변 선택 상태가 맞지 않습니다")
            if switch.nth(index).inner_text().split()[-1] != discovery.locator(".fit-delta b").inner_text().split()[0]:
                raise AssertionError("답변 모수가 맞지 않습니다")
        discovery.evaluate("node => node.scrollIntoView({behavior:'instant'})")
        page.screenshot(path=str(OUT / "mobile-390x844-21-discovery.png"))
        discovery.locator("summary").click()
        fit.locator(".fit-week > summary").click()
        fit.locator(".fit-more > summary").focus()
        page.keyboard.press("Enter")
        if not fit.locator(".fit-more").evaluate("node => node.open"):
            raise AssertionError("키보드로 근거를 열지 못했어요")
        page.keyboard.press("Tab")
        fit.evaluate("node => node.scrollIntoView()")
        page.screenshot(path=str(OUT / "mobile-390x844-18-fit.png"))
        fit.locator(".fit-more").evaluate("node => node.scrollIntoView()")
        page.screenshot(path=str(OUT / "mobile-390x844-19-proof.png"))
        if fit.locator(".fit-copy").count():
            fit.locator(".fit-copy").first.click()
            fit.get_by_text("복사했어요", exact=True).first.wait_for(timeout=3000)
        for width in (320, 360, 390, 430):
            page.set_viewport_size({"width": width, "height": 844})
            overflow = page.evaluate(OVERFLOW_JS)
            if overflow["bad"] or overflow["scrollWidth"] > width:
                raise AssertionError(overflow)
        page.set_viewport_size({"width": 390, "height": 844})
        carbon = fit.locator(".fit-questions details").filter(has_text="카본")
        if carbon.count() == 1:
            carbon.locator("summary").click()
            carbon.evaluate("node => node.scrollIntoView()")
            page.screenshot(path=str(OUT / "mobile-390x844-20-question.png"))
            carbon.locator("summary").click()
        fit.locator(".fit-share button").click()
        shared_comparison = page.evaluate("navigator.clipboard.readText()")
        if total and "별도로 조사한 사이즈 범위" not in shared_comparison:
            raise AssertionError("공유 문구에 제품 범위의 출처가 없습니다")
        public_link = shared_comparison.split()[-1]
        if not public_link.endswith("/widefit/fit/2E-270/#fit"):
            raise AssertionError("비교 링크의 공개 조건이 잘못됐어요")
        fit.locator(".fit-more > summary").click()
        fit.locator(".fit-week > summary").click()

        # 직접 고른 규격은 요청할 때만 저장하고 공유 링크로 덮어쓰지 않는다.
        watch = page.context.new_page()
        watch.goto(base, wait_until="networkidle")
        watch_fit = watch.locator("#fit")
        watch_fit.get_by_label("남성 발볼 옵션").select_option("4E")
        watch_fit.get_by_label("신발 사이즈").select_option("265")
        watch_fit.get_by_role("checkbox").check()
        pin = watch_fit.locator(".fit-pin")
        pin.click()
        watch.reload(wait_until="networkidle")
        assert watch_fit.locator(".fit-cap span").inner_text() == '저장한 조건 · 남성'
        assert watch_fit.get_by_label("남성 발볼 옵션").input_value() == "4E"
        assert watch_fit.get_by_label("신발 사이즈").input_value() == "265"
        assert watch_fit.get_by_role("checkbox").is_checked()
        if watch_fit.locator(".fit-week summary strong").count() != 1:
            raise AssertionError("저장 조건으로 다시 열었을 때 변동 요약이 없습니다")
        watch_fit.locator(".fit-week summary").click()
        watch_fit.evaluate("node => node.scrollIntoView({behavior:'instant'})")
        watch.screenshot(path=str(OUT / "mobile-390x844-22-watch.png"))
        watch.goto(base + "?fit=2E-270#fit", wait_until="networkidle")
        assert watch_fit.get_by_label("남성 발볼 옵션").input_value() == "2E"
        assert not watch_fit.get_by_role("checkbox").is_checked()
        saved = "() => JSON.parse(localStorage.getItem('hanchisu.v1')).watchFit || ''"
        assert watch.evaluate(saved) == '4E-265-official'
        pin.click()
        assert watch.evaluate(saved) == '2E-270'
        revisit = watch.context.new_page()
        revisit.goto(base, wait_until="networkidle")
        revisit.evaluate("document.fonts.ready")
        assert revisit.locator(".fit-cap span").inner_text() == '저장한 조건 · 남성'
        revisit.screenshot(path=str(OUT / "mobile-390x844-24-return.png"))
        revisit.close()
        pin.click()
        assert not watch.evaluate(saved)
        pin.click()
        watch.locator('[data-act="clear-all"]').click()
        assert not watch.evaluate(saved)
        watch.close()
        report["savedFilter"] = "save, restore, shared link, change, remove, clear"

        # 06 인사이트 카드 (첫 흐름)
        page.evaluate("() => document.getElementById('insight-root').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(200)
        report["insight"] = page.evaluate(
            """() => ({
              title: document.querySelector('.insight-title')?.textContent,
              gaps: [...document.querySelectorAll('.gap-row')].map((r) => r.textContent.replace(/\\s+/g, ' ').trim()),
              legend: [...document.querySelectorAll('.stack-legend-item')].map((li) => li.textContent.replace(/\\s+/g, ' ').trim()),
              hasBar: document.querySelectorAll('.stack-seg').length,
              source: document.querySelector('.insight-source')?.textContent.replace(/\\s+/g, ' ').trim(),
              inlineQuestionLinks: document.querySelectorAll('.gap-links a.gap-link').length,
              inlineModelLinks: document.querySelectorAll('.stack-links a.gap-link').length,
            })"""
        )
        page.screenshot(path=str(OUT / "mobile-390x844-06-insight.png"))

        # 11 AI별 발볼 넓은 신발 추천 비교 + 12 답변 근거 드로어
        page.evaluate("() => { const el = document.getElementById('ai-report-root'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8); }")
        page.wait_for_timeout(250)
        report["aiReport"] = page.evaluate(
            """() => ({
              rows: [...document.querySelectorAll('.ai-report-row')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim()),
              insight: document.querySelector('.ai-report-insight')?.textContent,
              badge: document.querySelector('.ai-report .week-badge')?.textContent,
              inlineLinks: document.querySelectorAll('.ai-report-row a.ai-report-link').length,
            })"""
        )
        page.screenshot(path=str(OUT / "mobile-390x844-11-ai-report.png"))
        page.locator('.ai-report-open').first.click()
        page.wait_for_timeout(300)
        report["aiDrawer"] = page.evaluate(
            """() => ({
              open: document.querySelector('#evidence-drawer')?.open,
              title: document.querySelector('.evidence-title')?.textContent,
              count: document.querySelectorAll('.evidence-item').length,
              links: [...document.querySelectorAll('.evidence-item a')].slice(0, 4).map((a) => a.getAttribute('href')),
            })"""
        )
        page.screenshot(path=str(OUT / "mobile-390x844-12-evidence-drawer.png"))
        page.locator('.evidence-close').click()
        page.wait_for_timeout(200)

        # 15 지난주 변화 탭 — 52주 vs 53주 시계열 비교
        page.locator('[data-compare-tab="week"]').click()
        page.wait_for_timeout(300)
        report["weekDiff"] = page.evaluate(
            """() => ({
              visible: !document.getElementById('week-diff-root')?.hidden,
              aiHidden: document.getElementById('ai-report-root')?.hidden,
              brandHidden: document.getElementById('brand-report-root')?.hidden,
              selected: document.querySelector('[data-compare-tab="week"]')?.getAttribute('aria-selected'),
              title: document.getElementById('week-diff-title')?.textContent,
              stats: [...document.querySelectorAll('.wd-stat')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim()),
              modelCounts: [...document.querySelectorAll('.wd-model-counts li')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim()),
              aiRows: [...document.querySelectorAll('.wd-ai-row')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim()),
              insight: document.querySelector('.week-diff-insight')?.textContent,
              basis: document.querySelector('.week-diff-basis')?.textContent,
              summary: document.querySelector('.wd-model-details summary')?.textContent,
              badgeCount: document.querySelectorAll('.week-badge').length,
            })"""
        )
        page.evaluate("() => { const el = document.getElementById('compare-root'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8); }")
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT / "mobile-390x844-15-week-diff.png"))
        page.locator('.wd-model-details summary').click()
        page.wait_for_timeout(150)
        page.locator('.wd-model-details').scroll_into_view_if_needed()
        page.wait_for_timeout(150)
        report["weekDiff"]["modelListCount"] = page.evaluate("() => document.querySelectorAll('.wd-model-item').length")
        report["weekDiff"]["modelListSample"] = page.evaluate("() => [...document.querySelectorAll('.wd-model-item')].slice(0, 3).map((li) => li.innerText.replace(/\\s+/g, ' ').trim())")
        page.screenshot(path=str(OUT / "mobile-390x844-15b-week-diff-models.png"))
        page.locator('.wd-model-details summary').click()
        page.wait_for_timeout(120)

        # 16 브랜드별 비교 탭 — 브랜드별 발볼 사각지대 + 모델 원문 링크
        page.locator('[data-compare-tab="brand"]').click()
        page.wait_for_timeout(300)
        page.evaluate("() => { const el = document.getElementById('compare-root'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8); }")
        page.wait_for_timeout(200)
        report["brandReport"] = page.evaluate(
            """() => ({
              visible: !document.getElementById('brand-report-root')?.hidden,
              weekHidden: document.getElementById('week-diff-root')?.hidden,
              selected: document.querySelector('[data-compare-tab="brand"]')?.getAttribute('aria-selected'),
              rows: [...document.querySelectorAll('.brand-report-row')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim().slice(0, 240)),
              rowCount: document.querySelectorAll('.brand-report-row').length,
              linkCount: document.querySelectorAll('.brand-report-row a.brand-report-link').length,
            })"""
        )
        page.screenshot(path=str(OUT / "mobile-390x844-16-brand-report.png"))
        page.locator('[data-compare-tab="ai"]').click()
        page.wait_for_timeout(150)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(100)

        # 첫 화면 예시 결과 카드(정적 스냅샷 기반)
        report["exampleCard"] = page.evaluate(
            """() => ({
              visible: !!document.querySelector('#example-result .example-item'),
              items: [...document.querySelectorAll('#example-result .example-item .example-name')].map((a) => a.textContent),
              line: document.querySelector('#example-result .example-line')?.textContent,
              inRange: document.querySelector('#example-result .example-confirmed')?.textContent,
              openHref: document.querySelector('#example-result .example-more a')?.getAttribute('href'),
              heroFinding: document.querySelector('.hero-finding')?.textContent.replace(/\\s+/g, ' ').trim(),
            })"""
        )

        # 02 데모 사진으로 발 재기 (필터·후보 자동 선택)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(100)
        page.locator('[data-act="hero-demo"]').click()
        page.wait_for_function("() => document.querySelector('[data-out=\\\"length\\\"]')?.textContent === '268'", timeout=5000)
        page.wait_for_timeout(300)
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
              privacy: document.querySelector('.privacy-note')?.textContent.replace(/\\s+/g, ' ').trim(),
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
              firstShareHref: document.querySelector('.model-row .model-share')?.getAttribute('href'),
              firstGenrankHref: document.querySelector('.model-row .model-link')?.getAttribute('href'),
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

        # 다시 필터로 + 찜 한 개
        page.locator('[data-filter="mine"]').click()
        page.wait_for_timeout(150)
        page.locator(".model-row .fav-btn").first.click()
        page.wait_for_timeout(150)
        report["favorite"] = page.evaluate(
            """() => ({
              pressed: document.querySelector('.model-row .fav-btn')?.getAttribute('aria-pressed'),
              label: document.querySelector('.model-row .fav-btn')?.textContent,
              stored: JSON.parse(localStorage.getItem('hanchisu.v1') || '{}').favorites?.length,
            })"""
        )

        # 04 구매 전 꼭 확인할 것 (+ 인용 출처 펼침)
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

        # 05 매장 말하기 카드 + 저장 + 복사
        page.evaluate("() => document.getElementById('card').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(200)
        report["card"] = page.evaluate(
            """() => ({
              measure: document.querySelector('[data-out="measure"]')?.textContent,
              size: document.querySelector('[data-out="size"]')?.textContent,
              say: document.querySelector('[data-out="say"]')?.textContent,
              sayFontFeature: getComputedStyle(document.querySelector('[data-out="say"]')).fontFeatureSettings,
              fallback: document.querySelector('[data-out="fallback"]')?.textContent,
              checks: [...document.querySelectorAll('.talk-check')].map((li) => li.textContent.trim()),
            })"""
        )
        page.locator('[data-act="save"]').click()
        page.wait_for_timeout(150)
        page.locator('[data-act="copy"]').click()
        page.wait_for_timeout(300)
        report["copy"] = page.evaluate(
            """() => ({
              buttonLabel: document.querySelector('[data-act="copy"]')?.textContent.trim(),
              state: document.querySelector('[data-act="copy"]')?.dataset.state,
              saveState: document.querySelector('[data-act="save"]')?.dataset.state,
              status: document.querySelector('[data-out="copyStatus"]')?.textContent.trim(),
              plainText: null,
            })"""
        )
        try:
            report["copy"]["plainText"] = page.evaluate("() => navigator.clipboard.readText()")
        except Exception as exc:  # noqa: BLE001
            report["copy"]["plainTextError"] = str(exc)
        page.screenshot(path=str(OUT / "mobile-390x844-05-store-card.png"))

        # 13 매장 카드 PNG 이미지 저장(다운로드)
        report["png"] = {}
        try:
            with page.expect_download(timeout=8000) as dl_info:
                page.locator('[data-act="png"]').click()
            dl = dl_info.value
            dl.save_as(str(OUT / "card-export.png"))
            report["png"] = {
                "suggested": dl.suggested_filename,
                "bytes": (OUT / "card-export.png").stat().st_size,
                "status": page.evaluate("() => document.querySelector('[data-out=\"copyStatus\"]')?.textContent"),
            }
        except Exception as exc:  # noqa: BLE001
            report["png"] = {"error": str(exc)}

        # 07 다시 오면 이어서 (측정 1 · 찜 1 · 저장 카드 1)
        page.evaluate("() => document.getElementById('revisit').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(200)
        report["revisit"] = page.evaluate(
            """() => ({
              text: document.querySelector('#revisit-root')?.innerText.replace(/\\s+/g, ' ').trim().slice(0, 700),
              store: (() => { const d = JSON.parse(localStorage.getItem('hanchisu.v1') || '{}'); return { measurements: d.measurements?.length, favorites: d.favorites?.length, cards: d.cards?.length }; })(),
              privacy: document.querySelector('.revisit-sub')?.textContent.trim(),
            })"""
        )
        page.screenshot(path=str(OUT / "mobile-390x844-07-revisit.png"))

        # 새로고침 후 유지 확인
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(500)
        page.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; }")
        report["persist"] = page.evaluate(
            """() => {
              const d = JSON.parse(localStorage.getItem('hanchisu.v1') || '{}');
              return { measurements: d.measurements?.length, favorites: d.favorites?.length, cards: d.cards?.length,
                weekLine: document.querySelector('.revisit-week')?.innerText.replace(/\\s+/g, ' ').trim().slice(0, 160) };
            }"""
        )

        # 08 모델 전용 정적 주소 (/model/<slug>/)
        model_slug = "아식스-노바블라스트5"
        page.goto(base + "model/" + urllib.parse.quote(model_slug) + "/", wait_until="networkidle")
        page.wait_for_timeout(400)
        page.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; }")
        report["modelRoute"] = page.evaluate(
            """() => ({
              title: document.title,
              panel: document.querySelector('.route-panel')?.innerText.replace(/\\s+/g, ' ').trim().slice(0, 260),
              kind: document.querySelector('.route-panel')?.dataset.routeKind,
              selected: document.querySelector('.model-row[data-selected="true"] .model-name')?.textContent,
              genrankHref: document.querySelector('.route-panel .model-link')?.getAttribute('href'),
              canonicalPath: location.pathname + location.search,
            })"""
        )
        page.evaluate("() => document.getElementById('cross').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT / "mobile-390x844-08-model-page.png"))

        # 09 질문 전용 정적 주소 (/question/<slug>/)
        page.goto(base + "question/sports-running-best-general/", wait_until="networkidle")
        page.wait_for_timeout(400)
        page.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; }")
        report["questionRoute"] = page.evaluate(
            """() => ({
              title: document.title,
              kind: document.querySelector('.route-panel')?.dataset.routeKind,
              panel: document.querySelector('.route-panel')?.innerText.replace(/\\s+/g, ' ').trim().slice(0, 220),
              genrankHref: document.querySelector('.route-panel .model-link')?.getAttribute('href'),
              rows: document.querySelectorAll('.model-row').length,
              totalHidden: document.querySelector('[data-act="more"]')?.textContent.trim(),
            })"""
        )
        page.evaluate("() => document.getElementById('cross').scrollIntoView({block: 'start'})")
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT / "mobile-390x844-09-question-page.png"))

        # 10 오프라인 안내 배너
        page.goto(base, wait_until="networkidle")
        page.wait_for_timeout(400)
        context.set_offline(True)
        page.evaluate("() => window.dispatchEvent(new Event('offline'))")
        page.wait_for_timeout(200)
        report["offline"] = page.evaluate(
            """() => ({ hidden: document.querySelector('#status-root')?.hidden, text: document.querySelector('#status-root')?.innerText.replace(/\\s+/g, ' ').trim() })"""
        )
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(100)
        page.screenshot(path=str(OUT / "mobile-390x844-10-offline-notice.png"))
        context.set_offline(False)
        # 브라우저가 online 이벤트를 직접 보낸다 — 같은 이벤트를 수동으로 또 보내면
        # 진행 중인 확인 요청이 취소돼 ERR_ABORTED가 실패 요청으로 잡힌다.
        page.wait_for_function("() => document.querySelector('[data-out=\"connectionStatus\"]')?.dataset.connection === 'ok'", timeout=4000)

        # 첫 화면 '예시 결과 바로 보기' 주소(?len=268&width=107&gender=m#cross) — 02 목록이 필터된 채로 열린다
        ectx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR", timezone_id="Asia/Seoul")
        epage = ectx.new_page()
        epage.goto(base + "?len=268&width=107&gender=m#cross", wait_until="networkidle")
        epage.wait_for_timeout(600)
        report["exampleOpen"] = epage.evaluate(
            """() => ({
              count: document.querySelector('[data-out="count"]')?.textContent.trim(),
              rows: document.querySelectorAll('.model-row').length,
              filterPressed: document.querySelector('[data-filter="mine"]')?.getAttribute('aria-pressed'),
              firstRow: document.querySelector('.model-row .model-name')?.textContent,
              crossTop: Math.round(document.getElementById('cross').getBoundingClientRect().top),
            })"""
        )
        ectx.close()

        # 14 느린 응답 안내 배너 — snapshot-meta.json 응답을 2.6초 늦춘 화면
        sctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR", timezone_id="Asia/Seoul")
        spage = sctx.new_page()
        spage.add_init_script("""
          (() => {
            const orig = window.fetch.bind(window);
            window.fetch = (...args) => {
              const url = String(args[0] ?? '');
              if (url.includes('snapshot-meta.json')) {
                return new Promise((resolve, reject) => {
                  const timer = setTimeout(() => { orig(...args).then(resolve, reject); }, 2600);
                  const sig = args[1] && args[1].signal;
                  if (sig) sig.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); });
                });
              }
              return orig(...args);
            };
          })();
        """)
        spage.goto(base, wait_until="domcontentloaded")
        spage.wait_for_timeout(2300)
        report["slow"] = spage.evaluate(
            """() => ({ banner: document.querySelector('.status-banner')?.innerText.replace(/\\s+/g, ' ').trim(), footer: document.querySelector('[data-out=\"connectionStatus\"]')?.textContent, kind: document.querySelector('[data-out=\"connectionStatus\"]')?.dataset.connection })"""
        )
        spage.screenshot(path=str(OUT / "mobile-390x844-14-slow-notice.png"))
        # 늦춘 snapshot-meta.json 요청이 끝나기 전에 컨텍스트를 닫으면 ERR_ABORTED가 실패 요청으로 잡힌다.
        spage.wait_for_timeout(800)
        sctx.close()

        # 17 상태 조회 실패와 복구 — 첫 요청에만 503을 돌려준다.
        error_page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR")
        error_page.route("**/snapshot-meta.json*", lambda route: route.fulfill(status=503), times=1)
        error_page.goto(base, wait_until="networkidle")
        error_page.get_by_text("응답 503", exact=False).first.wait_for(timeout=4000)
        error_page.screenshot(path=str(OUT / "mobile-390x844-17-error-notice.png"))
        error_page.get_by_role("button", name="다시 확인", exact=True).click()
        error_page.locator("#status-root").wait_for(state="hidden", timeout=4000)
        report["recovered503"] = True
        error_page.close()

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

        # 전체 페이지(390px 폭, 스크롤 전 길이) — 새 측정이 저장된 상태에서 한 장 더
        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(200)
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(150)
        page.screenshot(path=str(OUT / "mobile-390x844-00-full-page.png"), full_page=True)

        # ── 데스크톱 1440×900 ────────────────────────────────
        dctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, locale="ko-KR", timezone_id="Asia/Seoul")
        dpage = dctx.new_page()
        dpage.on("console", lambda m: report["console"].append({"type": m.type, "text": m.text}) if m.type in ("error", "warning") else None)
        dpage.on("pageerror", lambda e: report["pageErrors"].append(str(e)))
        dpage.goto(base, wait_until="networkidle")
        dpage.evaluate("() => document.fonts.ready.then(() => true)")
        dpage.wait_for_timeout(400)
        dpage.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; }")
        dpage.screenshot(path=str(OUT / "desktop-1440x900-01-first.png"))
        report["desktop"] = dpage.evaluate(DESKTOP_LAYOUT_JS)

        dpage.evaluate("() => document.getElementById('insight-root').scrollIntoView({block: 'start'})")
        dpage.wait_for_timeout(200)
        dpage.screenshot(path=str(OUT / "desktop-1440x900-02-insight.png"))

        dpage.locator('[data-act="hero-demo"]').click()
        dpage.wait_for_function("() => document.querySelector('[data-out=\\\"length\\\"]')?.textContent === '268'", timeout=5000)
        dpage.wait_for_timeout(300)
        dpage.evaluate("() => document.getElementById('cross').scrollIntoView({block: 'start'})")
        dpage.wait_for_timeout(200)
        dpage.screenshot(path=str(OUT / "desktop-1440x900-03-cross.png"))

        dpage.locator('[data-act="save"]').scroll_into_view_if_needed()
        dpage.wait_for_timeout(200)
        dpage.evaluate("() => document.getElementById('card').scrollIntoView({block: 'start'})")
        dpage.wait_for_timeout(200)
        dpage.screenshot(path=str(OUT / "desktop-1440x900-04-store-card.png"))

        dpage.evaluate("() => document.getElementById('revisit').scrollIntoView({block: 'start'})")
        dpage.wait_for_timeout(200)
        dpage.screenshot(path=str(OUT / "desktop-1440x900-05-revisit.png"))

        dpage.evaluate("() => window.scrollTo(0, 0)")
        dpage.wait_for_timeout(150)
        dpage.screenshot(path=str(OUT / "desktop-1440x900-00-full.png"), full_page=True)

        dctx.close()
        browser.close()

    if server is not None:
        server.shutdown()

    errors = [c for c in report["console"] if c["type"] == "error"]
    report["summary"] = {
        "consoleErrors": len(errors),
        "pageErrors": len(report["pageErrors"]),
        "failedRequests": len(report["failedRequests"]),
        "overflowMax": max(v["scrollWidth"] - v["innerWidth"] for v in report["overflows"].values()),
        "overflowBadElements": sum(len(v["bad"]) for v in report["overflows"].values()),
        "desktopLayoutPass": bool(report.get("desktop", {}).get("pass")),
    }

    (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    # 대표 컷을 docs/screenshots/ 로 복사
    DOCS.mkdir(parents=True, exist_ok=True)
    for src_name, dst_name in DOCS_COPY.items():
        src = OUT / src_name
        if src.exists():
            shutil.copyfile(src, DOCS / dst_name)

    print("— 헤드리스 검증 요약 —")
    print("title:", report["title"])
    print("fontLoaded:", report["fontLoaded"], "| meta:", report["meta"])
    print("insight:", report["insight"])
    print("measure:", report["measure"])
    print("cross:", report["cross"])
    print("crossAll:", report["crossAll"])
    print("favorite:", report["favorite"])
    print("unspoken facts:", len(report["unspoken"]["facts"]))
    print("card:", {k: v for k, v in report["card"].items() if k != "checks"})
    print("copy:", {k: v for k, v in report["copy"].items() if k != "plainText"})
    print("plainText:", (report["copy"].get("plainText") or "")[:160].replace("\n", " | "))
    print("revisit:", report["revisit"])
    print("persist:", report["persist"])
    print("modelRoute:", report["modelRoute"])
    print("questionRoute:", report["questionRoute"])
    print("offline:", report["offline"])
    print("exampleCard:", report.get("exampleCard"))
    print("exampleOpen:", report.get("exampleOpen"))
    print("brandReport links:", report.get("brandReport", {}).get("linkCount"))
    print("aiReport rows:", len(report.get("aiReport", {}).get("rows", [])))
    print("weekDiff:", {k: v for k, v in report.get("weekDiff", {}).items() if k not in ("aiRows", "basis", "insight")})
    print("weekDiff aiRows:", len(report.get("weekDiff", {}).get("aiRows", [])))
    print("aiDrawer:", report.get("aiDrawer"))
    print("png:", report.get("png"))
    print("slow:", report.get("slow"))
    print("desktop checks:", report.get("desktop", {}).get("checks"))
    print("desktop btns:", report.get("desktop", {}).get("btns"))
    print("desktop example:", report.get("desktop", {}).get("example"))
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
        and report["copy"]["saveState"] == "saved"
        and report["meta"]["mockBadgeHidden"] is True
        and report["meta"]["bodyHasSample"] is False
        and report["meta"]["statusHidden"] is True
        and report["favorite"]["pressed"] == "true"
        and report["revisit"]["store"] == {"measurements": 1, "favorites": 1, "cards": 1}
        and report["persist"]["measurements"] == 1
        and report["modelRoute"]["kind"] == "model"
        and report["questionRoute"]["kind"] == "question"
        and report["offline"]["hidden"] is False
        and len(report.get("aiReport", {}).get("rows", [])) == 6
        and report.get("aiDrawer", {}).get("count") == 6
        and report.get("weekDiff", {}).get("visible") is True
        and report.get("weekDiff", {}).get("selected") == "true"
        and len(report.get("weekDiff", {}).get("stats", [])) == 3
        and len(report.get("weekDiff", {}).get("aiRows", [])) == 6
        and report.get("weekDiff", {}).get("badgeCount") == 6
        and report.get("png", {}).get("bytes", 0) > 20000
        and report.get("slow", {}).get("kind") == "slow"
        and report.get("exampleCard", {}).get("visible") is True
        and len(report.get("exampleCard", {}).get("items", [])) >= 3
        and report.get("exampleOpen", {}).get("filterPressed") == "true"
        and "8개" in (report.get("exampleOpen", {}).get("count") or "")
        and report.get("exampleOpen", {}).get("crossTop", 999) >= -500
        and report.get("insight", {}).get("inlineQuestionLinks", 0) > 0
        and report.get("aiReport", {}).get("inlineLinks", 0) > 0
        and report.get("brandReport", {}).get("visible") is True
        and report.get("brandReport", {}).get("linkCount", 0) > 0
        and report.get("desktop", {}).get("pass") is True
    )
    print("RESULT:", "PASS" if ok else "CHECK")
    return 0 if ok else 2


if __name__ == "__main__":
    sys.exit(main())
