#!/usr/bin/env node
/**
 * 빌드 전에 공개 폴더(public/)의 검색·공유 파일을 스냅샷에서 만든다.
 *   - public/sitemap.xml        : 첫 화면 + 발볼 등급 2개(/width/2e/·/width/4e/) + 주요 브랜드(/brand/<slug>/)
 *                                 + 모델 28개(/model/<slug>/) + 질문 8개(/question/<slug>/) 정적 주소
 *   - public/robots.txt         : 전체 허용 + 사이트맵 위치
 *   - public/snapshot-meta.json : 화면이 열릴 때 '더 새 측정 주가 있나' 비교하는 작은 파일
 *   - index.html                : 설명·og/twitter 설명·JSON-LD 설명과 측정 주를 스냅샷 수치로 맞춘다.
 *                                 (새 주에서도 메타 문구가 낡지 않게 — 2026-12-28 Dots 지적)
 *
 * 스냅샷(src/data/snapshot.json)이 바뀌면 빌드할 때 같이 갱신된다.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GENRANK_RUNNING_CATEGORY_URL,
  OPTION_TIER_LABELS,
  SITE_URL,
  WIDTH_LANDING_PAGES,
  brandPageUrl,
  brandWideStats,
  buildSiteDescription,
  majorBrandRows,
  matchedOptionsForGrade,
  modelsForGrade,
  optionTierOf,
  resolveOptionEvidence,
  wideOptionStats,
  widthPageUrl,
} from './lib/page-meta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT = path.join(ROOT, 'src', 'data', 'snapshot.json');
const PUBLIC = path.join(ROOT, 'public');
export { SITE_URL };

const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
const meta = snapshot.meta ?? {};
const models = Array.isArray(snapshot.models) ? snapshot.models : [];
const questions = Array.isArray(snapshot.questions) ? snapshot.questions : [];

/** XML용 최소 이스케이프 */
export function xmlEscape(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function modelUrl(entitySlug) {
  return `${SITE_URL}model/${encodeURIComponent(entitySlug)}/`;
}

export function questionUrl(slug) {
  return `${SITE_URL}question/${encodeURIComponent(slug)}/`;
}

export function buildSitemap(snap) {
  const m = snap.meta ?? {};
  const lastmod = String(m.fetchedAt ?? '').slice(0, 10) || String(m.weekStart ?? '');
  const urls = [{ loc: SITE_URL, priority: '1.0', changefreq: 'weekly' }];
  for (const def of WIDTH_LANDING_PAGES) {
    urls.push({ loc: widthPageUrl(def.key), priority: '0.7', changefreq: 'weekly' });
  }
  for (const row of majorBrandRows(snap)) {
    urls.push({ loc: brandPageUrl(row.slug), priority: '0.7', changefreq: 'weekly' });
  }
  for (const model of snap.models ?? []) {
    urls.push({ loc: modelUrl(model.entitySlug), priority: '0.8', changefreq: 'weekly' });
  }
  for (const q of snap.questions ?? []) {
    const slug = q.slug ?? q.id;
    if (slug) urls.push({ loc: questionUrl(slug), priority: '0.6', changefreq: 'weekly' });
  }
  const body = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${xmlEscape(u.loc)}</loc>\n    <lastmod>${xmlEscape(lastmod)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function buildRobots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`;
}

export function buildSnapshotMeta(snap) {
  const m = snap.meta ?? {};
  return (
    JSON.stringify(
      {
        source: m.source ?? 'GenRank.com',
        edition: m.edition ?? '',
        weekLabel: m.weekLabel ?? '',
        weekStart: m.weekStart ?? '',
        methodologyVersion: m.methodologyVersion ?? '',
        fetchedAt: m.fetchedAt ?? '',
        modelCount: (snap.models ?? []).length,
        questionCount: (snap.questions ?? []).length,
      },
      null,
      2,
    ) + '\n'
  );
}

function escapeAttr(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function cleanOptionsOf(wide) {
  return (Array.isArray(wide?.options) ? wide.options : []).map((o) => String(o ?? '').trim()).filter(Boolean);
}

function sortModelsLikeApp(models) {
  return [...models].sort((a, b) => {
    if (b.aiCount !== a.aiCount) return b.aiCount - a.aiCount;
    const ra = a.bestRank ?? Number.POSITIVE_INFINITY;
    const rb = b.bestRank ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;
    return String(a.name).localeCompare(String(b.name), 'ko');
  });
}

function rangeTextOf(range) {
  if (!range) return null;
  if (range.minMm != null && range.maxMm != null) return `${range.minMm}–${range.maxMm}mm`;
  if (range.maxMm != null) return `${range.maxMm}mm 이하`;
  if (range.minMm != null) return `${range.minMm}mm 이상`;
  return null;
}

/**
 * 첫 화면 '예시 결과' — 268mm · 발볼 107mm(→ 남성 2E · 넓음, 신발 사이즈 270mm) 기준으로
 * 지금 스냅샷에서 발볼 넓은 사이즈(2E)가 확인된 모델을 앱과 같은 기준으로 거른다.
 * 앱(recommend.ts)의 fitsFoot·sizeRangeStatus와 같은 규칙: 옵션 입증 등급이 unconfirmed면 빼고,
 * 확인 범위가 요청 사이즈를 넘으면(above·below) 빼고, 범위가 없으면 unknown으로 남긴다.
 */
export function examplePick(snap, lengthMm = 268) {
  const models = Array.isArray(snap?.models) ? snap.models : [];
  const requestedSizeMm = Math.max(210, Math.ceil(lengthMm / 5) * 5);
  const candidates = modelsForGrade(models, 'men', 'wide');
  const picked = candidates.map((m) => {
    const options = cleanOptionsOf(m.wide);
    const option = matchedOptionsForGrade(options, 'wide')[0] ?? options[0] ?? '';
    const wideRange = m.wide?.optionRanges && m.wide.optionRanges[option] ? m.wide.optionRanges[option] : null;
    const range = wideRange ?? { minMm: m.wide?.sizesMinMm ?? null, maxMm: m.wide?.sizesMaxMm ?? null };
    let status = 'unknown';
    if (range.minMm != null && requestedSizeMm < range.minMm) status = 'below';
    else if (range.maxMm != null && requestedSizeMm > range.maxMm) status = 'above';
    else if (range.minMm != null || range.maxMm != null) status = 'ok';
    const tier = optionTierOf(m.wide, option, 'men');
    const record = resolveOptionEvidence(m.wide, option, 'men');
    return { model: m, option, options, range, status, tier, record };
  });
  const recommended = sortModelsLikeApp(picked.filter((s) => s.status === 'ok' || s.status === 'unknown'));
  const confirmed = recommended.filter((s) => s.status === 'ok').length;
  return { requestedSizeMm, recommended, confirmed };
}

function exampleFitLine(total, pick) {
  const n = pick.recommended.length;
  const confirmed = pick.confirmed;
  const unconfirmed = n - confirmed;
  if (confirmed === 0) return `AI 추천 ${total}개 중 내 넓음(2E) 발 기준 매장 확인 후보 ${n}개 (사이즈 범위 미확인)`;
  if (unconfirmed === 0) return `AI 추천 ${total}개 중 내 넓음(2E) 발 기준 사이즈 범위 확인 ${n}개`;
  return `AI 추천 ${total}개 중 내 넓음(2E) 발 기준 후보 ${n}개 · 사이즈 범위 확인 ${confirmed}개, 나머지 ${unconfirmed}개는 매장에서 확인`;
}

/** 첫 화면 정적 예시 결과 카드(마커 사이에 들어가는 HTML). */
export function buildExampleResultHtml(snap) {
  const total = Array.isArray(snap?.models) ? snap.models.length : 0;
  const pick = examplePick(snap, 268);
  const items = pick.recommended.slice(0, 5).map(({ model, option, options, range, status, tier, record }) => {
    const slug = model.entitySlug ?? model.id;
    const modelHref = `/widefit/model/${encodeURIComponent(slug)}/`;
    const tierLabel = OPTION_TIER_LABELS[tier] ?? '확인 못 함';
    const rangeText = rangeTextOf(range);
    const statusText = status === 'ok' ? '사이즈 범위 확인' : '사이즈 범위 미확인';
    const evidenceLink = record?.url
      ? `<a class="inline-link" href="${escapeAttr(record.url)}" target="_blank" rel="noopener noreferrer">${escapeAttr(record.label || '근거 링크')} ↗</a>`
      : `<span class="example-missing">참고 근거 원문 미확인</span>`;
    const refLink = record?.reference?.url
      ? ` · <a class="inline-link" href="${escapeAttr(record.reference.url)}" target="_blank" rel="noopener noreferrer">다른 옵션 참고: ${escapeAttr(record.reference.label)} ↗</a>`
      : '';
    return (
      `<li class="example-item" data-status="${escapeAttr(status)}" data-tier="${escapeAttr(tier)}">` +
      `<a class="example-name" href="${escapeAttr(modelHref)}">${escapeAttr(model.name)}</a>` +
      `<span class="example-meta">${escapeAttr(model.brand)} · ${escapeAttr(options.join(' · ') || option)} · ${escapeAttr(tierLabel)}${rangeText ? ` · ${escapeAttr(rangeText)}` : ''} · ${statusText}</span>` +
      `<span class="example-links">${evidenceLink}${refLink} · <a class="inline-link" href="${escapeAttr(model.url)}" target="_blank" rel="noopener noreferrer">GenRank.com 모델 원문 ↗</a></span>` +
      `</li>`
    );
  }).join('');
  const inRange = pick.recommended.filter((s) => s.status === 'ok');
  const cardPick = inRange[0] ?? pick.recommended[0] ?? null;
  const cardLine = cardPick
    ? `<p class="example-card-line">매장 말하기 카드: <b>“${escapeAttr(cardPick.model.name)}, ${escapeAttr(cardPick.option)} ${pick.requestedSizeMm}mm 있나요?”</b></p>`
    : '';
  const inRangeHtml = inRange.length
    ? `<p class="example-confirmed"><b>신발 사이즈 ${pick.requestedSizeMm}mm가 확인 범위 안인 모델 ${inRange.length}개:</b> ` +
      `${inRange
        .map(({ model, range, tier }) => {
          const rangeText = rangeTextOf(range) ?? '범위 미확인';
          const tierLabel = OPTION_TIER_LABELS[tier] ?? '확인 못 함';
          return `${escapeAttr(model.name)}(${escapeAttr(rangeText)} · ${escapeAttr(tierLabel)})`;
        })
        .join(' · ')}</p>`
    : '';
  return (
    `<p class="example-overline">예시 결과 — 이렇게 측정하면 이 신발이 남아요</p>` +
    `<p class="example-measure"><b>268mm · 발볼 107mm</b> → <b>남성 2E · 넓음</b> · 신발 사이즈 후보 270mm</p>` +
    `<p class="example-line">${escapeAttr(exampleFitLine(total, pick))}</p>` +
    `<p class="gloss-line">2E = 넓음 · 4E = 아주 넓음 — 신발 회사 발볼 폭 표기예요.</p>` +
    `<ol class="example-list">${items}</ol>` +
    inRangeHtml +
    cardLine +
    `<p class="example-more"><a class="btn btn-small btn-primary" href="/widefit/?len=268&amp;width=107&amp;gender=m#cross">이 예시 결과 그대로 열기</a>` +
    `<span class="example-more-note">추천 ${pick.recommended.length}개 전체가 02 목록에 필터된 채로 열려요.</span></p>`
  );
}

/** 첫 화면 한 줄 발견 — 지금 스냅샷에서 가장 눈에 띄는 브랜드 대조(확인 비율 최고 vs 최저)와 GenRank 원문 링크. */
export function buildHeroFindingHtml(snap) {
  const stats = wideOptionStats(snap);
  const rows = brandWideStats(snap).filter((r) => r.major);
  const brandLink = (row) => `<a class="inline-link" href="/widefit/brand/${encodeURIComponent(row.slug)}/">${escapeAttr(row.brand)} ${row.confirmed}/${row.total}(${row.pct}%)</a>`;
  if (!rows.length) {
    return `AI가 추천한 러닝화 ${stats.total}개 중 발볼 넓은 사이즈가 확인된 모델은 ${stats.wideYes}개예요. <a class="inline-link" href="${escapeAttr(GENRANK_RUNNING_CATEGORY_URL)}" target="_blank" rel="noopener noreferrer">GenRank.com 원문 ↗</a>`;
  }
  const top = rows[0];
  const low = rows[rows.length - 1];
  const contrast = top.brand !== low.brand
    ? ` 모델이 2개 이상인 브랜드 ${rows.length}곳에서는 ${brandLink(top)}부터 ${brandLink(low)}까지 갈려요.`
    : ` ${brandLink(top)}`;
  return (
    `가장 눈에 띄는 대조: AI가 추천한 러닝화 ${stats.total}개 중 발볼 넓은 사이즈가 확인된 모델은 ${stats.wideYes}개예요.${contrast} ` +
    `<a class="inline-link" href="${escapeAttr(GENRANK_RUNNING_CATEGORY_URL)}" target="_blank" rel="noopener noreferrer">GenRank.com 원문 ↗</a>`
  );
}

/** 마커 사이의 HTML을 바꾼다. 마커가 정확히 한 쌍 없으면 오류. */
function replaceMarkedBlock(html, name, inner) {
  const re = new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  const matches = html.match(new RegExp(re.source, 'g'));
  if (!matches || matches.length !== 1) {
    throw new Error(`index.html ${name} 블록 마커가 ${matches ? matches.length : 0}쌍이라 내용을 맞출 수 없어요.`);
  }
  return html.replace(re, (_m, a, b) => `${a}${inner}${b}`);
}

/**
 * index.html의 검색·공유 문구를 스냅샷에서 계산한 값으로 맞춘다.
 * description · og:description · twitter:description · JSON-LD WebApplication.description 4곳을 같은 문장으로,
 * JSON-LD Dataset.name과 featureList의 모델 수, 셀 수 있는 문장을 현재 스냅샷 수치로 바꾼다.
 * 스냅샷이 새 주로 바뀌어도 index.html 메타만 낡는 일이 없게 prebuild에서 함께 돌린다.
 */
export function syncIndexHtmlMeta(html, snap) {
  const desc = buildSiteDescription(snap);
  const esc = escapeAttr(desc);
  const m = snap.meta ?? {};
  const stats = wideOptionStats(snap);
  let out = html;
  const replaceOnce = (re, replacement, label) => {
    const all = out.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`));
    if (!all || all.length !== 1) {
      throw new Error(`index.html ${label}: 예상한 위치가 ${all ? all.length : 0}곳이라 메타를 맞출 수 없어요.`);
    }
    out = out.replace(re, () => replacement);
  };
  replaceOnce(/<meta\s+name="description"\s+content="[^"]*"\s*\/>/, `<meta name="description" content="${esc}" />`, 'description');
  replaceOnce(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${esc}" />`,
    'og:description',
  );
  replaceOnce(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:description" content="${esc}" />`,
    'twitter:description',
  );
  const ldRe = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/;
  const ldMatch = out.match(ldRe);
  if (!ldMatch) throw new Error('index.html에서 JSON-LD를 찾지 못했어요.');
  const data = JSON.parse(ldMatch[1]);
  const graph = Array.isArray(data['@graph']) ? data['@graph'] : [];
  for (const node of graph) {
    if (!node || typeof node !== 'object') continue;
    if (node['@type'] === 'WebApplication') {
      node.description = desc;
      if (Array.isArray(node.featureList)) {
        node.featureList = node.featureList.map((line) =>
          typeof line === 'string' && line.includes('발볼 넓은 사이즈 확인 모델 필터')
            ? `AI가 추천한 러닝화 ${stats.total}개 중 발볼 넓은 사이즈 확인 모델 필터`
            : line,
        );
      }
      // 출처 데이터셋(WebApplication.isBasedOn)의 측정 주·방법론도 현재 스냅샷으로 맞춘다.
      const based = node.isBasedOn;
      if (based && typeof based === 'object' && based['@type'] === 'Dataset') {
        based.name = `GenRank.com AI 추천 데이터 — 러닝화 및 러닝 장비 (${m.weekStart ?? ''} 주, 방법론 ${m.methodologyVersion ?? ''})`;
      }
    }
    if (node['@type'] === 'Dataset') {
      node.name = `GenRank.com AI 추천 데이터 — 러닝화 및 러닝 장비 (${m.weekStart ?? ''} 주, 방법론 ${m.methodologyVersion ?? ''})`;
    }
  }
  replaceOnce(
    ldRe,
    `<script type="application/ld+json">\n${JSON.stringify(data, null, 2)}\n    </script>`,
    'JSON-LD',
  );
  // 첫 화면 한 줄 발견과 정적 예시 결과 카드도 현재 스냅샷 수치로 맞춘다(새 주에서도 낡지 않게).
  out = replaceMarkedBlock(out, 'hero-finding', buildHeroFindingHtml(snap));
  out = replaceMarkedBlock(out, 'example-result', buildExampleResultHtml(snap));
  return out;
}

export function writeSeoFiles(root = ROOT) {
  const snap = JSON.parse(readFileSync(path.join(root, 'src', 'data', 'snapshot.json'), 'utf8'));
  const pub = path.join(root, 'public');
  mkdirSync(pub, { recursive: true });
  writeFileSync(path.join(pub, 'sitemap.xml'), buildSitemap(snap), 'utf8');
  writeFileSync(path.join(pub, 'robots.txt'), buildRobots(), 'utf8');
  writeFileSync(path.join(pub, 'snapshot-meta.json'), buildSnapshotMeta(snap), 'utf8');
  const indexPath = path.join(root, 'index.html');
  const indexHtml = readFileSync(indexPath, 'utf8');
  const synced = syncIndexHtmlMeta(indexHtml, snap);
  if (synced !== indexHtml) writeFileSync(indexPath, synced, 'utf8');
  return {
    urls:
      1 +
      WIDTH_LANDING_PAGES.length +
      majorBrandRows(snap).length +
      (snap.models ?? []).length +
      (snap.questions ?? []).length,
    edition: snap.meta?.edition,
    indexMetaUpdated: synced !== indexHtml,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = writeSeoFiles(ROOT);
  console.log(`public/robots.txt · sitemap.xml(${res.urls}개 주소) · snapshot-meta.json (${res.edition}) 갱신`);
}
