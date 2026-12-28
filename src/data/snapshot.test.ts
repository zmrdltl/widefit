import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import liveJson from './snapshot.json';
import mockJson from './snapshot.mock.json';
import type { Snapshot } from './types';
import { classifyWidth } from '../lib/grade';
import { measureFromManual } from '../lib/measure';
import {
  filterModelsForFoot,
  footFilterSummary,
  partitionModelsForFoot,
  pickDefaultStoreCardModel,
  rangeRecordCounts,
  sizeRangeBadge,
  sizeRangeLabel,
  sizeRangeStatus,
  wideOptionCounts,
  wideOptionSummary,
  wideSourceTier,
  wideSummary,
  wideTierLabel,
} from '../lib/recommend';
import { buildStoreCard } from '../lib/store-card';
import {
  evidenceAvailabilityNote,
  evidenceRecordLinkText,
  evidenceViewOf,
  resolveOptionEvidence,
} from '../../scripts/lib/page-meta.mjs';

const live = liveJson as unknown as Snapshot;
const mock = mockJson as unknown as Snapshot;

/** 2026-52주(2026-12-20) 기준선 스냅샷에서만 도는 고정 수치 회귀 테스트. 새 주 데이터에서는 건너뛰고 아래 일반 불변조건만 돈다. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

describe.skipIf(!IS_BASELINE_WEEK)('실제 응답 스냅샷 고정 회귀 (2026-52주, snapshot.json, LIVE)', () => {
  it('출처·측정 주·모드가 실데이터로 표시된다', () => {
    expect(live.meta.mode).toBe('LIVE');
    expect(live.meta.mockLabel).toBeNull();
    expect(live.meta.source).toBe('GenRank.com');
    expect(live.meta.weekStart).toBe('2026-12-20');
    expect(live.meta.weekLabel).toBe('2026년 12월 20일 주');
    expect(live.meta.edition).toBe('2026-52주');
    expect(live.meta.methodologyVersion).toBe('7.2');
    expect(live.meta.fetchedAt).toMatch(/^2026-12-25T/);
  });

  it('스냅샷 어디에도 비밀값·금지 문자열이 없다', () => {
    const text = JSON.stringify(live).toLowerCase();
    expect(text).not.toContain('grk_');
    expect(text).not.toContain('authorization');
  });

  it('질문 8개: 러닝화 6 · 장비 1 · 발볼 1', () => {
    expect(live.questions.length).toBe(8);
    const roles = live.questions.map((q) => q.role);
    expect(roles.filter((r) => r === 'shoe').length).toBe(6);
    expect(roles.filter((r) => r === 'gear').length).toBe(1);
    expect(roles.filter((r) => r === 'wide').length).toBe(1);
    for (const q of live.questions) {
      expect(q.url.startsWith('https://www.genrank.com/ko-kr/q/')).toBe(true);
      expect(q.slug).toBeTruthy();
    }
  });

  it('모델 목록은 AI 호명 수 내림차순이고 GenRank 브랜드 페이지로 연결된다', () => {
    expect(live.models.length).toBeGreaterThanOrEqual(20);
    let prev = Number.POSITIVE_INFINITY;
    for (const m of live.models) {
      expect(m.aiCount).toBeLessThanOrEqual(prev);
      prev = m.aiCount;
      expect(m.aiTotal).toBe(6);
      expect(m.aiCount).toBeGreaterThanOrEqual(2);
      expect(m.url.startsWith('https://www.genrank.com/ko-kr/e/')).toBe(true);
    }
  });

  it('와이드 옵션은 확인한 모델만 verified 이고 근거 URL을 갖는다', () => {
    const verified = live.models.filter((m) => m.wide.verified);
    expect(verified.length).toBeGreaterThanOrEqual(10);
    for (const m of verified) {
      expect(m.wide.sourceUrl).toMatch(/^https:\/\//);
      expect(m.wide.checkedAt).toBe('2026-12-26');
    }
    expect(verified.some((m) => m.wide.options.length > 0)).toBe(true);
    expect(verified.some((m) => m.wide.options.length === 0)).toBe(true);
    expect(live.models.some((m) => !m.wide.verified && m.wide.options.length === 0)).toBe(true);
  });

  it('근거 링크 상태·입증 범위 — 운영 종료 안내 1 · 접근 차단 2 · 응답 시간 초과 1, 옵션이 있는 13개에 범위 메모, 16/4/8 집계는 그대로', () => {
    const known = new Set(['ok', 'closed', 'blocked', 'timeout']);
    for (const m of live.models) {
      if (m.wide.linkStatus != null) {
        expect(known.has(m.wide.linkStatus)).toBe(true);
        expect(m.wide.linkStatus).not.toBe('ok');
        expect(m.wide.sourceUrl).toMatch(/^https:\/\//);
      }
    }
    expect(live.models.filter((m) => m.wide.linkStatus === 'closed').map((m) => m.entitySlug)).toEqual(['호카-본디-9']);
    expect(live.models.filter((m) => m.wide.linkStatus === 'blocked').map((m) => m.entitySlug).sort()).toEqual(
      ['adidas-adizero-evo-sl-2', '아디다스-아디오스-프로-4'].sort(),
    );
    expect(live.models.filter((m) => m.wide.linkStatus === 'timeout').map((m) => m.entitySlug)).toEqual(['뉴발란스-퓨어셀-레벨-v4']);
    // 주석 보강 뒤에도 출처 등급 집계는 바꾸지 않는다
    expect(live.models.filter((m) => m.wide.verified && m.wide.sourceKind === 'manufacturer').length).toBe(16);
    expect(live.models.filter((m) => m.wide.verified && m.wide.sourceKind === 'third_party').length).toBe(4);
    expect(live.models.filter((m) => !m.wide.verified).length).toBe(8);
    // 옵션이 있는 모델에는 범위 메모가 있고, 옵션이 없으면 범위 메모도 없다
    for (const m of live.models) {
      const hasScope = typeof m.wide.evidenceScope === 'string' && m.wide.evidenceScope.length > 0;
      expect(hasScope).toBe(m.wide.options.some((o) => o.trim().length > 0));
    }
    // 원본 확인표(data/wide-options.json)와 스냅샷의 링크 상태·범위·메모가 같다
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const audit = JSON.parse(readFileSync(path.join(root, 'data', 'wide-options.json'), 'utf8')) as {
      models: Record<string, { linkStatus?: string; evidenceScope?: string; note?: string }>;
    };
    for (const m of live.models) {
      const rec = audit.models[m.entitySlug as string];
      expect(rec).toBeDefined();
      expect(rec?.linkStatus ?? null).toBe(m.wide.linkStatus ?? null);
      expect(rec?.evidenceScope ?? null).toBe(m.wide.evidenceScope ?? null);
      expect(rec?.note ?? null).toBe(m.wide.note ?? null);
    }
  });

  it('2026-12-26 전수 검증·출처 3단계: 제조사 공식 16 · 제3자 참고 4 · 확인 못 함 8 (별칭 1건 제외 28개)', () => {
    expect(live.models.length).toBe(28);
    // 같은 모델 별칭(뉴발란스 프레시폼 1080 v15)은 추천 목록에서 제외한다
    expect(live.models.some((m) => m.entitySlug === '뉴발란스-프레시폼-1080-v15')).toBe(false);
    // 1080 일반 계열은 v15로 단정하지 않고 확인 못 함으로 따로 남긴다
    const series1080 = live.models.find((m) => m.entitySlug === 'new-balance-fresh-foam-x-1080-시리즈');
    expect(series1080?.wide.verified).toBe(false);
    expect(series1080?.wide.options).toEqual([]);

    // 엔티티 slug 중복 0건
    expect(new Set(live.models.map((m) => m.entitySlug)).size).toBe(live.models.length);

    const manufacturer = live.models.filter((m) => m.wide.verified && m.wide.sourceKind === 'manufacturer');
    const thirdParty = live.models.filter((m) => m.wide.verified && m.wide.sourceKind === 'third_party');
    const unverified = live.models.filter((m) => !m.wide.verified);
    expect(manufacturer.length).toBe(16);
    expect(thirdParty.length).toBe(4);
    expect(unverified.length).toBe(8);

    // 와이드 있음 13 (제조사 공식 9 · 제3자 참고 4) / 와이드 없음(제조사 공식) 7 / 확인 못 함 8
    expect(manufacturer.filter((m) => m.wide.options.length > 0).length).toBe(9);
    expect(thirdParty.every((m) => m.wide.options.length > 0)).toBe(true);
    expect(manufacturer.filter((m) => m.wide.options.length === 0).length).toBe(7);
    expect(live.models.filter((m) => m.wide.options.length > 0).length).toBe(13);

    // 제3자 참고 4행 — 판매처·리셀·기사 출처
    expect(thirdParty.map((m) => m.entitySlug).sort()).toEqual(
      ['adidas-supernova-rise-3', '뉴발란스-퓨어셀-레벨-v4', '호카-가비오타-6', '호카-클리프턴'].sort(),
    );

    // 확인 못 함 8행 — 기존 5 + 비제조사 출처라 제조사 공식 부재 근거가 없던 '와이드 없음' 3행
    expect(unverified.map((m) => m.entitySlug).sort()).toEqual(
      [
        'new-balance-480-general-model',
        'new-balance-fresh-foam-x-1080-시리즈',
        '나이키-페가수스-시리즈',
        '노스랜드-카본-마라톤화',
        '아식스-젤-님버스',
        '아디다스-아디제로-드롭셋-프로',
        'nike-alphafly-3-2',
        '온-클라우드-x4',
      ].sort(),
    );
    for (const m of unverified) {
      expect(m.wide.options).toEqual([]);
      expect(m.wide.sourceKind).toBe('none');
    }

    // 4E(아주 넓음) 필터 결과 5행 — 중복 행 0건(행 수 = 고유 모델 수)
    const fourE = filterModelsForFoot(live.models, { sex: 'men', grade: 'extraWide' });
    expect(fourE.length).toBe(5);
    expect(new Set(fourE.map((m) => m.entitySlug)).size).toBe(5);
    expect(fourE.filter((m) => m.wide.sourceKind === 'manufacturer').length).toBe(4);
    expect(fourE.filter((m) => m.wide.sourceKind === 'third_party').length).toBe(1);
    // 2E(넓음) 필터 결과 13행
    expect(filterModelsForFoot(live.models, { sex: 'men', grade: 'wide' }).length).toBe(13);
  });

  it('회귀: 발볼 필터 엣지케이스 — 여성 2E / 남성 320mm / 보통 폭', () => {
    // 남성 270/118 → 4E. 요청 270mm가 확인 범위 안이거나 미확인인 5행 유지(중복 0).
    const men270 = classifyWidth(270, 118, 'men');
    expect(men270.gradeCode).toBe('4E');
    const part270 = partitionModelsForFoot(live.models, { sex: men270.sex, grade: men270.grade, requestedSizeMm: 270 });
    expect(part270.recommended.length).toBe(5);
    expect(new Set(part270.recommended.map((m) => m.entitySlug)).size).toBe(5);
    expect(part270.outOfRange).toEqual([]);

    // 남성 320/118 → 4E. 확인 최대 300mm(1080 v15)·295mm(젤 님버스 28)는 추천에서 분리.
    const men320 = classifyWidth(320, 118, 'men');
    expect(men320.gradeCode).toBe('4E');
    expect(men320.chartClamped).toBe('over');
    const part320 = partitionModelsForFoot(live.models, { sex: men320.sex, grade: men320.grade, requestedSizeMm: 320 });
    expect(part320.recommended.map((m) => m.name).sort()).toEqual(
      ['나이키 페가수스 41', '호카 본디 9', '호카 가비오타 6'].sort(),
    );
    expect(part320.outOfRange.map((m) => m.name).sort()).toEqual(['뉴발란스 1080 v15', '아식스 젤 님버스 28'].sort());
    expect(part320.recommended.every((m) => m.wide.sizesMaxMm == null || m.wide.sizesMaxMm >= 320)).toBe(true);

    // 여성 250/95 → 여성 차트 2E(아주 넓음). 남성 4E 모델을 추천하지 않고 보류한다.
    const women250 = classifyWidth(250, 95, 'women');
    expect(women250.grade).toBe('extraWide');
    expect(women250.gradeCode).toBe('2E');
    expect(women250.label).toBe('여성 2E · 아주 넓음');
    const partWomen = partitionModelsForFoot(live.models, {
      sex: women250.sex,
      grade: women250.grade,
      requestedSizeMm: 250,
    });
    expect(partWomen.womenWideUnverified).toBe(true);
    expect(partWomen.recommended).toEqual([]);
    expect(partWomen.outOfRange).toEqual([]);

    // 보통 폭(남성 270/104 → D)은 필터가 좁히지 않고 전체 표시 기준임을 알린다.
    const standard = classifyWidth(270, 104, 'men');
    expect(standard.grade).toBe('standard');
    const partStandard = partitionModelsForFoot(live.models, {
      sex: standard.sex,
      grade: standard.grade,
      requestedSizeMm: 270,
    });
    expect(partStandard.allWidthBasis).toBe(true);
    expect(partStandard.recommended.length).toBe(28);
    expect(partStandard.outOfRange).toEqual([]);
  });

  it('옵션별 사이즈 범위 회귀: 남 250/118(4E)은 1080 v15 제외, 남 255/118(4E)은 1080 v15 포함', () => {
    const nb = live.models.find((m) => m.entitySlug === '뉴발란스-1080-v15');
    expect(nb?.wide.optionRanges).toEqual({
      '2E': { minMm: 250, maxMm: 300 },
      '4E': { minMm: 255, maxMm: 300 },
    });
    const asics = live.models.find((m) => m.entitySlug === '아식스-젤-님버스-28');
    expect(asics?.wide.optionRanges).toEqual({
      '2E': { minMm: 250, maxMm: 290 },
      '4E': { minMm: 250, maxMm: 295 },
    });

    // 남 250/118 → 4E · 아주 넓음. 1080 v15의 4E 최소 255mm보다 250mm가 작아 확인 범위 미달로 제외된다.
    const at250 = classifyWidth(250, 118, 'men');
    expect(at250.grade).toBe('extraWide');
    expect(at250.gradeCode).toBe('4E');
    const part250 = partitionModelsForFoot(live.models, { sex: at250.sex, grade: at250.grade, requestedSizeMm: 250 });
    expect(part250.outOfRange.map((m) => m.name)).toEqual(['뉴발란스 1080 v15']);
    expect(part250.recommended.map((m) => m.name).sort()).toEqual(
      ['나이키 페가수스 41', '호카 본디 9', '아식스 젤 님버스 28', '호카 가비오타 6'].sort(),
    );
    expect(part250.recommended.some((m) => m.entitySlug === '뉴발란스-1080-v15')).toBe(false);
    expect(part250.recommended.every((m) => m.wide.sizesMinMm == null || m.wide.sizesMinMm <= 250)).toBe(true);
    // 4E 250~295인 젤 님버스 28은 범위 안에 남는다
    expect(part250.recommended.some((m) => m.name === '아식스 젤 님버스 28')).toBe(true);

    // 남 255/118 → 4E · 아주 넓음. 1080 v15의 4E 255mm가 범위 안에 들어와 추천된다.
    const at255 = classifyWidth(255, 118, 'men');
    expect(at255.grade).toBe('extraWide');
    expect(at255.gradeCode).toBe('4E');
    const part255 = partitionModelsForFoot(live.models, { sex: at255.sex, grade: at255.grade, requestedSizeMm: 255 });
    expect(part255.outOfRange).toEqual([]);
    expect(part255.recommended.map((m) => m.name).sort()).toEqual(
      ['나이키 페가수스 41', '호카 본디 9', '뉴발란스 1080 v15', '아식스 젤 님버스 28', '호카 가비오타 6'].sort(),
    );
    const nb255 = part255.recommended.find((m) => m.entitySlug === '뉴발란스-1080-v15');
    expect(nb255?.wide.optionRanges?.['4E']).toEqual({ minMm: 255, maxMm: 300 });
  });

  it('매장 카드 기본 선택 회귀: 확인 범위 안 모델이 있으면 그 모델을, 없으면 첫 후보를 고른다', () => {
    // 남 250/118(4E) — 확인 범위 안은 아식스 젤 님버스 28 하나. 페가수스 41(미확인)이 목록 첫 행이어도 님버스 28을 고른다.
    const at250 = classifyWidth(250, 118, 'men');
    const part250 = partitionModelsForFoot(live.models, { sex: at250.sex, grade: at250.grade, requestedSizeMm: 250 });
    expect(part250.recommended[0]?.name).not.toBe('아식스 젤 님버스 28');
    expect(pickDefaultStoreCardModel(part250.recommended, 250, at250.grade)?.name).toBe('아식스 젤 님버스 28');

    // 남 270/118(4E) — 확인 범위 안 2개(1080 v15·젤 님버스 28) 중 목록 순서가 앞선 1080 v15
    const at270 = classifyWidth(270, 118, 'men');
    const part270 = partitionModelsForFoot(live.models, { sex: at270.sex, grade: at270.grade, requestedSizeMm: 270 });
    expect(pickDefaultStoreCardModel(part270.recommended, 270, at270.grade)?.name).toBe('뉴발란스 1080 v15');

    // 남 320/118(4E) — 확인 범위 안 모델이 0개이므로 기존 첫 후보(나이키 페가수스 41)를 그대로 둔다.
    const at320 = classifyWidth(320, 118, 'men');
    const part320 = partitionModelsForFoot(live.models, { sex: at320.sex, grade: at320.grade, requestedSizeMm: 320 });
    expect(pickDefaultStoreCardModel(part320.recommended, 320, at320.grade)?.name).toBe('나이키 페가수스 41');
    expect(pickDefaultStoreCardModel(part320.recommended, 320, at320.grade)?.name).toBe(part320.recommended[0]?.name);
  });

  it('요약 문구 회귀: 320/118·250/118·270/118에서 범위 기록(직접 링크·원문 미확인·과거 기록)과 범위 미확인을 나눠 쓰고 근거 등급을 합산한다', () => {
    const at320 = classifyWidth(320, 118, 'men');
    const part320 = partitionModelsForFoot(live.models, { sex: at320.sex, grade: at320.grade, requestedSizeMm: 320 });
    expect(footFilterSummary({ total: live.models.length, label: at320.label, grade: at320.grade, sex: at320.sex, result: part320 })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발은 3개예요. 320mm 범위 기록은 없고, 범위 미확인 3개는 매장에서 사이즈를 물어봐야 해요. 전체 28개 근거 등급: 제조사 공식 3개 · 판매처 참고 1개 · 과거 확인 1개 · 확인 못 함 10개 · 없음 5개 · 4E 옵션 없음 8개. 확인 범위를 넘는 2개는 아래에 따로 모았어요.',
    );
    expect(rangeRecordCounts(part320.recommended, 320, at320.grade, at320.sex)).toEqual({ direct: 0, missing: 0, past: 0 });

    const at250 = classifyWidth(250, 118, 'men');
    const part250 = partitionModelsForFoot(live.models, { sex: at250.sex, grade: at250.grade, requestedSizeMm: 250 });
    expect(footFilterSummary({ total: live.models.length, label: at250.label, grade: at250.grade, sex: at250.sex, result: part250 })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발은 4개예요. 250mm 범위 기록 1개(직접 링크 1) · 범위 미확인 3개는 매장에서 사이즈를 물어봐야 해요. 전체 28개 근거 등급: 제조사 공식 3개 · 판매처 참고 1개 · 과거 확인 1개 · 확인 못 함 10개 · 없음 5개 · 4E 옵션 없음 8개. 확인 범위를 넘는 1개는 아래에 따로 모았어요.',
    );
    // 250mm/4E 범위 안은 아식스 젤 님버스 28 4E 하나 — 제조사 공식 직접 링크
    expect(rangeRecordCounts(part250.recommended, 250, at250.grade, at250.sex)).toEqual({ direct: 1, missing: 0, past: 0 });

    const at270 = classifyWidth(270, 118, 'men');
    const part270 = partitionModelsForFoot(live.models, { sex: at270.sex, grade: at270.grade, requestedSizeMm: 270 });
    expect(footFilterSummary({ total: live.models.length, label: at270.label, grade: at270.grade, sex: at270.sex, result: part270 })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발은 5개예요. 270mm 범위 기록 2개(직접 링크 2) · 범위 미확인 3개는 매장에서 사이즈를 물어봐야 해요. 전체 28개 근거 등급: 제조사 공식 3개 · 판매처 참고 1개 · 과거 확인 1개 · 확인 못 함 10개 · 없음 5개 · 4E 옵션 없음 8개.',
    );
    // 270mm/4E 범위 안은 1080 v15 4E와 젤 님버스 28 4E(둘 다 공식 링크 직접 링크)
    expect(rangeRecordCounts(part270.recommended, 270, at270.grade, at270.sex)).toEqual({ direct: 2, missing: 0, past: 0 });
  });

  it('요약 문구 회귀: 데모 268/107(남성 2E·넓음) → 270mm 범위 기록 5개(직접 링크 3 · 원문 미확인 1 · 과거 기록 1) · 범위 미확인 8개 + 5버킷 합 28', () => {
    const at268 = classifyWidth(268, 107, 'men');
    expect(at268.grade).toBe('wide');
    expect(at268.label).toBe('2E · 넓음');
    const part = partitionModelsForFoot(live.models, { sex: at268.sex, grade: at268.grade, requestedSizeMm: 270 });
    expect(part.recommended.length).toBe(13);
    expect(part.outOfRange).toEqual([]);
    // 직접 링크 3(ASICS Novablast 6·1080 v15·adidas Supernova Rise 3) · 원문 미확인 1(젤 님버스 28 2E) · 과거 기록 1(레벨 v4 2E 타임아웃) · 범위 미확인 8
    expect(rangeRecordCounts(part.recommended, 270, at268.grade, at268.sex)).toEqual({ direct: 3, missing: 1, past: 1 });
    const summary = footFilterSummary({ total: live.models.length, label: at268.label, grade: at268.grade, sex: at268.sex, result: part });
    expect(summary).toBe(
      '러닝화 28개 중 발볼 넓은 버전(2E)이 나오는 신발은 13개예요. 270mm 범위 기록 5개(직접 링크 3 · 원문 미확인 1 · 과거 기록 1) · 범위 미확인 8개는 매장에서 사이즈를 물어봐야 해요. 전체 28개 근거 등급: 제조사 공식 5개 · 판매처 참고 7개 · 과거 확인 1개 · 확인 못 함 10개 · 없음 5개.',
    );
    // '확인된 건 5개'처럼 실시간 재고·원문 입증으로 과장하지 않는다
    expect(summary).not.toContain('사이즈까지 확인된 건');
    // 남성 270mm/2E 기준 5버킷이 정확히 28로 합산된다.
    const ev = part.evidence;
    expect(ev).toEqual({ official: 5, retailer: 7, past_record: 1, unconfirmed: 10, none: 5, otherWide: 0 });
    expect(ev.official + ev.retailer + ev.past_record + ev.unconfirmed + ev.none + ev.otherWide).toBe(live.models.length);
  });

  it('전체 탭 근거 등급 요약: 제조사 공식 5 · 판매처 참고 7 · 과거 확인 1 · 확인 못 함 10 · 없음 5 (합 28)', () => {
    expect(wideOptionCounts(live.models)).toEqual({ official: 5, retailer: 7, past_record: 1, unconfirmed: 10, none: 5, otherWide: 0 });
    const c = wideOptionCounts(live.models);
    expect(c.official + c.retailer + c.past_record + c.unconfirmed + c.none + c.otherWide).toBe(live.models.length);
    expect(wideOptionSummary(live.models)).toBe(
      '발볼 넓은 사이즈 근거(남성 기준): 제조사 공식 5개 · 판매처 참고 7개 · 과거 확인 1개 · 확인 못 함 10개 · 없음 5개',
    );
  });

  it('옵션·성별 입증 등급(optionTier) — 남성 270mm/2E 추천 13개에서 본디 9·레볼루션 8·님버스 28은 제조사 공식이 아니고, 아디다스 2개는 없음이 아니라 확인 못 함', () => {
    const bySlug = (slug: string) => live.models.find((m) => m.entitySlug === slug)!;
    // 본디 9: 링크 종료 → 과거 확인 · 링크 종료
    expect(bySlug('호카-본디-9').wide.optionTier).toEqual({
      '와이드': { men: 'past_record', women: 'past_record' },
      '엑스트라 와이드': { men: 'past_record' },
    });
    // 레볼루션 8: 여성 와이드만 공식, 남성 와이드는 판매처 참고
    expect(bySlug('나이키-레볼루션-시리즈-8').wide.optionTier).toEqual({
      '와이드': { men: 'retailer', women: 'official' },
    });
    // 젤 님버스 28: 남성 4E만 공식, 2E는 판매처 참고
    expect(bySlug('아식스-젤-님버스-28').wide.optionTier).toEqual({
      '2E': { men: 'retailer' },
      '4E': { men: 'official' },
    });
    // 1080 v15: 남성 2E·4E 공식
    expect(bySlug('뉴발란스-1080-v15').wide.optionTier).toEqual({
      '2E': { men: 'official' },
      '4E': { men: 'official' },
    });
    // 페가수스 41: 와이드 옵션은 판매처 참고, 엑스트라 와이드는 공식 가이드 확인
    expect(bySlug('나이키-페가수스-41').wide.optionTier).toEqual({
      '와이드': { men: 'retailer', women: 'retailer' },
      '엑스트라 와이드': { men: 'official' },
    });
    // 클리프턴: 남성 11 와이드만 판매처 참고 — 여성 등급은 입증 없음
    expect(bySlug('호카-클리프턴').wide.optionTier).toEqual({ '와이드': { men: 'retailer' } });

    // 아디다스 2개(링크 차단 403): 옵션이 없다고 확인한 게 아니라 확인 못 함(링크 차단 403)
    for (const slug of ['아디다스-아디오스-프로-4', 'adidas-adizero-evo-sl-2']) {
      const m = bySlug(slug);
      expect(m.wide.linkStatus).toBe('blocked');
      expect(wideSourceTier(m.wide)).toBe('unconfirmed');
      expect(wideSummary(m.wide, false)).toBe('확인 못 함 (링크 차단 403)');
      expect(m.wide.verified).toBe(true); // 데이터는 그대로 두고 등급으로 분리
      // 근거 메모가 현재 등급(확인 못 함 · 링크 차단 403)과 모순되지 않는다
      expect(m.wide.note).toContain('확인 못 함 (링크 차단 403)');
      expect(m.wide.note).not.toContain('없음으로 수정');
      expect(m.wide.note).not.toContain('SKU 없음');
    }
    // 원본 wide-options.json의 optionTier·optionEvidence와 스냅샷의 값이 같다
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const audit = JSON.parse(readFileSync(path.join(root, 'data', 'wide-options.json'), 'utf8')) as {
      models: Record<string, { optionTier?: Record<string, unknown> | null; optionEvidence?: Record<string, unknown> | null }>;
    };
    for (const m of live.models) {
      expect(audit.models[m.entitySlug as string]?.optionTier ?? null).toEqual(m.wide.optionTier ?? null);
      expect(audit.models[m.entitySlug as string]?.optionEvidence ?? null).toEqual(m.wide.optionEvidence ?? null);
    }

    // 남성 270mm/2E 추천 13개: 옵션·성별 등급별로 나눠지고 13 = 5 + 7 + 1
    const style = classifyWidth(268, 107, 'men');
    const part = partitionModelsForFoot(live.models, { sex: style.sex, grade: style.grade, requestedSizeMm: 270 });
    const tierOf = (slug: string) => wideSourceTier(bySlug(slug).wide, 'men', 'wide');
    expect(part.recommended.length).toBe(13);
    expect(tierOf('호카-본디-9')).toBe('past_record');
    expect(tierOf('나이키-레볼루션-시리즈-8')).toBe('retailer');
    expect(tierOf('아식스-젤-님버스-28')).toBe('retailer');
    expect(tierOf('나이키-페가수스-41')).toBe('retailer');
    expect(tierOf('뉴발란스-1080-v15')).toBe('official');
    expect(part.recommended.filter((m) => wideSourceTier(m.wide, 'men', 'wide') === 'official').length).toBe(5);
    expect(part.recommended.filter((m) => wideSourceTier(m.wide, 'men', 'wide') === 'retailer').length).toBe(7);
    expect(part.recommended.filter((m) => wideSourceTier(m.wide, 'men', 'wide') === 'past_record').length).toBe(1);
    expect(part.recommended.every((m) => wideSourceTier(m.wide, 'men', 'wide') !== 'unconfirmed')).toBe(true);
    // 본디 9·레볼루션 8·님버스 28은 더 이상 '제조사 공식'이 아니다
    expect(wideTierLabel(bySlug('호카-본디-9').wide, false, 'men', 'wide')).toBe('과거 확인 · 링크 종료');
    expect(wideTierLabel(bySlug('나이키-레볼루션-시리즈-8').wide, false, 'men', 'wide')).toBe('판매처 참고');
    expect(wideTierLabel(bySlug('아식스-젤-님버스-28').wide, false, 'men', 'wide')).toBe('판매처 참고');
    // 4E 요청에서는 님버스 28이 제조사 공식
    expect(wideTierLabel(bySlug('아식스-젤-님버스-28').wide, false, 'men', 'extraWide')).toBe('제조사 공식');
  });

  it('발견 문장 통계가 답 원문 집계와 맞는다', () => {
    expect(live.stats).toBeDefined();
    const s = live.stats!;
    expect(s.shoeQuestionCount).toBe(6);
    expect(s.shoeAnswers).toBe(36);
    expect(s.shoeWideAny).toBe(28);
    expect(s.shoeWideGrade).toBe(5);
    expect(s.wideAnswers).toBe(6);
    expect(s.wideGradeMentions).toBe(6);
    expect(s.intersectionCount).toBe(8);
    expect(s.minAiCount).toBe(2);
    expect(s.shoeEntityCount).toBe(150);
    expect(live.unspoken.length).toBe(6);
    expect(live.unspoken.every((f) => f.kind === 'confirmed')).toBe(true);
    expect(live.unspoken.some((f) => /발볼.*질문/.test(f.statement))).toBe(true);
    expect(live.unspoken.some((f) => f.stat === '0개')).toBe(true);
    // 문장은 서술어로 끝나는 완성 문장이다(문구 교정 2026-12-26)
    for (const f of live.unspoken) {
      expect(f.statement.endsWith('.')).toBe(true);
      expect(/[.?]$/.test(f.basis)).toBe(true);
      expect(f.basis).not.toMatch(/ — |집계\(/);
      // 카드 본문은 짧고 자연스러운 해요체 — 딱딱한 ~습니다/입니다/합니다 종결 0건
      expect(f.statement).not.toMatch(/습니다|입니다|합니다/);
      expect(f.basis).not.toMatch(/습니다|입니다|합니다/);
    }
    expect(live.unspoken[0]?.statement).toBe(
      "러닝화 질문 6개에 달린 답변 36편 가운데 28편(78%)이 '발볼'이나 '넓은 사이즈'를 언급했어요.",
    );
  });

  it('인용 출처 요약이 있다 (답변 48편 전부 인용)', () => {
    expect(live.citationSummary).toBeDefined();
    const c = live.citationSummary!;
    expect(c.total).toBe(313);
    expect(c.answersTotal).toBe(48);
    expect(c.answersWithCitations).toBe(48);
    expect(c.distinctDomains).toBeGreaterThan(50);
    expect(c.topDomains[0]?.domain).toBe('product.shopping.naver.com');
    expect(c.types.length).toBeGreaterThanOrEqual(5);
  });

  it('카드 폭 대체 결함 회귀: 270/118(4E) 레벨 v4는 행 배지·말하기·첫 체크·복사문 모두 4E 미확인, 1080 v15는 4E 확인, 2E 요청은 기존 유지', () => {
    const levelV4 = live.models.find((m) => m.entitySlug === '뉴발란스-퓨어셀-레벨-v4')!;
    const nb1080 = live.models.find((m) => m.entitySlug === '뉴발란스-1080-v15')!;
    expect(levelV4).toBeDefined();
    expect(nb1080).toBeDefined();

    const at270 = classifyWidth(270, 118, 'men');
    expect(at270.gradeCode).toBe('4E');

    // 행 배지 — 레벨 v4는 4E 옵션 미확인, 1080 v15는 4E 확인 범위 안
    expect(sizeRangeStatus(levelV4.wide, 270, 'extraWide')).toBe('optionUnconfirmed');
    expect(sizeRangeBadge(levelV4.wide, 270, 'extraWide')).toBe('4E 옵션이 확인되지 않았어요.');
    expect(sizeRangeStatus(nb1080.wide, 270, 'extraWide')).toBe('ok');
    expect(sizeRangeBadge(nb1080.wide, 270, 'extraWide')).toBe('요청 270mm는 확인 범위 안에 있어요.');

    // 말하기·첫 체크·복사문 — 레벨 v4는 4E로 묻고 4E 미확인을 밝힌다
    const levelCard = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 118 }),
      grade: at270,
      model: levelV4,
      alternate: nb1080,
      mock: false,
    });
    expect(levelCard.say).toBe('"뉴발란스 퓨어셀 레벨 v4, 4E 270mm 있나요?"');
    expect(levelCard.checks[0]).toBe(
      '이 모델은 4E 옵션이 확인되지 않았어요. 확인된 옵션은 2E예요. 매장에 4E 270mm 재고가 있는지 물어보세요.',
    );
    expect(levelCard.plainText).toContain('4E 옵션이 확인되지 않았어요. 확인된 옵션은 2E예요.');
    expect(levelCard.plainText).not.toContain('2E 270mm');

    // 대조군 1080 v15 — 기존처럼 4E 270mm 재고를 묻는다
    const nbCard = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 118 }),
      grade: at270,
      model: nb1080,
      alternate: null,
      mock: false,
    });
    expect(nbCard.say).toBe('"뉴발란스 1080 v15, 4E 270mm 있나요?"');
    expect(nbCard.checks[0]).toBe('매장에 4E 270mm 재고가 있나요?');
    expect(nbCard.plainText).not.toContain('4E 옵션이 확인되지 않았어요');

    // 2E 요청(268/107)에서는 레벨 v4를 기존처럼 2E 270mm로 안내한다
    const at268 = classifyWidth(268, 107, 'men');
    expect(at268.gradeCode).toBe('2E');
    const twoECard = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 107 }),
      grade: at268,
      model: levelV4,
      alternate: null,
      mock: false,
    });
    expect(twoECard.say).toBe('"뉴발란스 퓨어셀 레벨 v4, 2E 270mm 있나요?"');
    // 레벨 v4 2E 레코드는 링크 응답 시간 초과 — 확인 범위 안을 재고 보장처럼 말하지 않고 과거 기록·재고 미확인으로 분리
    expect(twoECard.checks[0]).toBe(
      '과거 기록상 2E 270mm 포함(실제 재고 미확인)이에요. 매장에 2E 270mm 재고가 있나요?',
    );
    expect(twoECard.plainText).toContain('매장에 2E 270mm 재고가 있나요?');
    expect(twoECard.evidenceLine).toBe(
      '근거: 판매처 참고 · KREAM 레벨 v4 매물 · 과거 기록상 확인(실제 재고 미확인) · 현재 링크 상태: 응답 시간 초과',
    );

    // '전체' 탭 기본 선택도 4E 미확인 레벨 v4가 아니라 확인된 1080 v15를 고른다
    expect(pickDefaultStoreCardModel(live.models, 270, 'extraWide')?.entitySlug).toBe('뉴발란스-1080-v15');
  });

  it('옵션·성별별 근거 레코드 — 3개 모델 직접 링크 없음/보조 링크 구분과 레벨 v4 2E 270mm 과거 기록 분리, 매장 카드도 같은 레코드를 읽는다', () => {
    const bySlug = (slug: string) => live.models.find((m) => m.entitySlug === slug)!;

    // 3개 모델: 직접 링크 없음 → 참고 근거 원문 미확인 + 정확한 다른 옵션 참고 링크
    expect(evidenceRecordLinkText(resolveOptionEvidence(bySlug('나이키-레볼루션-시리즈-8').wide, '와이드', 'men'))).toBe(
      '참고 근거 원문 미확인',
    );
    expect(evidenceRecordLinkText(resolveOptionEvidence(bySlug('아식스-젤-님버스-28').wide, '2E', 'men'))).toBe(
      '참고 근거 원문 미확인',
    );
    expect(evidenceRecordLinkText(resolveOptionEvidence(bySlug('나이키-페가수스-41').wide, '와이드', 'men'))).toBe(
      '참고 근거 원문 미확인',
    );
    expect(evidenceViewOf(bySlug('나이키-레볼루션-시리즈-8').wide, 'men', 'wide').reference?.text).toBe(
      '다른 옵션 참고: 여성 와이드 공식몰',
    );
    expect(evidenceViewOf(bySlug('아식스-젤-님버스-28').wide, 'men', 'wide').reference?.text).toBe(
      '다른 옵션 참고: 남성 4E 공식몰',
    );
    expect(evidenceViewOf(bySlug('나이키-페가수스-41').wide, 'men', 'wide').reference?.text).toBe(
      '다른 옵션 참고: 엑스트라 와이드 가이드',
    );

    // 남성 270mm/2E에서 레벨 v4 행 배지 — 과거 기록상 포함(실제 재고 미확인), 링크 상태는 별도 문구
    const levelV4 = bySlug('뉴발란스-퓨어셀-레벨-v4');
    expect(sizeRangeStatus(levelV4.wide, 270, 'wide')).toBe('ok');
    expect(sizeRangeBadge(levelV4.wide, 270, 'wide', 'men')).toBe('과거 기록상 270mm 포함(실제 재고 미확인)');
    expect(sizeRangeBadge(levelV4.wide, 270, 'wide', 'men')).not.toContain('확인 범위 안');
    expect(evidenceAvailabilityNote(resolveOptionEvidence(levelV4.wide, '2E', 'men'), 270)).toBe(
      '과거 기록상 270mm 포함(실제 재고 미확인)',
    );
    expect(evidenceViewOf(levelV4.wide, 'men', 'wide').statusLine).toBe('현재 링크 상태: 응답 시간 초과');

    // 대조군: 노바블라스트 6 2E는 정상 링크라 기존처럼 확인 범위 안 문구 유지
    expect(sizeRangeBadge(bySlug('asics-novablast-6-2').wide, 270, 'wide', 'men')).toBe(
      '요청 270mm는 확인 범위 안에 있어요.',
    );

    // 매장 카드 — 레볼루션 8 남성 와이드는 참고 근거 원문 미확인 + 여성 와이드 공식몰을 다른 옵션 참고로만
    const at268 = classifyWidth(268, 107, 'men');
    const rev8Card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 107 }),
      grade: at268,
      model: bySlug('나이키-레볼루션-시리즈-8'),
      alternate: null,
      mock: false,
    });
    expect(rev8Card.evidenceLine).toBe(
      '근거: 판매처 참고 · 참고 근거 원문 미확인 · 다른 옵션 참고: 여성 와이드 공식몰',
    );
    expect(rev8Card.evidenceLine).not.toContain('판매처 참고 링크 보기');
    expect(rev8Card.plainText).toContain('근거: 판매처 참고 · 참고 근거 원문 미확인');

    // 매장 카드 — 님버스 28 남성 2E, 페가수스 41 남성 와이드
    const nimbusCard = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 107 }),
      grade: at268,
      model: bySlug('아식스-젤-님버스-28'),
      alternate: null,
      mock: false,
    });
    expect(nimbusCard.evidenceLine).toBe('근거: 판매처 참고 · 참고 근거 원문 미확인 · 다른 옵션 참고: 남성 4E 공식몰');
    const pegasusCard = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 107 }),
      grade: at268,
      model: bySlug('나이키-페가수스-41'),
      alternate: null,
      mock: false,
    });
    expect(pegasusCard.evidenceLine).toBe(
      '근거: 판매처 참고 · 참고 근거 원문 미확인 · 다른 옵션 참고: 엑스트라 와이드 가이드',
    );

    // 매장 카드 — 노바블라스트 6 2E는 공식 링크
    const nova6Card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 107 }),
      grade: at268,
      model: bySlug('asics-novablast-6-2'),
      alternate: null,
      mock: false,
    });
    expect(nova6Card.checks[0]).toBe('매장에 2E 270mm 재고가 있나요?');
    expect(nova6Card.evidenceLine).toBe('근거: 제조사 공식 · 남성 2E 공식몰');
  });

  it('페가수스 41 270×111(4E) 매장 카드 회귀: 실제 옵션 표시 이름 그대로 엑스트라 와이드로 묻고 사용자 측정 등급(4E · 아주 넓음)은 별도 줄에 남는다', () => {
    const bySlug = (slug: string) => live.models.find((m) => m.entitySlug === slug)!;
    const at270111 = classifyWidth(270, 111, 'men');
    expect(at270111.grade).toBe('extraWide');
    expect(at270111.gradeCode).toBe('4E');
    const pegasus = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 111 }),
      grade: at270111,
      model: bySlug('나이키-페가수스-41'),
      alternate: bySlug('아식스-젤-님버스-28'),
      mock: false,
    });
    expect(pegasus.say).toBe('"나이키 페가수스 41, 엑스트라 와이드 270mm 있나요?"');
    expect(pegasus.fallback).toBe('없으면 "아식스 젤 님버스 28 4E 270mm도 보여주세요."');
    expect(pegasus.measurementLine).toBe('발 270mm · 발볼 111mm · 4E · 아주 넓음');
    expect(pegasus.plainText).toContain('말해 보세요: "나이키 페가수스 41, 엑스트라 와이드 270mm 있나요?"');
    expect(pegasus.say).not.toContain('4E 270mm');

    // 대조군: 실제 4E 표기 모델(젤 님버스 28·1080 v15)은 그대로 4E로 묻는다
    for (const slug of ['아식스-젤-님버스-28', '뉴발란스-1080-v15']) {
      const m = bySlug(slug);
      const c = buildStoreCard({
        measurement: measureFromManual({ lengthMm: 270, widthMm: 111 }),
        grade: at270111,
        model: m,
        alternate: null,
        mock: false,
      });
      expect(c.say).toBe(`"${m.name}, 4E 270mm 있나요?"`);
    }

    // 2E 등급의 페가수스 41은 '와이드'로 묻는다
    const at268 = classifyWidth(268, 107, 'men');
    const pegasus2e = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 107 }),
      grade: at268,
      model: bySlug('나이키-페가수스-41'),
      alternate: null,
      mock: false,
    });
    expect(pegasus2e.say).toBe('"나이키 페가수스 41, 와이드 270mm 있나요?"');
  });

  it('패널·출처 링크가 있다', () => {
    expect(live.panel?.map((p) => p.name)).toContain('GPT-6 Luna');
    expect(live.panel?.length).toBe(6);
    expect(live.sources.some((s) => s.url.includes('/c/products-sports-running'))).toBe(true);
    expect(live.sources.some((s) => s.url.includes('/q/fashion-shoes-best-wide-feet'))).toBe(true);
  });
});

describe('실제 응답 스냅샷 일반 불변조건 (측정 주가 바뀌어도 유지)', () => {
  it('meta: LIVE·GenRank.com·달력 날짜 weekStart(일요일)·YYYY-NN주 edition·필수 필드', () => {
    expect(live.meta.mode).toBe('LIVE');
    expect(live.meta.mockLabel).toBeNull();
    expect(live.meta.source).toBe('GenRank.com');
    const weekStart = live.meta.weekStart;
    expect(weekStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const d = new Date(`${weekStart}T00:00:00Z`);
    expect(Number.isNaN(d.getTime())).toBe(false);
    expect(d.toISOString().slice(0, 10)).toBe(weekStart);
    expect(d.getUTCDay()).toBe(0); // GenRank 측정 주 시작은 일요일
    expect(live.meta.edition).toMatch(/^\d{4}-\d{1,2}주$/);
    expect(live.meta.edition.startsWith(weekStart.slice(0, 4))).toBe(true);
    expect(live.meta.weekLabel.length).toBeGreaterThan(0);
    expect(live.meta.methodologyVersion.length).toBeGreaterThan(0);
    expect(Number.isNaN(new Date(live.meta.fetchedAt).getTime())).toBe(false);
  });

  it('스냅샷 어디에도 비밀값·금지 문자열이 없다', () => {
    const text = JSON.stringify(live).toLowerCase();
    expect(text).not.toContain('grk_');
    expect(text).not.toContain('authorization');
    expect(text).not.toContain('meenseek');
  });

  it('질문: 최소 1개 이상, 역할은 shoe·gear·wide 중 하나이고 GenRank 질문 주소·slug가 있다', () => {
    expect(live.questions.length).toBeGreaterThan(0);
    for (const q of live.questions) {
      expect(['shoe', 'gear', 'wide']).toContain(q.role ?? 'shoe');
      expect(q.url.startsWith('https://www.genrank.com/ko-kr/q/')).toBe(true);
      expect(q.slug).toBeTruthy();
      expect(q.responsesTotal).toBeGreaterThanOrEqual(0);
    }
    expect(live.questions.some((q) => (q.role ?? 'shoe') === 'shoe')).toBe(true);
  });

  it('모델: 엔티티 slug 중복 0건 · AI 호명 수 내림차순 · aiIds 길이 = aiCount · panel 안의 AI만', () => {
    expect(live.models.length).toBeGreaterThan(0);
    expect(new Set(live.models.map((m) => m.entitySlug)).size).toBe(live.models.length);
    const panelIds = new Set((live.panel ?? []).map((p) => p.id));
    const panelCount = live.panel?.length ?? live.models[0]?.aiTotal ?? 6;
    const minAi = live.stats?.minAiCount ?? 2;
    let prev = Number.POSITIVE_INFINITY;
    for (const m of live.models) {
      expect(m.aiCount).toBeLessThanOrEqual(prev);
      prev = m.aiCount;
      expect(m.aiTotal).toBe(panelCount);
      expect(m.aiCount).toBeGreaterThanOrEqual(minAi);
      expect(m.url.startsWith('https://www.genrank.com/ko-kr/e/')).toBe(true);
      expect(Array.isArray(m.aiIds)).toBe(true);
      expect(m.aiIds?.length).toBe(m.aiCount);
      for (const id of m.aiIds ?? []) expect(panelIds.has(id)).toBe(true);
    }
  });

  it('발볼 근거: 확인한 모델은 https 근거 URL·확인일이 있고, 옵션이 있는 모델에는 입증 범위 메모가 있다 · 원본 확인표와 같다', () => {
    const verified = live.models.filter((m) => m.wide.verified);
    expect(verified.length).toBeGreaterThan(0);
    for (const m of verified) {
      expect(m.wide.sourceUrl).toMatch(/^https:\/\//);
      expect(m.wide.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    const knownStatus = new Set(['ok', 'closed', 'blocked', 'timeout']);
    for (const m of live.models) {
      if (m.wide.linkStatus != null) expect(knownStatus.has(m.wide.linkStatus)).toBe(true);
      const hasScope = typeof m.wide.evidenceScope === 'string' && m.wide.evidenceScope.length > 0;
      const hasOptions = m.wide.options.some((o) => o.trim().length > 0);
      // 입증 범위 메모는 옵션이 있는 모델에만 붙는다
      if (hasScope) expect(hasOptions).toBe(true);
      if (hasOptions) expect(hasScope).toBe(true);
    }
    // 원본 확인표(data/wide-options.json)와 스냅샷의 링크 상태·범위·메모·등급이 같다
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const audit = JSON.parse(readFileSync(path.join(root, 'data', 'wide-options.json'), 'utf8')) as {
      models: Record<
        string,
        {
          options?: string[];
          sizesMinMm?: number | null;
          sizesMaxMm?: number | null;
          optionRanges?: unknown;
          linkStatus?: string;
          evidenceScope?: string;
          note?: string;
          optionTier?: unknown;
          optionEvidence?: unknown;
        }
      >;
    };
    for (const m of live.models) {
      const rec = audit.models[m.entitySlug as string];
      if (!rec) {
        // 이번 주에 새로 등장해 아직 확인표에 없는 모델 — 미확인 기본값이어야 한다
        expect(m.wide.verified).toBe(false);
        expect(m.wide.sourceKind).toBe('none');
        expect(m.wide.options.filter((o) => o.trim().length > 0)).toEqual([]);
        expect(m.wide.evidenceScope ?? null).toBeNull();
        expect(m.wide.optionTier ?? null).toBeNull();
        expect(m.wide.optionEvidence ?? null).toBeNull();
        continue;
      }
      expect(rec?.options ?? []).toEqual(m.wide.options);
      expect(rec?.sizesMinMm ?? null).toBe(m.wide.sizesMinMm ?? null);
      expect(rec?.sizesMaxMm ?? null).toBe(m.wide.sizesMaxMm ?? null);
      expect(rec?.optionRanges ?? null).toEqual(m.wide.optionRanges ?? null);
      expect(rec?.linkStatus ?? null).toBe(m.wide.linkStatus ?? null);
      expect(rec?.evidenceScope ?? null).toBe(m.wide.evidenceScope ?? null);
      expect(rec?.note ?? null).toBe(m.wide.note ?? null);
      expect(rec?.optionTier ?? null).toEqual(m.wide.optionTier ?? null);
      expect(rec?.optionEvidence ?? null).toEqual(m.wide.optionEvidence ?? null);
    }
  });

  it('옵션별 범위 회귀: Brooks Adrenaline GTS는 KR 2E 250–300mm만 확인되고 4E 250mm는 범위 미확인이다', () => {
    const brooks = live.models.find((m) => m.entitySlug === 'brooks-adrenaline-gts');
    if (!brooks) return; // 다음 주 추천 목록에서 빠질 수 있어 있을 때만 검사한다
    const wide = brooks.wide;
    expect(wide.options).toEqual(['2E', '4E']);
    // 2E 근거(250~300mm)가 4E로 새지 않도록 공통 범위는 비우고 옵션별 2E 범위만 둔다
    expect(wide.sizesMinMm).toBeNull();
    expect(wide.sizesMaxMm).toBeNull();
    expect(wide.optionRanges).toEqual({ '2E': { minMm: 250, maxMm: 300 } });
    // 2E 250mm는 확인 범위 안, 4E 250mm는 2E 범위를 빌려 오지 않고 미확인
    expect(sizeRangeStatus(wide, 250, 'wide')).toBe('ok');
    expect(sizeRangeBadge(wide, 250, 'wide')).toBe('요청 250mm는 확인 범위 안에 있어요.');
    expect(sizeRangeStatus(wide, 250, 'extraWide')).toBe('unknown');
    expect(sizeRangeBadge(wide, 250, 'extraWide')).toBe('사이즈 범위 확인 못 함');
    expect(sizeRangeLabel(wide)).toBe('2E 250–300mm');
  });

  it('집계 정합: 근거 등급 버킷 합 = 모델 수 · 통계·답변 목록·인용 요약이 서로 맞는다', () => {
    const c = wideOptionCounts(live.models);
    expect(c.official + c.retailer + c.past_record + c.unconfirmed + c.none + c.otherWide).toBe(live.models.length);
    const s = live.stats!;
    expect(s).toBeDefined();
    const shoeQuestions = live.questions.filter((q) => (q.role ?? 'shoe') === 'shoe');
    expect(s.shoeQuestionCount).toBe(shoeQuestions.length);
    expect(s.shoeAnswers).toBe(shoeQuestions.reduce((n, q) => n + q.responsesTotal, 0));
    const wideQuestions = live.questions.filter((q) => q.role === 'wide');
    expect(s.wideAnswers).toBe(wideQuestions.reduce((n, q) => n + q.responsesTotal, 0));
    expect(s.shoeWideAny).toBeLessThanOrEqual(s.shoeAnswers);
    expect(s.shoeWideGrade).toBeLessThanOrEqual(s.shoeWideAny);
    expect(s.minAiCount).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(live.answers)).toBe(true);
    expect((live.answers ?? []).length).toBe(s.shoeAnswers);
    const every = new Set((live.answers ?? []).flatMap((a) => a.modelSlugs));
    expect(every.size).toBe(live.models.length);
    expect(live.unspoken.length).toBeGreaterThan(0);
    for (const f of live.unspoken) {
      expect(f.statement.endsWith('.')).toBe(true);
      expect(/[.?]$/.test(f.basis)).toBe(true);
      expect(f.statement).not.toMatch(/습니다|입니다|합니다/);
      expect(f.basis).not.toMatch(/습니다|입니다|합니다/);
    }
    expect(live.citationSummary).toBeDefined();
    const cs = live.citationSummary!;
    expect(cs.total).toBeGreaterThan(0);
    expect(cs.answersWithCitations).toBeLessThanOrEqual(cs.answersTotal);
    expect(cs.distinctDomains).toBeGreaterThan(0);
    expect(cs.topDomains.length).toBeGreaterThan(0);
    expect(cs.types.length).toBeGreaterThan(0);
  });

  it('옵션 레코드 정합: 옵션이 있는 모든 모델의 optionEvidence 레코드가 tier·링크 계약을 지킨다', () => {
    const tiers = new Set(['official', 'retailer', 'past_record', 'unconfirmed']);
    const optionModels = live.models.filter((m) => m.wide.options.some((o) => o.trim().length > 0));
    expect(optionModels.length).toBeGreaterThan(0);
    for (const m of optionModels) {
      const evidence = m.wide.optionEvidence;
      expect(evidence, m.entitySlug ?? m.id).toBeTruthy();
      for (const opt of m.wide.options) {
        const bySex = evidence![opt];
        expect(bySex, `${m.entitySlug} ${opt}`).toBeTruthy();
        for (const [sexKey, rec] of Object.entries(bySex!)) {
          expect(rec).toBeTruthy();
          expect(tiers.has(rec!.tier)).toBe(true);
          if (rec!.tier === 'official') expect(rec!.url, `${m.entitySlug} ${opt} ${sexKey}`).toMatch(/^https:\/\//);
          if (rec!.url) {
            expect(rec!.label).toBeTruthy();
            expect(evidenceRecordLinkText(rec)).toBe(rec!.label);
          } else {
            expect(evidenceRecordLinkText(rec)).toBe('참고 근거 원문 미확인');
          }
          const tierMap = m.wide.optionTier as unknown as Record<string, Record<string, string>> | null | undefined;
          expect(rec!.tier).toBe(tierMap?.[opt]?.[sexKey] ?? 'unconfirmed');
        }
      }
    }
  });

  it('패널·출처 링크가 있다', () => {
    expect(live.panel?.length).toBeGreaterThan(0);
    expect(live.sources.length).toBeGreaterThan(0);
    expect(live.sources.some((s) => s.url.includes('/c/products-sports-running'))).toBe(true);
    expect(live.sources.some((s) => s.url.includes('/q/fashion-shoes-best-wide-feet'))).toBe(true);
  });
});

describe('샘플 픽스처 (snapshot.mock.json, MOCK)', () => {
  it('MOCK 표기가 있어 화면이 실데이터와 구분한다', () => {
    expect(mock.meta.mode).toBe('MOCK');
    expect(mock.meta.mockLabel).toContain('샘플');
    expect(mock.unspoken.some((f) => f.kind === 'sample')).toBe(true);
    expect(mock.models.length).toBeGreaterThan(0);
  });
});
