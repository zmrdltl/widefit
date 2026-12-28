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
import { needsWideOption, suggestShoeSizes, type GradeResult, type Sex, type WidthGrade } from './grade';
import type { MeasurementResult } from './measure';
import {
  absenceLabelOf,
  absenceTierOf,
  absenceValueOf,
  EVIDENCE_TIER_LABELS,
  evidenceAvailabilityNote,
  evidenceCountsForGrade,
  evidenceViewOf,
  footEvidenceTier,
  matchedOptionsForGrade,
  optionTierOf,
  optionTierPhrase,
  resolveEvidenceForGrade,
  resolveOptionEvidence,
  type EvidenceCounts,
  type EvidenceTier,
  type OptionEvidenceTier,
} from '../../scripts/lib/page-meta.mjs';

export type { EvidenceCounts, EvidenceTier, OptionEvidenceTier };
export {
  absenceLabelOf,
  absenceTierOf,
  absenceValueOf,
  evidenceAvailabilityNote,
  evidenceViewOf,
  footEvidenceTier,
  matchedOptionsForGrade,
  optionTierOf,
  optionTierPhrase,
  resolveEvidenceForGrade,
  resolveOptionEvidence,
};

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

/**
 * 매장에서 말할 때 쓰는 평범한 한국어 폭 이름.
 * 공식 옵션 표기 '와이드'/'엑스트라 와이드'를 풀어 '발볼 넓은 사이즈'/'아주 넓은 사이즈'로 말한다.
 * 2E·4E처럼 코드로 적힌 옵션은 그대로 둔다.
 */
export function plainWideOptionLabel(option: string): string {
  const s = option.trim();
  if (!s) return '발볼 넓은 사이즈';
  if (RE_EXTRA.test(s)) return '아주 넓은 사이즈';
  if (RE_WIDE.test(s)) return '발볼 넓은 사이즈';
  return s;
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

/**
 * 이 모델이 내 성별·등급의 와이드 기준에 맞는가. spec이 null(측정 전)이면 true.
 * wide.options만 보지 않고 옵션·성별 입증 등급(optionTier)까지 본다 — 요구 등급에 맞는 옵션의
 * 입증 등급이 'unconfirmed'(차단·미입증)이면 추천 근거로 쓰지 않는다.
 */
export function fitsFoot(model: Pick<RecommendationModel, 'wide'>, spec: FootFitSpec | null): boolean {
  if (spec === null) return true;
  if (isWomenWideUnverified(spec)) return false;
  if (isAllWidthBasis(spec)) return true;
  const options = model.wide.options.filter((o) => o.trim().length > 0);
  if (options.length === 0) return false;
  const matched = matchedOptionsForGrade(options, spec.grade);
  if (matched.length === 0) return false;
  return optionTierOf(model.wide, matched[0], spec.sex) !== 'unconfirmed';
}

/**
 * 요청 등급에 맞는 와이드 옵션이 이 모델에 확인돼 있는지.
 * - 아주 넓음(4E): 4E·엑스트라 와이드 옵션이 있어야 한다 — 2E·와이드로 좁혀 대체하지 않는다.
 * - 넓음(2E): 2E·와이드·4E 중 하나라도 있으면 된다(4E는 더 넓은 쪽이라 그대로 묻는다).
 * - 좁음·보통: 와이드 옵션 요구가 아니므로 true.
 */
export function hasWideOptionForGrade(
  wide: { options?: readonly string[] | null },
  grade: WidthGrade,
): boolean {
  if (!needsWideOption(grade)) return true;
  const flags = parseWideOptions(wide.options);
  if (grade === 'extraWide') return flags.has4E;
  return flags.has2E || flags.has4E || flags.hasWide;
}

/** 남성 기준 요청 와이드 등급 표기 — 배지·카드 문구용 ('4E' / '2E'). */
export function wideRequestCode(grade: WidthGrade): string {
  return grade === 'extraWide' ? '4E' : '2E';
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

/** 발볼 넓은 사이즈가 제조사 공식·판매처 참고·과거 확인으로 실제 확인된 모델인가 (없음·확인 못 함과 구분). */
export function hasConfirmedWideEvidence(model: Pick<RecommendationModel, 'wide'>): boolean {
  const tier = footEvidenceTier(model.wide, 'men', 'wide');
  return tier === 'official' || tier === 'retailer' || tier === 'past_record';
}

/**
 * 측정 전 기본 '전체' 목록 정렬 — 발볼 넓은 사이즈가 확인된 모델(제조사 공식 등)을 먼저 보여 주고,
 * 그 안에서는 기존 AI 호명 수·최고 순위 순서를 그대로 둔다.
 * 발볼 넓은 사이즈가 없다고 확인된 모델('없음')과 확인하지 못한 모델은 뒤로 모은다.
 */
export function sortModelsConfirmedFirst(models: readonly RecommendationModel[]): RecommendationModel[] {
  const ordered = sortModels(models);
  const confirmed = ordered.filter((m) => hasConfirmedWideEvidence(m));
  const rest = ordered.filter((m) => !hasConfirmedWideEvidence(m));
  return [...confirmed, ...rest];
}

/**
 * 확인된 와이드 사이즈 범위와 요청 발 사이즈 비교 결과.
 * - optionUnconfirmed: 요청 등급의 와이드 옵션(예: 4E) 자체가 이 모델에 확인되지 않음.
 *   다른 폭(2E)의 확인 범위로 대신 판정하지 않는다.
 */
export type SizeRangeStatus = 'ok' | 'above' | 'below' | 'unknown' | 'optionUnconfirmed';

/** mm 범위 하나(min~max). 한쪽만 알면 나머지는 null. */
export interface SizeRange {
  minMm: number | null;
  maxMm: number | null;
}

type RangeSource = Pick<WideOptionInfo, 'sizesMinMm' | 'sizesMaxMm'> & {
  options?: readonly string[];
  optionRanges?: Record<string, { minMm: number | null; maxMm: number | null }> | null;
  optionEvidence?: WideOptionInfo['optionEvidence'];
  optionTier?: WideOptionInfo['optionTier'];
  linkStatus?: WideOptionInfo['linkStatus'];
  sourceUrl?: WideOptionInfo['sourceUrl'];
  checkedAt?: WideOptionInfo['checkedAt'];
  sourceKind?: WideOptionInfo['sourceKind'];
  verified?: WideOptionInfo['verified'];
};

/**
 * 이 등급에 대해 매장에서 물을 폭 옵션을 우선순위대로 고른다.
 * - 아주 넓음(4E): 4E → 엑스트라 와이드
 * - 넓음(2E): 2E → 와이드 → 4E → 엑스트라 와이드
 */
function optionCandidates(options: readonly string[], grade: WidthGrade): string[] {
  const clean = options.filter((o) => o.trim().length > 0);
  const pick = (re: RegExp, excludeExtra = false) =>
    clean.filter((o) => re.test(o) && !(excludeExtra && RE_EXTRA.test(o)));
  const groups = grade === 'extraWide' ? [pick(RE_4E), pick(RE_EXTRA)] : [pick(RE_2E), pick(RE_WIDE, true), pick(RE_4E), pick(RE_EXTRA)];
  const ordered: string[] = [];
  for (const group of groups) {
    for (const o of group) if (!ordered.includes(o)) ordered.push(o);
  }
  return ordered;
}

/**
 * 이 등급에 실제로 비교해야 하는 확인 사이즈 범위(mm).
 * 옵션별 범위(wide.optionRanges)가 있으면 이 등급의 옵션 범위를 쓰고, 없으면 모델 공통 범위(sizesMinMm/sizesMaxMm)를 쓴다.
 * 예) 뉴발란스 1080 v15는 2E 250~300mm·4E 255~300mm 라서 4E 요청 250mm는 범위 밖이다.
 */
export function effectiveSizeRange(wide: RangeSource, grade?: WidthGrade | null): SizeRange {
  // 요청 등급의 와이드 옵션이 이 모델에 없으면 다른 폭(예: 2E)의 확인 범위를 빌려 오지 않는다.
  if (grade && needsWideOption(grade) && !hasWideOptionForGrade({ options: wide.options ?? [] }, grade)) {
    return { minMm: null, maxMm: null };
  }
  const optionRanges = wide.optionRanges ?? null;
  if (optionRanges && grade) {
    for (const opt of optionCandidates(wide.options ?? [], grade)) {
      const r = optionRanges[opt];
      if (r) return { minMm: r.minMm ?? null, maxMm: r.maxMm ?? null };
    }
  }
  return { minMm: wide.sizesMinMm ?? null, maxMm: wide.sizesMaxMm ?? null };
}

export function sizeRangeStatus(
  wide: RangeSource,
  requestedSizeMm: number | null | undefined,
  grade?: WidthGrade | null,
): SizeRangeStatus {
  if (requestedSizeMm == null || !Number.isFinite(requestedSizeMm)) return 'unknown';
  if (grade && needsWideOption(grade) && !hasWideOptionForGrade({ options: wide.options ?? [] }, grade)) {
    return 'optionUnconfirmed';
  }
  const range = effectiveSizeRange(wide, grade);
  if (range.minMm == null && range.maxMm == null) return 'unknown';
  if (range.maxMm != null && requestedSizeMm > range.maxMm) return 'above';
  if (range.minMm != null && requestedSizeMm < range.minMm) return 'below';
  return 'ok';
}

/** 행 배지용 문구 — 요청 사이즈가 확인 범위 밖이면 최대/최소 mm를 함께 밝힌다.
 *  과거 기록·링크 접근 불가(past_record·closed·timeout·blocked) 레코드는 '확인 범위 안' 대신
 *  '과거 기록상 Nmm 포함(실제 재고 미확인)'으로 써서 재고 보장처럼 읽히지 않게 한다. */
export function sizeRangeBadge(
  wide: RangeSource,
  requestedSizeMm: number | null | undefined,
  grade?: WidthGrade | null,
  sex: Sex = 'men',
): string | null {
  if (requestedSizeMm == null) return null;
  const status = sizeRangeStatus(wide, requestedSizeMm, grade);
  if (status === 'optionUnconfirmed') {
    const code = grade ? wideRequestCode(grade) : '발볼 넓은 사이즈';
    return `${code} 옵션이 확인되지 않았어요.`;
  }
  if (status === 'unknown') return '사이즈 범위 확인 못 함';
  const range = effectiveSizeRange(wide, grade);
  if (status === 'above') return `확인 범위 최대 ${range.maxMm}mm보다 요청 ${requestedSizeMm}mm가 커요.`;
  if (status === 'below') return `확인 범위 최소 ${range.minMm}mm보다 요청 ${requestedSizeMm}mm가 작아요.`;
  const record = grade && needsWideOption(grade) ? resolveEvidenceForGrade(wide, sex, grade) : null;
  const pastNote = evidenceAvailabilityNote(record, requestedSizeMm);
  if (pastNote) return pastNote;
  return `요청 ${requestedSizeMm}mm는 확인 범위 안에 있어요.`;
}

function formatRange(minMm: number | null | undefined, maxMm: number | null | undefined): string | null {
  const min = minMm ?? null;
  const max = maxMm ?? null;
  if (min != null && max != null) return `${min}–${max}mm`;
  if (max != null) return `${max}mm 이하`;
  if (min != null) return `${min}mm 이상`;
  return null;
}

/**
 * 화면용 사이즈 범위 표기. 옵션별 범위가 있으면 "2E 250–300mm · 4E 255–300mm",
 * 없으면 모델 공통 범위 "250–300mm", 모르면 null.
 */
export function sizeRangeLabel(wide: Pick<WideOptionInfo, 'options' | 'sizesMinMm' | 'sizesMaxMm' | 'optionRanges'>): string | null {
  const optionRanges = wide.optionRanges ?? null;
  if (optionRanges) {
    const parts: string[] = [];
    for (const opt of (wide.options ?? []).filter((o) => o.trim().length > 0)) {
      const r = optionRanges[opt];
      if (!r) continue;
      const text = formatRange(r.minMm, r.maxMm);
      if (text) parts.push(`${opt.trim()} ${text}`);
    }
    if (parts.length > 0) return parts.join(' · ');
  }
  return formatRange(wide.sizesMinMm, wide.sizesMaxMm);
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
  /** 전체 모델의 근거 등급 집계(성별·등급 기준) — 합 = 전체 모델 수 */
  evidence: EvidenceCounts;
  /** 추천 후보(recommended)의 근거 등급 집계 */
  recommendedEvidence: EvidenceCounts;
}

export function partitionModelsForFoot(
  models: readonly RecommendationModel[],
  spec: FootFitSpec | null,
): FootFilterResult {
  if (spec === null) {
    const all = sortModels(models);
    const evidence = evidenceCountsForGrade(models, 'men', 'wide') as EvidenceCounts;
    return {
      widthMatched: all,
      recommended: all,
      outOfRange: [],
      womenWideUnverified: false,
      allWidthBasis: false,
      requestedSizeMm: null,
      evidence,
      recommendedEvidence: evidenceCountsForGrade(all, 'men', 'wide') as EvidenceCounts,
    };
  }
  const requestedSizeMm = spec.requestedSizeMm ?? null;
  const womenWideUnverified = isWomenWideUnverified(spec);
  const allWidthBasis = isAllWidthBasis(spec);
  const evidence = evidenceCountsForGrade(models, spec.sex, spec.grade) as EvidenceCounts;
  const widthMatched = sortModels(models.filter((m) => fitsFoot(m, spec)));
  if (allWidthBasis || womenWideUnverified) {
    return {
      widthMatched,
      recommended: widthMatched,
      outOfRange: [],
      womenWideUnverified,
      allWidthBasis,
      requestedSizeMm,
      evidence,
      recommendedEvidence: evidenceCountsForGrade(widthMatched, spec.sex, spec.grade) as EvidenceCounts,
    };
  }
  const recommended: RecommendationModel[] = [];
  const outOfRange: RecommendationModel[] = [];
  for (const m of widthMatched) {
    const status = sizeRangeStatus(m.wide, requestedSizeMm, spec.grade);
    if (status === 'above' || status === 'below') outOfRange.push(m);
    else recommended.push(m);
  }
  return {
    widthMatched,
    recommended,
    outOfRange,
    womenWideUnverified,
    allWidthBasis,
    requestedSizeMm,
    evidence,
    recommendedEvidence: evidenceCountsForGrade(recommended, spec.sex, spec.grade) as EvidenceCounts,
  };
}

/**
 * 매장 말하기 카드에 자동으로 미리 골라 둘 기본 모델.
 * 추천 후보 목록의 순서(교차표 순서)는 그대로 두고, 요청 사이즈가 확인 범위 안(sizeRangeStatus === 'ok')인
 * 모델을 범위 미확인(unknown) 모델보다 먼저 고른다. 목록 안에 확인 범위 안인 모델이 없으면(예: 320/118처럼
 * 모든 후보가 범위 미확인) 첫 후보를 그대로 둔다. 좁음·보통은 범위 배지를 쓰지 않으므로 첫 후보를 고른다.
 */
export function pickDefaultStoreCardModel(
  models: readonly RecommendationModel[],
  requestedSizeMm: number | null | undefined,
  grade?: WidthGrade | null,
): RecommendationModel | null {
  if (models.length === 0) return null;
  if (grade && needsWideOption(grade) && requestedSizeMm != null) {
    const inRange = models.find((m) => sizeRangeStatus(m.wide, requestedSizeMm, grade) === 'ok');
    if (inRange) return inRange;
  }
  return models[0] ?? null;
}

/** 등급 라벨에서 코드만 뽑는다 — '4E · 아주 넓음' → '4E', '여성 2E · 아주 넓음' → '2E'. */
export function gradeCodeFromLabel(label: string): string {
  return (label.split(' · ')[0] ?? label).replace(/^여성\s+/, '').trim();
}

/**
 * 처음 보는 사람이 바로 읽는 말 — '발볼 넓은 버전(2E)이 나오는 신발'.
 * 여성 등급 라벨('여성 D · 넓음')이면 "여성 발볼 넓은 버전(D)이 나오는 신발"로 코드를 그대로 쓴다.
 */
export function wideShoePhrase(label: string): string {
  const women = label.startsWith('여성 ');
  const code = gradeCodeFromLabel(label);
  return `${women ? '여성 ' : ''}발볼 넓은 버전(${code})이 나오는 신발`;
}

/**
 * 매장 카드 PNG에 넣는 개인화 한 줄 — 예: 'AI 추천 28개 중 내 넓음(2E) 발 후보 13개 · 사이즈 범위 확인 5개, 나머지 8개는 매장에서 확인'.
 * 추천 수는 발 재기 결과와 같은 partitionModelsForFoot 기준(요청 사이즈 범위 밖 제외)이라
 * 화면의 후보 개수와 같다. 사이즈 범위가 확인된 모델이 0개면 '내 발에 맞는 신발'이라고 단정하지 않고
 * '매장 확인 후보 N개 (사이즈 범위 미확인)'으로 실측 근거에 맞게 적는다. 여성 와이드·보통 폭은 그 뜻대로 따로 적는다.
 */
export function personalFitLine(
  models: readonly RecommendationModel[],
  measurement: Pick<MeasurementResult, 'lengthMm'> | null,
  grade: Pick<GradeResult, 'sex' | 'grade' | 'gradeCode' | 'gradeLabel' | 'label'> | null,
): string | null {
  if (!measurement || !grade) return null;
  const total = models.length;
  const requestedSizeMm = suggestShoeSizes(measurement.lengthMm)[0];
  const part = partitionModelsForFoot(models, { sex: grade.sex, grade: grade.grade, requestedSizeMm });
  const gradeName = plainGradeName(grade.label);
  if (part.womenWideUnverified) {
    return `AI 추천 ${total}개 중 여성 ${grade.gradeCode}(${grade.gradeLabel}) 기준은 남성 기준 확인 데이터만 있어 추천을 보류했어요`;
  }
  if (part.allWidthBasis) {
    return `AI 추천 ${total}개 중 내 ${gradeName} 폭 기준으로는 전체 ${total}개를 봐요`;
  }
  const candidateCount = part.recommended.length;
  let confirmed = 0;
  for (const m of part.recommended) {
    if (sizeRangeStatus(m.wide, requestedSizeMm, grade.grade) === 'ok') confirmed += 1;
  }
  const unconfirmed = candidateCount - confirmed;
  if (confirmed === 0) {
    return `AI 추천 ${total}개 중 내 ${gradeName} 발 기준 매장 확인 후보 ${candidateCount}개 (사이즈 범위 미확인)`;
  }
  if (unconfirmed === 0) {
    return `AI 추천 ${total}개 중 내 ${gradeName} 발 기준 사이즈 범위 확인 ${candidateCount}개`;
  }
  return `AI 추천 ${total}개 중 내 ${gradeName} 발 기준 후보 ${candidateCount}개 · 사이즈 범위 확인 ${confirmed}개, 나머지 ${unconfirmed}개는 매장에서 확인`;
}

/** 발볼 필터 결과(내 발볼 기준으로 골라낸 신발만). */
export function filterModelsForFoot(
  models: readonly RecommendationModel[],
  spec: FootFitSpec | null,
): RecommendationModel[] {
  return partitionModelsForFoot(models, spec).recommended;
}

/**
 * 요청 사이즈가 확인 범위 안(sizeRangeStatus==='ok')인 모델의 근거 레코드 분류.
 * '직접 링크'는 그 상점의 실시간 접속·재고를 입증한 것이 아니라 원문 링크가 있는 비과거 기록이라는 뜻이다.
 */
export interface RangeRecordCounts {
  /** 직접 링크(url)가 있고 과거 기록·접근 불가가 아닌 레코드 */
  direct: number;
  /** 직접 링크가 없음(url === null) — 보조 링크만 있거나 원문 미확인 */
  missing: number;
  /** 과거 기록·링크 접근 불가(unavailable: past_record · closed · blocked · timeout) */
  past: number;
}

/** 요청 사이즈가 확인 범위 안인 모델의 근거 레코드를 직접 링크 / 원문 미확인 / 과거 기록으로 나눠 센다. */
export function rangeRecordCounts(
  models: readonly RecommendationModel[],
  requestedSizeMm: number | null | undefined,
  grade: WidthGrade,
  sex: Sex = 'men',
): RangeRecordCounts {
  const counts: RangeRecordCounts = { direct: 0, missing: 0, past: 0 };
  if (requestedSizeMm == null) return counts;
  for (const m of models) {
    if (sizeRangeStatus(m.wide, requestedSizeMm, grade) !== 'ok') continue;
    const record = resolveEvidenceForGrade(m.wide, sex, grade);
    if (record?.unavailable) counts.past += 1;
    else if (record?.url) counts.direct += 1;
    else counts.missing += 1;
  }
  return counts;
}

/** '직접 링크 3 · 원문 미확인 1 · 과거 기록 1' — 있는 항목만 적는다. */
function rangeRecordBreakdownText(c: RangeRecordCounts): string {
  const parts: string[] = [];
  if (c.direct > 0) parts.push(`직접 링크 ${c.direct}`);
  if (c.missing > 0) parts.push(`원문 미확인 ${c.missing}`);
  if (c.past > 0) parts.push(`과거 기록 ${c.past}`);
  return parts.join(' · ');
}

export interface FootFilterSummaryInput {
  /** 전체 모델 수 */
  total: number;
  /** 등급 라벨(예: '4E · 아주 넓음') */
  label: string;
  /** 폭 등급 — 옵션별 사이즈 범위 비교에 쓴다 */
  grade: WidthGrade;
  /** 성별 — 옵션·성별별 근거 레코드(resolveEvidenceForGrade)를 고를 때 쓴다. 없으면 라벨에서 읽는다. */
  sex?: Sex;
  /** 발볼 필터 결과 (근거 등급 집계 포함) */
  result: Pick<FootFilterResult, 'recommended' | 'outOfRange' | 'requestedSizeMm' | 'evidence'>;
}

/** '2E · 넓음' → '넓음(2E)' — 화면 요약 문장에 쓰는 평이한 등급 이름. */
export function plainGradeName(label: string): string {
  const parts = label.split(' · ');
  if (parts.length === 2) return `${parts[1]}(${parts[0]})`;
  return label;
}

/**
 * 발볼 필터의 요약 문구.
 * 필터에 남은 신발(recommended) 안에서 요청 사이즈가 확인 범위 안인 모델(ok)은 근거 레코드 상태로
 * 직접 링크 · 원문 미확인 · 과거 기록을 나눠 세고, 범위를 확인하지 못한 모델(unknown)은 '범위 미확인'으로 따로 센다.
 * 확인 범위를 넘은 모델(outOfRange)은 따로 안내한다.
 * '확인된 건 N개'처럼 실시간 재고·원문 입증으로 과장하지 않도록 '범위 기록'이라고 쓴다.
 */
export function footFilterSummary({ total, label, grade, sex, result }: FootFilterSummaryInput): string {
  const count = result.recommended.length;
  const outCount = result.outOfRange.length;
  const req = result.requestedSizeMm;
  const outSentence = outCount > 0 ? ` 확인 범위를 넘는 ${outCount}개는 아래에 따로 모았어요.` : '';
  const head = `러닝화 ${total}개 중 ${wideShoePhrase(label)}`;
  const evidenceSentence = ` 전체 ${total}개 근거 등급: ${evidenceCountsText(result.evidence, grade)}.`;
  const resolvedSex: Sex = sex ?? (label.startsWith('여성 ') ? 'women' : 'men');

  if (req == null) {
    return `${head}은 ${count}개예요.${evidenceSentence}${outSentence}`;
  }

  let inRange = 0;
  let unknown = 0;
  for (const m of result.recommended) {
    const status = sizeRangeStatus(m.wide, req, grade);
    if (status === 'ok') inRange += 1;
    else if (status === 'unknown' || status === 'optionUnconfirmed') unknown += 1;
  }
  const records = rangeRecordCounts(result.recommended, req, grade, resolvedSex);
  const breakdown = rangeRecordBreakdownText(records);
  const rangeText = `${req}mm 범위 기록 ${inRange}개(${breakdown})`;

  if (unknown === 0) {
    if (count === 0) {
      return `${head}은 없고, ${req}mm 범위 기록이 있는 모델도 없어요.${evidenceSentence}${outSentence}`;
    }
    return `${head} ${count}개는 모두 ${req}mm 범위 기록이 있어요(${breakdown}).${evidenceSentence}${outSentence}`;
  }
  if (inRange === 0) {
    return `${head}은 ${count}개예요. ${req}mm 범위 기록은 없고, 범위 미확인 ${unknown}개는 매장에서 사이즈를 물어봐야 해요.${evidenceSentence}${outSentence}`;
  }
  return `${head}은 ${count}개예요. ${rangeText} · 범위 미확인 ${unknown}개는 매장에서 사이즈를 물어봐야 해요.${evidenceSentence}${outSentence}`;
}

/**
 * 근거 등급 집계 한 줄 — 예: '제조사 공식 5개 · 판매처 참고 7개 · 과거 확인 1개 · 확인 못 함 10개 · 없음 5개'.
 * otherWide가 있을 때만(다른 폭 옵션은 있으나 이 등급 옵션이 없는 모델) 뒤에 붙인다.
 */
export function evidenceCountsText(c: WideOptionCounts, grade?: WidthGrade | null): string {
  const parts = [
    `제조사 공식 ${c.official}개`,
    `판매처 참고 ${c.retailer}개`,
    `과거 확인 ${c.past_record}개`,
    `확인 못 함 ${c.unconfirmed}개`,
    `없음 ${c.none}개`,
  ];
  if (c.otherWide > 0) {
    parts.push(`${grade === 'extraWide' ? '4E 옵션 없음' : '이 등급 옵션 없음'} ${c.otherWide}개`);
  }
  return parts.join(' · ');
}

/**
 * 발볼 넓은 사이즈 근거 등급 — 5단계(제조사 공식 / 판매처 참고 / 과거 확인 · 링크 종료 / 확인 못 함 / 없음).
 * 옵션·성별 입증 등급(optionTier)을 먼저 보고, 없으면 옛 verified·sourceKind·linkStatus로 계산한다.
 */
export type WideSourceTier = EvidenceTier;

export const WIDE_TIER_LABEL: Record<EvidenceTier, string> = EVIDENCE_TIER_LABELS;

export { EVIDENCE_COUNT_LABELS, EVIDENCE_TIER_LABELS } from '../../scripts/lib/page-meta.mjs';

/**
 * 모델의 발볼 넓은 사이즈 근거 등급 — wide.options만 보지 않고 옵션·성별 입증 등급(optionTier)을 본다.
 * grade를 주면 그 등급에 맞는 옵션(2E → 와이드 → 4E → 엑스트라 와이드 순)의 등급을 돌려준다.
 * 옵션이 없으면 none(제조사 공식으로 없음 확인) · unconfirmed(차단·미확인) · past_record.
 */
export function wideSourceTier(wide: WideOptionInfo, sex: Sex = 'men', grade: WidthGrade = 'wide'): EvidenceTier {
  return footEvidenceTier(wide, sex, grade) as EvidenceTier;
}

/** 화면 배지 문구 — 샘플 데이터면 '샘플', 아니면 입증 등급 이름. */
export function wideTierLabel(wide: WideOptionInfo, mock: boolean, sex: Sex = 'men', grade: WidthGrade = 'wide'): string {
  if (mock) return '샘플';
  return WIDE_TIER_LABEL[wideSourceTier(wide, sex, grade)];
}

/** "발볼 넓은 사이즈 요약" 한 줄 — 화면·카드 공용. */
export function wideSummary(wide: WideOptionInfo, mock: boolean, sex: Sex = 'men'): string {
  const options = wide.options.filter((o) => o.trim().length > 0);
  if (options.length > 0) {
    const sizes =
      wide.sizesMinMm != null && wide.sizesMaxMm != null ? ` · ${wide.sizesMinMm}–${wide.sizesMaxMm}mm` : '';
    const phrase = optionTierPhrase(wide, sex) ?? '';
    const tag = mock ? ' (샘플)' : phrase && phrase !== WIDE_TIER_LABEL.official ? ` (${phrase})` : '';
    return `${options.join(' · ')}${sizes}${tag}`;
  }
  if (mock) return '확인 못 함 (샘플)';
  return absenceLabelOf(wide);
}

/** 한 성별·등급 기준 5버킷 근거 등급 집계 — 합이 전체 모델 수와 같다(단일 집계 함수 evidenceCountsForGrade에 위임). */
export type WideOptionCounts = EvidenceCounts;

export function wideOptionCounts(
  models: readonly Pick<RecommendationModel, 'wide'>[],
  sex: Sex = 'men',
  grade: WidthGrade = 'wide',
): WideOptionCounts {
  return evidenceCountsForGrade(models, sex, grade) as WideOptionCounts;
}

/** '전체' 탭 한 줄 요약 — 예: "발볼 넓은 사이즈 근거(남성 기준): 제조사 공식 5개 · 판매처 참고 7개 · 과거 확인 1개 · 확인 못 함 10개 · 없음 5개" */
export function wideOptionSummary(
  models: readonly Pick<RecommendationModel, 'wide'>[],
  sex: Sex = 'men',
  grade: WidthGrade = 'wide',
): string {
  const c = wideOptionCounts(models, sex, grade);
  return `발볼 넓은 사이즈 근거(${sex === 'women' ? '여성' : '남성'} 기준): ${evidenceCountsText(c, grade)}`;
}

/**
 * 모델 전용 패널의 '발볼 넓은 사이즈' 줄·근거 기준을 정한다.
 * 측정 등급이 요구하는 옵션(예: 4E)이 이 모델에 없으면(2E만 있는 모델) '제조사 공식' 줄과
 * '근거: 확인 못 함 · 참고 링크(검증 근거 아님)' 줄이 같은 카드에 함께 뜨지 않도록,
 * 근거 줄을 모델에 실제로 있는 옵션(2E 우선) 기준으로 바꾸고 매장 카드 담기를 막는다.
 */
export interface ModelPanelView {
  /** 측정 등급이 요구하는 옵션이 이 모델에 없다(다른 폭 옵션만 있다) */
  optionMissing: boolean;
  /** 측정 등급의 폭 코드(2E·4E·D·B 등) — 발볼 넓은 등급 요청이 아니면 null */
  requestedCode: string | null;
  /** '발볼 넓은 사이즈: …' 줄 */
  wideText: string;
  /** 요청 등급 옵션이 없을 때의 안내 한 줄 — 없으면 null */
  missingNotice: string | null;
  /** 근거 줄에 쓸 등급 — 요청 등급 옵션이 없으면 모델의 실제 옵션(2E 우선) 기준 */
  evidenceGrade: WidthGrade;
  /** 근거 줄 앞에 붙이는 접두어 — 요청 등급 옵션이 없을 때만 '이 모델의 2E 옵션 근거: ' */
  evidencePrefix: string | null;
  /** '매장 말하기 카드에 담기' 버튼을 쓸 수 있는지 */
  canAddToCard: boolean;
}

export function modelPanelView(
  wide: WideOptionInfo,
  sex: Sex,
  requestedGrade: WidthGrade | null,
  mock: boolean,
  requestedCode: string | null = null,
): ModelPanelView {
  const options = wide.options.map((o) => o.trim()).filter((o) => o.length > 0);
  const req = requestedGrade && needsWideOption(requestedGrade) ? requestedGrade : null;
  const code = req ? requestedCode ?? wideRequestCode(req) : null;
  const matched = req && options.length > 0 ? matchedOptionsForGrade(options, req) : [];
  const optionMissing = Boolean(req && options.length > 0 && matched.length === 0);
  const baseGrade: WidthGrade = req ?? 'wide';
  const wideText =
    options.length > 0
      ? `발볼 넓은 사이즈: ${options.join(' · ')}${sizeRangeLabel(wide) ? ` · ${sizeRangeLabel(wide)}` : ''} (${optionTierPhrase(wide, sex) ?? wideTierLabel(wide, mock, sex, baseGrade)})`
      : `발볼 넓은 사이즈: ${mock ? wideSummary(wide, mock, sex) : absenceValueOf(wide)}`;
  if (!optionMissing) {
    return {
      optionMissing: false,
      requestedCode: code,
      wideText,
      missingNotice: null,
      evidenceGrade: baseGrade,
      evidencePrefix: null,
      canAddToCard: true,
    };
  }
  const ownOption = matchedOptionsForGrade(options, 'wide')[0] ?? options[0];
  return {
    optionMissing: true,
    requestedCode: code,
    wideText,
    missingNotice: `요청하신 ${code} 옵션 근거는 확인되지 않았어요. 이 모델에서 확인된 발볼 넓은 옵션은 ${options.join(' · ')}예요. 매장 말하기 카드에는 ${code} 옵션이 확인된 모델만 담을 수 있어요.`,
    evidenceGrade: 'wide',
    evidencePrefix: `이 모델의 ${ownOption} 옵션 근거: `,
    canAddToCard: false,
  };
}
