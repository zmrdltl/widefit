import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import liveJson from './snapshot.json';
import type { Snapshot } from './types';
import { buildRobots, buildSitemap, buildSnapshotMeta, syncIndexHtmlMeta, SITE_URL, buildExampleResultHtml, buildHeroFindingHtml, buildQuestionTableHtml, examplePick, panelWidePctRows, EXAMPLE_RULER } from '../../scripts/write-seo-files.mjs';
import { interpolateThresholds, classifyWidth } from '../lib/grade';
import {
  BRAND_ALIASES,
  GENRANK_RUNNING_CATEGORY_URL,
  WIDTH_LANDING_PAGES,
  brandSlug,
  brandWideStats,
  buildBrandDescription,
  buildBrandTitle,
  buildModelDescription,
  buildModelTitle,
  buildQuestionDescription,
  buildQuestionTitle,
  ROOT_TITLE,
  buildSiteDescription,
  buildWidthDescription,
  buildWidthTitle,
  majorBrandRows,
  modelsForGrade,
  wideOptionStats,
} from '../../scripts/lib/page-meta.mjs';
import {
  brandCanonical,
  ogImageFor,
  renderBrandAliasPage,
  renderBrandPage,
  renderModelPage,
  renderNotFoundPage,
  renderQuestionPage,
  renderWidthPage,
  widthCanonical,
} from '../../scripts/build-static-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const live = liveJson as unknown as Snapshot;
/** 직전 주 스냅샷(2026-52주 기준선) — 첫 화면 발견 한 줄의 2주 변화 표기에 쓰인다. */
const prevLive = JSON.parse(readFileSync(path.join(ROOT, 'data', 'genrank-2026-12-20.snapshot.json'), 'utf8')) as Snapshot;
const pub = (name: string) => readFileSync(path.join(ROOT, 'public', name), 'utf8');
const pubBytes = (name: string) => readFileSync(path.join(ROOT, 'public', name));
const modelUrlOf = (slug: string) => `${SITE_URL}model/${encodeURIComponent(slug)}/`;
const questionUrlOf = (slug: string) => `${SITE_URL}question/${encodeURIComponent(slug)}/`;
/** 2026-52주 기준선에서만 도는 고정 수치 회귀. 새 주에서는 아래 일반 불변조건만 돈다. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

describe('검색·공유 파일 (public/)', () => {
  it('robots.txt — 전체 허용, noindex/차단 없음, 사이트맵 주소 포함', () => {
    const robots = pub('robots.txt');
    expect(robots).toBe(buildRobots());
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Allow: /');
    expect(robots).toContain(`Sitemap: ${SITE_URL}sitemap.xml`);
    expect(robots.toLowerCase()).not.toContain('disallow');
    expect(robots.toLowerCase()).not.toContain('noindex');
  });

  it('sitemap.xml — 첫 화면 + 발볼 등급 + 주요 브랜드 + 모델 + 질문의 정적 주소가 모두 들어 있다 [일반]', () => {
    const sitemap = pub('sitemap.xml');
    expect(sitemap).toBe(buildSitemap(live));
    expect(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBe(1 + WIDTH_LANDING_PAGES.length + majorBrandRows(live).length + live.models.length + live.questions.length);
    expect(locs[0]).toBe(SITE_URL);
    for (const def of WIDTH_LANDING_PAGES) {
      expect(locs).toContain(widthCanonical(def.key));
    }
    for (const row of majorBrandRows(live)) {
      expect(locs).toContain(brandCanonical(row.slug));
    }
    // 모델이 1개뿐인 브랜드는 전용 페이지·sitemap에 넣지 않는다
    const minorBrand = brandWideStats(live).find((r) => !r.major);
    if (minorBrand) expect(locs).not.toContain(brandCanonical(minorBrand.slug));
    // 영문 브랜드 예상 주소 별칭은 sitemap에 넣지 않는다(대표 한글 주소만)
    for (const alias of Object.keys(BRAND_ALIASES)) {
      expect(locs).not.toContain(`${SITE_URL}brand/${alias}/`);
    }
    for (const m of live.models) {
      expect(locs).toContain(modelUrlOf(m.entitySlug ?? m.id));
    }
    for (const q of live.questions) {
      expect(locs).toContain(questionUrlOf(q.slug ?? q.id));
    }
    // 예전 query 주소(?model=·?question=)는 sitemap에 남기지 않는다
    expect(sitemap).not.toContain('?model=');
    expect(sitemap).not.toContain('?question=');
    expect(sitemap).toContain(`<lastmod>${String(live.meta.fetchedAt).slice(0, 10)}</lastmod>`);
  });

  it.skipIf(!IS_BASELINE_WEEK)('sitemap.xml — 2026-52주 정적 주소 44개 (첫 화면 1 + 발볼 2 + 브랜드 5 + 모델 28 + 질문 8) [고정]', () => {
    const locs = [...pub('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBe(44);
    expect(locs).not.toContain(brandCanonical(brandSlug('리복')));
    expect(pub('sitemap.xml')).toContain('<lastmod>2026-12-25</lastmod>');
  });

  it('snapshot-meta.json — 스냅샷의 측정 주와 같다(새 주 확인용) [일반]', () => {
    const text = pub('snapshot-meta.json');
    expect(text).toBe(buildSnapshotMeta(live));
    const meta = JSON.parse(text) as Record<string, unknown>;
    expect(meta.edition).toBe(live.meta.edition);
    expect(meta.weekStart).toBe(live.meta.weekStart);
    expect(meta.weekLabel).toBe(live.meta.weekLabel);
    expect(meta.modelCount).toBe(live.models.length);
    expect(meta.questionCount).toBe(live.questions.length);
  });

  it('og-image.png — 실제 PNG 1200×630', () => {
    const buf = pubBytes('og-image.png');
    // PNG 서명 89 50 4E 47 0D 0A 1A 0A
    expect([...buf.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    expect(width).toBe(1200);
    expect(height).toBe(630);
    expect(buf.length).toBeGreaterThan(20_000);
    expect(buf.length).toBeLessThan(400_000);
  });
});

describe('스냅샷 와이드 옵션 수치 — 직접 센 값과 집계가 맞는다 [일반]', () => {
  it('snapshot.json에서 직접 세어도 wideOptionStats와 같고 버킷 합이 전체 모델 수와 같다', () => {
    const stats = wideOptionStats(live);
    expect(stats.total).toBe(live.models.length);
    const wideModels = live.models.filter((m) => m.wide.options.some((o) => o.trim().length > 0));
    expect(stats.wideYes).toBe(wideModels.length);
    const literal2E = wideModels.filter((m) => m.wide.options.some((o) => /(^|[^a-z0-9])2e([^a-z0-9]|$)/i.test(o.trim())));
    const literal4E = wideModels.filter((m) => m.wide.options.some((o) => /(^|[^a-z0-9])4e([^a-z0-9]|$)/i.test(o.trim())));
    expect(stats.exact2E).toBe(literal2E.length);
    expect(stats.exact4E).toBe(literal4E.length);
    expect(stats.union2E4E).toBe(new Set([...literal2E, ...literal4E].map((m) => m.id)).size);
    expect(stats.otherWide).toBe(wideModels.length - stats.union2E4E);
    // 5버킷 + 다른 폭 옵션만 = 전체 모델 수
    expect(stats.official + stats.retailer + stats.pastRecord + stats.unconfirmed + stats.none + stats.otherGradeWide).toBe(
      stats.total,
    );
  });

  it('설명 문구는 스냅샷 수치와 근거 등급으로 만들고 와이드 옵션이라는 말을 쓰지 않는다 [일반]', () => {
    const desc = buildSiteDescription(live);
    const stats = wideOptionStats(live);
    expect(desc).toContain(`러닝화 ${stats.total}개 중`);
    expect(desc).toContain(
      `발볼 넓은 사이즈 옵션이 있는 ${stats.wideYes}개 모델(제조사 공식 ${stats.official}개·판매처 참고 ${stats.retailer}개·과거 확인 ${stats.pastRecord}개, 이 중 2E ${stats.exact2E}개·4E ${stats.exact4E}개 중복 포함)`,
    );
    expect(desc).not.toContain('2E·4E)가 확인된');
    expect(desc).not.toContain('와이드 옵션');
    expect(desc).not.toContain('AI 6곳');
    expect(desc).toContain('AI가 추천한 러닝화');
  });

  it.skipIf(!IS_BASELINE_WEEK)('2026-52주 고정: 전체 28 · 와이드 13 · 정확 2E 5 · 4E 2 · 합집합 5 · 기타 8 · 버킷 5·7·1·10·5 [고정]', () => {
    const stats = wideOptionStats(live);
    expect(stats.total).toBe(28);
    expect(stats.wideYes).toBe(13);
    expect(stats.exact2E).toBe(5);
    expect(stats.exact4E).toBe(2);
    expect(stats.union2E4E).toBe(5);
    expect(stats.otherWide).toBe(8);
    expect(stats.exact2E + stats.exact4E).not.toBe(stats.union2E4E);
    expect(stats.exact2E + stats.exact4E).toBe(7);
    expect(stats.union2E4E).not.toBe(7);
    expect([stats.official, stats.retailer, stats.pastRecord, stats.unconfirmed, stats.none]).toEqual([5, 7, 1, 10, 5]);
    const desc = buildSiteDescription(live);
    expect(desc).toContain(
      '발볼 넓은 사이즈 옵션이 있는 13개 모델(제조사 공식 5개·판매처 참고 7개·과거 확인 1개, 이 중 2E 5개·4E 2개 중복 포함)',
    );
    expect(desc).not.toContain('2E 7개');
  });
});

describe('index.html — 검색·공유 메타', () => {
  it('검색·공유 제목 5곳이 실제 발볼 비교 화면과 일치한다', () => {
    expect(html).toContain(`<title>${ROOT_TITLE}</title>`);
    for (const tag of ['og:title','og:image:alt','twitter:title','twitter:image:alt']) {
      expect(html).toContain(`"${tag}" content="${ROOT_TITLE}"`);
    }
  });

  it('description · og:description · twitter:description · JSON-LD 4곳이 스냅샷 기반 같은 문구다 [일반]', () => {
    const desc = buildSiteDescription(live);
    const metaDesc = html.match(/<meta\s+name="description"\s+content="([^"]*)"\s*\/>/)?.[1];
    const ogDesc = html.match(/<meta\s+property="og:description"\s+content="([^"]*)"\s*\/>/)?.[1];
    const twDesc = html.match(/<meta\s+name="twitter:description"\s+content="([^"]*)"\s*\/>/)?.[1];
    expect(metaDesc).toBe(desc);
    expect(ogDesc).toBe(desc);
    expect(twDesc).toBe(desc);
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(ld).not.toBeNull();
    const data = JSON.parse(ld![1]!) as { '@graph': Array<Record<string, unknown>> };
    const app = data['@graph'].find((g) => g['@type'] === 'WebApplication')!;
    expect(app.description).toBe(desc);
  });

  it('syncIndexHtmlMeta: 새 주 스냅샷을 주면 index.html 4곳 설명·JSON-LD 측정 주가 새 스냅샷 값으로 바뀐다(멱등) [일반]', () => {
    const fake = JSON.parse(JSON.stringify(live)) as Snapshot;
    fake.meta.edition = '2027-01주';
    fake.meta.weekStart = '2026-12-27';
    fake.meta.methodologyVersion = '7.3';
    const synced = syncIndexHtmlMeta(html, fake);
    const desc = buildSiteDescription(fake);
    expect(synced.match(/<meta\s+name="description"\s+content="([^"]*)"\s*\/>/)?.[1]).toBe(desc);
    expect(synced.match(/<meta\s+property="og:description"\s+content="([^"]*)"\s*\/>/)?.[1]).toBe(desc);
    expect(synced.match(/<meta\s+name="twitter:description"\s+content="([^"]*)"\s*\/>/)?.[1]).toBe(desc);
    const ld = JSON.parse(synced.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!) as {
      '@graph': Array<Record<string, unknown>>;
    };
    const app = ld['@graph'].find((g) => g['@type'] === 'WebApplication')!;
    expect(app.description).toBe(desc);
    const dataset = app.isBasedOn as Record<string, unknown>;
    expect(dataset['@type']).toBe('Dataset');
    expect(String(dataset.name)).toContain('2026-12-27 주');
    expect(String(dataset.name)).toContain('방법론 7.3');
    // 멱등 — 두 번 돌려도 같다
    expect(syncIndexHtmlMeta(synced, fake)).toBe(synced);
  });

  it('canonical · og:image(절대 주소, 1200×630) · twitter:card · og:url', () => {
    expect(html).toContain(`<link rel="canonical" href="${SITE_URL}"`);
    expect(html).toContain(`<meta property="og:url" content="${SITE_URL}"`);
    expect(html).toContain(`<meta property="og:image" content="${SITE_URL}og-image.png"`);
    expect(html).toContain('<meta property="og:image:width" content="1200"');
    expect(html).toContain('<meta property="og:image:height" content="630"');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image"');
    expect(html).toContain(`<meta name="twitter:image" content="${SITE_URL}og-image.png"`);
    expect(html).toContain('<meta name="robots" content="index,follow"');
    expect(html).toContain('<link rel="icon" href="/favicon.svg"');
  });

  it('JSON-LD WebApplication 이 유효한 JSON이고 이름·무료·URL·GenRank 데이터 출처를 담는다', () => {
    const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(m).not.toBeNull();
    const data = JSON.parse(m![1]!) as { '@graph': Array<Record<string, unknown>> };
    expect(Array.isArray(data['@graph'])).toBe(true);
    const app = data['@graph'].find((g) => g['@type'] === 'WebApplication')!;
    expect(app.name).toBe('한치수');
    expect(app.url).toBe(SITE_URL);
    expect(app.isAccessibleForFree).toBe(true);
    expect((app.offers as Record<string, unknown>).price).toBe('0');
    expect(app.inLanguage).toBe('ko');
    expect(JSON.stringify(app)).toContain('GenRank.com');
    const site = data['@graph'].find((g) => g['@type'] === 'WebSite')!;
    expect(site.url).toBe(SITE_URL);
    const dataset = app.isBasedOn as Record<string, unknown>;
    expect(dataset['@type']).toBe('Dataset');
    expect(String(dataset.name)).toContain(live.meta.weekStart);
    expect(dataset.url).toBe(GENRANK_RUNNING_CATEGORY_URL);
  });

  it('첫 HTML에 GenRank.com 질문·카테고리 직행 링크가 있다(스크립트 없이도 보임)', () => {
    const links = [...html.matchAll(/href="(https:\/\/www\.genrank\.com\/ko-kr\/[^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThanOrEqual(live.questions.length + 2);
    for (const q of live.questions) {
      expect(links).toContain(q.url);
    }
    expect(links).toContain(GENRANK_RUNNING_CATEGORY_URL);
    expect(links).toContain('https://www.genrank.com/ko-kr/c/products-fashion-shoes');
  });

  it('첫 화면에 바로 쓰는 버튼(내 발 재기 시작 · 데모 사진으로 바로 해보기)과 다시 오기 링크·신발 상자 라벨이 있다', () => {
    const hero = html.slice(html.indexOf('<div class="hero">'), html.indexOf('</header>'));
    expect(hero).toContain('내 발 재기 시작');
    expect(hero).toContain('data-act="hero-demo"');
    expect(hero).toContain('데모 사진으로 바로 해보기');
    expect(hero).toContain('href="#revisit"');
    expect(hero).toContain('신발 상자 라벨');
    expect(hero).toContain('발볼 눈금 자');
    expect(hero).toContain('이 라벨 그대로 열기');
    expect(hero).toContain('data-act="share-finding"');
  });

  it('섹션 순서: 01 발 재기 도구가 데이터 카드(인사이트·비교)보다 먼저 나오고, 비교는 AI/브랜드 전환 탭 하나로 묶는다', () => {
    const order = ['id="measure"', 'id="cross"', 'id="unspoken"', 'id="card"', 'id="insight-root"', 'id="compare-root"', 'id="revisit-root"'];
    let prev = -1;
    for (const marker of order) {
      const at = html.indexOf(marker);
      expect(at, marker).toBeGreaterThan(prev);
      prev = at;
    }
    expect(html).toContain('data-compare-tab="ai"');
    expect(html).toContain('data-compare-tab="brand"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('>AI별 비교</button>');
    expect(html).toContain('>브랜드별 비교</button>');
    expect(html).not.toContain('AI 6곳');
    // 02 상단(모델 행의 첫 2E 배지보다 위)에 한 줄 풀이가 고정 노출된다 — 본문 첫 2E가 이 풀이이다
    expect(html).toContain('2E = 넓음 · 4E = 아주 넓음');
    const bodyHtml = html.slice(html.indexOf('<main>'));
    const crossAt = bodyHtml.indexOf('id="cross"');
    const glossAt = bodyHtml.indexOf('2E = 넓음 · 4E = 아주 넓음');
    const listAt = bodyHtml.indexOf('id="cross-table-root"');
    expect(glossAt).toBeGreaterThan(crossAt);
    expect(glossAt).toBeLessThan(listAt);
    expect(bodyHtml.slice(0, glossAt)).not.toContain('2E');
    // 03 구매 전 꼭 확인할 것에도 같은 풀이가 붙는다(정적 HTML 2곳 + 인사이트 JS 1곳)
    expect(bodyHtml.split('2E = 넓음 · 4E = 아주 넓음').length - 1).toBe(2);
  });
});

describe('영문 브랜드 별칭 주소 — 안내 리다이렉트 HTML', () => {
  it('BRAND_ALIASES: nike·hoka·new-balance·adidas → 한글 브랜드 slug', () => {
    expect(Object.keys(BRAND_ALIASES).sort()).toEqual(['adidas', 'hoka', 'new-balance', 'nike']);
    expect(BRAND_ALIASES.nike).toBe('나이키');
    expect(BRAND_ALIASES.hoka).toBe('호카');
    expect(BRAND_ALIASES['new-balance']).toBe('뉴발란스');
    expect(BRAND_ALIASES.adidas).toBe('아디다스');
    expect(brandSlug(BRAND_ALIASES['new-balance'])).toBe('뉴발란스');
  });

  it('renderBrandAliasPage: meta refresh·canonical·noindex·안내 링크가 대상 한글 브랜드 페이지를 가리킨다 [일반]', () => {
    for (const [alias, targetBrand] of Object.entries(BRAND_ALIASES) as Array<[string, string]>) {
      const targetSlug = brandSlug(targetBrand);
      const page = renderBrandAliasPage(targetSlug, targetBrand);
      const targetPath = `/widefit/brand/${encodeURIComponent(targetSlug)}/`;
      expect(page, alias).toContain(`<link rel="canonical" href="${brandCanonical(targetSlug)}" />`);
      expect(page, alias).toContain('noindex');
      expect(page, alias).toContain(`http-equiv="refresh" content="0; url=${targetPath}"`);
      expect(page, alias).toContain(`href="${targetPath}"`);
      expect(page, alias).toContain(`location.replace(${JSON.stringify(targetPath)})`);
      expect(page, alias).not.toMatch(/습니다|입니다/);
    }
  });
});

describe.skipIf(!IS_BASELINE_WEEK)('정적 모델·질문 HTML — 2026-52주 고정 회귀 (특정 모델 값)', () => {
  const model = live.models.find((m) => m.entitySlug === '아식스-노바블라스트5')!;
  const noneModel = live.models.find((m) => m.entitySlug === 'nike-alphafly-3-2')!;
  const question = live.questions.find((q) => q.slug === 'sports-running-best-general')!;

  it('모델 페이지 — 한글 slug canonical·고유 제목·설명·OG·JSON-LD·첫 HTML 요약', () => {
    const page = renderModelPage(html, model, live);
    const title = buildModelTitle(model);
    const desc = buildModelDescription(model, live);
    const canonical = modelUrlOf(model.entitySlug!);
    expect(page).toContain(`<title>${title}</title>`);
    expect(page).toContain(`<meta name="description" content="${desc}" />`);
    expect(page).toContain(`<link rel="canonical" href="${canonical}" />`);
    expect(page).toContain(`<meta property="og:url" content="${canonical}" />`);
    expect(page).toContain(`<meta property="og:title" content="${title}" />`);
    expect(page).toContain(`<meta name="twitter:title" content="${title}" />`);
    expect(page).toContain(`<meta property="og:description" content="${desc}" />`);
    expect(page).toContain(canonical);
    // JSON-LD가 페이지 고유 WebPage + BreadcrumbList로 바뀐다
    const ld = page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const data = JSON.parse(ld![1]!) as { '@graph': Array<Record<string, unknown>> };
    const webPage = data['@graph'].find((g) => g['@type'] === 'WebPage')!;
    expect(webPage.url).toBe(canonical);
    expect(webPage.name).toBe(title);
    expect(data['@graph'].some((g) => g['@type'] === 'BreadcrumbList')).toBe(true);
    // 첫 HTML 요약 — 스크립트 없이도 모델 이름·근거 링크·안내가 보인다
    const summary = page.slice(page.indexOf('<div id="route-root">'), page.indexOf('<div id="cross-table-root">'));
    expect(summary).toContain(model.name);
    expect(summary).toContain('모델 전용 주소');
    expect(summary).toContain(escapeAttr(model.wide.sourceUrl!));
    expect(summary).toContain('근거: 제조사 공식 · 품번 1011B975.020 · 확인일 2026-12-26');
    expect(summary).toContain('남성 2E 공식몰');
    expect(summary).toContain('확인일 2026-12-26');
    expect(summary).toContain('당시 스냅샷 기준 · 고정 원문 링크 미확보');
    expect(summary).toContain('href="/widefit/"');
    expect(summary).toContain('전체 목록으로');
  });

  it('미확인(sourceKind=none) 모델은 참고 링크(검증 근거 아님)로 분리해 표시한다', () => {
    const page = renderModelPage(html, noneModel, live);
    const summary = page.slice(page.indexOf('<div id="route-root">'), page.indexOf('<div id="cross-table-root">'));
    expect(summary).toContain('미확인');
    expect(summary).toContain('참고 링크(검증 근거 아님)');
    expect(summary).toContain('검증 근거가 아니라 참고 링크예요');
  });

  it('첫 HTML에 링크 입증 범위·링크 상태 메모를 분리해 보여 준다 (본디 9·젤 님버스 28·1080 v15·아디오스 프로 4)', () => {
    const summaryOf = (slug: string) => {
      const m = live.models.find((x) => x.entitySlug === slug)!;
      const page = renderModelPage(html, m, live);
      return page.slice(page.indexOf('<div id="route-root">'), page.indexOf('<div id="cross-table-root">'));
    };

    // 본디 9 — 200이지만 운영 종료 안내
    const bondi = summaryOf('호카-본디-9');
    expect(bondi).toContain('현재 링크 상태: 스토어 운영 종료 안내');
    expect(bondi).toContain('data-link-status="closed"');
    expect(bondi).toContain('과거 기록상 확인(실제 재고 미확인)');
    expect(bondi).toContain('링크 입증 범위: 남성 와이드(2E)·여성 와이드·남성 엑스트라 와이드(4E) 품번 기준');
    expect(bondi).toContain('현재 운영되고 있지 않습니다.');

    // 젤 님버스 28 — 남성 4E만 직접 입증, 링크는 정상(상태 줄 없음)
    const nimbus = summaryOf('아식스-젤-님버스-28');
    expect(nimbus).toContain('링크 입증 범위: 남성 4E만 직접 입증(2E는 판매처 기준)');
    expect(nimbus).not.toContain('data-link-status');

    // 1080 v15 — 남성 2E·4E 공식 직접 확인
    expect(summaryOf('뉴발란스-1080-v15')).toContain('링크 입증 범위: 남성 2E·4E 공식 페이지 직접 확인(여성은 D만)');

    // 아디다스 2건 — 접근 차단(403)
    expect(summaryOf('아디다스-아디오스-프로-4')).toContain('현재 링크 상태: 접근 차단(403)');
    expect(summaryOf('adidas-adizero-evo-sl-2')).toContain('data-link-status="blocked"');

    // 2026-12-28 옵션·성별 입증 등급 — 본디 9는 제조사 공식이 아니라 과거 확인 · 링크 종료
    expect(bondi).toContain('발볼 넓은 사이즈: 와이드 · 엑스트라 와이드 (과거 확인 · 링크 종료)');
    expect(bondi).toContain('근거: 과거 확인 · 링크 종료 · 품번 1162013 · 확인일 2026-12-26');
    expect(bondi).toContain('HOKA 공식 브랜드스토어(운영 종료 안내)');
    expect(bondi).toContain('<p class="route-availability">과거 기록상 확인(실제 재고 미확인)</p>');
    expect(bondi).toContain('<p class="route-link-status" data-link-status="closed">현재 링크 상태: 스토어 운영 종료 안내</p>');
    expect(bondi).not.toContain('제조사 공식 근거 보기');
    // 젤 님버스 28 — 2E는 판매처 참고, 4E는 제조사 공식
    expect(nimbus).toContain('발볼 넓은 사이즈: 2E · 4E · 2E 250–290mm · 4E 250–295mm (2E 판매처 참고 · 4E 제조사 공식)');
    expect(nimbus).toContain('근거: 판매처 참고 · 품번 1011C144.251 · 확인일 2026-12-26');
    expect(nimbus).toContain('참고 근거 원문 미확인');
    expect(nimbus).toContain('다른 옵션 참고: 남성 4E 공식몰');
    expect(nimbus).not.toContain('판매처 참고 링크 보기');
    // 아디다스 차단 2건은 발볼 넓은 사이즈 없음이 아니라 확인 못 함(링크 차단 403)
    const adios = summaryOf('아디다스-아디오스-프로-4');
    expect(adios).toContain('발볼 넓은 사이즈: 확인 못 함 (링크 차단 403)');
    expect(adios).not.toContain('발볼 넓은 사이즈 없음');
    expect(adios).not.toContain('없음으로 수정');
    expect(adios).toContain("'확인 못 함 (링크 차단 403)'으로 표시함");
    const evoSl = summaryOf('adidas-adizero-evo-sl-2');
    expect(evoSl).toContain('발볼 넓은 사이즈: 확인 못 함 (링크 차단 403)');
    expect(evoSl).not.toContain('SKU 없음');

    // 레벨 v4 — 응답 시간 초과 + 품번 MFCXCN4·범위 반영, 과거 기록과 링크 상태를 별도 줄로 분리
    const level = summaryOf('뉴발란스-퓨어셀-레벨-v4');
    expect(level).toContain('현재 링크 상태: 응답 시간 초과');
    expect(level).toContain('data-link-status="timeout"');
    expect(level).toContain('MFCXCN4');
    expect(level).toContain('링크 입증 범위: 남성 2E만(판매처)');
    expect(level).toContain('<p class="route-availability">과거 기록상 확인(실제 재고 미확인)</p>');
    expect(level).toContain('<p class="route-link-status" data-link-status="timeout">현재 링크 상태: 응답 시간 초과</p>');
  });

  it('정적 모델 페이지 — 레볼루션 8·님버스 28·페가수스 41 남성 와이드의 링크 이름과 실제 대상이 일치한다', () => {
    const summaryOf = (slug: string) => {
      const m = live.models.find((x) => x.entitySlug === slug)!;
      const page = renderModelPage(html, m, live);
      return page.slice(page.indexOf('<div id="route-root">'), page.indexOf('<div id="cross-table-root">'));
    };

    // 레볼루션 시리즈 8 — 남성 와이드는 직접 링크 없음, 여성 와이드 공식몰은 다른 옵션 참고로만
    const rev8 = summaryOf('나이키-레볼루션-시리즈-8');
    expect(rev8).toContain('참고 근거 원문 미확인');
    expect(rev8).toContain('다른 옵션 참고: 여성 와이드 공식몰');
    expect(rev8).toContain(escapeAttr(live.models.find((m) => m.entitySlug === '나이키-레볼루션-시리즈-8')!.wide.sourceUrl!));
    expect(rev8).not.toContain('판매처 참고 링크 보기');
    expect(rev8).toContain('근거: 판매처 참고 · 품번 HQ1996-001 · 확인일 2026-12-26');

    // 젤 님버스 28 — 2E는 직접 링크 없음, 4E 공식몰은 다른 옵션 참고로만
    const nimbus = summaryOf('아식스-젤-님버스-28');
    expect(nimbus).toContain('참고 근거 원문 미확인');
    expect(nimbus).toContain('다른 옵션 참고: 남성 4E 공식몰');
    expect(nimbus).toContain('href="https://www.asics.co.kr/p/21907"');
    expect(nimbus).not.toContain('판매처 참고 링크 보기');

    // 페가수스 41 — 와이드는 직접 링크 없음, 엑스트라 와이드 가이드는 다른 옵션 참고로만
    const pegasus = summaryOf('나이키-페가수스-41');
    expect(pegasus).toContain('참고 근거 원문 미확인');
    expect(pegasus).toContain('다른 옵션 참고: 엑스트라 와이드 가이드');
    expect(pegasus).toContain('href="https://www.nike.com/kr/a/best-shoes-for-distance-running"');
    expect(pegasus).not.toContain('판매처 참고 링크 보기');

    // 페가수스 42 — 남성·여성 모두 공식몰 직접 링크가 각 성별 레코드에 붙는다
    const p42 = live.models.find((m) => m.entitySlug === '나이키-페가수스42')!;
    expect(p42.wide.optionEvidence?.['와이드']?.men?.url).toContain('/IR1228-001');
    expect(p42.wide.optionEvidence?.['와이드']?.women?.url).toContain('/IH1847-001');
  });

  it('질문 페이지 — 고유 제목·canonical·OG·JSON-LD·첫 HTML 요약(모델 목록 포함)', () => {
    const page = renderQuestionPage(html, question, live);
    const title = buildQuestionTitle(question);
    const desc = buildQuestionDescription(question);
    const canonical = questionUrlOf(question.slug!);
    expect(page).toContain(`<title>${title}</title>`);
    expect(page).toContain(`<meta name="description" content="${desc}" />`);
    expect(page).toContain(`<link rel="canonical" href="${canonical}" />`);
    expect(page).toContain(`<meta property="og:url" content="${canonical}" />`);
    expect(page).toContain(`<meta property="og:title" content="${title}" />`);
    expect(page).toContain(`<meta name="twitter:description" content="${desc}" />`);
    const ld = page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const data = JSON.parse(ld![1]!) as { '@graph': Array<Record<string, unknown>> };
    expect(data['@graph'].find((g) => g['@type'] === 'WebPage')!.url).toBe(canonical);
    const summary = page.slice(page.indexOf('<div id="route-root">'), page.indexOf('<div id="cross-table-root">'));
    expect(summary).toContain(question.text);
    expect(summary).toContain('질문 전용 주소');
    expect(summary).toContain(escapeAttr(question.url));
    expect(summary).toContain('당시 스냅샷 기준 · 고정 원문 링크 미확보');
    // 이 질문 답변에 나온 모델 이름과 각 모델 정적 주소가 첫 HTML에 있다
    const related = live.models.filter((m) => m.appearances.some((a) => a.questionId === question.id));
    expect(related.length).toBeGreaterThan(0);
    for (const m of related) {
      expect(summary).toContain(m.name);
      expect(summary).toContain(`/widefit/model/${encodeURIComponent(m.entitySlug ?? m.id)}/`);
    }
  });
});

describe('정적 모델·질문 HTML — 일반 불변조건 (아무 주 데이터로도 고유 메타·요약을 만든다)', () => {
  const summaryOf = (page: string) =>
    page.slice(page.indexOf('<div id="route-root">'), page.indexOf('<div id="cross-table-root">'));

  it('모델 페이지: 고유 title·description·canonical·OG·Twitter·JSON-LD·첫 HTML 요약 [일반]', () => {
    const picks = [live.models[0]!, live.models[live.models.length - 1]!];
    for (const model of picks) {
      const slug = model.entitySlug ?? model.id;
      const page = renderModelPage(html, model, live);
      const title = buildModelTitle(model);
      const desc = buildModelDescription(model, live);
      const canonical = modelUrlOf(slug);
      expect(page).toContain(`<title>${title}</title>`);
      expect(page).toContain(`<meta name="description" content="${desc}" />`);
      expect(page).toContain(`<link rel="canonical" href="${canonical}" />`);
      expect(page).toContain(`<meta property="og:url" content="${canonical}" />`);
      expect(page).toContain(`<meta property="og:title" content="${title}" />`);
      expect(page).toContain(`<meta name="twitter:title" content="${title}" />`);
      const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!) as {
        '@graph': Array<Record<string, unknown>>;
      };
      const webPage = ld['@graph'].find((g) => g['@type'] === 'WebPage')!;
      expect(webPage.url).toBe(canonical);
      expect(webPage.name).toBe(title);
      expect(ld['@graph'].some((g) => g['@type'] === 'BreadcrumbList')).toBe(true);
      const summary = summaryOf(page);
      expect(summary).toContain(model.name);
      expect(summary).toContain('모델 전용 주소');
      expect(summary).toContain(escapeAttr(model.url));
      expect(summary).toContain('href="/widefit/"');
      expect(summary).toContain('전체 목록으로');
      expect(summary).not.toMatch(/습니다|입니다/);
    }
  });

  it('질문 페이지: 고유 제목·canonical·JSON-LD·첫 HTML 요약에 질문과 답변에 나온 모델 링크가 있다 [일반]', () => {
    const question = live.questions.find((q) => q.slug) ?? live.questions[0]!;
    const slug = question.slug ?? question.id;
    const page = renderQuestionPage(html, question, live);
    const title = buildQuestionTitle(question);
    const desc = buildQuestionDescription(question);
    const canonical = questionUrlOf(slug);
    expect(page).toContain(`<title>${title}</title>`);
    expect(page).toContain(`<meta name="description" content="${desc}" />`);
    expect(page).toContain(`<link rel="canonical" href="${canonical}" />`);
    expect(page).toContain(`<meta property="og:url" content="${canonical}" />`);
    const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!) as {
      '@graph': Array<Record<string, unknown>>;
    };
    expect(ld['@graph'].find((g) => g['@type'] === 'WebPage')!.url).toBe(canonical);
    const summary = summaryOf(page);
    expect(summary).toContain(question.text);
    expect(summary).toContain('질문 전용 주소');
    const related = live.models.filter((m) => m.appearances.some((a) => a.questionId === question.id));
    for (const m of related) {
      expect(summary).toContain(m.name);
      expect(summary).toContain(`/widefit/model/${encodeURIComponent(m.entitySlug ?? m.id)}/`);
    }
  });

  it('404.html — 루트 앱을 쓰되 noindex로 둔다', () => {
    const page = renderNotFoundPage(html);
    expect(page).toContain('<meta name="robots" content="noindex" />');
    expect(page).toContain('<div id="route-root"></div>');
    expect(page).toContain('id="measure"');
  });
});

describe.skipIf(!IS_BASELINE_WEEK)('발볼 등급·브랜드 정적 랜딩 페이지 — 2026-52주 고정 회귀', () => {
  const summaryOf = (page: string) => page.slice(page.indexOf('<div id="route-root">'), page.indexOf('<div id="cross-table-root">'));
  const def2E = WIDTH_LANDING_PAGES.find((d) => d.key === '2e')!;
  const def4E = WIDTH_LANDING_PAGES.find((d) => d.key === '4e')!;

  it('발볼 등급 페이지 — 2E 13개 · 4E 5개, 실제 모델 요약과 GenRank.com 링크가 첫 HTML에 있다', () => {
    const list2E = modelsForGrade(live.models, 'men', 'wide');
    const list4E = modelsForGrade(live.models, 'men', 'extraWide');
    expect(list2E.length).toBe(13);
    expect(list4E.length).toBe(5);
    expect(list4E.map((m) => m.name).sort()).toEqual(
      ['아식스 젤 님버스 28', '나이키 페가수스 41', '뉴발란스 1080 v15', '호카 가비오타 6', '호카 본디 9'].sort(),
    );

    const page2E = renderWidthPage(html, def2E, live);
    const title2E = buildWidthTitle(def2E, 13);
    const desc2E = buildWidthDescription(def2E, 13, live);
    expect(page2E).toContain(`<title>${title2E}</title>`);
    expect(page2E).toContain(`<meta name="description" content="${desc2E}" />`);
    expect(page2E).toContain(`<link rel="canonical" href="${widthCanonical('2e')}" />`);
    expect(page2E).toContain(`<meta property="og:url" content="${widthCanonical('2e')}" />`);
    expect(desc2E).toContain('남성 2E(넓음) 기준');
    expect(desc2E).toContain('모델 13개');
    expect(title2E).toContain('2E(넓음) 러닝화 13개');
    const ld = JSON.parse(page2E.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!) as { '@graph': Array<Record<string, unknown>> };
    expect(ld['@graph'].find((g) => g['@type'] === 'WebPage')!.url).toBe(widthCanonical('2e'));
    const list = ld['@graph'].find((g) => g['@type'] === 'ItemList') as { numberOfItems: number; itemListElement: Array<{ name: string }> };
    expect(list.numberOfItems).toBe(13);
    const summary = summaryOf(page2E);
    expect(summary).toContain('발볼 등급 전용 주소');
    expect(summary).toContain('2E(넓음) 러닝화 — 발볼 넓은 사이즈가 확인된 모델 13개');
    expect(summary).toContain('제조사 공식 5개');
    for (const m of list2E) {
      expect(summary).toContain(m.name);
      expect(summary).toContain(`/widefit/model/${encodeURIComponent(m.entitySlug ?? m.id)}/`);
    }
    // 2E·발볼 넓은 사이즈가 없는 모델은 넣지 않는다
    expect(summary).not.toContain('나이키 하이브리드 RN');
    expect(summary).toContain('https://www.genrank.com/ko-kr/c/products-sports-running');
    expect(summary).toContain('GenRank.com 러닝화 카테고리');
    expect(summary).toContain('/widefit/width/4e/');
    expect(summary).toContain('4E(아주 넓음)로 보기');

    const page4E = renderWidthPage(html, def4E, live);
    expect(page4E).toContain(`<title>${buildWidthTitle(def4E, 5)}</title>`);
    expect(page4E).toContain(`<link rel="canonical" href="${widthCanonical('4e')}" />`);
    const summary4E = summaryOf(page4E);
    expect(summary4E).toContain('4E(아주 넓음) 러닝화 — 발볼 넓은 사이즈가 확인된 모델 5개');
    expect(summary4E).toContain('호카 본디 9');
    expect(summary4E).toContain('나이키 페가수스 41');
    expect(summary4E).not.toContain('아식스 노바블라스트5');
    expect(summary4E).toContain('https://www.genrank.com/ko-kr/c/products-sports-running');
    expect(summary4E).not.toMatch(/습니다|입니다/);
  });

  it('브랜드 페이지 — 호카(3/3)·ASICS(asics slug) 고유 제목·canonical·모델 목록·GenRank 링크', () => {
    const rows = brandWideStats(live);
    expect(majorBrandRows(live).map((r) => r.brand)).toEqual(['호카', '나이키', 'ASICS', '뉴발란스', '아디다스']);
    const hoka = rows.find((r) => r.brand === '호카')!;
    const page = renderBrandPage(html, hoka, live);
    const title = buildBrandTitle(hoka);
    const desc = buildBrandDescription(hoka, live);
    expect(title).toBe('호카 러닝화 발볼 넓은 사이즈 — 3개 중 3개 확인 · 한치수');
    expect(page).toContain(`<title>${title}</title>`);
    expect(page).toContain(`<meta name="description" content="${desc}" />`);
    expect(page).toContain(`<link rel="canonical" href="${brandCanonical('호카')}" />`);
    expect(page).toContain(`<meta property="og:url" content="${brandCanonical('호카')}" />`);
    expect(desc).toContain('남성 2E 기준');
    expect(desc).toContain('호카 러닝화 3개 중');
    const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!) as { '@graph': Array<Record<string, unknown>> };
    expect(ld['@graph'].find((g) => g['@type'] === 'WebPage')!.url).toBe(brandCanonical('호카'));
    expect((ld['@graph'].find((g) => g['@type'] === 'ItemList') as { numberOfItems: number }).numberOfItems).toBe(3);
    const summary = summaryOf(page);
    expect(summary).toContain('브랜드 전용 주소');
    expect(summary).toContain('호카 러닝화 — 발볼 넓은 사이즈 확인 3/3');
    expect(summary).toContain('제조사 공식 0개 · 판매처 참고 2개 · 과거 확인 1개');
    for (const name of ['호카 본디 9', '호카 가비오타 6', '호카 클리프턴']) expect(summary).toContain(name);
    expect(summary).toContain('GenRank.com 모델 페이지');
    expect(summary).toContain('https://www.genrank.com/ko-kr/c/products-sports-running');
    expect(summary).not.toContain('뉴발란스 1080 v15');

    // ASICS는 영문 브랜드 이름을 소문자 slug로 쓴다
    const asics = rows.find((r) => r.brand === 'ASICS')!;
    expect(asics.slug).toBe('asics');
    expect(brandCanonical(asics.slug)).toBe(`${SITE_URL}brand/asics/`);
    const asicsPage = renderBrandPage(html, asics, live);
    expect(asicsPage).toContain(`<title>${buildBrandTitle(asics)}</title>`);
    expect(asicsPage).toContain('/brand/asics/');
    expect(summaryOf(asicsPage)).toContain('ASICS 러닝화 — 발볼 넓은 사이즈 확인 3/6');

    // 모든 주요 브랜드 페이지에 공통으로 남는 것은 없고, 제목은 모두 다르다
    const titles = majorBrandRows(live).map((r) => buildBrandTitle(r));
    expect(new Set(titles).size).toBe(titles.length);
  });
});

describe('발볼 등급·브랜드 정적 랜딩 페이지 — 일반 불변조건', () => {
  const summaryOf = (page: string) => page.slice(page.indexOf('<div id="route-root">'), page.indexOf('<div id="cross-table-root">'));

  it('발볼 등급 페이지: 모델 목록·ItemList 수·고유 메타가 스냅샷과 맞는다 [일반]', () => {
    for (const def of WIDTH_LANDING_PAGES) {
      const list = modelsForGrade(live.models, 'men', def.grade);
      const page = renderWidthPage(html, def, live);
      expect(page).toContain(`<title>${buildWidthTitle(def, list.length)}</title>`);
      expect(page).toContain(`<meta name="description" content="${buildWidthDescription(def, list.length, live)}" />`);
      expect(page).toContain(`<link rel="canonical" href="${widthCanonical(def.key)}" />`);
      const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!) as {
        '@graph': Array<Record<string, unknown>>;
      };
      expect(ld['@graph'].find((g) => g['@type'] === 'WebPage')!.url).toBe(widthCanonical(def.key));
      const itemList = ld['@graph'].find((g) => g['@type'] === 'ItemList') as { numberOfItems: number };
      expect(itemList.numberOfItems).toBe(list.length);
      const summary = summaryOf(page);
      expect(summary).toContain('발볼 등급 전용 주소');
      for (const m of list) {
        expect(summary).toContain(m.name);
        expect(summary).toContain(`/widefit/model/${encodeURIComponent(m.entitySlug ?? m.id)}/`);
      }
      expect(summary).toContain(GENRANK_RUNNING_CATEGORY_URL);
      expect(summary).not.toMatch(/습니다|입니다/);
    }
  });

  it('브랜드 페이지: 주요 브랜드마다 고유 제목·canonical·ItemList 수·첫 HTML 모델 요약 [일반]', () => {
    const rows = majorBrandRows(live);
    expect(rows.length).toBeGreaterThan(0);
    const titles = rows.map((r) => buildBrandTitle(r));
    expect(new Set(titles).size).toBe(titles.length);
    for (const row of rows) {
      const page = renderBrandPage(html, row, live);
      expect(page).toContain(`<title>${buildBrandTitle(row)}</title>`);
      expect(page).toContain(`<meta name="description" content="${escapeAttr(buildBrandDescription(row, live))}" />`);
      expect(page).toContain(`<link rel="canonical" href="${brandCanonical(row.slug)}" />`);
      const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!) as {
        '@graph': Array<Record<string, unknown>>;
      };
      expect(ld['@graph'].find((g) => g['@type'] === 'WebPage')!.url).toBe(brandCanonical(row.slug));
      const itemList = ld['@graph'].find((g) => g['@type'] === 'ItemList') as { numberOfItems: number };
      expect(itemList.numberOfItems).toBe(row.total);
      const summary = summaryOf(page);
      expect(summary).toContain('브랜드 전용 주소');
      for (const m of row.models as Array<{ name: string }>) expect(summary).toContain(m.name);
      expect(summary).toContain(GENRANK_RUNNING_CATEGORY_URL);
      expect(summary).not.toMatch(/습니다|입니다/);
    }
  });

  it('브랜드 slug 규칙: 영문은 소문자·공백은 하이픈, 한글은 그대로 [일반]', () => {
    expect(brandSlug('ASICS')).toBe('asics');
    expect(brandSlug('New Balance')).toBe('new-balance');
    expect(brandSlug('나이키')).toBe('나이키');
  });
});

function escapeAttr(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

describe('첫 화면 정적 예시 결과·한 줄 발견 (2026-12-29)', () => {
  it('index.html 예시 결과 블록이 268mm·107mm → 남성 2E 기준 실제 스냅샷 모델과 근거·GenRank 링크를 담는다 [일반]', () => {
    const block = html.match(/<!-- example-result:start -->([\s\S]*?)<!-- example-result:end -->/)?.[1] ?? '';
    expect(block).toBe(buildExampleResultHtml(live));
    expect(block).toContain('268mm · 발볼 107mm');
    expect(block).toContain('남성 2E · 넓음');
    expect(block).toContain('신발 상자 라벨 · 예시');
    expect(block).toContain('발볼 눈금 자 · 발 268mm 기준');
    expect(block).toContain('ruler-pin');
    const pick = examplePick(live, 268);
    expect(block).toContain(`후보 ${pick.recommended.length}개`);
    expect(block).toContain(`사이즈 범위 확인 ${pick.confirmed}개`);
    const shown = pick.recommended.slice(0, 5);
    expect(shown.length).toBe(Math.min(5, pick.recommended.length));
    for (const item of shown) {
      expect(block).toContain(item.model.name);
      expect(block).toContain(item.model.url);
      expect(block).toContain(item.model.brand);
    }
    for (const item of pick.recommended.filter((s: { status: string }) => s.status === 'ok')) {
      expect(block).toContain(item.model.name);
    }
    expect(block).toContain('ASICS Novablast 6, 2E 270mm 있나요?');
    expect(block).toContain('/widefit/?len=268&amp;width=107&amp;gender=m#cross');
    expect(block).toContain('2E = 넓음 · 4E = 아주 넓음');
    expect(block).not.toMatch(/습니다|입니다/);
  });

  it('예시 결과에 걸러진 모델은 지금 스냅샷의 남성 2E 확인 모델만이다 [일반]', () => {
    const pick = examplePick(live, 268);
    const allowed = new Set(modelsForGrade(live.models, 'men', 'wide').map((m) => m.id));
    for (const item of pick.recommended) expect(allowed.has(item.model.id)).toBe(true);
    expect(pick.recommended.length).toBeGreaterThan(0);
  });

  it('첫 화면 한 줄 발견이 실제 데이터 대조(질문 0개·100% vs 17%·AI별 남성 발볼 넓은 사이즈(2E·와이드·4E 등) 근거 확인 비율 45%(5/11)↔0%(0/5))와 GenRank 원문 링크를 담고, AI 이름 나열·금지 문구가 없다 [일반]', () => {
    const block = html.match(/<!-- hero-finding:start -->([\s\S]*?)<!-- hero-finding:end -->/)?.[1] ?? '';
    const preceding = readdirSync(path.join(ROOT, 'data')).filter(name =>
      /^genrank-\d{4}-\d{2}-\d{2}\.snapshot\.json$/.test(name) && name.slice(8,18) < live.meta.weekStart
    ).sort().at(-1);
    const before = preceding ? JSON.parse(readFileSync(path.join(ROOT, 'data', preceding), 'utf8')) : null;
    expect(block).toBe(buildHeroFindingHtml(live, before));
    const s = live.stats!;
    expect(block).toContain(`러닝화 질문 ${s.shoeQuestionCount}개 중 '발볼'을 물은 질문은 0개`);
    expect(block).toContain(`'발볼 넓은 사람' 질문 답변 ${s.wideAnswers}편`);
    expect(block).toContain(`${Math.round((s.wideGradeMentions / s.wideAnswers) * 100)}%(${s.wideGradeMentions}/${s.wideAnswers})가 2E·4E를 꺼냈는데`);
    expect(block).toContain(`${Math.round((s.shoeWideGrade / s.shoeAnswers) * 100)}%(${s.shoeWideGrade}/${s.shoeAnswers})뿐이에요`);
    const aiRows = panelWidePctRows(live);
    expect(block).toContain(`AI별로는 러닝화 질문 ${s.shoeQuestionCount}개·답변 ${s.shoeAnswers}편에서 각 AI가 추천한 모델(분모) 중 남성 발볼 넓은 사이즈(2E·와이드·4E 등) 근거가 확인된 모델(분자)의 비율이`);
    expect(block).toContain(`최고 ${aiRows[0]!.pct}%(${aiRows[0]!.confirmed}/${aiRows[0]!.recommended}) ↔ 최저 ${aiRows[aiRows.length - 1]!.pct}%(${aiRows[aiRows.length - 1]!.confirmed}/${aiRows[aiRows.length - 1]!.recommended})로 갈려요`);
    expect(block).toContain(GENRANK_RUNNING_CATEGORY_URL);
    const wideQ = live.questions.find((q) => q.role === 'wide')!;
    expect(block).toContain(wideQ.url);
    expect(block).toContain('href="#question-facts"');
    expect(html).toContain('장바구니 결제 버튼 누르기 1분 전');
    const archived = JSON.parse(readFileSync(path.join(ROOT, 'data', 'genrank-2026-12-27.snapshot.json'), 'utf8'));
    const example = buildHeroFindingHtml(archived, prevLive);
    expect(example).toContain('2주 표본 — 2026-52주 5/36(13.9%) → 2026-53주 6/36(16.7%), 1건 증가, 표본 36편·2주라 추세 단정 불가');
    expect(example).toContain('2주 표본 · 추세 아님');
    expect(example).not.toContain('2주 연속');
    expect(example).toContain("'발볼' 질문은 두 주 모두 0개");
    expect(block).toContain('data-act="share-finding"');
    // AI 이름 나열·금지 문구 0건
    for (const name of live.panel ?? []) expect(block).not.toContain(name.name);
    expect(block).not.toContain('AI 6곳');
    expect(block).not.toContain('6곳');
    expect(block).not.toContain('meenseek');
    expect(block).not.toMatch(/습니다|입니다/);
  });

  it('README 맨 위 발견 줄과 질문 표 아래 줄은 2026-53주 기준 예시임을 밝히고, 남성 발볼 넓은 사이즈(2E·와이드·4E·엑스트라 와이드 등) 근거 확인 비율의 뜻(분모·분자)을 적는다 — 최신 주차 동적 값과 비교하지 않는다 [일반]', () => {
    const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    const lines = readme.split('\n');
    // README의 수치는 2026-53주 기준 예시로 고정한다 — 지금 스냅샷(live)의 동적 값과 비교하지 않는다.
    // 다음 주 주간 갱신이 snapshot.json만 바꾸고 README를 고치지 않아도 CI가 깨지지 않게 한다.
    // 줄 번호는 README 상단 정리로 바뀔 수 있어 내용으로 찾는다(맨 위 발견 줄 + 질문 표 아래 설명 줄 2곳).
    const ratioLines = lines.filter((l) => l.includes('각 AI가 추천한 모델(분모) 중'));
    expect(ratioLines.length).toBeGreaterThanOrEqual(2);
    for (const line of ratioLines) {
      expect(line).toContain('2026-53주 기준 예시');
      expect(line).toContain('각 AI가 추천한 모델(분모) 중');
      expect(line).toContain('남성 발볼 넓은 사이즈(2E·와이드·4E·엑스트라 와이드 등)');
      expect(line).toContain('근거가 확인된 모델(분자');
      expect(line).toContain('의 비율이');
      expect(line).toMatch(/최고 \d+%\(\d+\/\d+\) ↔ 최저 \d+%\(\d+\/\d+\)/);
    }
  });

  it('buildHeroFindingHtml은 다른 주차·임의 스냅샷 값에서도 AI별 비율과 문구를 동적으로 다시 계산한다 [일반]', () => {
    const sampleWeek = {
      meta: { edition: '2027-1주', weekStart: '2027-01-03', methodologyVersion: '7.4' },
      stats: {
        ...live.stats,
        shoeQuestionCount: 5,
        shoeAnswers: 30,
        shoeWideGrade: 10,
        wideAnswers: 4,
        wideGradeMentions: 3,
      },
      questions: [
        { id: 'q-shoe', slug: 'q-shoe', role: 'shoe', text: '가벼운 러닝화 추천해 줘', url: 'https://www.genrank.com/ko-kr/q/q-shoe' },
        { id: 'q-wide', slug: 'q-wide', role: 'wide', text: '발볼 넓은 사람 신발', url: 'https://www.genrank.com/ko-kr/q/q-wide' },
      ],
      panel: [
        { id: 'ai-a', name: 'AI A' },
        { id: 'ai-b', name: 'AI B' },
      ],
      models: [
        // ai-a: 2개 중 1개 근거 확인(제조사 공식 2E) → 50%(1/2)
        { id: 'a1', aiIds: ['ai-a'], wide: { options: ['2E'], optionEvidence: { '2E': { men: { tier: 'official' } } } } },
        { id: 'a2', aiIds: ['ai-a'], wide: { options: ['와이드'], optionEvidence: { '와이드': { men: { tier: 'unconfirmed' } } } } },
        // ai-b: 3개 모두 발볼 넓은 사이즈 없음 확인 → 0%(0/3)
        { id: 'b1', aiIds: ['ai-b'], wide: { options: [], verified: true, sourceKind: 'manufacturer' } },
        { id: 'b2', aiIds: ['ai-b'], wide: { options: [], verified: true, sourceKind: 'manufacturer' } },
        { id: 'b3', aiIds: ['ai-b'], wide: { options: [], verified: true, sourceKind: 'manufacturer' } },
      ],
    };
    // 가상의 주에도 응답 수, 질문 ID, 패널별 모델 수를 같은 원본에서 맞춘다.
    const shoe = Array.from({length: 15}, (_, i) => ({
      ...sampleWeek.questions[0], id: `q-${i}`, responsesTotal: 2, wideMentionResponses: 2,
    }));
    const models = sampleWeek.models.map(m => ({ ...m, entitySlug: m.id, aiTotal: 2, aiCount: 1 }));
    const answers = shoe.flatMap((q, i) => sampleWeek.panel.map(p => ({
      aiId: p.id, questionId: q.id, wideMention: true, gradeMention: i < 5,
      modelSlugs: models.filter(m => m.aiIds.includes(p.id)).map(m => m.id),
    })));
    const questions = [...shoe, sampleWeek.questions[1]!];
    const out = buildHeroFindingHtml({
      ...sampleWeek, models, answers, questions,
      meta: { ...sampleWeek.meta, questionCoverage: { active: questions.map(q => q.id), retired: [] } },
      stats: {...sampleWeek.stats, shoeQuestionCount: shoe.length, shoeWideAny: answers.length, minAiCount: 1},
    } as unknown as Snapshot);
    expect(out).toContain("러닝화 질문 15개 중 '발볼'을 물은 질문은 0개예요");
    expect(out).toContain("'발볼 넓은 사람' 질문 답변 4편");
    expect(out).toContain('75%(3/4)가 2E·4E를 꺼냈는데');
    expect(out).toContain('러닝화 답변 30편에서는 33%(10/30)뿐이에요');
    expect(out).toContain('남성 발볼 넓은 사이즈(2E·와이드·4E 등) 근거가 확인된 모델(분자)의 비율이 최고 50%(1/2) ↔ 최저 0%(0/3)로 갈려요');
    expect(out).not.toContain('45%(5/11)');
    expect(out).not.toContain('0%(0/5)');
    expect(out).toContain('https://www.genrank.com/ko-kr/q/q-wide');
    expect(out).not.toContain('AI A');
    expect(out).not.toContain('AI B');
  });

  it('발볼 눈금 자 경계(101.4·104.9·108.1)가 classifyWidth의 268mm 폭 차트 보간(가장 가까운 기준값의 중점)과 맞고, 107mm는 2E 구간에 들어간다 [일반]', () => {
    expect(EXAMPLE_RULER.lengthMm).toBe(268);
    expect(EXAMPLE_RULER.widthMm).toBe(107);
    const t = interpolateThresholds(268, 'men');
    const mid = (a: number, b: number) => Math.round(((a + b) / 2) * 10) / 10;
    expect(EXAMPLE_RULER.bounds.bd).toBe(mid(t.narrow, t.standard));
    expect(EXAMPLE_RULER.bounds.d2e).toBe(mid(t.standard, t.wide));
    expect(EXAMPLE_RULER.bounds.e2e4).toBe(mid(t.wide, t.extraWide));
    expect(EXAMPLE_RULER.bounds.d2e).toBeLessThan(107);
    expect(EXAMPLE_RULER.bounds.e2e4).toBeGreaterThan(107);
    expect(classifyWidth(268, 107, 'men').gradeCode).toBe('2E');
    // 눈금 자 구역이 100~112mm를 빈틈없이 채운다
    const block = html.match(/<!-- example-result:start -->([\s\S]*?)<!-- example-result:end -->/)?.[1] ?? '';
    expect(block).toContain('left:58.3%');
    expect(block).toContain('role="img" aria-label="발볼 눈금 자.');
  });

  it('buildHeroFindingHtml은 직전 주 스냅샷이 없거나 지표가 다르면 2주 변화 줄을 붙이지 않는다 [일반]', () => {
    const noPrev = buildHeroFindingHtml(live);
    expect(noPrev).not.toContain('finding-prev');
    expect(noPrev).not.toContain('2주 표본');
    const oddPrev = JSON.parse(JSON.stringify(prevLive)) as Snapshot;
    oddPrev.stats = { ...oddPrev.stats!, wideGradeMentions: 3 };
    expect(buildHeroFindingHtml(live, oddPrev)).not.toContain('finding-prev');
  });

  it('첫 HTML 질문별 정적 표가 질문 6개 + 발볼 질문 행·합계·GenRank 원문 링크를 실제 스냅샷 숫자로 담는다 [일반]', () => {
    const block = html.match(/<!-- question-table:start -->([\s\S]*?)<!-- question-table:end -->/)?.[1] ?? '';
    expect(block).toBe(buildQuestionTableHtml(live));
    const s = live.stats!;
    const shoeQuestions = live.questions.filter((q) => (q.role ?? 'shoe') === 'shoe');
    expect(shoeQuestions).toHaveLength(s.shoeQuestionCount);
    for (const q of shoeQuestions) {
      expect(block).toContain(q.url);
      expect(block).toContain(q.text.replaceAll('&', '&amp;'));
    }
    const wideQ = live.questions.find((q) => q.role === 'wide')!;
    expect(block).toContain(wideQ.url);
    expect(block).toContain('발볼 질문');
    expect(block).toContain(`${s.shoeAnswers}편`);
    expect(block).toContain(`${s.shoeWideAny}/${s.shoeAnswers} (${Math.round((s.shoeWideAny / s.shoeAnswers) * 100)}%)`);
    expect(block).toContain(`${s.shoeWideGrade}/${s.shoeAnswers} (${Math.round((s.shoeWideGrade / s.shoeAnswers) * 100)}%)`);
    expect(block).toContain(`${s.wideGradeMentions}/${s.wideAnswers} (${Math.round((s.wideGradeMentions / s.wideAnswers) * 100)}%)`);
    expect(block).toContain(`러닝화 ${shoeQuestions.length}개 질문 합계`);
    expect(block).not.toContain('meenseek');
    expect(block).not.toMatch(/습니다|입니다/);
  });
});

describe('주소별 공유 그림(og:image) — 주소마다 다른 PNG', () => {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'page-og-manifest.json'), 'utf8')) as Record<string, string>;

  it('현재 스냅샷의 모든 모델·질문·발볼·브랜드 주소가 매니페스트에 있고, 파일이 모두 다르고 실제 PNG 1200×630이다 [일반]', () => {
    const canonicals: string[] = [];
    for (const m of live.models) canonicals.push(modelUrlOf(m.entitySlug ?? m.id));
    for (const q of live.questions) canonicals.push(questionUrlOf(q.slug ?? q.id));
    for (const def of WIDTH_LANDING_PAGES) canonicals.push(widthCanonical(def.key));
    for (const row of majorBrandRows(live)) canonicals.push(brandCanonical(row.slug));
    const files = new Set<string>();
    for (const c of canonicals) {
      const f = manifest[c];
      expect(f, c).toBeTruthy();
      files.add(f!);
      const buf = readFileSync(path.join(ROOT, 'public', 'og', f!));
      expect([...buf.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
      expect(buf.readUInt32BE(16)).toBe(1200);
      expect(buf.readUInt32BE(20)).toBe(630);
    }
    expect(files.size).toBe(canonicals.length);
  });

  it('정적 페이지가 주소별 og:image·twitter:image를 출력하고, 매니페스트에 없는 주소는 루트 그림으로 폴백한다 [일반]', () => {
    const model = live.models[0]!;
    const canonical = modelUrlOf(model.entitySlug ?? model.id);
    const expected = ogImageFor(canonical);
    expect(expected).toBe(`${SITE_URL}og/${manifest[canonical]}`);
    const page = renderModelPage(html, model, live);
    expect(page).toContain(`<meta property="og:image" content="${expected}" />`);
    expect(page).toContain(`<meta name="twitter:image" content="${expected}" />`);

    const fake = JSON.parse(JSON.stringify(model)) as typeof model;
    fake.entitySlug = '새-모델-테스트';
    const fakePage = renderModelPage(html, fake, live);
    expect(fakePage).toContain(`<meta property="og:image" content="${SITE_URL}og-image.png" />`);

    const q = live.questions[0]!;
    const qPage = renderQuestionPage(html, q, live);
    expect(qPage).toContain(`<meta property="og:image" content="${ogImageFor(questionUrlOf(q.slug ?? q.id))}" />`);
    const def = WIDTH_LANDING_PAGES[0]!;
    const wPage = renderWidthPage(html, def, live);
    expect(wPage).toContain(`<meta property="og:image" content="${ogImageFor(widthCanonical(def.key))}" />`);
    const brand = majorBrandRows(live)[0]!;
    const bPage = renderBrandPage(html, brand, live);
    expect(bPage).toContain(`<meta property="og:image" content="${ogImageFor(brandCanonical(brand.slug))}" />`);
    // 모델·질문·발볼·브랜드 그림 주소가 서로 다르다
    expect(new Set([expected, ogImageFor(questionUrlOf(q.slug ?? q.id)), ogImageFor(widthCanonical(def.key)), ogImageFor(brandCanonical(brand.slug))]).size).toBe(4);
  });
});
