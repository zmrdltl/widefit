#!/usr/bin/env python3
"""한치수 2026-53주 회귀 검증. 저장소 루트에서 npm run build 후 실행.
화면의 집계 함수를 가져오지 않고 질문·답변과 폭 기록에서 별도로 기대값을 계산한다.
"""

import argparse
import collections
import concurrent.futures
import html
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

from screenshots import serve_dist

cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("--live", action="store_true", help="배포된 53주 버전 검사")
cli.add_argument("--report", type=Path, help="조건별 JSON 결과 저장 위치")
args = cli.parse_args()
if not __debug__:
    raise RuntimeError("검증에는 assert가 필요합니다. -O를 빼 주세요.")
week = json.loads(Path("data/genrank-2026-12-27.snapshot.json").read_text())
ledger = json.loads(Path("data/wide-options.json").read_text())["models"]
votes = collections.defaultdict(set)
for a in week["answers"]:
    for slug in a["modelSlugs"]:
        votes[slug].add(a["aiId"])
names = {m["entitySlug"]: m["name"] for m in week["models"]}
assert {k for k, v in votes.items() if len(v) >= 2} == set(names)


def should_match(slug, code, mm, strict):
    w = ledger.get(slug, {})
    record = w.get("optionEvidence", {}).get(code, {}).get("men", {})
    size = w.get("optionRanges", {}).get(code, {})
    return (
        w.get("verified")
        and code in w.get("options", [])
        and record.get("tier") in (["official"] if strict else ["official", "retailer"])
        and record.get("linkStatus") in [None, "ok"]
        and (
            record.get("tier") == "retailer"
            or record.get("url", "").startswith("https://")
        )
        and size.get("minMm", 9999) <= mm <= size.get("maxMm", 0)
    )


rows = []
local = not args.live
if local:
    server, port = serve_dist()
    base = f"http://127.0.0.1:{port}/widefit/"
else:
    base = "https://zmrdltl.github.io/widefit/"
with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True, executable_path=os.environ.get("CHROMIUM_PATH")
    )
    page = browser.new_page(
        viewport={"width": 390, "height": 844}, locale="ko-KR", reduced_motion="reduce"
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "?fit=2E-270#fit", wait_until="networkidle")
    fit = page.locator("#fit")
    assert "2026-53주" in fit.locator(".fit-cap").inner_text(), (
        "이 검증은 53주 자료에만 적용됩니다."
    )
    fit.locator(".fit-more > summary").click(timeout=6000)
    d = fit.locator(".fit-discovery")
    d.locator("summary").click()
    check = fit.get_by_role("checkbox")
    for code in ("2E", "4E"):
        fit.get_by_label("남성 발볼 옵션").select_option(code)
        for strict in (False, True):
            check.set_checked(strict)
            for mm in range(210, 351, 5):
                fit.get_by_label("신발 사이즈").select_option(str(mm))
                slugs = {k for k in names if should_match(k, code, mm, strict)}
                models = sorted(names[s] for s in slugs)
                wide = [a for a in week["answers"] if a["wideMention"]]
                hits = [a for a in wide if slugs.intersection(a["modelSlugs"])]
                coded = [a for a in wide if a["gradeMention"]]
                groups = []
                for i, pool in enumerate((wide, coded)):
                    match = [a for a in pool if slugs.intersection(a["modelSlugs"])]
                    current = set().union(*(a["modelSlugs"] for a in pool)) & slugs
                    groups.append(current)
                    d.get_by_role("button").nth(i).click()
                    assert (
                        d.locator(".fit-delta b").inner_text()
                        == f"{len(pool)}편 중 {len(match)}편 일치 · 중복을 뺀 모델 {len(current)}개"
                    )
                    if current:
                        assert sorted(
                            d.locator(".fit-delta p").inner_text().split(" · ")
                        ) == sorted(names[k] for k in current)
                lost = groups[0] - groups[1]
                assert sorted(d.locator(".fit-trail b").all_text_contents()) == sorted(
                    names[k] for k in lost
                )
                for k in lost:
                    evidence = (
                        d.locator(".fit-trail").filter(has_text=names[k]).inner_text()
                    )
                    assert f"{sum(k in a['modelSlugs'] for a in wide)}편에" in evidence
                    sku = ledger[k]["optionEvidence"][code]["men"].get("sku")
                    if sku:
                        assert sku in evidence
                got = sorted(fit.locator("li strong").all_text_contents())
                assert got == models, (code, mm, strict, got, models)
                assert fit.locator(".hit").count() == len(hits)
                assert fit.locator(".miss").count() == len(wide) - len(hits)
                assert fit.locator(".skip").count() == len(week["answers"]) - len(wide)
                for q in week["questions"]:
                    if q["role"] != "shoe":
                        continue
                    totals = [
                        sum(a["questionId"] == q["id"] for a in aa)
                        for aa in [wide, week["answers"], hits]
                    ]
                    label = f"발볼 언급 {totals[0]}/{totals[1]}편 · 그중 범위 일치 {totals[2]}편"
                    assert (
                        fit.locator(".fit-questions summary")
                        .filter(has_text=q["text"])
                        .locator("small")
                        .inner_text()
                        == label
                    )
                rows.append(
                    {
                        "width": code,
                        "sizeMm": mm,
                        "manufacturerOnly": strict,
                        "mentions": len(wide),
                        "hits": len(hits),
                        "models": models,
                        "gradeRequired": sorted(names[k] for k in groups[1]),
                        "lost": sorted(names[k] for k in lost),
                    }
                )
    for path, official in [
        ("brand/asics/", 2),
        ("question/running-shoes-beginners-ko/", 3),
    ]:
        page.goto(base + path, wait_until="networkidle")
        summary = page.locator("[data-out=wideSummaryLine]").text_content()
        assert "현재 목록 9개" in summary and f"제조사 공식 {official}개" in summary, (
            summary
        )
        assert (
            "전체 30개 모델" in page.locator("[data-out=evidenceNote]").text_content()
        )
        assert "전체 러닝화 질문 6개 · 36편" in page.locator(".fit-note").inner_text()
    assert not errors, errors
    browser.close()
print("checks", len(rows), "question comparisons", len(rows) * 6, "errors", errors)
if args.report:
    args.report.write_text(
        json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8"
    )

site = "https://zmrdltl.github.io/widefit/"


def get(url):
    with urllib.request.urlopen(url, timeout=15) as r:
        assert r.status == 200
        return r.read()


def check(url):
    body = get(url.replace(site, base)).decode()

    def extract(pattern):
        return html.unescape(re.search(pattern, body).group(1))

    title = extract("<title>(.*?)</title>")
    desc = extract('<meta name="description" content="([^"]+)"')
    og = extract('<meta property="og:image" content="([^"]+)"')
    canonical = extract('<link rel="canonical" href="([^"]+)"')
    assert urllib.parse.unquote(canonical) == urllib.parse.unquote(url), (
        url,
        canonical,
    )
    assert og.startswith(site)
    img = get(og.replace(site, base))
    assert (
        img.startswith(b"\x89PNG\r\n\x1a\n")
        and int.from_bytes(img[16:20], "big") == 1200
        and int.from_bytes(img[20:24], "big") == 630
    )
    assert "noindex" not in body and desc and title
    if url == site:
        assert "발볼을 언급한 27편 중 7편" in body
        assert "2E나 4E가 적힌 답만 보면 놓치는 모델 1개" in body
    return title, desc, og


urls = re.findall("<loc>(.*?)</loc>", get(base + "sitemap.xml").decode())
assert all(url.startswith(site) for url in urls)
with concurrent.futures.ThreadPoolExecutor(4) as pool:
    records = list(pool.map(check, urls))
print(
    "pages",
    len(records),
    "unique title,desc,image",
    list(map(lambda col: len(set(col)), zip(*records))),
)
assert len(records) == len(set(urls)) == 46
try:
    get(base + "model/does-not-exist-widefit-qa/")
except urllib.error.HTTPError as e:
    assert e.code == 404
    print("missing page 404")
else:
    raise AssertionError("expected 404")
assert all(len(set(column)) == 46 for column in zip(*records))
if local:
    server.shutdown()
