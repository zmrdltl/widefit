import { describe, expect, it } from 'vitest';
import type { RecommendationModel } from '../data/types';
import {
  effectiveSizeRange,
  filterModelsForFoot,
  fitsFoot,
  footFilterSummary,
  gradeCodeFromLabel,
  hasWideOptionForGrade,
  parseWideOptions,
  partitionModelsForFoot,
  pickDefaultStoreCardModel,
  plainGradeName,
  plainWideOptionLabel,
  sizeRangeBadge,
  sizeRangeLabel,
  sizeRangeStatus,
  sortModels,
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
    expect(footFilterSummary({ total: 28, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발은 3개예요. 320mm 사이즈까지 확인된 모델은 없고, 3개 모두 매장에서 사이즈를 물어봐야 해요. 확인 범위를 넘는 2개는 아래에 따로 모았어요.',
    );
  });

  it('inRange 2 · unknown 3 → 확인 범위 안 2개와 매장 확인 필요 3개를 나눠 쓴다', () => {
    const list = [
      unknown4E('u1', '미확인1'),
      unknown4E('u2', '미확인2'),
      unknown4E('u3', '미확인3'),
      range4E('r1', '범위1', 250, 300),
      range4E('r2', '범위2', 250, 295),
    ];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 270 });
    expect(footFilterSummary({ total: 28, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발은 5개예요. 270mm 사이즈까지 확인된 건 2개, 나머지 3개는 매장에서 사이즈를 물어봐야 해요.',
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
    expect(footFilterSummary({ total: 28, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발은 4개예요. 250mm 사이즈까지 확인된 건 1개, 나머지 3개는 매장에서 사이즈를 물어봐야 해요. 확인 범위를 넘는 1개는 아래에 따로 모았어요.',
    );
  });

  it('unknown 0(모두 확인 범위 안) → 신발 수를 그대로 쓴 완성 문장', () => {
    const list = [range4E('r1', '범위1', 250, 300), range4E('r2', '범위2', 250, 295)];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 270 });
    expect(footFilterSummary({ total: 28, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발 2개는 모두 270mm 사이즈까지 확인됐어요.',
    );
  });

  it('unknown 0 · 신발 0 · 범위 초과 1 → 맞는 모델이 없다고 쓴다', () => {
    const list = [range4E('r1', '범위1', 250, 300)];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: 320 });
    expect(result.recommended).toEqual([]);
    expect(footFilterSummary({ total: 28, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발은 없고, 320mm 사이즈까지 확인된 모델도 없어요. 확인 범위를 넘는 1개는 아래에 따로 모았어요.',
    );
  });

  it('요청 사이즈가 없으면 신발 수만 알린다', () => {
    const list = [unknown4E('u1', '미확인1'), range4E('r1', '범위1', 250, 300)];
    const result = partitionModelsForFoot(list, { sex: 'men', grade: 'extraWide', requestedSizeMm: null });
    expect(footFilterSummary({ total: 28, label: '4E · 아주 넓음', grade: 'extraWide', result })).toBe(
      '러닝화 28개 중 발볼 넓은 버전(4E)이 나오는 신발은 2개예요.',
    );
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

describe('wideSourceTier / wideTierLabel — 출처 3단계', () => {
  const base = { sizesMinMm: null, sizesMaxMm: null, sourceUrl: null, checkedAt: null };

  it('제조사 공식 / 제3자 참고 / 확인 못 함', () => {
    expect(wideSourceTier({ ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' })).toBe('manufacturer');
    expect(wideSourceTier({ ...base, options: ['2E'], verified: true, sourceKind: 'third_party' })).toBe('third_party');
    expect(wideSourceTier({ ...base, options: [], verified: false, sourceKind: 'none' })).toBe('none');
    expect(WIDE_TIER_LABEL).toEqual({ manufacturer: '제조사 공식', third_party: '제3자 참고', none: '확인 못 함' });
    expect(wideTierLabel({ ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' }, false)).toBe('제조사 공식');
    expect(wideTierLabel({ ...base, options: ['2E'], verified: true, sourceKind: 'third_party' }, false)).toBe('제3자 참고');
    expect(wideTierLabel({ ...base, options: [], verified: false, sourceKind: 'none' }, false)).toBe('확인 못 함');
    expect(wideTierLabel({ ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' }, true)).toBe('샘플');
  });

  it('제3자 참고 옵션은 요약에 표시하고, 제조사 공식 부재 근거 없는 빈 옵션은 확인 못 함', () => {
    expect(
      wideSummary({ ...base, options: ['2E'], sizesMinMm: 250, sizesMaxMm: 300, verified: true, sourceKind: 'third_party' }, false),
    ).toBe('2E · 250–300mm (제3자 참고)');
    expect(wideSummary({ ...base, options: [], verified: true, sourceKind: 'third_party' }, false)).toBe('확인 못 함');
    expect(wideSummary({ ...base, options: [], verified: true, sourceKind: 'manufacturer' }, false)).toBe('발볼 넓은 사이즈 없음');
  });
});

describe('wideOptionCounts / wideOptionSummary — 전체 탭 한 줄 요약', () => {
  const base = { sizesMinMm: null, sizesMaxMm: null, sourceUrl: null, checkedAt: null };
  const yesMaker = makeModel({ id: 'y', name: '있음', wide: { ...base, options: ['2E'], verified: true, sourceKind: 'manufacturer' } });
  const yesThird = makeModel({ id: 'y3', name: '있음3', wide: { ...base, options: ['와이드'], verified: true, sourceKind: 'third_party' } });
  const noMaker = makeModel({ id: 'n', name: '없음', wide: { ...base, options: [], verified: true, sourceKind: 'manufacturer' } });
  const unknownNone = makeModel({ id: 'u', name: '미확인', wide: { ...base, options: [], verified: false, sourceKind: 'none' } });
  const unknownThird = makeModel({ id: 'u3', name: '미확인3', wide: { ...base, options: [], verified: true, sourceKind: 'third_party' } });

  it('옵션 있음 · 제조사 공식 없음 · 확인 못 함으로 센다(wideSummary와 같은 기준)', () => {
    expect(wideOptionCounts([yesMaker, yesThird, noMaker, unknownNone, unknownThird])).toEqual({ yes: 2, no: 1, unknown: 2 });
    expect(wideOptionSummary([yesMaker, yesThird, noMaker, unknownNone, unknownThird])).toBe(
      '발볼 넓은 사이즈 확인: 있음 2개 · 없음 1개 · 아직 확인 못 함 2개',
    );
  });
});
