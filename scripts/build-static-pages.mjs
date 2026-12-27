#!/usr/bin/env node
/**
 * 빌드 뒤(postbuild) dist/ 안에 모델 28개·질문 8개의 정적 HTML을 만든다.
 *   dist/model/<entitySlug>/index.html
 *   dist/question/<slug>/index.html
 *   dist/404.html (없는 slug 안내용 — 루트 앱을 그대로 쓴다)
 *
 * 각 페이지는 dist/index.html(빌드된 루트)을 바탕으로
 *  - 고유 <title>, <meta name="description">, canonical, OG, Twitter, JSON-LD
 *  - 첫 HTML 요약(#route-root 안) — 스크립트 없이도 모델·질문 내용이 읽힌다
 * 를 넣는다. 자산 경로는 Vite base('/widefit/') 절대 경로라 하위 폴더에서도 그대로 동작한다.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SITE_URL,
  absenceValueOf,
  buildModelDescription,
  buildModelTitle,
  buildQuestionDescription,
  buildQuestionTitle,
  evidenceViewOf,
  GENRANK_FIXED_SOURCE_NOTE,
  optionTierPhrase,
  sizeRangeLabel,
} from './lib/page-meta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SNAPSHOT = path.join(ROOT, 'src', 'data', 'snapshot.json');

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

/** 정규식 하나가 정확히 한 곳에서 바뀌는지 확인하며 치환한다. */
function replaceOne(html, pattern, replacement, label) {
  const matches = html.match(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`));
  if (!matches || matches.length !== 1) {
    throw new Error(`${label}: 예상한 위치 ${pattern} 가 ${matches ? matches.length : 0}곳이라 정적 페이지를 만들 수 없어요.`);
  }
  return html.replace(pattern, () => replacement);
}

function applyHead(html, { title, description, canonical, jsonLd, robots }) {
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

function webPageGraph({ title, description, canonical, about }) {
  const page = {
    '@type': 'WebPage',
    name: title,
    description,
    url: canonical,
    inLanguage: 'ko',
    isPartOf: { '@type': 'WebSite', name: '한치수', alternateName: 'widefit', url: SITE_URL },
  };
  if (about) page.about = about;
  return { '@context': 'https://schema.org', '@graph': [page] };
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
  const metaText = `${model.brand} · AI ${model.aiTotal}곳 중 ${model.aiCount}곳 언급${model.bestRank != null ? ` · 최고 ${model.bestRank}위` : ''} · 질문 ${model.appearances?.length ?? 0}개 답변에서 언급`;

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

export function renderModelPage(rootHtml, model, snapshot) {
  const slug = model.entitySlug ?? model.id;
  const canonical = modelCanonical(slug);
  const title = buildModelTitle(model);
  const description = buildModelDescription(model, snapshot);
  const jsonLd = webPageGraph({
    title,
    description,
    canonical,
    about: { '@type': 'Product', name: model.name, brand: { '@type': 'Brand', name: model.brand }, url: model.url },
  });
  jsonLd['@graph'].push(breadcrumb(model.name, canonical));
  return injectSummary(applyHead(rootHtml, { title, description, canonical, jsonLd }), modelSummaryHtml(model, snapshot));
}

export function renderQuestionPage(rootHtml, question, snapshot) {
  const slug = question.slug ?? question.id;
  const canonical = questionCanonical(slug);
  const title = buildQuestionTitle(question);
  const description = buildQuestionDescription(question);
  const jsonLd = webPageGraph({ title, description, canonical });
  jsonLd['@graph'].push(breadcrumb(question.text, canonical));
  return injectSummary(applyHead(rootHtml, { title, description, canonical, jsonLd }), questionSummaryHtml(question, snapshot));
}

export function renderNotFoundPage(rootHtml) {
  return replaceOne(rootHtml, /<meta name="robots" content="[^"]*" \/>/, '<meta name="robots" content="noindex" />', 'robots');
}

export function buildStaticPages(distDir = DIST, snapshotPath = SNAPSHOT) {
  const rootHtml = readFileSync(path.join(distDir, 'index.html'), 'utf8');
  if (!rootHtml.includes('/widefit/assets/')) {
    throw new Error('dist/index.html이 루트 기준 자산 경로(/widefit/assets/)를 쓰지 않아요 — vite base 설정을 확인해 주세요.');
  }
  const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
  for (const dir of ['model', 'question']) {
    const target = path.join(distDir, dir);
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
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
  writeFileSync(path.join(distDir, '404.html'), renderNotFoundPage(rootHtml), 'utf8');
  return { models: (snapshot.models ?? []).length, questions: (snapshot.questions ?? []).length, pages };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = buildStaticPages();
  console.log(`dist/ 정적 페이지 ${res.pages}개 (모델 ${res.models} + 질문 ${res.questions}) · 404.html 생성`);
}
