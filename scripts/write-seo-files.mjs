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
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { answerFit, answerStatus, assertRenderableSnapshot, compareGradeFilter, comparisonTitle, fitHeadline, coverageLabel, sizeCoverage } from './lib/answer-fit.mjs';
import {
  GENRANK_RUNNING_CATEGORY_URL,
  OPTION_TIER_LABELS,
  SITE_URL,
  WIDTH_LANDING_PAGES,
  brandPageUrl,
  brandWideStats,
  buildSiteDescription,
  evidenceCountsForGrade,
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

/**
 * 예시 발(268mm)의 발볼 눈금 자 — `src/lib/grade.ts` 의 남성 폭 차트를 268mm로 선형 보간한 값.
 *   standard 103.2 · wide 106.6 · extraWide 109.6 (narrow 99.6)
 * 등급 분류(classifyWidth)는 '가장 가까운 기준값'을 고르므로 경계는 인접 기준값의 중점이다.
 *   B/D 101.4 · D/2E 104.9 · 2E/4E 108.1
 * 눈금 자는 100–112mm 구간을 0–100%로 그린다. src/data/seo.test.ts 가 classifyWidth와 대조한다.
 */
export const EXAMPLE_RULER = {
  lengthMm: 268,
  widthMm: 107,
  minMm: 100,
  maxMm: 112,
  bounds: { bd: 101.4, d2e: 104.9, e2e4: 108.1 },
};

function rulerPctOf(mm) {
  const raw = ((mm - EXAMPLE_RULER.minMm) / (EXAMPLE_RULER.maxMm - EXAMPLE_RULER.minMm)) * 100;
  return Math.round(raw * 10) / 10;
}

/** 첫 화면 정적 예시 결과 = '신발 상자 라벨' + '발볼 눈금 자' (마커 사이에 들어가는 HTML). */
export function buildExampleResultHtml(snap) {
  const total = Array.isArray(snap?.models) ? snap.models.length : 0;
  const pick = examplePick(snap, 268);
  const edition = snap?.meta?.edition ?? '';
  const items = pick.recommended.map(({ model, option, options, range, status, tier, record }) => {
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
  const b = EXAMPLE_RULER.bounds;
  const wBd = rulerPctOf(b.bd);
  const wD2e = rulerPctOf(b.d2e);
  const wE4 = rulerPctOf(b.e2e4);
  const pinPct = rulerPctOf(EXAMPLE_RULER.widthMm);
  const zone = (cls, from, to, label) =>
    `<span class="ruler-zone ${cls}" style="left:${from}%;width:${Math.round((to - from) * 10) / 10}%">${label}</span>`;
  const ruler =
    `<div class="width-ruler" role="img" aria-label="발볼 눈금 자. 발 길이 268mm 기준: 보통(D) ${b.bd}~${b.d2e}mm, 넓음(2E) ${b.d2e}~${b.e2e4}mm, 아주 넓음(4E) ${b.e2e4}mm 이상. 예시 발볼 107mm는 2E 구간.">` +
    `<p class="ruler-cap">발볼 눈금 자 · 발 268mm 기준</p>` +
    `<div class="ruler-bar" aria-hidden="true">` +
    zone('rz-b', 0, wBd, 'B') +
    zone('rz-d', wBd, wD2e, 'D') +
    zone('rz-2e', wD2e, wE4, '2E') +
    zone('rz-4e', wE4, 100, '4E') +
    `<span class="ruler-pin" style="left:${pinPct}%"><b>${EXAMPLE_RULER.widthMm}mm</b></span>` +
    `</div>` +
    `<p class="ruler-note">D 보통 ${b.bd}~${b.d2e}mm · 2E 넓음 ${b.d2e}~${b.e2e4}mm · 4E 아주 넓음 ${b.e2e4}mm~ (뉴발란스 공개 폭 차트 268mm 보간)</p>` +
    `</div>`;
  return (
    `<div class="label-card">` +
    `<div class="label-head"><span class="label-kicker">신발 상자 라벨 · 예시</span><span class="label-edition">${escapeAttr(edition)}</span></div>` +
    `<div class="label-body">` +
    `<div class="label-top"><p class="example-measure"><b>268mm · 발볼 107mm</b> → <b>남성 2E · 넓음</b> · 신발 사이즈 후보 270mm</p>` +
    `<p class="label-stamp" aria-hidden="true"><span class="label-stamp-code">2E</span><span class="label-stamp-word">넓음</span></p></div>` +
    ruler +
    `<p class="example-line">${escapeAttr(exampleFitLine(total, pick))}</p>` +
    cardLine +
    `<details class="example-details"><summary>후보 ${pick.recommended.length}개 전체 · 근거 링크 보기</summary>` +
    `<p class="gloss-line">2E = 넓음 · 4E = 아주 넓음 — 신발 회사 발볼 폭 표기예요.</p>` +
    `<ol class="example-list">${items}</ol>` +
    inRangeHtml +
    `</details>` +
    `<p class="example-more"><a class="btn btn-small btn-primary" href="/widefit/?len=268&amp;width=107&amp;gender=m#cross">이 라벨 그대로 열기</a>` +
    `<span class="example-more-note">추천 ${pick.recommended.length}개 전체가 02 목록에 필터된 채로 열려요.</span></p>` +
    `</div></div>`
  );
}

/** AI별 발볼 넓은 사이즈 확인 비율 — ai-report.ts aiReportOf()와 같은 계산(패널 × 모델 aiIds × evidenceCountsForGrade). */
export function panelWidePctRows(snap) {
  const panel = Array.isArray(snap?.panel) ? snap.panel : [];
  const models = Array.isArray(snap?.models) ? snap.models : [];
  const rows = [];
  for (const p of panel) {
    const ms = models.filter((m) => Array.isArray(m.aiIds) && m.aiIds.includes(p.id));
    if (ms.length === 0) continue;
    const c = evidenceCountsForGrade(ms, 'men', 'wide');
    const confirmed = c.official + c.retailer + c.past_record;
    rows.push({ id: p.id, recommended: ms.length, confirmed, pct: ms.length > 0 ? Math.round((confirmed / ms.length) * 100) : 0 });
  }
  return rows.sort((a, b) => b.pct - a.pct || b.confirmed - a.confirmed || b.recommended - a.recommended);
}

function pctOf(part, total) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** 비율을 소수 첫째 자리까지 — 5/36 → 13.9, 6/36 → 16.7 (정수 14%·17%와 달리 1건 차이를 그대로 보여 준다). */
function pct1Of(part, total) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

/**
 * 첫 화면 한 줄 발견 — 데이터에서 직접 찾은 대조(2026-12-29):
 *  - 러닝화 질문 6개 중 '발볼'을 물은 질문 0개
 *  - '발볼 넓은 사람' 질문 답변 6편은 100%(6/6)가 2E·4E를 꺼냈는데 러닝화 답변 36편은 17%(6/36)
 *  - 직전 주가 있으면 2주 표본을 나란히 적되 1건 차이를 추세·개선으로 읽히게 하지 않는다 — 52주 5/36(13.9%) → 53주 6/36(16.7%)은 '1건 증가, 표본 36편·2주라 추세 단정 불가'로 적는다(Dots r2 지적)
 *  - AI별로는 러닝화 질문 6개·답변 36편에서 각 AI가 추천한 모델(분모) 중 남성 발볼 넓은 사이즈(2E·와이드·4E·엑스트라 와이드 등 대체 표기 포함) 근거가 확인된 모델(분자 = 제조사 공식·판매처 참고·과거 확인)의 비율이 최고 ↔ 최저로 갈린다 — 예: 45%(5/11) ↔ 0%(0/5) (panelWidePctRows, AI 이름은 적지 않는다)
 * 숫자는 모두 스냅샷(stats·questions·panel·models)에서 계산하고, 질문·카테고리 GenRank 원문 링크를 붙인다.
 */
export function buildAnswerFitHtml(snap) {
  const result = answerFit(snap, '2E', 270);
  if (!result) return answerStatus(snap) === 'inconsistent'
    ? '<p>답변과 AI 집계가 달라 비교를 보류했어요.</p>'
    : '<p>이번 주에 대조할 답변이 없어요.</p>';
  const link = `<a href="${GENRANK_RUNNING_CATEGORY_URL}">GenRank.com ↗</a>`;
  const comparison = compareGradeFilter(result);
  const coverage = sizeCoverage(snap).map(coverageLabel).join('. ');
  const grid = `<p>210~350mm를 5mm 간격으로 비교했어요. 발볼을 언급한 답에서 범위가 맞는 모델이 있는 사이즈만 세고, 2E 또는 4E 표기가 있는 답으로 좁혔어요. ${coverage}. 실제 판매·재고는 확인하지 않았어요.</p>`;
  const { broad, narrow, missed } = comparison;
  const insight = `<p>${comparisonTitle(comparison)}. 발볼 관련 답변 ${broad.answers}편에서는 범위가 맞는 모델이 ${broad.models.length}개, 2E 또는 4E가 적힌 ${narrow.answers}편에서는 ${narrow.models.length}개예요.</p>` +
    missed.map(({hit, answers}) => `<p><a href="${escapeAttr(hit.model.url)}">${escapeAttr(hit.model.name)}</a>을 언급한 발볼 관련 답변 ${answers.length}편에는 2E·4E 표기가 없어요. ${hit.record.url ? `<a href="${escapeAttr(hit.record.url)}">${OPTION_TIER_LABELS[hit.record.tier]} ↗</a>` : '직접 링크 미확인'}</p>`).join('');
  return `<p>${escapeAttr(snap.meta.edition)} · ${link} · 전체 러닝화 질문 ${snap.stats.shoeQuestionCount}개 · 러닝화 답변 ${result.rows.length}편</p>` +
    `<h2>${fitHeadline(result)}</h2><p>남성 2E 270mm가 기록 범위에 든 모델을 하나 이상 언급한 답이에요. 제조사·판매처 자료를 따로 대조했어요. 재고는 매장에서 확인하세요.</p>` + insight + grid +
    `<ul>${result.matches.map(({model, range, record}) =>
      `<li><a href="${modelUrl(model.entitySlug)}">${escapeAttr(model.name)}</a> · ${range.minMm}–${range.maxMm}mm · ${OPTION_TIER_LABELS[record.tier]}</li>`
    ).join('')}</ul>`;
}

export function buildHeroFindingHtml(snap, prevSnap = null) {
  if (answerStatus(snap) === 'inconsistent') return '<p>답변과 AI 집계가 달라 비교를 보류했어요.</p>';
  const stats = snap?.stats ?? {};
  const questions = Array.isArray(snap?.questions) ? snap.questions : [];
  const shoeQuestions = questions.filter((q) => (q.role ?? 'shoe') === 'shoe');
  const wideQuestion = questions.find((q) => (q.role ?? 'shoe') === 'wide') ?? null;
  const shoeCount = stats.shoeQuestionCount ?? shoeQuestions.length;
  const askedWide = shoeQuestions.filter((q) => /발볼/.test(String(q.text ?? ''))).length;
  const shoeAnswers = stats.shoeAnswers ?? 0;
  const shoeGrade = stats.shoeWideGrade ?? 0;
  const wideAnswers = stats.wideAnswers ?? 0;
  const wideGrade = stats.wideGradeMentions ?? 0;
  if (wideAnswers > 0 && shoeAnswers > 0) {
    const wideLink = wideQuestion?.url
      ? `<a class="inline-link" href="${escapeAttr(wideQuestion.url)}" target="_blank" rel="noopener noreferrer">'발볼 넓은 사람' 질문 답변 ${wideAnswers}편</a>`
      : `'발볼 넓은 사람' 질문 답변 ${wideAnswers}편`;
    const aiRows = answerStatus(snap) === 'ok' ? panelWidePctRows(snap) : [];
    const top = aiRows[0] ?? null;
    const low = aiRows.length > 1 ? aiRows[aiRows.length - 1] : null;
    const aiLine = top && low && top.pct !== low.pct ? ` AI별로는 러닝화 질문 ${shoeCount}개·답변 ${shoeAnswers}편에서 각 AI가 추천한 모델(분모) 중 남성 발볼 넓은 사이즈(2E·와이드·4E 등) 근거가 확인된 모델(분자)의 비율이 최고 ${top.pct}%(${top.confirmed}/${top.recommended}) ↔ 최저 ${low.pct}%(${low.confirmed}/${low.recommended})로 갈려요.` : '';
    // 직전 주 스냅샷이 있으면 같은 지표의 2주 표본을 한 줄 붙인다(두 주 답변 수가 모두 있을 때만).
    // 1건 차이·작은 표본은 '추세/개선'이 아니라 '1건 증가(13.9%→16.7%, 표본 36편·2주라 추세 단정 불가)'로 적는다(Dots r2 지적).
    const prevStats = prevSnap?.stats ?? null;
    let prevLine = '';
    if (prevStats && prevStats.wideAnswers > 0 && prevStats.shoeAnswers > 0 && prevSnap?.meta?.edition) {
      const prevWidePct = pctOf(prevStats.wideGradeMentions ?? 0, prevStats.wideAnswers);
      if (prevWidePct === pctOf(wideGrade, wideAnswers)) {
        const prevQuestions = Array.isArray(prevSnap.questions) ? prevSnap.questions : [];
        const prevAskedWide = prevQuestions.filter((q) => (q.role ?? 'shoe') === 'shoe' && /발볼/.test(String(q.text ?? ''))).length;
        const askedText = prevAskedWide === 0 && askedWide === 0 ? '두 주 모두 0개' : `${prevAskedWide}개 → ${askedWide}개`;
        const prevGrade = prevStats.shoeWideGrade ?? 0;
        const prevAnswerCount = prevStats.shoeAnswers;
        const countDelta = shoeGrade - prevGrade;
        const deltaText = countDelta === 0 ? '건수는 그대로' : `${Math.abs(countDelta)}건 ${countDelta > 0 ? '증가' : '감소'}`;
        const minSample = Math.min(prevAnswerCount, shoeAnswers);
        const smallNote = Math.abs(countDelta) <= 1 || minSample <= 50 ? `, 표본 ${minSample}편·2주라 추세 단정 불가` : '';
        prevLine = ` <span class="finding-prev">2주 표본 — ${escapeAttr(prevSnap.meta.edition)} ${prevGrade}/${prevAnswerCount}(${pct1Of(prevGrade, prevAnswerCount)}%) → ${escapeAttr(snap?.meta?.edition ?? '')} ${shoeGrade}/${shoeAnswers}(${pct1Of(shoeGrade, shoeAnswers)}%), ${deltaText}${smallNote}, '발볼' 질문은 ${askedText}예요.</span>`;
      }
    }
    return (
      `<p class="finding-kicker"><strong class="finding-lead">직접 세어 본 발견</strong>${prevLine ? '<span class="finding-flag">2주 표본 · 추세 아님</span>' : ''}</p>` +
      `<p class="finding-line">러닝화 질문 ${shoeCount}개 중 '발볼'을 물은 질문은 ${askedWide}개예요. ` +
      `${wideLink}은 ${pctOf(wideGrade, wideAnswers)}%(${wideGrade}/${wideAnswers})가 2E·4E를 꺼냈는데, ` +
      `러닝화 답변 ${shoeAnswers}편에서는 ${pctOf(shoeGrade, shoeAnswers)}%(${shoeGrade}/${shoeAnswers})뿐이에요.${prevLine}</p>` +
      `<p class="finding-line finding-ai">${aiLine.trim()}</p>` +
      `<p class="finding-foot"><button type="button" class="share-btn" data-act="share-finding">이 발견 한 줄 복사해 보내기</button>` +
      `<a class="inline-link" href="${escapeAttr(GENRANK_RUNNING_CATEGORY_URL)}" target="_blank" rel="noopener noreferrer">GenRank.com 원문 ↗</a> · ` +
      `<a class="inline-link" href="#question-facts">질문별 표 보기 ↓</a>` +
      `<span class="share-status" data-out="shareFinding" role="status"></span></p>`
    );
  }
  // 스냅샷에 발볼 질문 통계가 없을 때의 폴백 — 브랜드 대조(확인 비율 최고 vs 최저)
  const wStats = wideOptionStats(snap);
  const rows = brandWideStats(snap).filter((r) => r.major);
  const brandLink = (row) => `<a class="inline-link" href="/widefit/brand/${encodeURIComponent(row.slug)}/">${escapeAttr(row.brand)} ${row.confirmed}/${row.total}(${row.pct}%)</a>`;
  if (!rows.length) {
    return `AI가 추천한 러닝화 ${wStats.total}개 중 발볼 넓은 사이즈가 확인된 모델은 ${wStats.wideYes}개예요. <a class="inline-link" href="${escapeAttr(GENRANK_RUNNING_CATEGORY_URL)}" target="_blank" rel="noopener noreferrer">GenRank.com 원문 ↗</a>`;
  }
  const top = rows[0];
  const low = rows[rows.length - 1];
  const contrast = top.brand !== low.brand
    ? ` 모델이 2개 이상인 브랜드 ${rows.length}곳에서는 ${brandLink(top)}부터 ${brandLink(low)}까지 갈려요.`
    : ` ${brandLink(top)}`;
  return (
    `AI가 추천한 러닝화 ${wStats.total}개 중 발볼 넓은 사이즈가 확인된 모델은 ${wStats.wideYes}개예요.${contrast} ` +
    `<a class="inline-link" href="${escapeAttr(GENRANK_RUNNING_CATEGORY_URL)}" target="_blank" rel="noopener noreferrer">GenRank.com 원문 ↗</a>`
  );
}

/**
 * 03 구매 전 꼭 확인할 것 — 첫 HTML에 정적으로 들어가는 질문별 수치 표.
 * 질문마다 GenRank.com 원문 질문 링크와 답변 수·발볼 언급 수·2E·4E 폭 표기 수를 붙인다.
 * 맨 위에 '발볼 넓은 사람' 질문(다른 카테고리)을 대조 행으로 두고, 아래에 러닝화 질문 6개와 합계.
 */
export function buildQuestionTableHtml(snap) {
  const stats = snap?.stats ?? {};
  const questions = Array.isArray(snap?.questions) ? snap.questions : [];
  const answers = Array.isArray(snap?.answers) ? snap.answers : [];
  const shoeQuestions = questions.filter((q) => (q.role ?? 'shoe') === 'shoe');
  const wideQuestion = questions.find((q) => (q.role ?? 'shoe') === 'wide') ?? null;
  const rows = shoeQuestions
    .map((q) => {
      const ans = answers.filter((a) => a.questionId === q.id || a.questionId === q.slug);
      return { q, total: ans.length, wide: ans.filter((a) => a.wideMention).length, grade: ans.filter((a) => a.gradeMention).length };
    })
    .filter((r) => r.total > 0);
  const totalAns = rows.reduce((n, r) => n + r.total, 0);
  const totalWide = rows.reduce((n, r) => n + r.wide, 0);
  const totalGrade = rows.reduce((n, r) => n + r.grade, 0);
  const qLink = (text, url) =>
    `<a class="inline-link qfacts-q" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">${escapeAttr(text)} ↗</a>`;
  const cell = (part, total) => `${part}/${total} (${pctOf(part, total)}%)`;
  let body = '';
  const wideAnswers = stats.wideAnswers ?? 0;
  if (wideQuestion && wideAnswers > 0) {
    const wideWide = stats.wideWideMentions ?? 0;
    const wideGrade = stats.wideGradeMentions ?? 0;
    body += `<tr class="qfacts-wide"><th scope="row">${qLink(wideQuestion.text, wideQuestion.url)} <span class="qfacts-tag">발볼 질문</span></th><td>${wideAnswers}편</td><td>${cell(wideWide, wideAnswers)}</td><td>${cell(wideGrade, wideAnswers)}</td></tr>`;
  }
  for (const r of rows) {
    body += `<tr><th scope="row">${qLink(r.q.text, r.q.url)}</th><td>${r.total}편</td><td>${cell(r.wide, r.total)}</td><td>${cell(r.grade, r.total)}</td></tr>`;
  }
  const edition = snap?.meta?.edition ?? '';
  const weekStart = snap?.meta?.weekStart ?? '';
  const caption = `GenRank.com ${edition} (${weekStart} 기준) · 답변 원문을 직접 센 값 — 질문 이름을 누르면 GenRank.com 원문 질문으로 가요.`;
  return (
    `<h3 class="qfacts-title">질문별로 직접 세어 본 수치 — 러닝화 질문 ${rows.length}개 · 답변 ${totalAns}편</h3>` +
    `<table class="qfacts-table"><caption>${escapeAttr(caption)}</caption>` +
    `<thead><tr><th scope="col">질문 (GenRank 원문)</th><th scope="col">답변</th><th scope="col">발볼 언급</th><th scope="col">2E·4E 폭 표기</th></tr></thead>` +
    `<tbody>${body}</tbody>` +
    `<tfoot><tr><th scope="row">러닝화 ${rows.length}개 질문 합계</th><td>${totalAns}편</td><td>${cell(totalWide, totalAns)}</td><td>${cell(totalGrade, totalAns)}</td></tr></tfoot>` +
    `</table>` +
    `<p class="qfacts-note">'발볼 언급'은 답변 원문에 '발볼·넓은 사이즈'가 나온 답, '2E·4E 폭 표기'는 2E 또는 4E가 나온 답의 수예요. '발볼 넓은 사람' 질문은 '신발 및 스니커즈' 카테고리에 따로 있어요.</p>`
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
export function syncIndexHtmlMeta(html, snap, prevSnap = null) {
  assertRenderableSnapshot(snap);
  if (prevSnap && answerStatus(prevSnap) !== 'ok') prevSnap = null;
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
  out = replaceMarkedBlock(out, 'answer-fit', buildAnswerFitHtml(snap));
  out = replaceMarkedBlock(out, 'hero-finding', buildHeroFindingHtml(snap, prevSnap));
  out = replaceMarkedBlock(out, 'example-result', buildExampleResultHtml(snap));
  out = replaceMarkedBlock(out, 'question-table', buildQuestionTableHtml(snap));
  return out;
}

export function writeSeoFiles(root = ROOT) {
  const snap = JSON.parse(readFileSync(path.join(root, 'src', 'data', 'snapshot.json'), 'utf8'));
  // data/ 에 쌓인 주간 스냅샷 중 이번 주 바로 전 주를 찾아 첫 화면 발견 한 줄의 2주 변화에 쓴다.
  let prevSnap = null;
  try {
    const dataDir = path.join(root, 'data');
    const weeks = readdirSync(dataDir)
      .filter((name) => /^genrank-.*\.snapshot\.json$/.test(name))
      .map((name) => JSON.parse(readFileSync(path.join(dataDir, name), 'utf8')))
      .filter((s) => s?.meta?.weekStart && snap?.meta?.weekStart && s.meta.weekStart < snap.meta.weekStart)
      .sort((a, b) => (a.meta.weekStart < b.meta.weekStart ? 1 : -1));
    prevSnap = weeks[0] ?? null;
  } catch {
    prevSnap = null;
  }
  const indexPath = path.join(root, 'index.html');
  const indexHtml = readFileSync(indexPath, 'utf8');
  const synced = syncIndexHtmlMeta(indexHtml, snap, prevSnap);
  const pub = path.join(root, 'public');
  mkdirSync(pub, { recursive: true });
  writeFileSync(path.join(pub, 'sitemap.xml'), buildSitemap(snap), 'utf8');
  writeFileSync(path.join(pub, 'robots.txt'), buildRobots(), 'utf8');
  writeFileSync(path.join(pub, 'snapshot-meta.json'), buildSnapshotMeta(snap), 'utf8');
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
