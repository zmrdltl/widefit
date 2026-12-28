import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { OptionEvidenceRecord, RecommendationModel, Snapshot } from '../data/types';
import {
  effectiveSizeRange,
  evidenceViewOf,
  filterModelsForFoot,
  fitsFoot,
  footFilterSummary,
  gradeCodeFromLabel,
  hasConfirmedWideEvidence,
  hasWideOptionForGrade,
  modelPanelView,
  parseWideOptions,
  partitionModelsForFoot,
  pickDefaultStoreCardModel,
  plainGradeName,
  plainWideOptionLabel,
  rangeRecordCounts,
  sizeRangeBadge,
  sizeRangeLabel,
  sizeRangeStatus,
  sortModels,
  sortModelsConfirmedFirst,
  WIDE_TIER_LABEL,
  wideOptionCounts,
  wideOptionSummary,
  wideShoePhrase,
  wideSourceTier,
  wideSummary,
  wideTierLabel,
} from './recommend';

function makeModel(partial: Partial<RecommendationModel> & { id: string; name: string }): RecommendationModel {
  return {
    brand: '',
    entitySlug: null,
    url: 'https://www.genrank.com/ko-kr/c/products-sports-running',
    aiCount: 1,
    aiTotal: 6,
    bestRank: 1,
    appearances: [],
    wide: { options: [], sizesMinMm: null, sizesMaxMm: null, verified: false, sourceUrl: null, checkedAt: null },
    ...partial,
  };
}

describe('parseWideOptions', () => {
  it('2E / 4E 표기', () => {
    expect(parseWideOptions(['2E', '4E'])).toEqual({ has2E: true, has4E: true, hasWide: false });
  });
  it('한국어 와이드 / 엑스트라 와이드', () => {
    expect(parseWideOptions(['와이드', '엑스트라 와이드'])).toEqual({ has2E: false, has4E: true, hasWide: true });
  });
  it('영어 Wide (2E) / Extra Wide (4E)', () => {
    expect(parseWideOptions(['Wide (2E)'])).toEqual({ has2E: true, has4E: false, hasWide: true });
    expect(parseWideOptions(['Extra Wide (4E)'])).toEqual({ has2E: false, has4E: true, hasWide: false });
  });
  it('빈 배열·null', () => {
    expect(parseWideOptions([])).toEqual({ has2E: false, has4E: false, hasWide: false });
    expect(parseWideOptions(null)).toEqual({ has2E: false, has4E: false, hasWide: false });
  });
});

describe('fitsFoot', () => {
  const m2e = makeModel({ id: 'a', name: 'A', wide: { options: ['2E'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null } });
  const m4e = makeModel({ id: 'b', name: 'B', wide: { options: ['4E'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null } });
  const mWide = makeModel({ id: 'c', name: 'C', wide: { options: ['와이드'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null } });
  const mNone = makeModel({ id: 'd', name: 'D' });

  it('남성 wide(2E 등급)에는 2E·4E·와이드 모델이 맞는다', () => {
    expect(fitsFoot(m2e, { sex: 'men', grade: 'wide' })).toBe(true);
    expect(fitsFoot(m4e, { sex: 'men', grade: 'wide' })).toBe(true);
    expect(fitsFoot(mWide, { sex: 'men', grade: 'wide' })).toBe(true);
    expect(fitsFoot(mNone, { sex: 'men', grade: 'wide' })).toBe(false);
  });
  it('남성 extraWide(4E)에는 4E 모델만 맞는다', () => {
    expect(fitsFoot(m4e, { sex: 'men', grade: 'extraWide' })).toBe(true);
    expect(fitsFoot(m2e, { sex: 'men', grade: 'extraWide' })).toBe(false);
    expect(fitsFoot(mWide, { sex: 'men', grade: 'extraWide' })).toBe(false);
  });
  it('여성 wide(D)·extraWide(2E)는 확인된 데이터가 남성 기준이라 자동 추천하지 않는다', () => {
    expect(fitsFoot(m4e, { sex: 'women', grade: 'extraWide' })).toBe(false);
    expect(fitsFoot(m2e, { sex: 'women', grade: 'extraWide' })).toBe(false);
    expect(fitsFoot(mWide, { sex: 'women', grade: 'wide' })).toBe(false);
    expect(fitsFoot(mNone, { sex: 'women', grade: 'wide' })).toBe(false);
  });
  it('standard·narrow·측정 전(null)에는 전부 통과', () => {
    expect(fitsFoot(mNone, { sex: 'men', grade: 'standard' })).toBe(true);
    expect(fitsFoot(mNone, { sex: 'men', grade: 'narrow' })).toBe(true);
    expect(fitsFoot(mNone, { sex: 'women', grade: 'standard' })).toBe(true);
    expect(fitsFoot(mNone, null)).toBe(true);
  });
});

describe('sizeRangeStatus / sizeRangeBadge — 확인 범위 비교', () => {
  const range = { sizesMinMm: 250, sizesMaxMm: 300 };
  const minOnly = { sizesMinMm: 250, sizesMaxMm: null };
  const maxOnly = { sizesMinMm: null, sizesMaxMm: 300 };
  const none = { sizesMinMm: null, sizesMaxMm: null };

  it('범위 안·초과·미만·미확인', () => {
    expect(sizeRangeStatus(range, 270)).toBe('ok');
    expect(sizeRangeStatus(range, 250)).toBe('ok');
    expect(sizeRangeStatus(range, 320)).toBe('above');
    expect(sizeRangeStatus(range, 240)).toBe('below');
    expect(sizeRangeStatus(minOnly, 270)).toBe('ok');
    expect(sizeRangeStatus(minOnly, 240)).toBe('below');
    expect(sizeRangeStatus(maxOnly, 320)).toBe('above');
    expect(sizeRangeStatus(none, 270)).toBe('unknown');
    expect(sizeRangeStatus(range, null)).toBe('unknown');
  });

  it('배지 문구에 확인 최대/최소 mm와 요청 사이즈를 밝힌다', () => {
    expect(sizeRangeBadge(range, 270)).toBe('요청 270mm는 확인 범위 안에 있어요.');
    expect(sizeRangeBadge(range, 320)).toBe('확인 범위 최대 300mm보다 요청 320mm가 커요.');
    expect(sizeRangeBadge(range, 240)).toBe('확인 범위 최소 250mm보다 요청 240mm가 작아요.');
    expect(sizeRangeBadge(none, 320)).toBe('사이즈 범위 확인 못 함');
    expect(sizeRangeBadge(range, null)).toBeNull();
  });

  it('옵션별 범위(optionRanges)가 있으면 등급에 맞는 옵션 범위로 비교한다', () => {
    // 뉴발란스 1080 v15: 2E 250~300mm · 4E 255~300mm
    const wide = {
      options: ['2E', '4E'],
      sizesMinMm: 250,
      sizesMaxMm: 300,
      optionRanges: {
        '2E': { minMm: 250, maxMm: 300 },
        '4E': { minMm: 255, maxMm: 300 },
      },
    };
    expect(effectiveSizeRange(wide, 'extraWide')).toEqual({ minMm: 255, maxMm: 300 });
    expect(effectiveSizeRange(wide, 'wide')).toEqual({ minMm: 250, maxMm: 300 });
    expect(effectiveSizeRange(wide)).toEqual({ minMm: 250, maxMm: 300 });
    expect(sizeRangeStatus(wide, 250, 'extraWide')).toBe('below');
    expect(sizeRangeStatus(wide, 255, 'extraWide')).toBe('ok');
    expect(sizeRangeStatus(wide, 250, 'wide')).toBe('ok');
    expect(sizeRangeBadge(wide, 250, 'extraWide')).toBe('확인 범위 최소 255mm보다 요청 250mm가 작아요.');
    expect(sizeRangeBadge(wide, 255, 'extraWide')).toBe('요청 255mm는 확인 범위 안에 있어요.');
    expect(sizeRangeLabel(wide)).toBe('2E 250–300mm · 4E 255–300mm');
    // 옵션별 범위가 없으면 모델 공통 범위 그대로
    expect(sizeRangeLabel({ options: ['2E', '4E'], sizesMinMm: 250, sizesMaxMm: 300 })).toBe('250–300mm');
    expect(sizeRangeLabel({ options: ['2E'], sizesMinMm: null, sizesMaxMm: null })).toBeNull();
  });

  it('4E 요청인데 모델에 4E 옵션이 없으면 2E 범위로 판정하지 않고 optionUnconfirmed로 표시한다', () => {
    // 뉴발란스 퓨어셀 레벨 v4: 2E 250–300mm(제3자 참고), 4E는 미확인
    const levelV4 = {
      options: ['2E'],
      sizesMinMm: 250,
      sizesMaxMm: 300,
      optionRanges: { '2E': { minMm: 250, maxMm: 300 } },
    };
    expect(hasWideOptionForGrade(levelV4, 'extraWide')).toBe(false);
    expect(effectiveSizeRange(levelV4, 'extraWide')).toEqual({ minMm: null, maxMm: null });
    expect(sizeRangeStatus(levelV4, 270, 'extraWide')).toBe('optionUnconfirmed');
    expect(sizeRangeBadge(levelV4, 270, 'extraWide')).toBe('4E 옵션이 확인되지 않았어요.');

    // 같은 모델이라도 2E(넓음) 요청은 기존처럼 2E 범위로 판정한다
    expect(hasWideOptionForGrade(levelV4, 'wide')).toBe(true);
    expect(effectiveSizeRange(levelV4, 'wide')).toEqual({ minMm: 250, maxMm: 300 });
    expect(sizeRangeStatus(levelV4, 270, 'wide')).toBe('ok');
    expect(sizeRangeBadge(levelV4, 270, 'wide')).toBe('요청 270mm는 확인 범위 안에 있어요.');

    // 대조군 1080 v15: 2E 250–300mm · 4E 255–300mm — 4E 요청은 4E 범위로 판정한다
    const nb1080 = {
      options: ['2E', '4E'],
      sizesMinMm: 250,
      sizesMaxMm: 300,
      optionRanges: { '2E': { minMm: 250, maxMm: 300 }, '4E': { minMm: 255, maxMm: 300 } },
    };
    expect(hasWideOptionForGrade(nb1080, 'extraWide')).toBe(true);
    expect(sizeRangeStatus(nb1080, 270, 'extraWide')).toBe('ok');
    expect(sizeRangeBadge(nb1080, 270, 'extraWide')).toBe('요청 270mm는 확인 범위 안에 있어요.');
    expect(sizeRangeStatus(nb1080, 250, 'extraWide')).toBe('below');
    expect(sizeRangeBadge(nb1080, 250, 'extraWide')).toBe('확인 범위 최소 255mm보다 요청 250mm가 작아요.');
  });

  it('옵션별 범위가 2E만 있고 공통 범위가 없는 모델(브룩스)은 4E 요청에서 2E 범위를 빌려 오지 않고 미확인이다', () => {
    // 브룩스 어드레날린 GTS: KR 2E만 250~300mm 근거, 4E는 옵션만 있고 사이즈 범위 미확인
    const brooks = {
      options: ['2E', '4E'],
      sizesMinMm: null,
      sizesMaxMm: null,
      optionRanges: { '2E': { minMm: 250, maxMm: 300 } },
    };
    expect(effectiveSizeRange(brooks, 'wide')).toEqual({ minMm: 250, maxMm: 300 });
    expect(sizeRangeStatus(brooks, 250, 'wide')).toBe('ok');
    expect(sizeRangeBadge(brooks, 250, 'wide')).toBe('요청 250mm는 확인 범위 안에 있어요.');
    expect(effectiveSizeRange(brooks, 'extraWide')).toEqual({ minMm: null, maxMm: null });
    expect(sizeRangeStatus(brooks, 250, 'extraWide')).toBe('unknown');
    expect(sizeRangeBadge(brooks, 250, 'extraWide')).toBe('사이즈 범위 확인 못 함');
    expect(sizeRangeLabel(brooks)).toBe('2E 250–300mm');
  });

  it('과거 기록·링크 접근 불가 레코드는 sizeRangeBadge가 확인 범위 안 대신 과거 기록상 Nmm 포함(실제 재고 미확인)을 쓴다', () => {
    const pastWide = {
      options: ['2E'],
      sizesMinMm: 250,
      sizesMaxMm: 300,
      optionRanges: { '2E': { minMm: 250, maxMm: 300 } },
      optionEvidence: {
        '2E': {
          men: {
            url: 'https://kream.co.kr/products/416390',
            label: 'KREAM 레벨 v4 매물',
            sku: 'MFCXCN4',
            checkedAt: '2026-12-26',
            linkStatus: 'timeout' as const,
            tier: 'retailer' as const,
            note: 'KREAM 상품 416390 — 응답 시간 초과',
            reference: null,
          },
        },
      },
    };
    expect(sizeRangeBadge(pastWide, 270, 'wide', 'men')).toBe('과거 기록상 270mm 포함(실제 재고 미확인)');
    expect(sizeRangeBadge(pastWide, 270, 'wide', 'men')).not.toContain('확인 범위 안');
    const okWide = {
      ...pastWide,
      optionEvidence: {
        '2E': {
          men: { ...pastWide.optionEvidence['2E'].men, linkStatus: 'ok' as const, tier: 'official' as const },
        },
      },
    };
    expect(sizeRangeBadge(okWide, 270, 'wide', 'men')).toBe('요청 270mm는 확인 범위 안에 있어요.');
  });

  it("'와이드'만 있는 모델은 4E 요청을 미확인으로 보고, 2E 요청은 기존처럼 와이드로 판정한다", () => {
    const wideOnly = {
      options: ['와이드'],
      sizesMinMm: 245,
      sizesMaxMm: 280,
      optionRanges: { '와이드': { minMm: 245, maxMm: 280 } },
    };
    expect(sizeRangeStatus(wideOnly, 270, 'extraWide')).toBe('optionUnconfirmed');
    expect(sizeRangeBadge(wideOnly, 270, 'extraWide')).toBe('4E 옵션이 확인되지 않았어요.');
    expect(sizeRangeStatus(wideOnly, 270, 'wide')).toBe('ok');
    expect(sizeRangeBadge(wideOnly, 270, 'wide')).toBe('요청 270mm는 확인 범위 안에 있어요.');
  });
});

describe('sortModels / filterModelsForFoot / partitionModelsForFoot', () => {
  const models = [
    makeModel({ id: 'low', name: '낮음', aiCount: 2 }),
    makeModel({ id: 'high', name: '높음', aiCount: 6, bestRank: 2 }),
    makeModel({ id: 'mid', name: '중간', aiCount: 4, bestRank: 1, wide: { options: ['2E'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null } }),
    makeModel({ id: 'tie', name: '동률', aiCount: 6, bestRank: 1 }),
    makeModel({ id: 'max300', name: '최대300', aiCount: 3, wide: { options: ['4E'], sizesMinMm: 250, sizesMaxMm: 300, verified: true, sourceUrl: null, checkedAt: null } }),
  ];

  it('AI 호명 수 내림차순, 같으면 최고 순위 오름차순', () => {
    expect(sortModels(models).map((m) => m.id)).toEqual(['tie', 'high', 'mid', 'max300', 'low']);
  });

  it('sortModelsConfirmedFirst: 발볼 넓은 사이즈가 확인된 모델(제조사 공식·판매처 참고·과거 확인)을 먼저 두고, 없음·확인 못 함은 뒤로 보낸다', () => {
    const official = makeModel({
      id: 'official',
      name: '공식',
      aiCount: 1,
      wide: {
        options: ['2E'],
        sizesMinMm: null,
        sizesMaxMm: null,
        verified: true,
        sourceKind: 'manufacturer',
        sourceUrl: null,
        checkedAt: null,
        optionTier: { '2E': { men: 'official' } },
      },
    });
    const retailer = makeModel({
      id: 'retailer',
      name: '판매처',
      aiCount: 2,
      wide: {
        options: ['4E'],
        sizesMinMm: null,
        sizesMaxMm: null,
        verified: true,
        sourceKind: 'third_party',
        sourceUrl: null,
        checkedAt: null,
        optionTier: { '4E': { men: 'retailer' } },
      },
    });
    const past = makeModel({
      id: 'past',
      name: '과거',
      aiCount: 2,
      wide: {
        options: ['2E'],
        sizesMinMm: null,
        sizesMaxMm: null,
        verified: true,
        sourceKind: 'manufacturer',
        sourceUrl: null,
        checkedAt: null,
        optionTier: { '2E': { men: 'past_record' } },
      },
    });
    const unconfirmed = makeModel({
      id: 'unconfirmed',
      name: '확인못함',
      aiCount: 6,
      wide: {
        options: ['2E'],
        sizesMinMm: null,
        sizesMaxMm: null,
        verified: false,
        sourceKind: 'none',
        sourceUrl: null,
        checkedAt: null,
        optionTier: { '2E': { men: 'unconfirmed' } },
      },
    });
    const none = makeModel({
      id: 'none',
      name: '없음',
      aiCount: 6,
      wide: {
        options: [],
        sizesMinMm: null,
        sizesMaxMm: null,
        verified: true,
        sourceKind: 'manufacturer',
        sourceUrl: null,
        checkedAt: null,
      },
    });
    const ordered = sortModelsConfirmedFirst([none, unconfirmed, past, retailer, official]);
    expect(ordered.map((m) => m.id)).toEqual(['past', 'retailer', 'official', 'none', 'unconfirmed']);
    expect(ordered.map(hasConfirmedWideEvidence)).toEqual([true, true, true, false, false]);
  });

  it('sortModelsConfirmedFirst: 실제 스냅샷에서 확인 모델이 모두 앞에 오고, 각 그룹 안은 기존 정렬 순서를 지킨다 [일반]', () => {
    const snap = liveJson as unknown as Snapshot;
    const ordered = sortModelsConfirmedFirst(snap.models);
    expect(ordered.length).toBe(snap.models.length);
    const firstUnconfirmed = ordered.findIndex((m) => !hasConfirmedWideEvidence(m));
    expect(firstUnconfirmed).toBeGreaterThan(0);
    expect(ordered.slice(firstUnconfirmed).every((m) => !hasConfirmedWideEvidence(m))).toBe(true);
    // 그룹 안 상대 순서는 기존 sortModels와 같다
    const base = sortModels(snap.models);
    expect(ordered.slice(0, firstUnconfirmed).map((m) => m.id)).toEqual(
      base.filter(hasConfirmedWideEvidence).map((m) => m.id),
    );
    expect(ordered.slice(firstUnconfirmed).map((m) => m.id)).toEqual(
      base.filter((m) => !hasConfirmedWideEvidence(m)).map((m) => m.id),
    );
    // 첫 행은 발볼 넓은 사이즈가 확인된 모델이다
    expect(hasConfirmedWideEvidence(ordered[0]!)).toBe(true);
  });

  it('남성 wide 등급이면 와이드 옵션 모델만 남긴다', () => {
    expect(filterModelsForFoot(models, { sex: 'men', grade: 'wide' }).map((m) => m.id)).toEqual(['mid', 'max300']);
    expect(filterModelsForFoot(models, { sex: 'men', grade: 'standard' }).map((m) => m.id)).toEqual([
      'tie',
      'high',
      'mid',
      'max300',
      'low',
    ]);
    expect(filterModelsForFoot(models, null).length).toBe(5);
  });

  it('요청 사이즈가 확인 범위 최대를 넘으면 추천에서 분리한다', () => {
    const part = partitionModelsForFoot(models, { sex: 'men', grade: 'extraWide', requestedSizeMm: 320 });
    expect(part.recommended.map((m) => m.id)).toEqual([]);
    expect(part.outOfRange.map((m) => m.id)).toEqual(['max300']);
    expect(part.womenWideUnverified).toBe(false);
    expect(part.allWidthBasis).toBe(false);

    // 범위 안(270mm)에서는 같은 모델이 추천 후보
    const within = partitionModelsForFoot(models, { sex: 'men', grade: 'extraWide', requestedSizeMm: 270 });
    expect(within.recommended.map((m) => m.id)).toEqual(['max300']);
    expect(within.outOfRange).toEqual([]);
  });

  it('옵션별 범위 회귀: 4E 최소 255mm 모델은 250mm에서 빠지고 255mm에서 추천된다', () => {
    const ranged = makeModel({
      id: 'ranged',
      name: '옵션별범위',
      wide: {
        options: ['2E', '4E'],
        sizesMinMm: 250,
        sizesMaxMm: 300,
        optionRanges: { '2E': { minMm: 250, maxMm: 300 }, '4E': { minMm: 255, maxMm: 300 } },
        verified: true,
        sourceUrl: null,
        checkedAt: null,
      },
    });
    const list = [ranged, makeModel({ id: 'plain', name: '범위없음', wide: { options: ['4E'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null } })];

    const at250 = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 250 });
    expect(at250.recommended.map((m) => m.id)).toEqual(['plain']);
    expect(at250.outOfRange.map((m) => m.id)).toEqual(['ranged']);

    const at255 = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 255 });
    expect(at255.recommended.map((m) => m.id).sort()).toEqual(['plain', 'ranged']);
    expect(at255.outOfRange).toEqual([]);

    // 같은 모델이라도 2E 등급이면 2E 범위(250~300)로 비교하므로 250mm에서도 범위 안이다
    const wideAt250 = partitionModelsForFoot(list, { sex: 'men', grade: 'wide', requestedSizeMm: 250 });
    expect(wideAt250.recommended.map((m) => m.id).sort()).toEqual(['plain', 'ranged']);
    expect(wideAt250.outOfRange).toEqual([]);
  });

  it('보통 폭 필터는 전체를 그대로 두고 allWidthBasis로 표시한다', () => {
    const part = partitionModelsForFoot(models, { sex: 'men', grade: 'standard', requestedSizeMm: 270 });
    expect(part.recommended.length).toBe(5);
    expect(part.allWidthBasis).toBe(true);
    expect(part.outOfRange).toEqual([]);
  });

  it('여성 와이드·2E는 자동 추천 보류(womenWideUnverified)로 빈 추천', () => {
    const part = partitionModelsForFoot(models, { sex: 'women', grade: 'extraWide', requestedSizeMm: 250 });
    expect(part.recommended).toEqual([]);
    expect(part.outOfRange).toEqual([]);
    expect(part.womenWideUnverified).toBe(true);
  });
});

describe('footFilterSummary — 확인 범위 안(inRange)과 미확인(unknown) 분리', () => {
  const range4E = (id: string, name: string, minMm: number, maxMm: number) =>
    makeModel({
      id,
      name,
      wide: { options: ['4E'], sizesMinMm: minMm, sizesMaxMm: maxMm, verified: true, sourceUrl: null, checkedAt: null },
    });
  const unknown4E = (id: string, name: string) =>
    makeModel({
      id,
      name,
      wide: { options: ['4E'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null },
    });

  it('inRange 0 · unknown 3 · 범위 초과 2 → 요청 사이즈가 확인 범위 안에 있는 모델은 없다고 쓴다', () => {
    const list = [
      unknown4E('u1', '미확인1'),
      unknown4E('u2', '미확인2'),
      unknown4E('u3', '미확인3'),
      range4E('r1', '범위1', 250, 300),
      range4E('r2', '범위2', 250, 295),
    ];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 320 });
    expect(footFilterSummary({ total: 5, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 5개 중 발볼 넓은 버전(4E)이 나오는 신발은 3개예요. 320mm 범위 기록은 없고, 범위 미확인 3개는 매장에서 사이즈를 물어봐야 해요. 전체 5개 근거 등급: 제조사 공식 5개 · 판매처 참고 0개 · 과거 확인 0개 · 확인 못 함 0개 · 없음 0개. 확인 범위를 넘는 2개는 아래에 따로 모았어요.',
    );
  });

  it('inRange 2 · unknown 3 → 범위 기록 2개(원문 미확인)와 범위 미확인 3개를 나눠 쓴다', () => {
    const list = [
      unknown4E('u1', '미확인1'),
      unknown4E('u2', '미확인2'),
      unknown4E('u3', '미확인3'),
      range4E('r1', '범위1', 250, 300),
      range4E('r2', '범위2', 250, 295),
    ];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 270 });
    expect(footFilterSummary({ total: 5, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 5개 중 발볼 넓은 버전(4E)이 나오는 신발은 5개예요. 270mm 범위 기록 2개(원문 미확인 2) · 범위 미확인 3개는 매장에서 사이즈를 물어봐야 해요. 전체 5개 근거 등급: 제조사 공식 5개 · 판매처 참고 0개 · 과거 확인 0개 · 확인 못 함 0개 · 없음 0개.',
    );
  });

  it('inRange 1 · unknown 3 · 범위 미달 1 → 확인 범위를 넘는 1개 안내를 붙인다', () => {
    const list = [
      unknown4E('u1', '미확인1'),
      unknown4E('u2', '미확인2'),
      unknown4E('u3', '미확인3'),
      range4E('r1', '범위1', 255, 300),
      range4E('r2', '범위2', 250, 295),
    ];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 250 });
    expect(footFilterSummary({ total: 5, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 5개 중 발볼 넓은 버전(4E)이 나오는 신발은 4개예요. 250mm 범위 기록 1개(원문 미확인 1) · 범위 미확인 3개는 매장에서 사이즈를 물어봐야 해요. 전체 5개 근거 등급: 제조사 공식 5개 · 판매처 참고 0개 · 과거 확인 0개 · 확인 못 함 0개 · 없음 0개. 확인 범위를 넘는 1개는 아래에 따로 모았어요.',
    );
  });

  it('unknown 0(모두 확인 범위 안) → 범위 기록과 분류를 그대로 쓴 완성 문장', () => {
    const list = [range4E('r1', '범위1', 250, 300), range4E('r2', '범위2', 250, 295)];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 270 });
    expect(footFilterSummary({ total: 2, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 2개 중 발볼 넓은 버전(4E)이 나오는 신발 2개는 모두 270mm 범위 기록이 있어요(원문 미확인 2). 전체 2개 근거 등급: 제조사 공식 2개 · 판매처 참고 0개 · 과거 확인 0개 · 확인 못 함 0개 · 없음 0개.',
    );
  });

  it('unknown 0 · 신발 0 · 범위 초과 1 → 맞는 모델이 없다고 쓴다', () => {
    const list = [range4E('r1', '범위1', 250, 300)];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 320 });
    expect(result.recommended).toEqual([]);
    expect(footFilterSummary({ total: 1, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 1개 중 발볼 넓은 버전(4E)이 나오는 신발은 없고, 320mm 범위 기록이 있는 모델도 없어요. 전체 1개 근거 등급: 제조사 공식 1개 · 판매처 참고 0개 · 과거 확인 0개 · 확인 못 함 0개 · 없음 0개. 확인 범위를 넘는 1개는 아래에 따로 모았어요.',
    );
  });

  it('요청 사이즈가 없으면 신발 수만 알린다', () => {
    const list = [unknown4E('u1', '미확인1'), range4E('r1', '범위1', 250, 300)];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: null });
    expect(footFilterSummary({ total: 2, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 2개 중 발볼 넓은 버전(4E)이 나오는 신발은 2개예요. 전체 2개 근거 등급: 제조사 공식 2개 · 판매처 참고 0개 · 과거 확인 0개 · 확인 못 함 0개 · 없음 0개.',
    );
  });

  it('범위 기록을 직접 링크 · 원문 미확인 · 과거 기록으로 나눠 센다 — 과거 기록(타임아웃·링크 종료)과 원문 미확인을 직접 링크로 세지 않는다', () => {
    const rec = (over: Partial<OptionEvidenceRecord>): OptionEvidenceRecord => ({
      url: 'https://example.com/evidence',
      label: '근거 링크',
      sku: null,
      checkedAt: '2026-12-26',
      linkStatus: 'ok',
      tier: 'official',
      note: null,
      reference: null,
      ...over,
    });
    const withRecord = (id: string, name: string, options: string[], men?: OptionEvidenceRecord, women?: OptionEvidenceRecord) =>
      makeModel({
        id,
        name,
        wide: {
          options,
          sizesMinMm: 250,
          sizesMaxMm: 300,
          optionRanges: { [options[0]!]: { minMm: 250, maxMm: 300 } },
          verified: true,
          sourceUrl: null,
          checkedAt: '2026-12-26',
          optionEvidence: { [options[0]!]: { ...(men ? { men } : {}), ...(women ? { women } : {}) } },
        },
      });
    const direct = withRecord('direct', '직접 링크', ['2E'], rec({}));
    const missing = withRecord('missing', '원문 미확인', ['2E'], rec({ url: null, label: null, linkStatus: null, tier: 'retailer' }));
    const timeout = withRecord('timeout', '타임아웃', ['2E'], rec({ linkStatus: 'timeout', tier: 'retailer' }));
    const closed = withRecord('closed', '링크 종료', ['2E'], rec({ linkStatus: 'closed', tier: 'past_record' }));
    const noRange = makeModel({ id: 'norange', name: '범위 미확인', wide: { options: ['2E'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null } });
    const outOfRange = withRecord('out', '범위 초과', ['2E'], rec({}));
    outOfRange.wide.optionRanges = { '2E': { minMm: 250, maxMm: 260 } };
    const list = [direct, missing, timeout, closed, noRange, outOfRange];
    expect(rangeRecordCounts(list, 270, 'wide', 'men')).toEqual({ direct: 1, missing: 1, past: 2 });
    expect(rangeRecordCounts(list, null, 'wide', 'men')).toEqual({ direct: 0, missing: 0, past: 0 });

    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'wide', requestedSizeMm: 270 });
    const summary = footFilterSummary({ total: list.length, label: '2E · 넓음', grade: 'wide', sex: 'men', result });
    expect(summary).toBe(
      '러닝화 6개 중 발볼 넓은 버전(2E)이 나오는 신발은 5개예요. 270mm 범위 기록 4개(직접 링크 1 · 원문 미확인 1 · 과거 기록 2) · 범위 미확인 1개는 매장에서 사이즈를 물어봐야 해요. 전체 6개 근거 등급: 제조사 공식 3개 · 판매처 참고 2개 · 과거 확인 1개 · 확인 못 함 0개 · 없음 0개. 확인 범위를 넘는 1개는 아래에 따로 모았어요.',
    );
    expect(summary).not.toContain('사이즈까지 확인된 건');
    expect(summary).toContain('직접 링크 1 · 원문 미확인 1 · 과거 기록 2');
  });

  it('여성 등급도 여성 근거 레코드로 같은 기준을 센다 — 남성 링크를 여성 레코드로 대신하지 않는다', () => {
    const rec = (over: Partial<OptionEvidenceRecord>): OptionEvidenceRecord => ({
      url: 'https://example.com/evidence',
      label: '근거 링크',
      sku: null,
      checkedAt: '2026-12-26',
      linkStatus: 'ok',
      tier: 'official',
      note: null,
      reference: null,
      ...over,
    });
    const womenDirect = makeModel({
      id: 'wd',
      name: '여성 직접',
      wide: {
        options: ['2E'],
        sizesMinMm: 250,
        sizesMaxMm: 300,
        optionRanges: { '2E': { minMm: 250, maxMm: 300 } },
        verified: true,
        sourceUrl: null,
        checkedAt: '2026-12-26',
        optionEvidence: { '2E': { men: rec({ url: null, label: null, linkStatus: null, tier: 'retailer' }), women: rec({}) } },
      },
    });
    const womenMissing = makeModel({
      id: 'wm',
      name: '여성 원문 미확인',
      wide: {
        options: ['2E'],
        sizesMinMm: 250,
        sizesMaxMm: 300,
        optionRanges: { '2E': { minMm: 250, maxMm: 300 } },
        verified: true,
        sourceUrl: null,
        checkedAt: '2026-12-26',
        optionEvidence: { '2E': { women: rec({ url: null, label: null, linkStatus: null, tier: 'retailer' }) } },
      },
    });
    expect(rangeRecordCounts([womenDirect, womenMissing], 270, 'wide', 'women')).toEqual({ direct: 1, missing: 1, past: 0 });
    expect(rangeRecordCounts([womenDirect, womenMissing], 270, 'wide', 'men')).toEqual({ direct: 0, missing: 2, past: 0 });

    const summary = footFilterSummary({
      total: 4,
      label: '여성 D · 넓음',
      grade: 'wide',
      sex: 'women',
      result: {
        recommended: [womenDirect, womenMissing],
        outOfRange: [],
        requestedSizeMm: 270,
        evidence: { official: 1, retailer: 1, past_record: 0, unconfirmed: 0, none: 0, otherWide: 0 },
      },
    });
    expect(summary).toContain('러닝화 4개 중 여성 발볼 넓은 버전(D)이 나오는 신발 2개는 모두 270mm 범위 기록이 있어요(직접 링크 1 · 원문 미확인 1).');
    expect(summary).toContain('전체 4개 근거 등급: 제조사 공식 1개 · 판매처 참고 1개 · 과거 확인 0개 · 확인 못 함 0개 · 없음 0개.');
  });

  it('등급 이름은 처음 보는 사람이 읽기 쉽게 "넓음(2E)"·"아주 넓음(4E)"로 풀어 쓴다', () => {
    expect(plainGradeName('2E · 넓음')).toBe('넓음(2E)');
    expect(plainGradeName('4E · 아주 넓음')).toBe('아주 넓음(4E)');
    expect(plainGradeName('보통')).toBe('보통');
  });

  it("wideShoePhrase — 등급 코드를 그대로 쓴 평이한 말", () => {
    expect(wideShoePhrase('2E · 넓음')).toBe('발볼 넓은 버전(2E)이 나오는 신발');
    expect(wideShoePhrase('4E · 아주 넓음')).toBe('발볼 넓은 버전(4E)이 나오는 신발');
    expect(wideShoePhrase('여성 D · 넓음')).toBe('여성 발볼 넓은 버전(D)이 나오는 신발');
    expect(wideShoePhrase('여성 2E · 아주 넓음')).toBe('여성 발볼 넓은 버전(2E)이 나오는 신발');
    expect(gradeCodeFromLabel('여성 2E · 아주 넓음')).toBe('2E');
    expect(gradeCodeFromLabel('4E · 아주 넓음')).toBe('4E');
  });
});

describe('pickDefaultStoreCardModel — 매장 카드 기본 선택은 확인 범위 안(ok) 우선', () => {
  const range4E = (id: string, name: string, aiCount: number, minMm: number, maxMm: number) =>
    makeModel({
      id,
      name,
      aiCount,
      wide: { options: ['4E'], sizesMinMm: minMm, sizesMaxMm: maxMm, verified: true, sourceUrl: null, checkedAt: null },
    });
  const unknown4E = (id: string, name: string, aiCount: number) =>
    makeModel({
      id,
      name,
      aiCount,
      wide: { options: ['4E'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null },
    });

  it('범위 미확인 모델이 앞에 있어도 확인 범위 안 모델을 먼저 고른다', () => {
    const list = [unknown4E('u1', '미확인1', 4), unknown4E('u2', '미확인2', 3), range4E('r1', '범위1', 2, 250, 295)];
    expect(pickDefaultStoreCardModel(list, 250, 'extraWide')?.id).toBe('r1');
  });

  it('확인 범위 안 모델이 여럿이면 기존 목록 순서(AI 언급 순)를 지킨다', () => {
    const list = [range4E('r1', '범위1', 3, 250, 295), unknown4E('u1', '미확인1', 4), range4E('r2', '범위2', 2, 250, 300)];
    expect(pickDefaultStoreCardModel(list, 270, 'extraWide')?.id).toBe('r1');
  });

  it('확인 범위 안 모델이 하나도 없으면(320/118처럼 모두 미확인) 목록 첫 후보를 그대로 둔다', () => {
    const list = [unknown4E('u1', '미확인1', 4), unknown4E('u2', '미확인2', 3), range4E('r1', '범위1', 2, 250, 295)];
    expect(pickDefaultStoreCardModel(list, 320, 'extraWide')?.id).toBe('u1');
    expect(pickDefaultStoreCardModel(list, null, 'extraWide')?.id).toBe('u1');
  });

  it('4E 요청에서 4E 옵션이 미확인인 모델은 2E 범위가 있어도 확인 범위 안(ok) 기본 선택으로 고르지 않는다', () => {
    const levelV4 = makeModel({
      id: 'levelv4',
      name: '뉴발란스 퓨어셀 레벨 v4',
      aiCount: 9,
      wide: {
        options: ['2E'],
        sizesMinMm: 250,
        sizesMaxMm: 300,
        optionRanges: { '2E': { minMm: 250, maxMm: 300 } },
        verified: true,
        sourceUrl: null,
        checkedAt: null,
      },
    });
    const nb1080 = makeModel({
      id: 'nb1080',
      name: '뉴발란스 1080 v15',
      aiCount: 2,
      wide: {
        options: ['2E', '4E'],
        sizesMinMm: 250,
        sizesMaxMm: 300,
        optionRanges: { '2E': { minMm: 250, maxMm: 300 }, '4E': { minMm: 255, maxMm: 300 } },
        verified: true,
        sourceUrl: null,
        checkedAt: null,
      },
    });
    expect(pickDefaultStoreCardModel([levelV4, nb1080], 270, 'extraWide')?.id).toBe('nb1080');
    expect(pickDefaultStoreCardModel([levelV4, nb1080], 270, 'wide')?.id).toBe('levelv4');
  });

  it('좁음·보통 등급은 범위 배지를 쓰지 않으므로 첫 후보를 고르고, 빈 목록은 null 이다', () => {
    const list = [unknown4E('u1', '미확인1', 4), range4E('r1', '범위1', 2, 250, 295)];
    expect(pickDefaultStoreCardModel(list, 270, 'standard')?.id).toBe('u1');
    expect(pickDefaultStoreCardModel(list, 270, null)?.id).toBe('u1');
    expect(pickDefaultStoreCardModel([], 270, 'extraWide')).toBeNull();
  });
});

describe('plainWideOptionLabel — 매장에서 말하는 평범한 폭 이름', () => {
  it('와이드·엑스트라 와이드는 풀어 말하고 2E·4E는 그대로 둔다', () => {
    expect(plainWideOptionLabel('와이드')).toBe('발볼 넓은 사이즈');
    expect(plainWideOptionLabel('엑스트라 와이드')).toBe('아주 넓은 사이즈');
    expect(plainWideOptionLabel('2E')).toBe('2E');
    expect(plainWideOptionLabel('')).toBe('발볼 넓은 사이즈');
  });
});

describe('wideSummary', () => {
  it('옵션이 있으면 옵션·사이즈·확인 상태', () => {
    expect(
      wideSummary({ options: ['2E', '4E'], sizesMinMm: 250, sizesMaxMm: 300, verified: true, sourceUrl: null, checkedAt: null }, false),
    ).toBe('2E · 4E · 250–300mm');
  });
  it('확인했는데 옵션이 없으면 "와이드 옵션 없음"', () => {
    expect(
      wideSummary({ options: [], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null }, false),
    ).toBe('발볼 넓은 사이즈 없음');
  });
  it('확인 전이면 "확인 못 함"', () => {
    expect(
      wideSummary({ options: [], sizesMinMm: null, sizesMaxMm: null, verified: false, sourceUrl: null, checkedAt: null }, false),
    ).toBe('확인 못 함');
    expect(
      wideSummary({ options: [], sizesMinMm: null, sizesMaxMm: null, verified: false, sourceUrl: null, checkedAt: null }, true),
    ).toBe('확인 못 함 (샘플)');
  });
});

describe('wideSourceTier / wideTierLabel — 옵션·성별 입증 등급(optionTier) 우선, 5단계', () => {
  const base = { sizesMinMm: null, sizesMaxMm: null, sourceUrl: null, checkedAt: null };

  it('optionTier가 없으면 옛 verified/sourceKind/linkStatus로 계산한다 — 제조사 공식 / 판매처 참고 / 확인 못 함 / 없음', () => {
    expect(wideSourceTier({ ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' })).toBe('official');
    expect(wideSourceTier({ ...base, options: ['2E'], verified: true, sourceKind: 'third_party' })).toBe('retailer');
    expect(wideSourceTier({ ...base, options: [], verified: false, sourceKind: 'none' })).toBe('unconfirmed');
    expect(wideSourceTier({ ...base, options: [], verified: true, sourceKind: 'manufacturer' })).toBe('none');
    expect(wideSourceTier({ ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer', linkStatus: 'closed' })).toBe('past_record');
    expect(wideSourceTier({ ...base, options: [], verified: true, sourceKind: 'manufacturer', linkStatus: 'blocked' })).toBe('unconfirmed');
    expect(WIDE_TIER_LABEL).toEqual({
      official: '제조사 공식',
      retailer: '판매처 참고',
      past_record: '과거 확인 · 링크 종료',
      unconfirmed: '확인 못 함',
      none: '발볼 넓은 사이즈 없음',
    });
    expect(wideTierLabel({ ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' }, false)).toBe('제조사 공식');
    expect(wideTierLabel({ ...base, options: ['2E'], verified: true, sourceKind: 'third_party' }, false)).toBe('판매처 참고');
    expect(wideTierLabel({ ...base, options: [], verified: false, sourceKind: 'none' }, false)).toBe('확인 못 함');
    expect(wideTierLabel({ ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' }, true)).toBe('샘플');
  });

  it('optionTier가 있으면 그 값을 먼저 본다 — 링크 종료는 과거 확인, 옵션·성별·등급별로 갈린다', () => {
    // 호카 본디 9: 링크 종료 → 과거 확인 · 링크 종료 (제조사 공식이 아니다)
    const bondi = {
      ...base,
      options: ['와이드', '엑스트라 와이드'],
      verified: true,
      sourceKind: 'manufacturer' as const,
      linkStatus: 'closed' as const,
      optionTier: { '와이드': { men: 'past_record' as const, women: 'past_record' as const }, '엑스트라 와이드': { men: 'past_record' as const } },
    };
    expect(wideSourceTier(bondi, 'men', 'wide')).toBe('past_record');
    expect(wideSourceTier(bondi, 'men', 'extraWide')).toBe('past_record');
    expect(wideTierLabel(bondi, false, 'men', 'wide')).toBe('과거 확인 · 링크 종료');

    // 아식스 젤 님버스 28: 남성 4E는 제조사 공식, 2E는 판매처 참고
    const nimbus = {
      ...base,
      options: ['2E', '4E'],
      verified: true,
      sourceKind: 'manufacturer' as const,
      optionTier: { '2E': { men: 'retailer' as const }, '4E': { men: 'official' as const } },
    };
    expect(wideSourceTier(nimbus, 'men', 'wide')).toBe('retailer');
    expect(wideSourceTier(nimbus, 'men', 'extraWide')).toBe('official');

    // 나이키 레볼루션 시리즈 8: 여성 와이드만 제조사 공식, 남성 와이드는 판매처 참고
    const rev8 = {
      ...base,
      options: ['와이드'],
      verified: true,
      sourceKind: 'manufacturer' as const,
      optionTier: { '와이드': { men: 'retailer' as const, women: 'official' as const } },
    };
    expect(wideSourceTier(rev8, 'men', 'wide')).toBe('retailer');
    expect(wideSourceTier(rev8, 'women', 'wide')).toBe('official');

    // 성별 입증이 없는 옵션은 확인 못 함 — 남성 전용 모델의 여성 요청
    const menOnly = { ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' as const, optionTier: { '2E': { men: 'official' as const } } };
    expect(wideSourceTier(menOnly, 'women', 'wide')).toBe('unconfirmed');
  });

  it('판매처 참고 옵션은 요약에 표시하고, 링크 차단된 빈 옵션은 없음이 아니라 확인 못 함(링크 차단 403)', () => {
    expect(
      wideSummary({ ...base, options: ['2E'], sizesMinMm: 250, sizesMaxMm: 300, verified: true, sourceKind: 'third_party' }, false),
    ).toBe('2E · 250–300mm (판매처 참고)');
    expect(wideSummary({ ...base, options: [], verified: true, sourceKind: 'third_party' }, false)).toBe('확인 못 함');
    expect(wideSummary({ ...base, options: [], verified: true, sourceKind: 'manufacturer' }, false)).toBe('발볼 넓은 사이즈 없음');
    // 아디다스 2건처럼 링크 차단(403)으로 부재를 확인하지 못한 모델
    expect(
      wideSummary({ ...base, options: [], verified: true, sourceKind: 'manufacturer', linkStatus: 'blocked' }, false),
    ).toBe('확인 못 함 (링크 차단 403)');
    // 옵션별 등급이 섞인 모델은 옵션별로 적는다
    expect(
      wideSummary(
        {
          ...base,
          options: ['2E', '4E'],
          verified: true,
          sourceKind: 'manufacturer' as const,
          optionTier: { '2E': { men: 'retailer' as const }, '4E': { men: 'official' as const } },
        },
        false,
      ),
    ).toBe('2E · 4E (2E 판매처 참고 · 4E 제조사 공식)');
  });
});

describe('wideOptionCounts / wideOptionSummary — 전체 탭 한 줄 요약 (5버킷 합 = 전체 모델 수)', () => {
  const base = { sizesMinMm: null, sizesMaxMm: null, sourceUrl: null, checkedAt: null };
  const official = makeModel({ id: 'o', name: '공식', wide: { ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' as const, optionTier: { '2E': { men: 'official' as const } } } });
  const retailer = makeModel({ id: 'r', name: '참고', wide: { ...base, options: ['와이드'], verified: true, sourceKind: 'third_party' as const, optionTier: { '와이드': { men: 'retailer' as const } } } });
  const past = makeModel({ id: 'p', name: '과거', wide: { ...base, options: ['와이드'], verified: true, sourceKind: 'manufacturer' as const, linkStatus: 'closed' as const, optionTier: { '와이드': { men: 'past_record' as const } } } });
  const none = makeModel({ id: 'n', name: '없음', wide: { ...base, options: [], verified: true, sourceKind: 'manufacturer' as const } });
  const blocked = makeModel({ id: 'b', name: '차단', wide: { ...base, options: [], verified: true, sourceKind: 'manufacturer' as const, linkStatus: 'blocked' as const } });
  const unknownNone = makeModel({ id: 'u', name: '미확인', wide: { ...base, options: [], verified: false, sourceKind: 'none' as const } });

  it('제조사 공식 · 판매처 참고 · 과거 확인 · 확인 못 함 · 없음으로 센다 — 합이 전체 모델 수', () => {
    const counts = wideOptionCounts([official, retailer, past, none, blocked, unknownNone], 'men', 'wide');
    expect(counts).toEqual({ official: 1, retailer: 1, past_record: 1, unconfirmed: 2, none: 1, otherWide: 0 });
    expect(counts.official + counts.retailer + counts.past_record + counts.unconfirmed + counts.none + counts.otherWide).toBe(6);
    expect(wideOptionSummary([official, retailer, past, none, blocked, unknownNone], 'men', 'wide')).toBe(
      '발볼 넓은 사이즈 근거(남성 기준): 제조사 공식 1개 · 판매처 참고 1개 · 과거 확인 1개 · 확인 못 함 2개 · 없음 1개',
    );
  });

  it('4E 기준으로는 다른 폭 옵션만 있는 모델을 otherWide로 따로 세고 합은 그대로 전체 모델 수다', () => {
    const nimbus = makeModel({
      id: 'nimbus',
      name: '님버스',
      wide: {
        ...base,
        options: ['2E', '4E'],
        verified: true,
        sourceKind: 'manufacturer' as const,
        optionTier: { '2E': { men: 'retailer' as const }, '4E': { men: 'official' as const } },
      },
    });
    const wideOnly = makeModel({ id: 'w', name: '와이드만', wide: { ...base, options: ['와이드'], verified: true, sourceKind: 'manufacturer' as const, optionTier: { '와이드': { men: 'official' as const } } } });
    const c = wideOptionCounts([nimbus, wideOnly, none], 'men', 'extraWide');
    expect(c).toEqual({ official: 1, retailer: 0, past_record: 0, unconfirmed: 0, none: 1, otherWide: 1 });
    expect(c.official + c.retailer + c.past_record + c.unconfirmed + c.none + c.otherWide).toBe(3);
  });
});

describe('modelPanelView — 등급 변경 시 모델 패널 모순 방지', () => {
  const base = { sizesMinMm: null, sizesMaxMm: null, sourceUrl: null, checkedAt: '2026-12-26' };
  // 노바블라스트5형: 2E만 제조사 공식
  const novablast = {
    ...base,
    options: ['2E'],
    verified: true,
    sourceKind: 'manufacturer' as const,
    optionTier: { '2E': { men: 'official' as const, women: 'retailer' as const } },
  };
  const nimbus = {
    ...base,
    options: ['2E', '4E'],
    verified: true,
    sourceKind: 'manufacturer' as const,
    optionTier: { '2E': { men: 'retailer' as const }, '4E': { men: 'official' as const } },
  };

  it('4E 측정인데 2E 옵션만 있는 모델 — 요청 4E 옵션 없음을 알리고 근거 줄은 2E 옵션 기준으로 바꾼다', () => {
    const v = modelPanelView(novablast, 'men', 'extraWide', false, '4E');
    expect(v.optionMissing).toBe(true);
    expect(v.requestedCode).toBe('4E');
    expect(v.wideText).toBe('발볼 넓은 사이즈: 2E (제조사 공식)');
    expect(v.missingNotice).toContain('요청하신 4E 옵션 근거는 확인되지 않았어요');
    expect(v.missingNotice).toContain('2E');
    expect(v.evidenceGrade).toBe('wide');
    expect(v.evidencePrefix).toBe('이 모델의 2E 옵션 근거: ');
    expect(v.canAddToCard).toBe(false);
    // 근거 줄은 실제 2E 옵션 등급(제조사 공식) — '확인 못 함'이 동시에 뜨지 않는다
    const ev = evidenceViewOf(novablast, 'men', v.evidenceGrade);
    expect(ev.tier).toBe('official');
    expect(ev.tierLabel).toBe('제조사 공식');
    expect(ev.metaText).not.toContain('확인 못 함');
  });

  it('요청 등급 옵션이 있으면(2E 측정·4E 모델) 기존처럼 요청 등급 기준 그대로 둔다', () => {
    const ok2e = modelPanelView(novablast, 'men', 'wide', false, '2E');
    expect(ok2e.optionMissing).toBe(false);
    expect(ok2e.missingNotice).toBeNull();
    expect(ok2e.evidencePrefix).toBeNull();
    expect(ok2e.evidenceGrade).toBe('wide');
    expect(ok2e.canAddToCard).toBe(true);
    const ok4e = modelPanelView(nimbus, 'men', 'extraWide', false, '4E');
    expect(ok4e.optionMissing).toBe(false);
    expect(ok4e.evidenceGrade).toBe('extraWide');
    expect(ok4e.canAddToCard).toBe(true);
    expect(ok4e.wideText).toBe('발볼 넓은 사이즈: 2E · 4E (2E 판매처 참고 · 4E 제조사 공식)');
  });

  it('측정 전·표준 폭이면 기본(wide) 근거로 본다', () => {
    const none = modelPanelView(nimbus, 'men', null, false, null);
    expect(none.optionMissing).toBe(false);
    expect(none.evidenceGrade).toBe('wide');
    expect(none.requestedCode).toBeNull();
    expect(none.wideText).toBe('발볼 넓은 사이즈: 2E · 4E (2E 판매처 참고 · 4E 제조사 공식)');
  });

  it('발볼 넓은 옵션이 아예 없는 모델은 옵션 없음 안내를 그대로 둔다', () => {
    const absent = { ...base, options: [] as string[], verified: true, sourceKind: 'manufacturer' as const };
    const v = modelPanelView(absent, 'men', 'extraWide', false, '4E');
    expect(v.optionMissing).toBe(false);
    expect(v.wideText).toBe('발볼 넓은 사이즈: 없음 (제조사 공식)');
    expect(v.canAddToCard).toBe(true);
  });
});
