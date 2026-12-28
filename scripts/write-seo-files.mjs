#!/usr/bin/env node
/**
 * 빌드 전에 공개 폴더(public/)의 검색·공유 파일을 스냅샷에서 만든다.
 *   - public/sitemap.xml        : 첫 화면 + 발볼 등급 2개(/width/2e/·/width/4e/) + 주요 브랜드(/brand/<slug>/)
 *                                 + 모델 28개(/model/<slug>/) + 질문 8개(/question/<slug>/) 정적 주소
 *   - public/robots.txt         : 전체 허용 + 사이트맵 위치
 *   - public/snapshot-meta.json : 화면이 열릴 때 '더 새 측정 주가 있나' 비교하는 작은 파일
 *
 * 스냅샷(src/data/snapshot.json)이 바뀌면 빌드할 때 같이 갱신된다.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_URL, WIDTH_LANDING_PAGES, brandPageUrl, majorBrandRows, widthPageUrl } from './lib/page-meta.mjs';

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

export function writeSeoFiles(root = ROOT) {
  const snap = JSON.parse(readFileSync(path.join(root, 'src', 'data', 'snapshot.json'), 'utf8'));
  const pub = path.join(root, 'public');
  mkdirSync(pub, { recursive: true });
  writeFileSync(path.join(pub, 'sitemap.xml'), buildSitemap(snap), 'utf8');
  writeFileSync(path.join(pub, 'robots.txt'), buildRobots(), 'utf8');
  writeFileSync(path.join(pub, 'snapshot-meta.json'), buildSnapshotMeta(snap), 'utf8');
  return {
    urls:
      1 +
      WIDTH_LANDING_PAGES.length +
      majorBrandRows(snap).length +
      (snap.models ?? []).length +
      (snap.questions ?? []).length,
    edition: snap.meta?.edition,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = writeSeoFiles(ROOT);
  console.log(`public/robots.txt · sitemap.xml(${res.urls}개 주소) · snapshot-meta.json (${res.edition}) 갱신`);
}
