export declare const SITE_URL: string;
export declare const ROOT_TITLE: string;
export type OptionEvidenceTier = 'official' | 'retailer' | 'past_record' | 'unconfirmed';
export type EvidenceTier = OptionEvidenceTier | 'none';
export declare const OPTION_TIER_LABELS: Record<OptionEvidenceTier, string>;
export declare const EVIDENCE_TIER_LABELS: Record<EvidenceTier, string>;
export declare const EVIDENCE_COUNT_LABELS: Record<EvidenceTier, string>;
export interface EvidenceCounts {
  official: number;
  retailer: number;
  past_record: number;
  unconfirmed: number;
  none: number;
  otherWide: number;
}
export interface WideOptionStats {
  total: number;
  wideYes: number;
  exact2E: number;
  exact4E: number;
  union2E4E: number;
  otherWide: number;
  official: number;
  retailer: number;
  pastRecord: number;
  unconfirmed: number;
  none: number;
  otherGradeWide: number;
}
export declare function matchedOptionsForGrade(options: unknown, grade: string): string[];
export declare function optionTierOf(wide: unknown, option: unknown, sex?: string): OptionEvidenceTier;
export declare function absenceTierOf(wide: unknown): EvidenceTier;
export declare function footEvidenceTier(wide: unknown, sex?: string, grade?: string): EvidenceTier;
export declare function evidenceCountsForGrade(models: unknown, sex?: string, grade?: string): EvidenceCounts;
export declare function optionTierPhrase(wide: unknown, sex?: string): string | null;
export declare function absenceLabelOf(wide: unknown): string;
export declare function absenceValueOf(wide: unknown): string;
export declare function wideOptionStats(snapshot: unknown): WideOptionStats;
export declare function evidenceCountsLine(ev: {
  official: number;
  retailer: number;
  past_record: number;
  unconfirmed: number;
  none: number;
}): string;
export declare function buildSiteDescription(snapshot: unknown): string;
export declare function buildModelTitle(model: { name: string }): string;
export declare function buildQuestionTitle(question: { text: string }): string;
export declare function wideTierOf(wide: unknown, sex?: string, grade?: string): EvidenceTier;
export declare function sizeRangeLabel(wide: unknown): string | null;
export declare function buildModelDescription(
  model: { name: string; brand: string; aiCount: number; aiTotal: number; wide: unknown },
  snapshot: unknown,
): string;
export declare function buildQuestionDescription(question: {
  text: string;
  responsesTotal: number;
  wideMentionResponses: number;
}): string;
export declare function evidenceLinkText(wide: unknown, sex?: string, grade?: string): string;
export declare function evidenceTierLabel(wide: unknown, sex?: string, grade?: string): string;
export declare function evidenceLinkStatusLabel(wide: unknown): string | null;
export declare function evidenceScopeNote(wide: unknown): string | null;
export declare function evidenceLinkCounts(snapshot: unknown): { normal: number; closed: number; blocked: number; timeout: number };
export declare const GENRANK_FIXED_SOURCE_NOTE: string;
