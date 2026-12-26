/**
 * AI 추천 모델 × 내 발볼 등급 필터·정렬.
 * - 'wide'(넓음, 2E) → 2E·4E·와이드 옵션이 있는 모델
 * - 'extraWide'(아주 넓음, 4E) → 4E 옵션이 있는 모델
 * - 'standard' / 'narrow' → 전체 (보통 폭은 모든 모델의 기본 폭)
 */

import type { RecommendationModel, WideOptionInfo } from '../data/types';
import type { WidthGrade } from './grade';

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

/** 이 모델에 내 등급에 맞는 와이드 옵션이 있는가. 등급이 null(측정 전)이면 true. */
export function fitsFoot(model: Pick<RecommendationModel, 'wide'>, grade: WidthGrade | null): boolean {
  if (grade === null) return true;
  const flags = wideFlagsOf(model);
  if (grade === 'extraWide') return flags.has4E;
  if (grade === 'wide') return flags.has2E || flags.has4E || flags.hasWide;
  return true;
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

export function filterModelsForFoot(
  models: readonly RecommendationModel[],
  grade: WidthGrade | null,
): RecommendationModel[] {
  return sortModels(models.filter((m) => fitsFoot(m, grade)));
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
