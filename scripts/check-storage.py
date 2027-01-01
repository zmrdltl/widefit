#!/usr/bin/env python3
"""두 탭의 순차 조작과 별도 공유 링크, 쓰기 차단 검증. npm run build 후 저장소 루트에서 실행한다."""

import argparse
import os

from playwright.sync_api import sync_playwright

from screenshots import serve_dist


def check(browser, base):
    # 사용자의 실제 브라우저와 분리된 빈 프로필만 사용한다.
    ctx = browser.new_context(locale="ko-KR", reduced_motion="reduce")
    ctx.set_default_timeout(6000)
    errors = []

    def tab(path=""):
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(base + path, wait_until="networkidle")
        return pg

    def get(pg):
        return pg.evaluate("JSON.parse(localStorage.getItem('hanchisu.v1'))")

    def select(pg, width, mm, official):
        pg.get_by_label("남성 발볼 옵션", exact=True).select_option(width)
        pg.locator(".fit-controls select").last.select_option(str(mm))
        pg.locator(".fit-controls input").set_checked(official)
        pg.locator(".fit-pin").click()

    a, b = tab(), tab()
    shared = tab("?fit=2E-270#fit")
    original_count = shared.locator(".fit-bars .hit").count()

    def same_filter():
        assert shared.locator(".fit-cap span").inner_text() == "공유 조건 · 남성"
        assert shared.locator(".fit-controls select").first.input_value() == "2E"
        assert shared.locator(".fit-controls select").last.input_value() == "270"
        assert not shared.locator(".fit-controls input").is_checked()
        assert shared.locator(".fit-bars .hit").count() == original_count

    same_filter()
    favorite = b.locator(".model-row .fav-btn").first
    favorite.click()
    before = get(b)["favorites"]
    assert len(before) == 1
    select(a, "4E", 265, True)
    assert get(a)["favorites"] == before
    b.locator(".fit-watch").filter(has_text="4E 265mm 제조사만").wait_for()
    shared.locator(".fit-watch").filter(has_text="4E 265mm 제조사만").wait_for()
    same_filter()
    select(a, "2E", 280, False)
    favorite.click()
    assert not get(a)["favorites"] and get(a)["watchFit"] == "2E-280"
    b.locator(".manual-entry summary").click()
    b.locator("input[name=lengthMm]").fill("268")
    b.locator("input[name=widthMm]").fill("110")
    b.locator(".manual-entry button").click()
    b.locator("[data-act=save]").click()
    b.locator(".model-row .fav-btn").first.click()
    shared.locator("[data-act=card-remove]").first.wait_for()
    same_filter()
    assert a.locator(".fit-controls select").last.input_value() == "280"
    assert b.locator(".fit-controls select").first.input_value() == "4E"
    saved = get(b)
    assert (
        len(saved["measurements"])
        == len(saved["cards"])
        == len(saved["favorites"])
        == 1
    )
    assert saved["watchFit"] == "2E-280"
    select(a, "4E", 265, True)
    for key in ["measurements", "cards", "favorites"]:
        assert get(a)[key] == saved[key]
    a.reload(wait_until="networkidle")
    assert a.locator(".fit-pin").inner_text() == "저장 해제"
    original = get(a)
    assert original["watchFit"] == "4E-265-official"
    a.evaluate("() => { Storage.prototype.setItem=()=>{throw Error('blocked')} }")
    a.locator("[data-act=clear-all]").click()
    a.locator(".revisit-status").filter(has_text="지우지 못했어요").wait_for()
    assert get(a) == original and a.locator(".fit-pin").inner_text() == "저장 해제"
    a.locator(".fit-pin").click()
    assert "변경되지 않았어요" in a.locator(".fit-watch").inner_text()
    a.locator("[data-act=card-remove]").first.click()
    assert get(a) == original
    a.reload(wait_until="networkidle")
    assert get(a) == original
    a.locator(".fit-pin").click()
    assert "watchFit" not in get(b)
    b.locator("[data-act=card-remove]").first.click()
    assert "watchFit" not in get(a) and not get(a)["cards"]
    assert get(a)["measurements"] == saved["measurements"]
    # 두 번째 탭에는 지난 방문 비교가 남을 수 있다. 사용자 기록과 버튼이 사라지는지 확인한다.
    b.locator("[data-act=clear-all]").wait_for()
    a.locator("[data-act=clear-all]").click()
    b.locator("[data-act=clear-all]").wait_for(state="detached")
    assert b.locator(".model-row .fav-btn[aria-pressed=true]").count() == 0
    assert not any(
        get(b).get(k) for k in ("watchFit", "measurements", "cards", "favorites")
    )
    shared.locator("[data-act=clear-all]").wait_for(state="detached")
    same_filter()
    assert not errors, errors
    ctx.close()
    print(
        "저장·찜 양방향 보존, 측정·카드 보존, 쓰기 실패·복구, 삭제 전파, 공유 화면 유지 통과"
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("검증에는 assert가 필요합니다. -O를 빼 주세요.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    server = None
    if args.live:
        base = "https://zmrdltl.github.io/widefit/"
    else:
        server, port = serve_dist()
        base = f"http://127.0.0.1:{port}/widefit/"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
            check(browser, base)
            browser.close()
    finally:
        if server:
            server.shutdown()
