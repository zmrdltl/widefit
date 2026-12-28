/**
 * 발볼 등급 판정 — 발 길이별 '뉴발란스 폭 차트(남성/여성)' 기준값을 선형 보간해
 * 내 발볼(mm)이 어느 폭 칸에 가장 가까운지 고른다.
 *
 * 출처: sizeruler.com '발볼 넓은 기준' 문서에 정리된 뉴발란스 폭별 발 너비 차트
 *        (https://sizeruler.com/foot-width/, 2026-12-25 열람).
 * 브랜드마다 러스트(골)가 달라 같은 2E도 다르므로, 이 등급은 '매장에서 확인할 기준'이지
 * 구매 확정값이 아니다. 등급 표기는 뉴발란스 기준(남성 B·D·2E·4E / 여성 2A·B·D·2E)이다.
 */

export type Sex = 'men' | 'women';
export type WidthGrade = 'narrow' | 'standard' | 'wide' | 'extraWide';

export interface WidthRow {
  lengthMm: number;
  narrow: number;
  standard: number;
  wide: number;
  extraWide: number;
}

export interface WidthChart {
  codes: readonly [string, string, string, string];
  rows: readonly WidthRow[];
  sourceUrl: string;
  sourceLabel: string;
}

const SOURCE_URL = 'https://sizeruler.com/foot-width/';
const SOURCE_LABEL = '뉴발란스 공개 폭 차트(정리본) 기준';

export const WIDTH_CHARTS: Record<Sex, WidthChart> = {
  men: {
    codes: ['B', 'D', '2E', '4E'],
    rows: [
      { lengthMm: 250, narrow: 96, standard: 99, wide: 103, extraWide: 106 },
      { lengthMm: 255, narrow: 97, standard: 100, wide: 104, extraWide: 107 },
      { lengthMm: 260, narrow: 98, standard: 101, wide: 105, extraWide: 108 },
      { lengthMm: 265, narrow: 99, standard: 102, wide: 106, extraWide: 109 },
      { lengthMm: 270, narrow: 100, standard: 104, wide: 107, extraWide: 110 },
      { lengthMm: 275, narrow: 101, standard: 105, wide: 108, extraWide: 111 },
      { lengthMm: 280, narrow: 102, standard: 106, wide: 109, extraWide: 113 },
      { lengthMm: 285, narrow: 103, standard: 107, wide: 110, extraWide: 114 },
      { lengthMm: 290, narrow: 104, standard: 108, wide: 111, extraWide: 115 },
      { lengthMm: 295, narrow: 105, standard: 109, wide: 113, extraWide: 116 },
      { lengthMm: 300, narrow: 106, standard: 110, wide: 114, extraWide: 117 },
    ],
    sourceUrl: SOURCE_URL,
    sourceLabel: SOURCE_LABEL,
  },
  women: {
    codes: ['2A', 'B', 'D', '2E'],
    rows: [
      { lengthMm: 220, narrow: 78, standard: 81, wide: 85, extraWide: 88 },
      { lengthMm: 225, narrow: 79, standard: 83, wide: 86, extraWide: 89 },
      { lengthMm: 230, narrow: 80, standard: 84, wide: 87, extraWide: 90 },
      { lengthMm: 235, narrow: 81, standard: 85, wide: 88, extraWide: 92 },
      { lengthMm: 240, narrow: 82, standard: 86, wide: 89, extraWide: 93 },
      { lengthMm: 245, narrow: 83, standard: 87, wide: 90, extraWide: 94 },
      { lengthMm: 250, narrow: 84, standard: 88, wide: 92, extraWide: 95 },
      { lengthMm: 255, narrow: 85, standard: 89, wide: 93, extraWide: 96 },
      { lengthMm: 260, narrow: 86, standard: 90, wide: 94, extraWide: 97 },
      { lengthMm: 265, narrow: 87, standard: 91, wide: 95, extraWide: 98 },
      { lengthMm: 270, narrow: 88, standard: 92, wide: 96, extraWide: 99 },
    ],
    sourceUrl: SOURCE_URL,
    sourceLabel: SOURCE_LABEL,
  },
};

export const GRADE_KO: Record<WidthGrade, string> = {
  narrow: '좁음',
  standard: '보통',
  wide: '넓음',
  extraWide: '아주 넓음',
};

export interface WidthThresholds {
  narrow: number;
  standard: number;
  wide: number;
  extraWide: number;
}

/**
 * 측정값(mm) 공통 정밀도 — 소수 첫째 자리.
 * 등급 분류(grade)·공유 링크(share-link)·저장(storage)·표시(measure-view·store-card)가
 * 모두 분류 전에 같은 정밀도로 맞춘다. 그래야 `235/101.04`는 어디서나 101mm·보통(D),
 * `235/101.2`는 어디서나 101.2mm·넓음(2E)으로 일치한다.
 */
export function roundMeasuredMm(value: number): number {
  return Math.round(value * 10) / 10;
}

/** 저장·계산된 mm를 화면에 보여 줄 글자 — 정수는 그대로(101), 소수는 첫째 자리까지(101.2). */
export function formatMeasuredMm(value: number): string {
  const r = roundMeasuredMm(value);
  if (!Number.isFinite(r)) return String(value);
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** 표 범위 밖이면 끝값으로 고정, 안이면 인접 두 행을 선형 보간(0.1mm 단위). */
export function interpolateThresholds(lengthMm: number, sex: Sex): WidthThresholds {
  const length = roundMeasuredMm(lengthMm);
  const { rows } = WIDTH_CHARTS[sex];
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  if (!Number.isFinite(length) || length <= first.lengthMm) {
    return { narrow: first.narrow, standard: first.standard, wide: first.wide, extraWide: first.extraWide };
  }
  if (length >= last.lengthMm) {
    return { narrow: last.narrow, standard: last.standard, wide: last.wide, extraWide: last.extraWide };
  }
  for (let i = 0; i < rows.length - 1; i++) {
    const lo = rows[i]!;
    const hi = rows[i + 1]!;
    if (length >= lo.lengthMm && length <= hi.lengthMm) {
      const t = (length - lo.lengthMm) / (hi.lengthMm - lo.lengthMm);
      const mix = (k: keyof Omit<WidthRow, 'lengthMm'>) =>
        Math.round((lo[k] + (hi[k] - lo[k]) * t) * 10) / 10;
      return { narrow: mix('narrow'), standard: mix('standard'), wide: mix('wide'), extraWide: mix('extraWide') };
    }
  }
  return { narrow: last.narrow, standard: last.standard, wide: last.wide, extraWide: last.extraWide };
}

export interface GradeResult {
  sex: Sex;
  grade: WidthGrade;
  /** 예: 'D' / '2E' (여성은 2A·B·D·2E) */
  gradeCode: string;
  /** 예: '보통' / '넓음' */
  gradeLabel: string;
  /** 예: '2E · 넓음', 여성은 '여성 2E · 아주 넓음' */
  label: string;
  ratioPct: number;
  thresholds: WidthThresholds;
  /** 같은 발 길이의 '표준(D/B)' 기준값과 비교한 차이(mm). +면 표준보다 넓음 */
  deltaFromStandardMm: number;
  /** 내 발볼과 가장 가까운 기준값의 차이(mm) */
  nearestDistanceMm: number;
  sourceUrl: string;
  sourceLabel: string;
  /** 발 길이가 차트 범위 밖이라 끝값(상한/하한)을 그대로 적용했는지 */
  chartClamped: 'over' | 'under' | null;
  chartMinLengthMm: number;
  chartMaxLengthMm: number;
}

/** 발볼(mm)이 어느 폭 칸에 가장 가까운지 고른다. 입력은 분류 전에 소수 첫째 자리로 맞춘다. */
export function classifyWidth(lengthMm: number, widthMm: number, sex: Sex): GradeResult {
  const length = roundMeasuredMm(lengthMm);
  const width = roundMeasuredMm(widthMm);
  const chart = WIDTH_CHARTS[sex];
  const thresholds = interpolateThresholds(length, sex);
  const candidates: Array<[WidthGrade, number]> = [
    ['narrow', thresholds.narrow],
    ['standard', thresholds.standard],
    ['wide', thresholds.wide],
    ['extraWide', thresholds.extraWide],
  ];
  let best: [WidthGrade, number] = candidates[0]!;
  let bestDist = Math.abs(width - best[1]);
  for (const c of candidates.slice(1)) {
    const d = Math.abs(width - c[1]);
    if (d < bestDist) {
      best = c;
      bestDist = d;
    }
  }
  const idx = candidates.findIndex((c) => c[0] === best[0]);
  const grade = best[0];
  const gradeCode = chart.codes[idx]!;
  const gradeLabel = GRADE_KO[grade];
  const chartMinLengthMm = chart.rows[0]!.lengthMm;
  const chartMaxLengthMm = chart.rows[chart.rows.length - 1]!.lengthMm;
  const chartClamped: GradeResult['chartClamped'] =
    length > chartMaxLengthMm ? 'over' : length < chartMinLengthMm ? 'under' : null;
  return {
    sex,
    grade,
    gradeCode,
    gradeLabel,
    label: `${sex === 'women' ? '여성 ' : ''}${gradeCode} · ${gradeLabel}`,
    ratioPct: (width / length) * 100,
    thresholds,
    deltaFromStandardMm: width - thresholds.standard,
    nearestDistanceMm: bestDist,
    sourceUrl: chart.sourceUrl,
    sourceLabel: chart.sourceLabel,
    chartClamped,
    chartMinLengthMm,
    chartMaxLengthMm,
  };
}

/** 검색·필터용: 이 등급이 '와이드(2E)·아주 넓음(4E)' 쪽인지. */
export function needsWideOption(grade: WidthGrade): boolean {
  return grade === 'wide' || grade === 'extraWide';
}

/** 줄자 직접 입력처럼 오차 추정값이 없을 때 등급 경계를 살필 때 쓰는 참고 발볼 오차(mm). */
export const DEFAULT_WIDTH_TOLERANCE_MM = 5;
/** 같은 참고 정책의 발 길이 오차(mm) — 사진 측정은 실제 계산 오차(uncertaintyLengthMm)를 쓴다. */
export const DEFAULT_LENGTH_TOLERANCE_MM = 5;

/** 사진 측정 뒤 화면에 작은 글씨로 보여 주는 한 줄 참고 — 경고 상자 대신 차분한 안내만 남긴다. */
export function photoReferenceNote(lengthUncertaintyMm: number, widthUncertaintyMm: number): string {
  return `참고: 사진 추정값이라 발 길이 ±${lengthUncertaintyMm}mm · 발볼 ±${widthUncertaintyMm}mm 차이가 날 수 있어요. 경계라면 매장에서 위아래 반 치수도 함께 신어 보세요.`;
}

/** 등급 경계가 측정 오차 안에 걸칠 때 매장 말하기 카드 하단·복사본에 남기는 작은 회색 한 줄. */
export const GRADE_BOUNDARY_CARD_NOTE = '사진 추정값 · 매장에서 다른 발볼 옵션도 함께 비교해 보세요.';

export interface GradeBoundaryTolerances {
  lengthMm: number;
  widthMm: number;
}

/**
 * 측정 오차(±) 해석 — 사진·데모 측정은 계산된 불확실성(양축)을 그대로 쓰고,
 * 줄자 직접 입력처럼 오차가 0이거나 없는 값은 길이·발볼 모두 참고 오차 ±5mm를 쓴다.
 */
export function resolveBoundaryTolerances(
  lengthUncertaintyMm: number | undefined,
  widthUncertaintyMm: number | undefined,
): GradeBoundaryTolerances {
  const pick = (v: number | undefined, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
  return {
    lengthMm: pick(lengthUncertaintyMm, DEFAULT_LENGTH_TOLERANCE_MM),
    widthMm: pick(widthUncertaintyMm, DEFAULT_WIDTH_TOLERANCE_MM),
  };
}

/**
 * 실제 차트 조회에 쓰는 기준 발 길이(mm) — interpolateThresholds처럼 차트 범위 밖이면
 * 상한/하한 끝값으로 고정한다. 화면의 '○○mm 기준 발볼 값' 표기를 측정 길이와 구분할 때 쓴다.
 */
export function chartLookupLengthMm(lengthMm: number, sex: Sex): number {
  const length = roundMeasuredMm(lengthMm);
  const { rows } = WIDTH_CHARTS[sex];
  const min = rows[0]!.lengthMm;
  const max = rows[rows.length - 1]!.lengthMm;
  if (!Number.isFinite(length)) return min;
  return Math.min(max, Math.max(min, length));
}

export interface GradeBoundaryResult {
  /** 등급이 바뀌는 경계(인접 두 등급 기준값의 중간값)까지 가장 가까운 거리(mm) */
  gapMm: number;
  /** 경계 반대편 인접 등급 이름 (예: '보통', '아주 넓음') */
  neighborLabel: string;
  /** 경계 반대편 인접 등급 코드 (예: 'D', '4E') */
  neighborCode: string;
  /** 길이 오차(±)와 발볼 오차(±) 범위 안에서 등급이 뒤집힐 수 있는지 */
  near: boolean;
}

/**
 * 지금 등급과 인접 등급의 경계까지 거리를 재고, 양축(길이 ±·발볼 ±) 측정 오차 안에서
 * 등급이 뒤집힐 수 있는지 판정한다.
 * classifyWidth는 '가장 가까운 기준값'을 고르므로, 등급이 바뀌는 경계는 인접 두 기준값의 중간값이다.
 * 길이에 따라 기준값이 선형 보간되고 차트 밖은 끝값으로 고정되므로, 오차 범위 안의
 * 길이 끝점·현재 길이·차트 행 경계와 발볼 끝점만 확인하면 범위 전체에서 등급이 바뀔 수 있는지 빠짐없이 판정된다.
 * 예) 남성 270/114(4E)는 발볼 오차만 ±5mm면 경계 108.5mm까지 5.5mm라 안내가 없지만,
 *     길이 오차까지 ±6mm를 넣은 276/109(2E)가 범위 안이라 등급이 뒤집힐 수 있다.
 * lengthToleranceMm를 생략하면 widthToleranceMm와 같은 참고 오차를 길이에도 적용한다(0을 주면 길이 축은 보지 않는다).
 */
export function gradeBoundary(
  lengthMm: number,
  widthMm: number,
  sex: Sex,
  widthToleranceMm: number,
  lengthToleranceMm: number = widthToleranceMm,
): GradeBoundaryResult {
  const length = roundMeasuredMm(lengthMm);
  const width = roundMeasuredMm(widthMm);
  const chart = WIDTH_CHARTS[sex];
  const thresholds = interpolateThresholds(length, sex);
  const order: Array<[WidthGrade, number]> = [
    ['narrow', thresholds.narrow],
    ['standard', thresholds.standard],
    ['wide', thresholds.wide],
    ['extraWide', thresholds.extraWide],
  ];
  const nominal = classifyWidth(length, width, sex).grade;
  const idx = order.findIndex(([g]) => g === nominal);
  const boundaries: Array<{ at: number; neighborIdx: number }> = [];
  if (idx > 0) boundaries.push({ at: (order[idx - 1]![1] + order[idx]![1]) / 2, neighborIdx: idx - 1 });
  if (idx < order.length - 1) boundaries.push({ at: (order[idx]![1] + order[idx + 1]![1]) / 2, neighborIdx: idx + 1 });
  let best = boundaries[0]!;
  for (const c of boundaries.slice(1)) {
    if (Math.abs(width - c.at) < Math.abs(width - best.at)) best = c;
  }
  const rawGapMm = Math.abs(width - best.at);
  const gapMm = Math.round(rawGapMm * 10) / 10;
  const dW = Number.isFinite(widthToleranceMm) && widthToleranceMm > 0 ? widthToleranceMm : 0;
  const dL = Number.isFinite(lengthToleranceMm) && lengthToleranceMm > 0 ? lengthToleranceMm : 0;

  // 길이 축: 차트 범위로 clamp한 끝점 + 현재 길이 + 범위 안의 차트 행 경계.
  const minChartL = chart.rows[0]!.lengthMm;
  const maxChartL = chart.rows[chart.rows.length - 1]!.lengthMm;
  const baseL = Number.isFinite(length) ? length : minChartL;
  const clampL = (v: number) => Math.min(maxChartL, Math.max(minChartL, v));
  const lLo = clampL(baseL - dL);
  const lHi = clampL(baseL + dL);
  const sampleLengths = new Set<number>([clampL(baseL), lLo, lHi]);
  for (const row of chart.rows) {
    if (row.lengthMm > lLo && row.lengthMm < lHi) sampleLengths.add(row.lengthMm);
  }
  const sampleWidths = dW > 0 ? [width - dW, width + dW] : [width];
  let flips = false;
  for (const L of sampleLengths) {
    for (const W of sampleWidths) {
      if (classifyWidth(L, W, sex).grade !== nominal) {
        flips = true;
        break;
      }
    }
    if (flips) break;
  }
  const near = flips || rawGapMm <= dW + 1e-9;

  return {
    gapMm,
    neighborCode: chart.codes[best.neighborIdx]!,
    neighborLabel: GRADE_KO[order[best.neighborIdx]![0]],
    near,
  };
}

/**
 * 발 길이(mm)로 매장에서 물어볼 신발 사이즈 후보 2개(KR mm 표기).
 * 5mm 단위로 올림한 값과 그 +5mm. 예) 268 → [270, 275], 270 → [270, 275], 340 → [340, 345].
 * 발 길이보다 짧은 사이즈는 내지 않는다. 상한으로 잘라 줄이지 않고, 작은 발만 210mm를 하한으로 둔다.
 * 브랜드 여유분(+5~10mm)은 매장에서 확인하도록 안내한다.
 */
export function suggestShoeSizes(lengthMm: number): [number, number] {
  const length = roundMeasuredMm(lengthMm);
  const rounded = Number.isFinite(length) ? Math.ceil(length / 5) * 5 : 210;
  const firstSize = Math.max(210, rounded);
  const secondSize = firstSize + 5;
  return [firstSize, secondSize];
}
