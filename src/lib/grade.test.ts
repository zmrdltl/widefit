import { describe, expect, it } from 'vitest';
import {
  chartLookupLengthMm,
  classifyWidth,
  DEFAULT_LENGTH_TOLERANCE_MM,
  DEFAULT_WIDTH_TOLERANCE_MM,
  formatMeasuredMm,
  gradeBoundary,
  interpolateThresholds,
  needsWideOption,
  photoReferenceNote,
  resolveBoundaryTolerances,
  roundMeasuredMm,
  suggestShoeSizes,
  WIDTH_CHARTS,
} from './grade';

describe('classifyWidth — 뉴발란스 폭 차트 기준', () => {
  it('남성 270mm: 기준값은 B 100 / D 104 / 2E 107 / 4E 110', () => {
    const t = interpolateThresholds(270, 'men');
    expect(t).toEqual({ narrow: 100, standard: 104, wide: 107, extraWide: 110 });
  });

  it('남성 270/104 → 보통 D', () => {
    const g = classifyWidth(270, 104, 'men');
    expect(g.grade).toBe('standard');
    expect(g.gradeCode).toBe('D');
    expect(g.label).toBe('D · 보통');
    expect(g.deltaFromStandardMm).toBeCloseTo(0, 6);
  });

  it('남성 270/107 → 넓음 2E, 270/110 → 아주 넓음 4E, 270/99 → 좁음 B', () => {
    expect(classifyWidth(270, 107, 'men').grade).toBe('wide');
    expect(classifyWidth(270, 107, 'men').gradeCode).toBe('2E');
    expect(classifyWidth(270, 110, 'men').grade).toBe('extraWide');
    expect(classifyWidth(270, 110, 'men').gradeCode).toBe('4E');
    expect(classifyWidth(270, 99, 'men').grade).toBe('narrow');
    expect(classifyWidth(270, 99, 'men').gradeCode).toBe('B');
  });

  it('가장 가까운 기준값으로 고른다 (270/105 → D 104가 2E 107보다 가까움)', () => {
    expect(classifyWidth(270, 105, 'men').grade).toBe('standard');
    expect(classifyWidth(270, 106, 'men').grade).toBe('wide');
  });

  it('여성 표기는 2A·B·D·2E 이고 라벨에 성별 기준을 밝힌다', () => {
    expect(classifyWidth(240, 82, 'women').gradeCode).toBe('2A');
    expect(classifyWidth(240, 86, 'women').gradeCode).toBe('B');
    expect(classifyWidth(240, 89, 'women').gradeCode).toBe('D');
    expect(classifyWidth(240, 93, 'women').gradeCode).toBe('2E');
    expect(classifyWidth(250, 95, 'women').label).toBe('여성 2E · 아주 넓음');
    expect(classifyWidth(270, 104, 'men').label).toBe('D · 보통');
  });

  it('차트 범위 밖 길이는 chartClamped로 표시한다 (남 300mm 초과 상한 고정)', () => {
    expect(classifyWidth(270, 104, 'men').chartClamped).toBeNull();
    const over = classifyWidth(320, 118, 'men');
    expect(over.chartClamped).toBe('over');
    expect(over.chartMaxLengthMm).toBe(300);
    expect(over.thresholds.extraWide).toBe(117);
    expect(classifyWidth(240, 82, 'men').chartClamped).toBe('under');
    expect(classifyWidth(240, 82, 'men').chartMinLengthMm).toBe(250);
  });

  it('표 사이 길이는 선형 보간한다 (267.5mm → D 103 / 2E 106.5 / 4E 109.5)', () => {
    const t = interpolateThresholds(267.5, 'men');
    expect(t.standard).toBeCloseTo(103, 6);
    expect(t.wide).toBeCloseTo(106.5, 6);
    expect(t.extraWide).toBeCloseTo(109.5, 6);
  });

  it('표 범위 밖 길이는 끝값으로 고정한다', () => {
    expect(interpolateThresholds(200, 'men')).toEqual({ narrow: 96, standard: 99, wide: 103, extraWide: 106 });
    expect(interpolateThresholds(400, 'men')).toEqual({ narrow: 106, standard: 110, wide: 114, extraWide: 117 });
  });

  it('deltaFromStandardMm 는 표준(D/B) 기준과의 차이', () => {
    const g = classifyWidth(270, 107, 'men');
    expect(g.deltaFromStandardMm).toBeCloseTo(3, 6);
    expect(g.ratioPct).toBeCloseTo((107 / 270) * 100, 6);
    expect(g.sourceUrl).toBe(WIDTH_CHARTS.men.sourceUrl);
  });

  it('분류 전에 소수 첫째 자리로 맞춘다 — 235/101.04는 101과 같은 보통(D), 235/101.2는 넓음(2E)', () => {
    expect(classifyWidth(235, 101.04, 'men').grade).toBe('standard');
    expect(classifyWidth(235, 101.04, 'men').grade).toBe(classifyWidth(235, 101, 'men').grade);
    expect(classifyWidth(235, 101.2, 'men').grade).toBe('wide');
    expect(classifyWidth(235, 101.04, 'men').deltaFromStandardMm).toBeCloseTo(2, 6);
    // 발 길이 소수도 같은 정밀도로 보간·차트 판정한다
    expect(classifyWidth(270.04, 107, 'men').thresholds).toEqual(classifyWidth(270, 107, 'men').thresholds);
    expect(roundMeasuredMm(101.04)).toBe(101);
    expect(roundMeasuredMm(101.2)).toBe(101.2);
    expect(formatMeasuredMm(101.2)).toBe('101.2');
    expect(formatMeasuredMm(101.0)).toBe('101');
    expect(formatMeasuredMm(101.25)).toBe('101.3');
    // 270.04mm → 270mm 기준 보간 → 제안 사이즈도 270/275
    expect(suggestShoeSizes(270.04)).toEqual([270, 275]);
    expect(suggestShoeSizes(235)).toEqual([235, 240]);
    // gradeBoundary도 같은 정밀도로 본다
    expect(gradeBoundary(235, 101.04, 'men', 0).gapMm).toBe(gradeBoundary(235, 101, 'men', 0).gapMm);
  });
});

describe('gradeBoundary — 등급 경계와 측정 오차', () => {
  it('남성 268/107(2E)은 ±5mm 오차 안에 인접 등급 경계가 걸친다 (아주 넓음 경계 108.1mm까지 1.1mm)', () => {
    const b = gradeBoundary(268, 107, 'men', DEFAULT_WIDTH_TOLERANCE_MM);
    expect(b.near).toBe(true);
    expect(b.gapMm).toBe(1.1);
    expect(b.neighborCode).toBe('4E');
    expect(b.neighborLabel).toBe('아주 넓음');
  });

  it('남성 270/118(4E)은 경계(108.5mm)까지 9.5mm라 경계 힌트가 붙지 않는다', () => {
    const b = gradeBoundary(270, 118, 'men', DEFAULT_WIDTH_TOLERANCE_MM);
    expect(b.near).toBe(false);
    expect(b.gapMm).toBe(9.5);
    expect(b.neighborCode).toBe('2E');
  });

  it('여성 250/95(2E)는 넓음(D) 경계 93.5mm까지 1.5mm라 near', () => {
    const b = gradeBoundary(250, 95, 'women', DEFAULT_WIDTH_TOLERANCE_MM);
    expect(b.near).toBe(true);
    expect(b.gapMm).toBe(1.5);
    expect(b.neighborCode).toBe('D');
  });

  it('오차를 0으로 두면 경계에서 떨어진 값(gap 1.1mm)은 near가 아니다', () => {
    const b = gradeBoundary(268, 107, 'men', 0);
    expect(b.gapMm).toBe(1.1);
    expect(b.near).toBe(false);
    expect(gradeBoundary(268, 107, 'men', 1.2).near).toBe(true);
  });

  it('양축 반례: 남성 270/114(4E)는 발볼 ±5mm만이면 near가 아니지만 길이 ±6mm를 넣으면 near다', () => {
    // 경계 108.5mm까지 5.5mm → 발볼 ±5mm만으로는 도달하지 않는다.
    const widthOnly = gradeBoundary(270, 114, 'men', 5, 0);
    expect(widthOnly.gapMm).toBe(5.5);
    expect(widthOnly.near).toBe(false);

    // 길이 +6mm·발볼 -5mm인 276/109는 넓음(2E)으로 등급이 바뀐다.
    expect(classifyWidth(270, 114, 'men').grade).toBe('extraWide');
    expect(classifyWidth(276, 109, 'men').grade).toBe('wide');
    const twoAxis = gradeBoundary(270, 114, 'men', 5, 6);
    expect(twoAxis.near).toBe(true);
    expect(twoAxis.gapMm).toBe(5.5);
    expect(twoAxis.neighborCode).toBe('2E');
    expect(twoAxis.neighborLabel).toBe('넓음');
  });

  it('양축 반례: 남성 270/122는 길이 ±6mm·발볼 ±5mm 모서리 전부가 4E라 near가 아니다', () => {
    for (const L of [264, 270, 276]) {
      for (const W of [117, 122, 127]) {
        expect(classifyWidth(L, W, 'men').grade).toBe('extraWide');
      }
    }
    const b = gradeBoundary(270, 122, 'men', 5, 6);
    expect(b.near).toBe(false);
    expect(b.gapMm).toBe(13.5);
  });

  it('차트 범위 밖 길이는 상한으로 clamp한 기준으로 양축을 본다 (320/118은 near, 320/122는 아니다)', () => {
    // 320mm는 300mm 기준(2E/4E 경계 115.5mm)으로 계산되고, 발볼 -5mm인 113mm는 2E다.
    expect(classifyWidth(300, 113, 'men').grade).toBe('wide');
    expect(gradeBoundary(320, 118, 'men', 5, 6).near).toBe(true);
    expect(gradeBoundary(320, 122, 'men', 5, 6).near).toBe(false);
  });

  it('resolveBoundaryTolerances: 사진 오차는 그대로, 줄자 입력 0은 참고 오차 ±5mm로 채운다', () => {
    expect(resolveBoundaryTolerances(0, 0)).toEqual({
      lengthMm: DEFAULT_LENGTH_TOLERANCE_MM,
      widthMm: DEFAULT_WIDTH_TOLERANCE_MM,
    });
    expect(resolveBoundaryTolerances(6.2, 4.8)).toEqual({ lengthMm: 6.2, widthMm: 4.8 });
    expect(resolveBoundaryTolerances(undefined, Number.NaN)).toEqual({ lengthMm: 5, widthMm: 5 });
    expect(resolveBoundaryTolerances(-1, -2)).toEqual({ lengthMm: 5, widthMm: 5 });
  });

  it('chartLookupLengthMm: 차트 범위 밖은 interpolateThresholds와 같은 끝값으로 고정된다', () => {
    expect(chartLookupLengthMm(320, 'men')).toBe(300);
    expect(chartLookupLengthMm(240, 'men')).toBe(250);
    expect(chartLookupLengthMm(268, 'men')).toBe(268);
    expect(chartLookupLengthMm(280, 'women')).toBe(270);
    expect(chartLookupLengthMm(200, 'women')).toBe(220);
  });

  it('사진 측정 참고 줄은 축 이름을 밝힌 차분한 한 줄로 고정돼 있다', () => {
    expect(photoReferenceNote(6, 5)).toBe(
      '참고: 사진 추정값이라 발 길이 ±6mm · 발볼 ±5mm 차이가 날 수 있어요. 경계라면 매장에서 위아래 반 치수도 함께 신어 보세요.',
    );
    expect(photoReferenceNote(6, 5)).not.toMatch(/실측|틀릴|100%|정확/);
  });
});

describe('보조 함수', () => {
  it('needsWideOption', () => {
    expect(needsWideOption('wide')).toBe(true);
    expect(needsWideOption('extraWide')).toBe(true);
    expect(needsWideOption('standard')).toBe(false);
    expect(needsWideOption('narrow')).toBe(false);
  });

  it('suggestShoeSizes: 5mm 올림 + 5mm', () => {
    expect(suggestShoeSizes(268)).toEqual([270, 275]);
    expect(suggestShoeSizes(270)).toEqual([270, 275]);
    expect(suggestShoeSizes(271)).toEqual([275, 280]);
    expect(suggestShoeSizes(200)).toEqual([210, 215]);
    expect(suggestShoeSizes(318)).toEqual([320, 325]);
  });

  it('suggestShoeSizes 회귀: 발 길이보다 짧은 사이즈를 돌려주지 않는다 (340 → 320이 아니라 340·345)', () => {
    expect(suggestShoeSizes(340)).toEqual([340, 345]);
    expect(suggestShoeSizes(330)).toEqual([330, 335]);
    expect(suggestShoeSizes(320)).toEqual([320, 325]);
    for (const len of [180, 210, 250, 268, 300, 320, 330, 340, 350]) {
      const [a, b] = suggestShoeSizes(len);
      expect(a).toBeGreaterThanOrEqual(len);
      expect(b).toBeGreaterThan(a);
    }
  });
});
