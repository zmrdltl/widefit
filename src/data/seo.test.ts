import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import liveJson from './snapshot.json';
import type { Snapshot } from './types';
import { buildRobots, buildSitemap, buildSnapshotMeta, SITE_URL } from '../../scripts/write-seo-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const live = liveJson as unknown as Snapshot;
const pub = (name: string) => readFileSync(path.join(ROOT, 'public', name), 'utf8');
const pubBytes = (name: string) => readFileSync(path.join(ROOT, 'public', name));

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

  it('sitemap.xml — 첫 화면 + 모델 28개(?model=) + 질문 8개(?question=) = 37개 주소', () => {
    const sitemap = pub('sitemap.xml');
    expect(sitemap).toBe(buildSitemap(live));
    expect(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBe(1 + live.models.length + live.questions.length);
    expect(locs[0]).toBe(SITE_URL);
    for (const m of live.models) {
      expect(locs).toContain(`${SITE_URL}?model=${encodeURIComponent(m.entitySlug ?? m.id)}`);
    }
    for (const q of live.questions) {
      expect(locs).toContain(`${SITE_URL}?question=${encodeURIComponent(q.slug ?? q.id)}`);
    }
    expect(sitemap).toContain('<lastmod>2026-12-25</lastmod>');
  });

  it('snapshot-meta.json — 스냅샷의 측정 주와 같다(새 주 확인용)', () => {
    const text = pub('snapshot-meta.json');
    expect(text).toBe(buildSnapshotMeta(live));
    const meta = JSON.parse(text) as Record<string, unknown>;
    expect(meta.edition).toBe(live.meta.edition);
    expect(meta.weekStart).toBe('2026-12-20');
    expect(meta.weekLabel).toBe(live.meta.weekLabel);
    expect(meta.modelCount).toBe(live.models.length);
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

describe('index.html — 검색·공유 메타', () => {
  it('canonical · og:image(절대 주소, 1200×630) · twitter:card · og:url', () => {
    expect(html).toContain(`<link rel="canonical" href="${SITE_URL}"`);
    expect(html).toContain(`<meta property="og:url" content="${SITE_URL}"`);
    expect(html).toContain(`<meta property="og:image" content="${SITE_URL}og-image.png"`);
    expect(html).toContain('<meta property="og:image:width" content="1200"');
    expect(html).toContain('<meta property="og:image:height" content="630"');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image"');
    expect(html).toContain(`<meta name="twitter:image" content="${SITE_URL}og-image.png"`);
    expect(html).toContain('<meta name="robots" content="index,follow"');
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
  });

  it('첫 HTML에 GenRank.com 질문·카테고리 직행 링크가 있다(스크립트 없이도 보임)', () => {
    const links = [...html.matchAll(/href="(https:\/\/www\.genrank\.com\/ko-kr\/[^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThanOrEqual(10);
    for (const q of live.questions) {
      expect(links).toContain(q.url);
    }
    expect(links).toContain('https://www.genrank.com/ko-kr/c/products-sports-running');
    expect(links).toContain('https://www.genrank.com/ko-kr/c/products-fashion-shoes');
  });

  it('첫 화면에 바로 쓰는 버튼(내 발 재기 시작 · 데모 사진으로 바로 해보기)과 다시 오기 링크가 있다', () => {
    const hero = html.slice(html.indexOf('<div class="hero">'), html.indexOf('</header>'));
    expect(hero).toContain('내 발 재기 시작');
    expect(hero).toContain('data-act="hero-demo"');
    expect(hero).toContain('데모 사진으로 바로 해보기');
    expect(hero).toContain('href="#revisit"');
  });
});
