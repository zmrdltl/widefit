import { describe, expect, it } from 'vitest';
import type { RecommendationModel } from '../data/types';
import {
  filterModelsForFoot,
  fitsFoot,
  parseWideOptions,
  sortModels,
  WIDE_TIER_LABEL,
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

  it('wide(2E 등급)에는 2E·4E·와이드 모델이 맞는다', () => {
    expect(fitsFoot(m2e, 'wide')).toBe(true);
    expect(fitsFoot(m4e, 'wide')).toBe(true);
    expect(fitsFoot(mWide, 'wide')).toBe(true);
    expect(fitsFoot(mNone, 'wide')).toBe(false);
  });
  it('extraWide(4E)에는 4E 모델만 맞는다', () => {
    expect(fitsFoot(m4e, 'extraWide')).toBe(true);
    expect(fitsFoot(m2e, 'extraWide')).toBe(false);
    expect(fitsFoot(mWide, 'extraWide')).toBe(false);
  });
  it('standard·narrow·측정 전(null)에는 전부 통과', () => {
    expect(fitsFoot(mNone, 'standard')).toBe(true);
    expect(fitsFoot(mNone, 'narrow')).toBe(true);
    expect(fitsFoot(mNone, null)).toBe(true);
  });
});

describe('sortModels / filterModelsForFoot', () => {
  const models = [
    makeModel({ id: 'low', name: '낮음', aiCount: 2 }),
    makeModel({ id: 'high', name: '높음', aiCount: 6, bestRank: 2 }),
    makeModel({ id: 'mid', name: '중간', aiCount: 4, bestRank: 1, wide: { options: ['2E'], sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null } }),
    makeModel({ id: 'tie', name: '동률', aiCount: 6, bestRank: 1 }),
  ];

  it('AI 호명 수 내림차순, 같으면 최고 순위 오름차순', () => {
    expect(sortModels(models).map((m) => m.id)).toEqual(['tie', 'high', 'mid', 'low']);
  });

  it('wide 등급이면 와이드 옵션 모델만 남긴다', () => {
    expect(filterModelsForFoot(models, 'wide').map((m) => m.id)).toEqual(['mid']);
    expect(filterModelsForFoot(models, 'standard').map((m) => m.id)).toEqual(['tie', 'high', 'mid', 'low']);
    expect(filterModelsForFoot(models, null).length).toBe(4);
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
    ).toBe('와이드 옵션 없음');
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
    expect(wideSummary({ ...base, options: [], verified: true, sourceKind: 'manufacturer' }, false)).toBe('와이드 옵션 없음');
  });
});
