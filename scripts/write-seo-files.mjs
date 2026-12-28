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
import { SITE_URL, WIDTH_LANDING_PAGES, brandPageUrl, buildSiteDescription, majorBrandRows, wideOptionStats, widthPageUrl } from './lib/page-meta.mjs';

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
            ? `AI ${snap.panel?.length ?? snap.models?.[0]?.aiTotal ?? 6}곳이 언급한 러닝화 ${stats.total}개 중 발볼 넓은 사이즈 확인 모델 필터`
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
