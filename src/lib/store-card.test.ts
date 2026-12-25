import { describe, expect, it } from 'vitest';
import type { RecommendationModel } from '../data/types';
import { classifyWidth } from './grade';
import { measureFromManual } from './measure';
import { buildStoreCard } from './store-card';

function model(name: string, options: string[]): RecommendationModel {
  return {
    id: name,
    name,
    brand: '',
    entitySlug: null,
    url: 'https://www.genrank.com/ko-kr/c/products-sports-running',
    aiCount: 3,
    aiTotal: 6,
    bestRank: 1,
    appearances: [],
    wide: { options, sizesMinMm: null, sizesMaxMm: null, verified: true, sourceUrl: null, checkedAt: null },
  };
}

describe('buildStoreCard', () => {
  const measurement = measureFromManual({ lengthMm: 268, widthMm: 108 });
  const gradeWide = classifyWidth(268, 108, 'men');
  const gradeExtra = classifyWidth(270, 110, 'men');

  it('측정 전에는 안내 카드만 만든다', () => {
    const card = buildStoreCard({ measurement: null, grade: null, model: null, alternate: null, mock: false });
    expect(card.ready).toBe(false);
    expect(card.measurementLine).toBe('내 발: 아직 재지 않음');
    expect(card.checks.length).toBe(3);
    expect(card.plainText).toContain('아직 재지 않았어요');
    expect(card.say).toBe('');
    expect(card.mockNote).toBeNull();
  });

  it('측정값·후보·대안이 한 장의 글로 묶인다', () => {
    const card = buildStoreCard({
      measurement,
      grade: gradeWide,
      model: model('아식스 노바블라스트 5', ['2E']),
      alternate: model('호카 본디 9', ['2E', '4E']),
      mock: false,
    });
    expect(card.ready).toBe(true);
    expect(gradeWide.grade).toBe('wide');
    expect(card.measurementLine).toBe('발 268mm · 발볼 108mm · 2E · 넓음');
    expect(card.sizeLine).toBe('신발 사이즈 후보 270 / 275mm');
    expect(card.say).toBe('"아식스 노바블라스트 5, 2E 270mm 있나요?"');
    expect(card.fallback).toBe('없으면 "호카 본디 9 2E 270mm도 보여주세요."');
    expect(card.checks).toEqual([
      '아식스 노바블라스트 5에 2E/4E 와이드 옵션이 있나요?',
      '270mm와 275mm 중 발볼이 편한 쪽으로 신어볼 수 있나요?',
      '와이드 옵션이 없으면, 와이드 재고가 있는 다른 모델을 보여주실 수 있나요?',
    ]);
    expect(card.plainText).toContain('[한치수 · 매장 말하기 카드]');
    expect(card.plainText).toContain('내 발 발 268mm · 발볼 108mm · 2E · 넓음');
    expect(card.plainText).toContain('말해 보세요: "아식스 노바블라스트 5, 2E 270mm 있나요?"');
    expect(card.plainText).toContain('없으면 "호카 본디 9 2E 270mm도 보여주세요."');
    expect(card.plainText).toContain('3. 와이드 옵션이 없으면');
    expect(card.plainText).not.toContain('샘플');
  });

  it('아주 넓음(4E) 등급이면 4E 로 문장을 만든다', () => {
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 110 }),
      grade: gradeExtra,
      model: model('아식스 젤 님버스 28', ['2E', '4E']),
      alternate: null,
      mock: false,
    });
    expect(gradeExtra.grade).toBe('extraWide');
    expect(card.say).toBe('"아식스 젤 님버스 28, 4E 270mm 있나요?"');
    expect(card.fallback).toBeNull();
    expect(card.plainText).not.toContain('없으면 "');
  });

  it("'와이드·엑스트라 와이드' 옵션 모델은 넓음(2E) 등급에 '와이드'로 부른다", () => {
    const card = buildStoreCard({
      measurement,
      grade: gradeWide,
      model: model('나이키 페가수스 41', ['와이드', '엑스트라 와이드']),
      alternate: null,
      mock: false,
    });
    expect(card.say).toBe('"나이키 페가수스 41, 와이드 270mm 있나요?"');
  });

  it('샘플 모드면 복사 문구에도 샘플 표기를 남긴다', () => {
    const card = buildStoreCard({
      measurement,
      grade: gradeWide,
      model: model('아식스 노바블라스트 5', ['2E']),
      alternate: null,
      mock: true,
    });
    expect(card.mockNote).toContain('샘플 데이터 기준');
    expect(card.plainText).toContain('샘플 데이터 기준');
  });

  it('후보가 없으면 기본 질문만 남는다', () => {
    const card = buildStoreCard({ measurement, grade: gradeWide, model: null, alternate: null, mock: false });
    expect(card.say).toBe('');
    expect(card.fallback).toBeNull();
    expect(card.checks[0]).toBe('이 모델에 2E/4E 와이드 옵션이 있나요?');
  });
});
