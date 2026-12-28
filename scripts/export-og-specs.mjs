#!/usr/bin/env node
/**
 * 주소별 공유 그림(og:image) 사양을 스냅샷에서 만든다.
 *   - scripts/.og-specs.json          : scripts/make-page-og.py 가 읽는 그림 사양(제목·한 줄·측정 주)
 *   - scripts/page-og-manifest.json   : canonical 주소 → public/og/<파일> 매핑
 *   - scripts/og-manifest.json        : 앱(main.ts)이 화면 안 이동 때 og:image를 바꾸는 매핑(canonical → 절대 URL)
 *
 * 그림 파일 자체는 scripts/make-page-og.py 가 public/og/ 에 만든다(커밋해서 배포에 함께 실린다).
 * 새 주에서 확인표에 없는 페이지가 생기면 매니페스트에 없으므로 루트 og-image.png로 폴백한다.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EVIDENCE_COUNT_LABELS,
  SITE_URL,
  WIDTH_LANDING_PAGES,
  brandPageUrl,
  evidenceCountsForGrade,
  evidenceViewOf,
  majorBrandRows,
  modelsForGrade,
  optionTierPhrase,
  sizeRangeLabel,
  widthPageUrl,
} from './lib/page-meta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'src', 'data', 'snapshot.json');
const SPECS = path.join(ROOT, 'scripts', '.og-specs.json');
const MANIFEST = path.join(ROOT, 'scripts', 'page-og-manifest.json');
const APP_MANIFEST = path.join(ROOT, 'scripts', 'og-manifest.json');

function hashOf(value) {
  return createHash('sha1').update(String(value)).digest('hex').slice(0, 10);
}
function fileFor(kind, key) {
  if (kind === 'w') return `w-${key}.png`;
  return `${kind}-${hashOf(key)}.png`;
}
function modelPath(entitySlug) {
  return `${SITE_URL}model/${encodeURIComponent(entitySlug)}/`;
}
function questionPath(slug) {
  return `${SITE_URL}question/${encodeURIComponent(slug)}/`;
}

function weekFoot(snapshot) {
  const m = snapshot.meta ?? {};
  return `출처: GenRank.com · ${m.edition ?? ''} (${m.weekStart ?? ''} 기준) · 방법론 ${m.methodologyVersion ?? ''}`;
}

function modelWideLine(model) {
  const options = (model.wide?.options ?? []).map((o) => String(o ?? '').trim()).filter(Boolean);
  if (options.length === 0) return '발볼 넓은 사이즈 없음·확인 못 함';
  const range = sizeRangeLabel(model.wide);
  const phrase = optionTierPhrase(model.wide, 'men');
  const tier = evidenceViewOf(model.wide, 'men', 'wide').tierLabel;
  return `발볼 넓은 사이즈 ${options.join('·')}${range ? ` (${range})` : ''} · ${phrase ?? tier}`;
}

function breakdownLine(c) {
  const parts = [
    `${EVIDENCE_COUNT_LABELS.official} ${c.official ?? 0}`,
    `${EVIDENCE_COUNT_LABELS.retailer} ${c.retailer ?? 0}`,
    `${EVIDENCE_COUNT_LABELS.past_record} ${c.past_record ?? c.pastRecord ?? 0}`,
    `${EVIDENCE_COUNT_LABELS.unconfirmed} ${c.unconfirmed ?? 0}`,
    `${EVIDENCE_COUNT_LABELS.none} ${c.none ?? 0}`,
  ];
  if ((c.otherWide ?? 0) > 0) parts.push(`다른 폭 옵션만 ${c.otherWide}`);
  return parts.join(' · ');
}

export function buildOgSpecs(snapshot) {
  const specs = [];
  const manifest = {};
  const week = snapshot.meta?.weekStart ?? '';
  const total = (snapshot.models ?? []).length;
  const foot = weekFoot(snapshot);

  for (const model of snapshot.models ?? []) {
    const slug = model.entitySlug ?? model.id;
    const canonical = modelPath(slug);
    const file = fileFor('m', slug);
    manifest[canonical] = file;
    specs.push({
      kind: 'model',
      file,
      path: `/widefit/model/${encodeURIComponent(slug)}/`,
      overline: '모델 전용 페이지 · 한치수',
      title: model.name,
      line1: modelWideLine(model),
      line2: `${model.brand} · AI 추천 ${model.aiCount}회${model.bestRank != null ? ` · 최고 ${model.bestRank}위` : ''}`,
      foot,
    });
  }

  const roleLabel = (q) => (q.role === 'wide' ? '발볼 질문' : q.role === 'gear' ? '장비 질문' : '러닝화 질문');
  for (const q of snapshot.questions ?? []) {
    const slug = q.slug ?? q.id;
    if (!slug) continue;
    const canonical = questionPath(slug);
    const file = fileFor('q', slug);
    manifest[canonical] = file;
    const related = (snapshot.models ?? []).filter((m) =>
      (m.appearances ?? []).some((a) => a.questionId === q.id || a.questionId === slug),
    ).length;
    specs.push({
      kind: 'question',
      file,
      path: `/widefit/question/${encodeURIComponent(slug)}/`,
      overline: `${roleLabel(q)} · GenRank.com 질문`,
      title: q.text,
      line1: `답변 ${q.responsesTotal}편 · 발볼 관련 언급 ${q.wideMentionResponses}편`,
      line2: `답변에 나온 러닝화 모델 ${related}개 · 측정 주 ${week}`,
      foot,
    });
  }

  for (const def of WIDTH_LANDING_PAGES) {
    const list = modelsForGrade(snapshot.models ?? [], 'men', def.grade);
    const c = evidenceCountsForGrade(snapshot.models ?? [], 'men', def.grade);
    const canonical = widthPageUrl(def.key);
    const file = fileFor('w', def.key);
    manifest[canonical] = file;
    specs.push({
      kind: 'width',
      file,
      path: `/widefit/width/${def.key}/`,
      overline: `발볼 등급 · 남성 ${def.code}(${def.name})`,
      title: `${def.code}(${def.name}) 러닝화 ${list.length}개`,
      line1: `발볼 넓은 사이즈가 확인된 모델 ${list.length}개 · ${breakdownLine(c)}`,
      line2: `AI가 추천한 러닝화 ${total}개 중 · 측정 주 ${week}`,
      foot,
    });
  }

  for (const row of majorBrandRows(snapshot)) {
    const canonical = brandPageUrl(row.slug);
    const file = fileFor('b', row.slug);
    manifest[canonical] = file;
    specs.push({
      kind: 'brand',
      file,
      path: `/widefit/brand/${encodeURIComponent(row.slug)}/`,
      overline: '브랜드별 발볼 사각지대 · 한치수',
      title: `${row.brand} 러닝화 — 발볼 넓은 사이즈 확인 ${row.confirmed}/${row.total} (${row.pct}%)`,
      line1: breakdownLine({ ...row, otherWide: row.otherWide ?? 0 }),
      line2: `AI가 추천한 러닝화 ${total}개 안에서 · 남성 2E 기준 · 측정 주 ${week}`,
      foot,
    });
  }
  return { specs, manifest };
}

function main() {
  const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
  const { specs, manifest } = buildOgSpecs(snapshot);
  mkdirSync(path.join(ROOT, 'scripts'), { recursive: true });
  writeFileSync(SPECS, JSON.stringify(specs, null, 2) + '\n', 'utf8');
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  // 앱이 쓰는 매핑 — 화면 안 이동 때 og:image·twitter:image를 주소별 그림으로 바꾼다.
  const appManifest = {};
  for (const [canonical, file] of Object.entries(manifest)) {
    appManifest[canonical] = `${SITE_URL}og/${file}`;
  }
  writeFileSync(APP_MANIFEST, JSON.stringify(appManifest, null, 2) + '\n', 'utf8');
  console.log(`주소별 og:image 사양 ${specs.length}개 → scripts/.og-specs.json · scripts/page-og-manifest.json · scripts/og-manifest.json`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
