"""빌드한 한치수에서 드롭다운과 직접 입력의 포커스 테두리와 조작을 검증한다."""

import argparse
import os

from playwright.sync_api import sync_playwright

from screenshots import serve_dist


FIELD_STATE = """
el => {
  const s = getComputedStyle(el);
  const wrap = getComputedStyle(el.parentElement);
  const r = el.getBoundingClientRect();
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = s.fontWeight + " " + s.fontSize + " " + s.fontFamily;
  const labels = el.options ? Array.from(el.options, o => o.text) : [el.placeholder];
  // 일반 모드는 오른쪽 패딩 안에, 강제 색상 모드는 그 옆에 화살표가 들어간다.
  const arrow = el.options && s.appearance === "auto" ? 20 : 0;
  // Firefox의 숫자 입력은 clientWidth에서 이미 패딩을 제외한다.
  const available = r.width - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth)
    - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - arrow;
  return {
    clipped: labels.filter(text => ctx.measureText(text).width > available + 0.5),
    focused: el === document.activeElement,
    outline: s.outlineStyle,
    shadow: s.boxShadow,
    border: s.borderStyle,
    edge: s.borderWidth,
    color: s.borderColor,
    appearance: s.appearance,
    arrows: s.backgroundImage.split('url(').length - 1,
    wrapper: [wrap.borderStyle, wrap.outlineStyle, wrap.boxShadow],
    frame: [r.left, r.width, r.height, parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth)],
  };
}
"""


def check(browser, base, width, forced=False):
    page = browser.new_page(viewport={"width": width, "height": 844}, locale="ko-KR",
                            reduced_motion="reduce", forced_colors="active" if forced else "none")
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base, wait_until="domcontentloaded")
    selects = page.locator(".fit-controls select")
    selects.first.wait_for()
    page.locator(".manual-entry summary").click()
    inputs = page.locator(".field-input input")
    page.evaluate("document.fonts.ready")
    assert selects.count() == inputs.count() == 2
    selects.first.select_option("4E")
    selects.last.select_option("350")
    fields = [selects.first, selects.last, inputs.first, inputs.last]
    page.locator(".fit-cap a").focus()
    idle = [field.evaluate(FIELD_STATE) for field in fields]

    def verify(index, focused):
        state = fields[index].evaluate(FIELD_STATE)
        case = (width, forced, index, focused, state)
        assert state["focused"] == focused, case
        assert not state["clipped"], case
        assert state["border"] == "solid" and state["edge"] == ("3px" if focused else "1px"), case
        assert state["outline"] == state["shadow"] == "none", case
        assert state["wrapper"] == ["none"] * 3, case
        assert state["frame"] == idle[index]["frame"] and state["frame"][2] >= 44, case
        # 강제 색상은 마우스를 올릴 때에도 시스템 강조색을 사용할 수 있다.
        if focused or not forced:
            assert (state["color"] != idle[index]["color"]) == focused, case
        if index < 2:
            assert state["arrows"] == (0 if forced else 1), case
            assert state["appearance"] == ("auto" if forced else "none"), case
        else:
            assert state["appearance"] == "textfield", case

    for index in range(4):
        verify(index, False)
    for index, field in enumerate(fields):
        field.hover()
        verify(index, False)
    page.mouse.move(1, 1)
    page.keyboard.press("Tab")
    verify(0, True)
    page.keyboard.press("Tab")
    verify(0, False)
    verify(1, True)
    selects.first.click()
    page.keyboard.press("Escape")
    verify(0, True)
    selects.last.click()
    page.keyboard.press("Escape")
    verify(1, True)
    inputs.first.click()
    page.mouse.move(1, 1)
    page.keyboard.type("268")
    verify(1, False)
    verify(2, True)
    page.keyboard.press("ArrowUp")
    assert inputs.first.input_value() == "269"
    page.keyboard.press("ArrowDown")
    assert inputs.first.input_value() == "268"
    page.keyboard.press("Tab")
    page.keyboard.type("107")
    verify(2, False)
    verify(3, True)
    assert inputs.last.input_value() == "107"
    page.keyboard.press("Tab")
    verify(3, False)
    # WebKit은 시스템 키보드 설정에 따라 Tab으로 버튼을 건너뛸 수 있다.
    page.locator(".manual-entry button").focus()
    assert page.locator(".manual-entry button").evaluate(
        "el => el === document.activeElement && getComputedStyle(el).outlineStyle !== 'none'"
    )
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("검증에는 assert가 필요합니다. -O를 빼 주세요.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--engine", choices=["chromium", "firefox", "webkit"], default="chromium")
    args = parser.parse_args()
    server = None
    if args.live:
        base = "https://zmrdltl.github.io/widefit/"
    else:
        server, port = serve_dist()
        base = f"http://127.0.0.1:{port}/widefit/"
    try:
        with sync_playwright() as p:
            path = os.environ.get("CHROMIUM_PATH") if args.engine == "chromium" else None
            browser = getattr(p, args.engine).launch(executable_path=path)
            for width in (280, 320, 360, 390, 430, 1440):
                check(browser, base, width)
                if args.engine == "chromium":
                    check(browser, base, width, forced=True)
                print(args.engine, width, "입력란 4개 통과")
            browser.close()
    finally:
        if server:
            server.shutdown()
