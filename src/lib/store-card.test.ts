import { describe, expect, it } from 'vitest';
import type { RecommendationModel } from '../data/types';
import { classifyWidth } from './grade';
import { measureFromManual } from './measure';
import { buildStoreCard, footWidthLegend } from './store-card';

function model(
  name: string,
  options: string[],
  sizes: { min?: number | null; max?: number | null } = {},
): RecommendationModel {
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
    wide: {
      options,
      sizesMinMm: sizes.min ?? null,
      sizesMaxMm: sizes.max ?? null,
      verified: true,
      sourceUrl: null,
      checkedAt: null,
    },
  };
}

describe('buildStoreCard', () => {
  const measurement = measureFromManual({ lengthMm: 268, widthMm: 108 });
  const gradeWide = classifyWidth(268, 108, 'men');
  const gradeExtra = classifyWidth(270, 110, 'men');

  it('측정 전에는 안내 카드만 만든다', () => {
    const card = buildStoreCard({ measurement: null, grade: null, model: null, alternate: null, mock: false });
    expect(card.ready).toBe(false);
    expect(card.measurementLine).toBe('내 발: 아직 재지 않았어요');
    expect(card.checks.length).toBe(3);
    expect(card.checks[0]).toBe('이 모델에 발볼 넓은 사이즈(2E·4E)가 있나요?');
    expect(card.plainText).toContain('아직 재지 않았어요');
    expect(card.say).toBe('');
    expect(card.mockNote).toBeNull();
  });

  it('측정 전 여성 기준으로 전환하면 첫 질문도 여성 와이드(D)·2E로 바뀐다', () => {
    const card = buildStoreCard({ measurement: null, grade: null, model: null, alternate: null, mock: false, sex: 'women' });
    expect(card.ready).toBe(false);
    expect(card.checks[0]).toBe('이 모델에 여성 발볼 넓은 사이즈(D·2E)가 있나요?');
    expect(card.checks.length).toBe(3);
    expect(card.plainText).toContain('1. 이 모델에 여성 발볼 넓은 사이즈(D·2E)가 있나요?');
    expect(card.plainText).not.toContain('2E/4E');
  });

  it('여성 상태에서 발볼 0mm로 초기화해도 첫 질문이 남성 2E/4E로 돌아가지 않는다', () => {
    const gradeWomen = classifyWidth(250, 95, 'women');
    // 초기화 직전: 여성 250/95 측정값이 있던 카드
    const before = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 250, widthMm: 95 }),
      grade: gradeWomen,
      model: model('나이키 페가수스 41', ['와이드', '엑스트라 와이드']),
      alternate: null,
      mock: false,
      sex: 'women',
    });
    expect(before.ready).toBe(true);
    expect(before.checks[0]).toBe('나이키 페가수스 41에 여성 발볼 넓은 사이즈(D·2E)가 있나요?');

    // 발볼 0mm 입력 실패 → measurement·grade는 null, sex는 women으로 남는다
    const card = buildStoreCard({ measurement: null, grade: null, model: null, alternate: null, mock: false, sex: 'women' });
    expect(card.ready).toBe(false);
    expect(card.checks[0]).toBe('이 모델에 여성 발볼 넓은 사이즈(D·2E)가 있나요?');
    expect(card.checks[0]).not.toBe('이 모델에 발볼 넓은 사이즈(2E·4E)가 있나요?');
    expect(card.plainText).not.toContain('2E/4E');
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
      '아식스 노바블라스트 5에 발볼 넓은 사이즈(2E·4E)가 있나요?',
      '이 모델은 발볼 넓은 사이즈 범위를 확인하지 못했어요. 270mm 재고가 있는지 매장에 물어보세요.',
      '270mm와 275mm 중 발볼이 편한 쪽으로 신어볼 수 있나요?',
      '발볼 넓은 사이즈가 없으면, 그 사이즈가 있는 다른 모델을 보여주실 수 있나요?',
    ]);
    expect(card.plainText).toContain('[한치수 · 매장 말하기 카드]');
    expect(card.plainText).toContain('내 발 268mm · 발볼 108mm · 2E · 넓음');
    expect(card.plainText).not.toContain('내 발 발');
    expect(card.plainText).toContain('말해 보세요: "아식스 노바블라스트 5, 2E 270mm 있나요?"');
    expect(card.plainText).toContain('없으면 "호카 본디 9 2E 270mm도 보여주세요."');
    expect(card.plainText).toContain('4. 발볼 넓은 사이즈가 없으면');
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

  it('회귀: 페가수스 41 270×111(4E)은 실제 옵션 표시 이름인 엑스트라 와이드로 묻고, 사용자 측정 등급은 별도 줄에 남는다', () => {
    const grade270 = classifyWidth(270, 111, 'men');
    expect(grade270.grade).toBe('extraWide');
    expect(grade270.gradeCode).toBe('4E');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 111 }),
      grade: grade270,
      model: model('나이키 페가수스 41', ['와이드', '엑스트라 와이드']),
      alternate: model('아식스 젤 님버스 28', ['2E', '4E']),
      mock: false,
    });
    expect(card.say).toBe('"나이키 페가수스 41, 엑스트라 와이드 270mm 있나요?"');
    expect(card.say).not.toContain('4E 270mm');
    // 대체 모델도 그 모델의 실제 옵션 이름을 쓴다
    expect(card.fallback).toBe('없으면 "아식스 젤 님버스 28 4E 270mm도 보여주세요."');
    // 사용자의 측정 등급은 질문 문장이 아니라 측정 줄에 그대로 남는다
    expect(card.measurementLine).toBe('발 270mm · 발볼 111mm · 4E · 아주 넓음');
    expect(card.plainText).toContain('내 발 270mm · 발볼 111mm · 4E · 아주 넓음');
    expect(card.plainText).not.toContain('내 발 발');
    expect(card.plainText).toContain('말해 보세요: "나이키 페가수스 41, 엑스트라 와이드 270mm 있나요?"');
  });

  it('대표가 실제 4E 표기 모델(님버스 28·1080 v15)이면 4E로, 대체가 페가수스 41이면 엑스트라 와이드로 묻는다', () => {
    for (const name of ['아식스 젤 님버스 28', '뉴발란스 1080 v15']) {
      const card = buildStoreCard({
        measurement: measureFromManual({ lengthMm: 270, widthMm: 111 }),
        grade: classifyWidth(270, 111, 'men'),
        model: model(name, ['2E', '4E']),
        alternate: model('나이키 페가수스 41', ['와이드', '엑스트라 와이드']),
        mock: false,
      });
      expect(card.say).toBe(`"${name}, 4E 270mm 있나요?"`);
      expect(card.fallback).toBe('없으면 "나이키 페가수스 41 엑스트라 와이드 270mm도 보여주세요."');
    }
  });

  it("여성 넓음(D) 등급은 '여성 D(넓음)'으로 말한다", () => {
    const gradeD = classifyWidth(250, 91, 'women');
    expect(gradeD.grade).toBe('wide');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 250, widthMm: 91 }),
      grade: gradeD,
      model: model('ASICS Novablast 6', ['2E']),
      alternate: null,
      mock: false,
    });
    expect(card.say).toBe('"ASICS Novablast 6, 여성 D(넓음) 250mm 있나요?"');
  });

  it('샘플 모드면 복사 문구에도 샘플 표기를 남긴다', () => {
    const card = buildStoreCard({
      measurement,
      grade: gradeWide,
      model: model('아식스 노바블라스트 5', ['2E']),
      alternate: null,
      mock: true,
    });
    expect(card.mockNote).toContain('샘플 데이터로 만든 카드예요');
    expect(card.plainText).toContain('샘플 데이터로 만든 카드예요');
  });

  it('후보가 없으면 기본 질문만 남는다', () => {
    const card = buildStoreCard({ measurement, grade: gradeWide, model: null, alternate: null, mock: false });
    expect(card.say).toBe('');
    expect(card.fallback).toBeNull();
    expect(card.checks[0]).toBe('이 모델에 발볼 넓은 사이즈(2E·4E)가 있나요?');
  });

  it('여성 250/95(여성 2E · 아주 넓음)는 남성 4E를 권하지 않고 여성 표기 확인을 안내한다', () => {
    const gradeWomen = classifyWidth(250, 95, 'women');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 250, widthMm: 95 }),
      grade: gradeWomen,
      model: model('나이키 페가수스 41', ['와이드', '엑스트라 와이드']),
      alternate: null,
      mock: false,
    });
    expect(gradeWomen.gradeCode).toBe('2E');
    expect(card.measurementLine).toBe('발 250mm · 발볼 95mm · 여성 2E · 아주 넓음');
    expect(card.say).toContain('여성 2E');
    expect(card.say).toBe('"나이키 페가수스 41, 여성 2E 250mm 있나요?"');
    expect(card.plainText).not.toContain('4E');
    expect(card.checks[0]).toBe('나이키 페가수스 41에 여성 발볼 넓은 사이즈(D·2E)가 있나요?');
    expect(card.checks.some((c) => c.includes('제조사에 여성 2E 표기가 있는지 확인해야 해요'))).toBe(true);
  });

  it('남성 320mm(4E) 확인 범위 최대를 넘는 모델은 카드에 초과 경고를 남긴다', () => {
    const grade320 = classifyWidth(320, 118, 'men');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 320, widthMm: 118 }),
      grade: grade320,
      model: model('뉴발란스 1080 v15', ['2E', '4E'], { min: 250, max: 300 }),
      alternate: null,
      mock: false,
    });
    expect(grade320.chartClamped).toBe('over');
    expect(card.say).toBe('"뉴발란스 1080 v15, 4E 320mm 있나요?"');
    expect(card.checks.some((c) => c.includes('확인 범위 최대 300mm보다 요청 320mm가 커요.'))).toBe(true);
  });

  it('옵션별 범위 회귀: 4E 250mm면 1080 v15(4E 최소 255mm) 카드에는 최소 범위 경고가 붙는다', () => {
    const grade250 = classifyWidth(250, 118, 'men');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 250, widthMm: 118 }),
      grade: grade250,
      model: {
        ...model('뉴발란스 1080 v15', ['2E', '4E'], { min: 250, max: 300 }),
        wide: {
          options: ['2E', '4E'],
          sizesMinMm: 250,
          sizesMaxMm: 300,
          optionRanges: { '2E': { minMm: 250, maxMm: 300 }, '4E': { minMm: 255, maxMm: 300 } },
          verified: true,
          sourceUrl: null,
          checkedAt: null,
        },
      },
      alternate: null,
      mock: false,
    });
    expect(grade250.gradeCode).toBe('4E');
    expect(card.checks.some((c) => c.includes('확인 범위 최소 255mm보다 요청 250mm가 작아요. 다른 모델을 고르세요.'))).toBe(true);

    const card255 = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 255, widthMm: 118 }),
      grade: classifyWidth(255, 118, 'men'),
      model: {
        ...model('뉴발란스 1080 v15', ['2E', '4E'], { min: 250, max: 300 }),
        wide: {
          options: ['2E', '4E'],
          sizesMinMm: 250,
          sizesMaxMm: 300,
          optionRanges: { '2E': { minMm: 250, maxMm: 300 }, '4E': { minMm: 255, maxMm: 300 } },
          verified: true,
          sourceUrl: null,
          checkedAt: null,
        },
      },
      alternate: null,
      mock: false,
    });
    expect(card255.checks.some((c) => c.includes('확인 범위 최대') || c.includes('확인 범위 최소'))).toBe(false);
  });
  it('와이드 옵션·사이즈 범위가 확인된 모델(ok)은 옵션 질문 대신 매장 재고를 묻는다', () => {
    const grade = classifyWidth(268, 107, 'men');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 107 }),
      grade,
      model: {
        ...model('ASICS Novablast 6', ['2E'], { min: 250, max: 290 }),
        wide: {
          options: ['2E'],
          sizesMinMm: 250,
          sizesMaxMm: 290,
          optionRanges: { '2E': { minMm: 250, maxMm: 290 } },
          verified: true,
          sourceUrl: null,
          checkedAt: null,
        },
      },
      alternate: null,
      mock: false,
    });
    expect(grade.gradeCode).toBe('2E');
    expect(card.say).toBe('"ASICS Novablast 6, 2E 270mm 있나요?"');
    expect(card.checks[0]).toBe('매장에 2E 270mm 재고가 있나요?');
    expect(card.checks.some((c) => c.includes('발볼 넓은 사이즈(2E·4E)가 있나요'))).toBe(false);
    expect(card.checks[card.checks.length - 1]).toBe('재고가 없으면, 발볼 넓은 사이즈 재고가 있는 다른 모델을 보여주실 수 있나요?');
    expect(card.plainText).toContain('1. 매장에 2E 270mm 재고가 있나요?');
    expect(card.plainText).not.toMatch(/등급 경계|실측|참고값/);
  });

  it('아주 넓음(4E) 확인 모델(ok)은 4E 재고를 묻는다', () => {
    const grade = classifyWidth(270, 118, 'men');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 118 }),
      grade,
      model: {
        ...model('뉴발란스 1080 v15', ['2E', '4E'], { min: 250, max: 300 }),
        wide: {
          options: ['2E', '4E'],
          sizesMinMm: 250,
          sizesMaxMm: 300,
          optionRanges: { '2E': { minMm: 250, maxMm: 300 }, '4E': { minMm: 255, maxMm: 300 } },
          verified: true,
          sourceUrl: null,
          checkedAt: null,
        },
      },
      alternate: null,
      mock: false,
    });
    expect(card.checks[0]).toBe('매장에 4E 270mm 재고가 있나요?');
    expect(card.plainText).not.toContain('등급 경계');
  });

  it('사진 측정 오차가 커도 카드에는 경고 문구(등급 경계·실측)를 넣지 않는다', () => {
    const photo = (lengthMm: number, widthMm: number) => ({
      ...measureFromManual({ lengthMm, widthMm }),
      source: 'photo' as const,
      uncertaintyLengthMm: 6,
      uncertaintyWidthMm: 5,
    });
    for (const [lengthMm, widthMm] of [[270, 114], [270, 122]] as const) {
      const card = buildStoreCard({
        measurement: photo(lengthMm, widthMm),
        grade: classifyWidth(lengthMm, widthMm, 'men'),
        model: null,
        alternate: null,
        mock: false,
      });
      expect(card.plainText).not.toMatch(/등급 경계|실측|참고값|틀릴/);
    }
  });

  it('여성 와이드 등급은 모델 범위가 확인돼도 여성 와이드 옵션 질문을 유지한다', () => {
    const gradeWomen = classifyWidth(250, 95, 'women');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 250, widthMm: 95 }),
      grade: gradeWomen,
      model: {
        ...model('ASICS Novablast 6', ['2E'], { min: 250, max: 290 }),
        wide: {
          options: ['2E'],
          sizesMinMm: 250,
          sizesMaxMm: 290,
          optionRanges: { '2E': { minMm: 250, maxMm: 290 } },
          verified: true,
          sourceUrl: null,
          checkedAt: null,
        },
      },
      alternate: null,
      mock: false,
    });
    expect(card.checks[0]).toBe('ASICS Novablast 6에 여성 발볼 넓은 사이즈(D·2E)가 있나요?');
    expect(card.checks.some((c) => c.startsWith('매장에 2E'))).toBe(false);
  });

  const levelV4: RecommendationModel = {
    ...model('뉴발란스 퓨어셀 레벨 v4', ['2E'], { min: 250, max: 300 }),
    wide: {
      options: ['2E'],
      sizesMinMm: 250,
      sizesMaxMm: 300,
      optionRanges: { '2E': { minMm: 250, maxMm: 300 } },
      verified: true,
      sourceKind: 'third_party',
      sourceUrl: 'https://kream.co.kr/products/416390',
      checkedAt: '2026-12-26',
      note: '국내 2E 남성 … 250~300. 4E 미확인.',
    },
  };
  const nb1080v15: RecommendationModel = {
    ...model('뉴발란스 1080 v15', ['2E', '4E'], { min: 250, max: 300 }),
    wide: {
      options: ['2E', '4E'],
      sizesMinMm: 250,
      sizesMaxMm: 300,
      optionRanges: { '2E': { minMm: 250, maxMm: 300 }, '4E': { minMm: 255, maxMm: 300 } },
      verified: true,
      sourceKind: 'manufacturer',
      sourceUrl: null,
      checkedAt: '2026-12-26',
    },
  };

  it('회귀: 270/118(4E)에서 레벨 v4는 4E 옵션 미확인을 밝히고 2E로 대체하지 않는다', () => {
    const grade = classifyWidth(270, 118, 'men');
    expect(grade.gradeCode).toBe('4E');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 118 }),
      grade,
      model: levelV4,
      alternate: nb1080v15,
      mock: false,
    });
    expect(card.say).toBe('"뉴발란스 퓨어셀 레벨 v4, 4E 270mm 있나요?"');
    expect(card.fallback).toBe('없으면 "뉴발란스 1080 v15 4E 270mm도 보여주세요."');
    expect(card.checks[0]).toBe(
      '이 모델은 4E 옵션이 확인되지 않았어요. 확인된 옵션은 2E예요. 매장에 4E 270mm 재고가 있는지 물어보세요.',
    );
    expect(card.checks.some((c) => c.includes('매장에 2E'))).toBe(false);
    expect(card.plainText).toContain('말해 보세요: "뉴발란스 퓨어셀 레벨 v4, 4E 270mm 있나요?"');
    expect(card.plainText).toContain(
      '1. 이 모델은 4E 옵션이 확인되지 않았어요. 확인된 옵션은 2E예요. 매장에 4E 270mm 재고가 있는지 물어보세요.',
    );
    expect(card.plainText).not.toContain('2E 270mm');
  });

  it('대조군: 270/118(4E)에서 4E가 확인된 1080 v15는 기존처럼 4E 270mm 재고를 묻는다', () => {
    const grade = classifyWidth(270, 118, 'men');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 118 }),
      grade,
      model: nb1080v15,
      alternate: null,
      mock: false,
    });
    expect(card.say).toBe('"뉴발란스 1080 v15, 4E 270mm 있나요?"');
    expect(card.checks[0]).toBe('매장에 4E 270mm 재고가 있나요?');
    expect(card.plainText).toContain('1. 매장에 4E 270mm 재고가 있나요?');
    expect(card.plainText).not.toContain('4E 옵션이 확인되지 않았어요');
  });

  it('2E 요청(268/107)에서는 레벨 v4를 기존처럼 2E 270mm로 안내한다', () => {
    const grade = classifyWidth(268, 107, 'men');
    expect(grade.gradeCode).toBe('2E');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 107 }),
      grade,
      model: levelV4,
      alternate: null,
      mock: false,
    });
    expect(card.say).toBe('"뉴발란스 퓨어셀 레벨 v4, 2E 270mm 있나요?"');
    expect(card.checks[0]).toBe('매장에 2E 270mm 재고가 있나요?');
    expect(card.plainText).toContain('말해 보세요: "뉴발란스 퓨어셀 레벨 v4, 2E 270mm 있나요?"');
    expect(card.plainText).not.toContain('4E 옵션이 확인되지 않았어요');
  });

  it('4E 요청인데 와이드 옵션 자체가 미확인인 모델은 4E 옵션 미확인만 알린다', () => {
    const grade = classifyWidth(270, 118, 'men');
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 270, widthMm: 118 }),
      grade,
      model: model('뉴발란스 480', [], {}),
      alternate: null,
      mock: false,
    });
    expect(card.say).toBe('"뉴발란스 480, 4E 270mm 있나요?"');
    expect(card.checks[0]).toBe('이 모델은 4E 옵션이 확인되지 않았어요. 매장에 4E 270mm 재고가 있는지 물어보세요.');
    expect(card.plainText).not.toContain('확인된 옵션은');
    expect(card.plainText).not.toContain('2E');
  });
});

describe('buildStoreCard — 등급 경계일 때만 남기는 작은 한 줄', () => {
  const photo = (lengthMm: number, widthMm: number) => ({
    ...measureFromManual({ lengthMm, widthMm }),
    source: 'photo' as const,
    uncertaintyLengthMm: 6,
    uncertaintyWidthMm: 5,
  });
  const NOTE = '사진 추정값 · 매장에서 다른 발볼 옵션도 함께 비교해 보세요.';

  it('데모 사진 268/107(2E·넓음)은 등급 경계라 카드 하단과 복사본에 작은 한 줄이 붙는다', () => {
    const card = buildStoreCard({
      measurement: photo(268, 107),
      grade: classifyWidth(268, 107, 'men'),
      model: model('ASICS Novablast 6', ['2E'], { min: 250, max: 290 }),
      alternate: null,
      mock: false,
    });
    expect(card.boundaryNote).toBe(NOTE);
    expect(card.plainText.endsWith(NOTE)).toBe(true);
    expect(card.plainText).not.toMatch(/등급 경계|실측|틀릴|참고값|경고/);
  });

  it('등급 경계가 아니면(사진 270/122·4E) 한 줄을 넣지 않는다', () => {
    const card = buildStoreCard({
      measurement: photo(270, 122),
      grade: classifyWidth(270, 122, 'men'),
      model: null,
      alternate: null,
      mock: false,
    });
    expect(card.boundaryNote).toBeNull();
    expect(card.plainText).not.toContain('사진 추정값');
  });

  it('길이 ±6mm까지 넣으면 경계가 되는 270/114(4E) 사진은 한 줄이 붙는다', () => {
    const card = buildStoreCard({
      measurement: photo(270, 114),
      grade: classifyWidth(270, 114, 'men'),
      model: null,
      alternate: null,
      mock: false,
    });
    expect(card.boundaryNote).toBe(NOTE);
    expect(card.plainText).not.toMatch(/등급 경계|실측|틀릴|참고값/);
  });

  it('줄자로 직접 잰 값(manual)에는 사진 추정값 한 줄을 넣지 않는다', () => {
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 268, widthMm: 108 }),
      grade: classifyWidth(268, 108, 'men'),
      model: model('ASICS Novablast 6', ['2E'], { min: 250, max: 290 }),
      alternate: null,
      mock: false,
    });
    expect(card.boundaryNote).toBeNull();
    expect(card.plainText).not.toContain('사진 추정값');
  });

  it('매장 카드 측정값 줄도 소수 첫째 자리를 그대로 보여 등급과 모순되지 않는다 (235/101.2 → 발볼 101.2mm · 2E · 넓음)', () => {
    const card = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 235, widthMm: 101.2 }),
      grade: classifyWidth(235, 101.2, 'men'),
      model: model('ASICS Novablast 6', ['2E'], { min: 250, max: 290 }),
      alternate: null,
      mock: false,
    });
    expect(card.measurementLine).toBe('발 235mm · 발볼 101.2mm · 2E · 넓음');
    expect(card.plainText).toContain('발 235mm · 발볼 101.2mm · 2E · 넓음');
    // 235/101.04 → 101mm · D · 보통으로 일치
    const standard = buildStoreCard({
      measurement: measureFromManual({ lengthMm: 235, widthMm: 101.04 }),
      grade: classifyWidth(235, 101.04, 'men'),
      model: null,
      alternate: null,
      mock: false,
    });
    expect(standard.measurementLine).toBe('발 235mm · 발볼 101mm · D · 보통');
  });
});

describe('footWidthLegend — 선택한 성별 발볼 표기 안내', () => {
  it('남성 기준은 D·2E·4E로 안내한다', () => {
    expect(footWidthLegend('men')).toBe('발볼 표기(남성): 보통(D) · 넓음(2E) · 아주 넓음(4E)');
  });

  it('여성 기준은 B·D·2E로 안내한다', () => {
    expect(footWidthLegend('women')).toBe('발볼 표기(여성): 보통(B) · 넓음(D) · 아주 넓음(2E)');
  });
});
