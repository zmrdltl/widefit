/**
 * AI 추천 모델 × 내 발볼 등급 필터·정렬.
 * - 남성 'wide'(넓음, 2E) → 2E·4E·와이드 옵션이 있는 모델
 * - 남성 'extraWide'(아주 넓음, 4E) → 4E 옵션이 있는 모델
 * - 'standard' / 'narrow' → 전체 (모든 모델의 기본 폭 기준, 필터가 좁히지 않는다)
 * - 여성 'wide'(D) · 'extraWide'(2E) → 자동 추천 보류. 확인된 와이드 옵션 데이터가
 *   남성 기준(2E/4E)이라 여성 폭에 그대로 맞춘다고 말할 수 없다.
 * - 확인된 사이즈 범위(wide.sizesMinMm/sizesMaxMm)가 요청 발 사이즈를 넘으면 추천에서 분리한다.
 */

import type { RecommendationModel, WideOptionInfo } from '../data/types';
import { needsWideOption, type Sex, type WidthGrade } from './grade';

export interface WideFlags {
  has2E: boolean;
  has4E: boolean;
  hasWide: boolean;
}

const RE_2E = /(^|[^a-z0-9])2e([^a-z0-9]|$)/i;
const RE_4E = /(^|[^a-z0-9])4e([^a-z0-9]|$)/i;
const RE_WIDE = /와이드|wide/i;
const RE_EXTRA = /extra\s*wide|엑스트라\s*와이드|아주\s*넓|슈퍼\s*와이드|super\s*wide/i;

export function parseWideOptions(options: readonly string[] | null | undefined): WideFlags {
  const list = options ?? [];
  let has2E = false;
  let has4E = false;
  let hasWide = false;
  for (const raw of list) {
    const s = String(raw).trim();
    if (!s) continue;
    const extra = RE_EXTRA.test(s);
    if (RE_4E.test(s) || extra) has4E = true;
    if (RE_2E.test(s)) has2E = true;
    if (RE_WIDE.test(s) && !extra) hasWide = true;
  }
  return { has2E, has4E, hasWide };
}

export function wideFlagsOf(model: Pick<RecommendationModel, 'wide'>): WideFlags {
  return parseWideOptions(model.wide.options);
}

/** 성별·등급·요청 사이즈 — 발볼 필터 입력. */
export interface FootFitSpec {
  sex: Sex;
  grade: WidthGrade;
  /** 추천 신발 사이즈 후보의 첫 값(mm). 없으면 길이 범위 비교를 생략한다. */
  requestedSizeMm?: number | null;
}

/** 여성 넓음(D)·아주 넓음(2E)은 확인된 와이드 옵션 데이터가 남성 기준이라 자동 추천을 보류한다. */
export function isWomenWideUnverified(spec: FootFitSpec): boolean {
  return spec.sex === 'women' && needsWideOption(spec.grade);
}

/** 좁음·보통은 모든 모델의 기본 폭 기준이라 필터가 목록을 좁히지 않는다. */
export function isAllWidthBasis(spec: FootFitSpec): boolean {
  return !needsWideOption(spec.grade);
}

/** 이 모델이 내 성별·등급의 와이드 기준에 맞는가. spec이 null(측정 전)이면 true. */
export function fitsFoot(model: Pick<RecommendationModel, 'wide'>, spec: FootFitSpec | null): boolean {
  if (spec === null) return true;
  if (isWomenWideUnverified(spec)) return false;
  if (isAllWidthBasis(spec)) return true;
  const flags = wideFlagsOf(model);
  if (spec.grade === 'extraWide') return flags.has4E;
  return flags.has2E || flags.has4E || flags.hasWide;
}

export function sortModels(models: readonly RecommendationModel[]): RecommendationModel[] {
  return [...models].sort((a, b) => {
    if (b.aiCount !== a.aiCount) return b.aiCount - a.aiCount;
    const ra = a.bestRank ?? Number.POSITIVE_INFINITY;
    const rb = b.bestRank ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name, 'ko');
  });
}

/** 확인된 와이드 사이즈 범위와 요청 발 사이즈 비교 결과. */
export type SizeRangeStatus = 'ok' | 'above' | 'below' | 'unknown';

export function sizeRangeStatus(
  wide: Pick<WideOptionInfo, 'sizesMinMm' | 'sizesMaxMm'>,
  requestedSizeMm: number | null | undefined,
): SizeRangeStatus {
  if (requestedSizeMm == null || !Number.isFinite(requestedSizeMm)) return 'unknown';
  if (wide.sizesMinMm == null && wide.sizesMaxMm == null) return 'unknown';
  if (wide.sizesMaxMm != null && requestedSizeMm > wide.sizesMaxMm) return 'above';
  if (wide.sizesMinMm != null && requestedSizeMm < wide.sizesMinMm) return 'below';
  return 'ok';
}

/** 행 배지용 문구 — 요청 사이즈가 확인 범위 밖이면 최대/최소 mm를 함께 밝힌다. */
export function sizeRangeBadge(
  wide: Pick<WideOptionInfo, 'sizesMinMm' | 'sizesMaxMm'>,
  requestedSizeMm: number | null | undefined,
): string | null {
  if (requestedSizeMm == null) return null;
  const status = sizeRangeStatus(wide, requestedSizeMm);
  if (status === 'unknown') return '사이즈 범위 미확인';
  if (status === 'above') return `확인 범위 최대 ${wide.sizesMaxMm}mm — 요청 ${requestedSizeMm}mm 초과`;
  if (status === 'below') return `확인 범위 최소 ${wide.sizesMinMm}mm — 요청 ${requestedSizeMm}mm 미만`;
  return `요청 ${requestedSizeMm}mm 확인 범위 내`;
}

export interface FootFilterResult {
  /** 폭 기준(성별·등급)에 맞는 모델 — 좁음·보통은 전체, 여성 와이드·2E는 빈 배열 */
  widthMatched: RecommendationModel[];
  /** 추천 후보: 폭 기준 일치 + 확인 범위를 넘지 않음(사이즈 범위 미확인 포함) */
  recommended: RecommendationModel[];
  /** 확인 범위(최소/최대 mm) 밖 — 추천에서 분리 */
  outOfRange: RecommendationModel[];
  /** 여성 와이드·2E — 여성 기준 데이터가 없어 자동 추천 보류 */
  womenWideUnverified: boolean;
  /** 좁음·보통 — 필터가 좁히지 않고 전체 표시 */
  allWidthBasis: boolean;
  requestedSizeMm: number | null;
}

export function partitionModelsForFoot(
  models: readonly RecommendationModel[],
  spec: FootFitSpec | null,
): FootFilterResult {
  if (spec === null) {
    const all = sortModels(models);
    return {
      widthMatched: all,
      recommended: all,
      outOfRange: [],
      womenWideUnverified: false,
      allWidthBasis: false,
      requestedSizeMm: null,
    };
  }
  const requestedSizeMm = spec.requestedSizeMm ?? null;
  const womenWideUnverified = isWomenWideUnverified(spec);
  const allWidthBasis = isAllWidthBasis(spec);
  const widthMatched = sortModels(models.filter((m) => fitsFoot(m, spec)));
  if (allWidthBasis || womenWideUnverified) {
    return {
      widthMatched,
      recommended: widthMatched,
      outOfRange: [],
      womenWideUnverified,
      allWidthBasis,
      requestedSizeMm,
    };
  }
  const recommended: RecommendationModel[] = [];
  const outOfRange: RecommendationModel[] = [];
  for (const m of widthMatched) {
    const status = sizeRangeStatus(m.wide, requestedSizeMm);
    if (status === 'above' || status === 'below') outOfRange.push(m);
    else recommended.push(m);
  }
  return { widthMatched, recommended, outOfRange, womenWideUnverified, allWidthBasis, requestedSizeMm };
}

/** '내 발에 맞는 모델만' 필터 결과(추천 후보만). */
export function filterModelsForFoot(
  models: readonly RecommendationModel[],
  spec: FootFitSpec | null,
): RecommendationModel[] {
  return partitionModelsForFoot(models, spec).recommended;
}

/** 근거 출처 3단계: 제조사 공식 / 제3자 참고 / 확인 못 함 */
export type WideSourceTier = 'manufacturer' | 'third_party' | 'none';

export const WIDE_TIER_LABEL: Record<WideSourceTier, string> = {
  manufacturer: '제조사 공식',
  third_party: '제3자 참고',
  none: '확인 못 함',
};

/**
 * 와이드 옵션 근거의 출처 등급.
 * - verified=false → none(확인 못 함)
 * - verified=true + sourceKind='third_party' → third_party(제3자 참고)
 * - 그 외(제조사 공식몰·공식 폭표 등) → manufacturer(제조사 공식)
 */
export function wideSourceTier(wide: WideOptionInfo): WideSourceTier {
  if (!wide.verified) return 'none';
  return wide.sourceKind === 'third_party' ? 'third_party' : 'manufacturer';
}

/** 화면 배지 문구 — 샘플 데이터면 '샘플', 아니면 3단계 라벨. */
export function wideTierLabel(wide: WideOptionInfo, mock: boolean): string {
  if (mock) return '샘플';
  return WIDE_TIER_LABEL[wideSourceTier(wide)];
}

/** "와이드 옵션 요약" 한 줄 — 화면·카드 공용. */
export function wideSummary(wide: WideOptionInfo, mock: boolean): string {
  const options = wide.options.filter((o) => o.trim().length > 0);
  const tier = wideSourceTier(wide);
  if (options.length > 0) {
    const sizes =
      wide.sizesMinMm != null && wide.sizesMaxMm != null ? ` · ${wide.sizesMinMm}–${wide.sizesMaxMm}mm` : '';
    const tag = mock ? ' (샘플)' : tier === 'third_party' ? ' (제3자 참고)' : tier === 'none' ? ' (확인 못 함)' : '';
    return `${options.join(' · ')}${sizes}${tag}`;
  }
  if (mock) return '확인 못 함 (샘플)';
  return tier === 'manufacturer' ? '와이드 옵션 없음' : '확인 못 함';
}
