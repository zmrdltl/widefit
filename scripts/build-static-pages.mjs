#!/usr/bin/env node
/**
 * 빌드 뒤(postbuild) dist/ 안에 모델 28개·질문 8개·발볼 등급 2개·주요 브랜드 5개의 정적 HTML을 만든다.
 *   dist/model/<entitySlug>/index.html
 *   dist/question/<slug>/index.html
 *   dist/width/<2e|4e>/index.html  (발볼 등급 랜딩)
 *   dist/brand/<brandSlug>/index.html (모델 2개 이상인 주요 브랜드 랜딩)
 *   dist/404.html (없는 slug 안내용 — 루트 앱을 그대로 쓴다)
 *
 * 각 페이지는 dist/index.html(빌드된 루트)을 바탕으로
 *  - 고유 <title>, <meta name="description">, canonical, OG, Twitter, JSON-LD
 *  - 첫 HTML 요약(#route-root 안) — 스크립트 없이도 모델·질문 내용이 읽힌다
 * 를 넣는다. 자산 경로는 Vite base('/widefit/') 절대 경로라 하위 폴더에서도 그대로 동작한다.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { assertRenderableSnapshot, fitSizes, modelRuler } from './lib/answer-fit.mjs';
import { fileURLToPath } from 'node:url';
import {
  BRAND_ALIASES,
  GENRANK_RUNNING_CATEGORY_URL,
  SITE_URL,
  WIDTH_LANDING_PAGES,
  absenceValueOf,
  brandPageUrl,
  brandSlug,
  buildBrandDescription,
  buildBrandTitle,
  buildModelDescription,
  buildModelTitle,
  buildQuestionDescription,
  buildQuestionTitle,
  buildWidthDescription,
  buildWidthTitle,
  evidenceCountsForGrade,
  evidenceViewOf,
  GENRANK_FIXED_SOURCE_NOTE,
  majorBrandRows,
  modelsForGrade,
  optionTierPhrase,
  sizeRangeLabel,
  widthPageUrl,
} from './lib/page-meta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SNAPSHOT = path.join(ROOT, 'src', 'data', 'snapshot.json');

/** 주소별 공유 그림 매핑(canonical → 파일). scripts/export-og-specs.mjs 가 스냅샷에서 만든다. */
let PAGE_OG = {};
try {
  PAGE_OG = JSON.parse(readFileSync(path.join(ROOT, 'scripts', 'page-og-manifest.json'), 'utf8'));
} catch {
  PAGE_OG = {};
}

/** 이 주소의 og:image 절대 주소 — 매핑에 없으면 루트 og-image.png로 폴백한다. */
export function ogImageFor(canonical) {
  const file = PAGE_OG[canonical];
  return file ? `${SITE_URL}og/${file}` : `${SITE_URL}og-image.png`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function modelCanonical(entitySlug) {
  return `${SITE_URL}model/${encodeURIComponent(entitySlug)}/`;
}

export function questionCanonical(slug) {
  return `${SITE_URL}question/${encodeURIComponent(slug)}/`;
}

export function widthCanonical(key) {
  return widthPageUrl(key);
}

export function brandCanonical(slug) {
  return brandPageUrl(slug);
}

/** 정규식 하나가 정확히 한 곳에서 바뀌는지 확인하며 치환한다. */
function replaceOne(html, pattern, replacement, label) {
  const matches = html.match(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`));
  if (!matches || matches.length !== 1) {
    throw new Error(`${label}: 예상한 위치 ${pattern} 가 ${matches ? matches.length : 0}곳이라 정적 페이지를 만들 수 없어요.`);
  }
  return html.replace(pattern, () => replacement);
}

function applyHead(html, { title, description, canonical, jsonLd, robots, ogImage }) {
  let out = html;
  out = replaceOne(out, /<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`, 'title');
  out = replaceOne(
    out,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    'meta description',
  );
  out = replaceOne(out, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${escapeHtml(canonical)}" />`, 'canonical');
  if (robots) {
    out = replaceOne(out, /<meta name="robots" content="[^"]*" \/>/, `<meta name="robots" content="${escapeHtml(robots)}" />`, 'robots');
  }
  out = replaceOne(out, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${escapeHtml(canonical)}" />`, 'og:url');
  out = replaceOne(out, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${escapeHtml(title)}" />`, 'og:title');
  out = replaceOne(
    out,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    'og:description',
  );
  out = replaceOne(out, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${escapeHtml(title)}" />`, 'twitter:title');
  out = replaceOne(
    out,
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    'twitter:description',
  );
  if (ogImage) {
    out = replaceOne(out, /<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${escapeHtml(ogImage)}" />`, 'og:image');
    out = replaceOne(out, /<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`, 'twitter:image');
  }
  out = replaceOne(
    out,
    /<meta property="og:image:alt" content="[^"]*" \/>/,
    `<meta property="og:image:alt" content="${escapeHtml(title)}" />`,
    'og:image:alt',
  );
  out = replaceOne(
    out,
    /<meta name="twitter:image:alt" content="[^"]*" \/>/,
    `<meta name="twitter:image:alt" content="${escapeHtml(title)}" />`,
    'twitter:image:alt',
  );
  const ldJson = JSON.stringify(jsonLd, null, 2);
  out = replaceOne(
    out,
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">\n${ldJson}\n    </script>`,
    'JSON-LD',
  );
  return out;
}

function injectSummary(html, summaryHtml) {
  return replaceOne(html, /<div id="route-root"><\/div>/, `<div id="route-root">${summaryHtml}</div>`, 'route-root');
}

function breadcrumb(name, canonical) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: '한치수', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name, item: canonical },
    ],
  };
}

function webPageGraph({ title, description, canonical, about, image }) {
  const page = {
    '@type': 'WebPage',
    name: title,
    description,
    url: canonical,
    inLanguage: 'ko',
    isPartOf: { '@type': 'WebSite', name: '한치수', alternateName: 'widefit', url: SITE_URL },
  };
  if (image) page.image = image;
  if (about) page.about = about;
  return { '@context': 'https://schema.org', '@graph': [page] };
}

/** 랜딩 페이지의 모델 목록을 ItemList 구조화 데이터로 남긴다. */
function itemListGraph(name, models) {
  return {
    '@type': 'ItemList',
    name,
    numberOfItems: models.length,
    itemListElement: models.map((m, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: m.name,
      url: modelCanonical(m.entitySlug ?? m.id),
    })),
  };
}

/** 모델 한 줄의 발볼 넓은 사이즈 문장 — 옵션이 있으면 옵션과 입증 등급, 없으면 부재 판정. */
function modelWideLine(model) {
  const options = (model.wide?.options ?? []).map((o) => String(o).trim()).filter(Boolean);
  if (options.length > 0) {
    const view = evidenceViewOf(model.wide, 'men', 'wide');
    return `발볼 넓은 사이즈: ${options.join(' · ')} (${view.tierLabel})`;
  }
  return `발볼 넓은 사이즈: ${absenceValueOf(model.wide)}`;
}

/** 랜딩 페이지의 첫 HTML 모델 목록 — 스크립트 없이도 모델 이름·옵션·GenRank 링크가 읽힌다. */
function landingModelListHtml(models) {
  return models
    .map((m) => {
      const slug = m.entitySlug ?? m.id;
      return (
        `<li>` +
        `<a class="inline-link" href="${escapeHtml(modelCanonical(slug))}">${escapeHtml(m.name)}</a>` +
        `<span class="landing-meta">${escapeHtml(modelWideLine(m))} · ` +
        `<a class="inline-link" href="${escapeHtml(m.url)}" target="_blank" rel="noopener noreferrer">GenRank.com 모델 페이지 ↗</a></span>` +
        `</li>`
      );
    })
    .join('');
}

function evidenceBreakdownLine(c) {
  const parts = [
    `제조사 공식 ${c.official}개`,
    `판매처 참고 ${c.retailer}개`,
    `과거 확인 ${c.past_record}개`,
    `확인 못 함 ${c.unconfirmed}개`,
    `없음 ${c.none}개`,
  ];
  if (c.otherWide > 0) parts.push(`다른 폭 옵션만 ${c.otherWide}개`);
  return parts.join(' · ');
}

function modelSummaryHtml(model, snapshot) {
  const mock = snapshot?.meta?.mode === 'MOCK';
  const options = (model.wide?.options ?? []).map((o) => String(o).trim()).filter(Boolean);
  // 정적 모델 페이지는 남성·넓음(2E) 기준의 옵션·성별 근거 레코드(resolveOptionEvidence)를 읽는다.
  const view = evidenceViewOf(model.wide, 'men', 'wide');
  const tier = mock ? 'mock' : view.tier;
  const tierLabel = mock ? '샘플' : view.tierLabel;
  const range = sizeRangeLabel(model.wide);
  const phrase = optionTierPhrase(model.wide, 'men');
  const wideText = options.length > 0
    ? `발볼 넓은 사이즈: ${options.join(' · ')}${range ? ` · ${range}` : ''} (${mock ? '샘플' : phrase ?? tierLabel})`
    : `발볼 넓은 사이즈: ${mock ? '확인 못 함 (샘플)' : absenceValueOf(model.wide)}`;
  const metaText = `${model.brand} · AI 추천 ${model.aiCount}회${model.bestRank != null ? ` · 최고 ${model.bestRank}위` : ''} · 질문 ${model.appearances?.length ?? 0}개 답변에서 언급`;

  let evidenceHtml = `<p class="route-evidence" data-tier="${escapeHtml(tier)}">근거: ${escapeHtml(view.metaText)}`;
  if (view.link) {
    evidenceHtml += ` · <a class="inline-link" href="${escapeHtml(view.link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(view.link.text)} ↗</a>`;
  } else if (view.missingText) {
    evidenceHtml += ` · ${escapeHtml(view.missingText)}`;
  } else {
    evidenceHtml += ' · 근거 링크 없음';
  }
  if (view.reference) {
    evidenceHtml += ` · <a class="inline-link model-evidence-reference" href="${escapeHtml(view.reference.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(view.reference.text)} ↗</a>`;
  }
  if (view.unconfirmedNote) evidenceHtml += ` — ${escapeHtml(view.unconfirmedNote)}`;
  evidenceHtml += '</p>';

  // 과거 기록·링크 접근 불가를 확인 범위 안 표시와 분리하고, 링크가 직접 입증하는 범위와 접속 상태를 따로 적는다.
  const availabilityHtml = view.availability ? `<p class="route-availability">${escapeHtml(view.availability)}</p>` : '';
  const scopeHtml = view.scopeLine ? `<p class="route-scope">${escapeHtml(view.scopeLine)}</p>` : '';
  const linkStatus = view.record?.linkStatus ?? model.wide.linkStatus ?? '';
  const statusHtml = view.statusLine
    ? `<p class="route-link-status" data-link-status="${escapeHtml(linkStatus)}">${escapeHtml(view.statusLine)}</p>`
    : '';

  return (
    `<section class="route-panel" data-route-kind="model" aria-labelledby="route-title">` +
    `<p class="micro">모델 전용 주소</p>` +
    `<h3 id="route-title" class="route-title">${escapeHtml(model.name)}</h3>` +
    `<p class="route-meta">${escapeHtml(metaText)}</p>` +
    `<p class="route-wide" data-tier="${escapeHtml(tier)}">${escapeHtml(wideText)}</p>` +
    (model.wide.note ? `<p class="route-note">${escapeHtml(model.wide.note)}</p>` : '') +
    evidenceHtml +
    availabilityHtml +
    scopeHtml +
    statusHtml +
    `<div class="route-actions">` +
    `<a class="model-link" href="${escapeHtml(model.url)}" target="_blank" rel="noopener noreferrer">GenRank.com 모델 페이지 ↗</a>` +
    `<a class="inline-link" href="/widefit/">전체 목록으로</a>` +
    `</div>` +
    `<p class="route-note route-source-note">${escapeHtml(GENRANK_FIXED_SOURCE_NOTE)}</p>` +
    `</section>`
  );
}

function roleLabelOf(question) {
  if (question.role === 'wide') return '발볼 질문';
  if (question.role === 'gear') return '장비 질문';
  return '러닝화 질문';
}

function questionSummaryHtml(question, snapshot) {
  const related = (snapshot.models ?? []).filter((m) =>
    (m.appearances ?? []).some((a) => a.questionId === question.id || a.questionId === question.slug),
  );
  const metaText = `${roleLabelOf(question)} · 답변 ${question.responsesTotal}편 · 발볼 관련 언급 ${question.wideMentionResponses}편 · 측정 주 ${snapshot.meta?.weekStart ?? ''}`;
  const modelList = related
    .map((m) => {
      const slug = m.entitySlug ?? m.id;
      return `<li><a class="inline-link" href="${escapeHtml(modelCanonical(slug))}">${escapeHtml(m.name)}</a></li>`;
    })
    .join('');
  return (
    `<section class="route-panel" data-route-kind="question" aria-labelledby="route-title">` +
    `<p class="micro">질문 전용 주소</p>` +
    `<h3 id="route-title" class="route-title">${escapeHtml(question.text)}</h3>` +
    `<p class="route-meta">${escapeHtml(metaText)}</p>` +
    `<p class="route-note">이 질문 답변에서 언급된 모델 ${related.length}개를 아래에서 볼 수 있어요.</p>` +
    `<ul class="question-models">${modelList}</ul>` +
    `<div class="route-actions">` +
    `<a class="model-link" href="${escapeHtml(question.url)}" target="_blank" rel="noopener noreferrer">GenRank.com 질문 페이지 ↗</a>` +
    `<a class="inline-link" href="/widefit/">전체 목록으로</a>` +
    `</div>` +
    `<p class="route-note route-source-note">${escapeHtml(GENRANK_FIXED_SOURCE_NOTE)}</p>` +
    `</section>`
  );
}

function widthSummaryHtml(def, snapshot) {
  const list = modelsForGrade(snapshot.models ?? [], 'men', def.grade);
  const c = evidenceCountsForGrade(snapshot.models ?? [], 'men', def.grade);
  const other = WIDTH_LANDING_PAGES.find((d) => d.key !== def.key);
  const metaText = `남성 ${def.code}(${def.name}) 기준 · AI가 추천한 러닝화 ${snapshot.models?.length ?? 0}개 중 · 측정 주 ${snapshot.meta?.weekStart ?? ''}`;
  const lead = `발볼 넓은 사이즈가 확인된 모델 ${list.length}개예요. ${evidenceBreakdownLine(c)}.`;
  return (
    `<section class="route-panel" data-route-kind="width" aria-labelledby="route-title">` +
    `<p class="micro">발볼 등급 전용 주소</p>` +
    `<h3 id="route-title" class="route-title">${escapeHtml(`${def.code}(${def.name}) 러닝화 — 발볼 넓은 사이즈가 확인된 모델 ${list.length}개`)}</h3>` +
    `<p class="route-meta">${escapeHtml(metaText)}</p>` +
    `<p class="route-note">${escapeHtml(lead)}</p>` +
    `<ul class="landing-list">${landingModelListHtml(list)}</ul>` +
    `<div class="route-actions">` +
    (other ? `<a class="inline-link" href="${escapeHtml(widthCanonical(other.key))}">${escapeHtml(`${other.code}(${other.name})로 보기`)}</a>` : '') +
    `<a class="inline-link" href="/widefit/">전체 목록으로</a>` +
    `<a class="model-link" href="${escapeHtml(GENRANK_RUNNING_CATEGORY_URL)}" target="_blank" rel="noopener noreferrer">GenRank.com 러닝화 카테고리 ↗</a>` +
    `</div>` +
    `<p class="route-note route-source-note">${escapeHtml(GENRANK_FIXED_SOURCE_NOTE)}</p>` +
    `</section>`
  );
}

function brandSummaryHtml(row, snapshot) {
  const metaText = `${row.brand} 러닝화 ${row.total}개 · 남성 2E 기준 확인 ${row.confirmed}개(${row.pct}%) · AI가 추천한 러닝화 ${snapshot.models?.length ?? 0}개 안에서 · 측정 주 ${snapshot.meta?.weekStart ?? ''}`;
  const breakdown = `제조사 공식 ${row.official}개 · 판매처 참고 ${row.retailer}개 · 과거 확인 ${row.pastRecord}개 · 확인 못 함 ${row.unconfirmed}개 · 없음 ${row.none}개`;
  return (
    `<section class="route-panel" data-route-kind="brand" aria-labelledby="route-title">` +
    `<p class="micro">브랜드 전용 주소</p>` +
    `<h3 id="route-title" class="route-title">${escapeHtml(`${row.brand} 러닝화 — 발볼 넓은 사이즈 확인 ${row.confirmed}/${row.total}`)}</h3>` +
    `<p class="route-meta">${escapeHtml(metaText)}</p>` +
    `<p class="route-note">${escapeHtml(breakdown)}</p>` +
    `<ul class="landing-list">${landingModelListHtml(row.models)}</ul>` +
    `<div class="route-actions">` +
    `<a class="inline-link" href="/widefit/">전체 목록으로</a>` +
    `<a class="model-link" href="${escapeHtml(GENRANK_RUNNING_CATEGORY_URL)}" target="_blank" rel="noopener noreferrer">GenRank.com 러닝화 카테고리 ↗</a>` +
    `</div>` +
    `<p class="route-note route-source-note">${escapeHtml(GENRANK_FIXED_SOURCE_NOTE)}</p>` +
    `</section>`
  );
}

export function renderWidthPage(rootHtml, def, snapshot) {
  const list = modelsForGrade(snapshot.models ?? [], 'men', def.grade);
  const canonical = widthCanonical(def.key);
  const title = buildWidthTitle(def, list.length);
  const description = buildWidthDescription(def, list.length, snapshot);
  const ogImage = ogImageFor(canonical);
  const jsonLd = webPageGraph({
    title,
    description,
    canonical,
    image: ogImage,
    about: { '@type': 'Thing', name: `${def.code}(${def.name}) 발볼 · 러닝화` },
  });
  jsonLd['@graph'].push(breadcrumb(`${def.code}(${def.name}) 러닝화`, canonical));
  jsonLd['@graph'].push(itemListGraph(title, list));
  return injectSummary(applyHead(rootHtml, { title, description, canonical, jsonLd, ogImage }), widthSummaryHtml(def, snapshot));
}

export function renderBrandPage(rootHtml, row, snapshot) {
  const canonical = brandCanonical(row.slug);
  const title = buildBrandTitle(row);
  const description = buildBrandDescription(row, snapshot);
  const ogImage = ogImageFor(canonical);
  const jsonLd = webPageGraph({
    title,
    description,
    canonical,
    image: ogImage,
    about: { '@type': 'Brand', name: row.brand },
  });
  jsonLd['@graph'].push(breadcrumb(`${row.brand} 러닝화`, canonical));
  jsonLd['@graph'].push(itemListGraph(title, row.models));
  return injectSummary(applyHead(rootHtml, { title, description, canonical, jsonLd, ogImage }), brandSummaryHtml(row, snapshot));
}

export function renderModelPage(rootHtml, model, snapshot) {
  const slug = model.entitySlug ?? model.id;
  const canonical = modelCanonical(slug);
  const title = buildModelTitle(model);
  const description = buildModelDescription(model, snapshot);
  const ogImage = ogImageFor(canonical);
  const jsonLd = webPageGraph({
    title,
    description,
    canonical,
    image: ogImage,
    about: { '@type': 'Product', name: model.name, brand: { '@type': 'Brand', name: model.brand }, url: model.url },
  });
  jsonLd['@graph'].push(breadcrumb(model.name, canonical));
  return injectSummary(applyHead(rootHtml, { title, description, canonical, jsonLd, ogImage }), modelSummaryHtml(model, snapshot));
}

export function renderQuestionPage(rootHtml, question, snapshot) {
  const slug = question.slug ?? question.id;
  const canonical = questionCanonical(slug);
  const title = buildQuestionTitle(question);
  const description = buildQuestionDescription(question);
  const ogImage = ogImageFor(canonical);
  const jsonLd = webPageGraph({ title, description, canonical, image: ogImage });
  jsonLd['@graph'].push(breadcrumb(question.text, canonical));
  return injectSummary(applyHead(rootHtml, { title, description, canonical, jsonLd, ogImage }), questionSummaryHtml(question, snapshot));
}

export function renderNotFoundPage(rootHtml) {
  return replaceOne(rootHtml, /<meta name="robots" content="[^"]*" \/>/, '<meta name="robots" content="noindex" />', 'robots');
}

/**
 * 영문 브랜드 별칭 주소(/brand/nike/·/brand/hoka/·/brand/new-balance/·/brand/adidas/)용 안내 리다이렉트 HTML.
 * 실제 한글 브랜드 페이지(/brand/나이키/ 등)로 바로 보낸다 — 404를 막고, noindex + canonical로 대표 주소만 색인된다.
 */
export function renderBrandAliasPage(targetSlug, targetBrand) {
  const canonical = brandCanonical(targetSlug);
  const path = `/widefit/brand/${encodeURIComponent(targetSlug)}/`;
  const title = `${targetBrand} 러닝화 발볼 넓은 사이즈 페이지로 이동 · 한치수`;
  return (
    '<!doctype html>\n' +
    '<html lang="ko">\n' +
    '<head>\n' +
    '<meta charset="utf-8" />\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1" />\n' +
    `<title>${escapeHtml(title)}</title>\n` +
    '<meta name="robots" content="noindex,follow" />\n' +
    `<link rel="canonical" href="${escapeHtml(canonical)}" />\n` +
    `<meta http-equiv="refresh" content="0; url=${escapeHtml(path)}" />\n` +
    `<meta property="og:url" content="${escapeHtml(canonical)}" />\n` +
    '</head>\n' +
    '<body>\n' +
    `<p>브랜드 주소가 바뀌었어요. <a href="${escapeHtml(path)}">${escapeHtml(targetBrand)} 러닝화 페이지로 가기</a></p>\n` +
    `<script>location.replace(${JSON.stringify(path)});</script>\n` +
    '</body>\n' +
    '</html>\n'
  );
}

// 검색용 상세 페이지와 구분한 공유 전용 주소. 계정·발 사진·발 치수·찜을 받지 않는다.
export function fitShareSpecs(snap) {
  if (snap.meta.mode !== 'LIVE') return [];
  const specs = [];
  for (const code of ['2E','4E']) for (const mm of fitSizes) for (const official of [false,true]) {
    const {edition,entries} = modelRuler(snap,code,mm,official);
    const filter = `${code}-${mm}${official ? '-official' : ''}`;
    const source = official ? '제조사만' : '제조사·판매처';
    const inside = entries.filter(e=>e.inside);
    const broad = inside.filter(e=>e.wide);
    const lost = broad.filter(e=>e.missed).map(e=>e.name);
    const result = broad.length
      ? `발볼 언급 답 ${broad.length}종 → 등급 표기 답 ${broad.length-lost.length}종`
      : '발볼을 언급한 답에서 비교할 모델이 없어요';
    const finding = lost.length ? `빠짐 · ${lost.join(', ')}`
      : broad.length ? '두 기준에서 같은 모델이 남아요' : '해당 규격의 판매 여부는 매장에 확인하세요';
    const title = `한치수 · 남성 ${code} ${mm}mm · ${source}`;
    const description = `${edition} · 범위 안 ${inside.length}종 · ${result}. ${finding}. 재고 미확인.`;
    specs.push({filter,code,mm,edition,source,result,finding,title,description,inside:inside.length,
      canonical:new URL(`fit/${filter}/`,SITE_URL).href});
  }
  return specs;
}

function fitPage(html, {filter,title,description,canonical}) {
  const out = applyHead(html, {title,description,canonical,robots:'noindex,follow',
    jsonLd:{'@context':'https://schema.org','@type':'WebPage',name:title,description,url:canonical}});
  return replaceOne(out, /<!-- answer-fit:start -->[\s\S]*?<!-- answer-fit:end -->/,
    `<h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p><a href="${GENRANK_RUNNING_CATEGORY_URL}">출처 GenRank.com</a>`,
    '공유 조건').replace('</head>', `<meta name="fit-filter" content="${filter}" /></head>`);
}

export function buildStaticPages(distDir = DIST, snapshotPath = SNAPSHOT) {
  const rootHtml = readFileSync(path.join(distDir, 'index.html'), 'utf8');
  if (!rootHtml.includes('/widefit/assets/')) {
    throw new Error('dist/index.html이 루트 기준 자산 경로(/widefit/assets/)를 쓰지 않아요 — vite base 설정을 확인해 주세요.');
  }
  const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
  assertRenderableSnapshot(snapshot);
  for (const dir of ['model', 'question', 'width', 'brand', 'fit']) {
    const target = path.join(distDir, dir);
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  }
  for (const spec of fitShareSpecs(snapshot)) {
    const folder=path.join(distDir, 'fit', spec.filter);
    mkdirSync(folder, {recursive:true});
    writeFileSync(path.join(folder,'index.html'),fitPage(rootHtml,spec),'utf8');
  }
  let pages = 0;
  for (const model of snapshot.models ?? []) {
    const slug = model.entitySlug ?? model.id;
    const outDir = path.join(distDir, 'model', slug);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, 'index.html'), renderModelPage(rootHtml, model, snapshot), 'utf8');
    pages += 1;
  }
  for (const question of snapshot.questions ?? []) {
    const slug = question.slug ?? question.id;
    if (!slug) continue;
    const outDir = path.join(distDir, 'question', slug);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, 'index.html'), renderQuestionPage(rootHtml, question, snapshot), 'utf8');
    pages += 1;
  }
  let widths = 0;
  for (const def of WIDTH_LANDING_PAGES) {
    const outDir = path.join(distDir, 'width', def.key);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, 'index.html'), renderWidthPage(rootHtml, def, snapshot), 'utf8');
    widths += 1;
    pages += 1;
  }
  let brands = 0;
  const majorRows = majorBrandRows(snapshot);
  for (const row of majorRows) {
    const outDir = path.join(distDir, 'brand', row.slug);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, 'index.html'), renderBrandPage(rootHtml, row, snapshot), 'utf8');
    brands += 1;
    pages += 1;
  }
  // 영문 브랜드 별칭 주소 → 실제 한글 브랜드 페이지 안내 리다이렉트 (sitemap에는 대표 주소만)
  let aliases = 0;
  const majorBySlug = new Map(majorRows.map((row) => [row.slug, row]));
  for (const [alias, targetBrand] of Object.entries(BRAND_ALIASES)) {
    const targetSlug = brandSlug(targetBrand);
    const row = majorBySlug.get(targetSlug);
    if (!row) continue;
    const outDir = path.join(distDir, 'brand', alias);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, 'index.html'), renderBrandAliasPage(targetSlug, row.brand), 'utf8');
    aliases += 1;
  }
  writeFileSync(path.join(distDir, '404.html'), renderNotFoundPage(rootHtml), 'utf8');
  return {
    models: (snapshot.models ?? []).length,
    questions: (snapshot.questions ?? []).length,
    widths,
    brands,
    aliases,
    pages,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = buildStaticPages();
  console.log(
    `dist/ 정적 페이지 ${res.pages}개 (모델 ${res.models} + 질문 ${res.questions} + 발볼 ${res.widths} + 브랜드 ${res.brands}) · 별칭 리다이렉트 ${res.aliases}개 · 404.html 생성`,
  );
}
