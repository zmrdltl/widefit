import { describe, expect, it } from 'vitest';
import {
  classifyWidth,
  DEFAULT_WIDTH_TOLERANCE_MM,
  GRADE_BOUNDARY_HINT,
  gradeBoundary,
  interpolateThresholds,
  needsWideOption,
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

  it('경계 힌트 문구는 한 줄로 고정돼 있다', () => {
    expect(GRADE_BOUNDARY_HINT).toBe('측정값과 등급 경계가 가까워 매장 실측을 먼저 확인해 주세요.');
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
