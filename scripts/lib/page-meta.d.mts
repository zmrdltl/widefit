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
export declare const EVIDENCE_MISSING_DIRECT_LINK_TEXT: string;
export interface ResolvedOptionEvidence {
  option: string;
  sex: 'men' | 'women';
  tier: OptionEvidenceTier;
  url: string | null;
  label: string | null;
  sku: string | null;
  checkedAt: string | null;
  linkStatus: 'ok' | 'closed' | 'blocked' | 'timeout' | null;
  note: string | null;
  reference: {
    url: string;
    label: string;
    option: string;
    sex: 'men' | 'women';
    tier: OptionEvidenceTier | null;
    sku: string | null;
    checkedAt: string | null;
    linkStatus: 'ok' | 'closed' | 'blocked' | 'timeout' | null;
  } | null;
  fromOptionEvidence: boolean;
  unavailable: boolean;
}
export interface EvidenceView {
  hasRecord: boolean;
  tier: EvidenceTier;
  tierLabel: string;
  link: { url: string; text: string; label: string | null } | null;
  missingText: string | null;
  reference: { url: string; text: string; label: string } | null;
  metaText: string;
  availability: string | null;
  statusLine: string | null;
  scopeLine: string | null;
  unconfirmedNote: string | null;
  record: ResolvedOptionEvidence | null;
}
export declare function resolveOptionEvidence(wide: unknown, option: unknown, sex?: string): ResolvedOptionEvidence;
export declare function resolveEvidenceForGrade(wide: unknown, sex?: string, grade?: string): ResolvedOptionEvidence | null;
export declare function evidenceRecordLinkText(record: unknown): string | null;
export declare function evidenceReferenceText(reference: unknown): string | null;
export declare function evidenceRecordMetaText(record: unknown): string;
export declare function evidenceAvailabilityNote(record: unknown, requestedSizeMm?: number | null): string | null;
export declare function evidenceViewOf(wide: unknown, sex?: string, grade?: string): EvidenceView;
export declare function evidenceLinkText(wide: unknown, sex?: string, grade?: string): string;
export declare function evidenceTierLabel(wide: unknown, sex?: string, grade?: string): string;
export declare function evidenceLinkStatusLabel(wide: unknown): string | null;
export declare function evidenceScopeNote(wide: unknown): string | null;
export declare function evidenceLinkCounts(snapshot: unknown): { normal: number; closed: number; blocked: number; timeout: number };
export declare const GENRANK_FIXED_SOURCE_NOTE: string;
export declare const GENRANK_RUNNING_CATEGORY_URL: string;
export declare const BRAND_ALIASES: Record<string, string>;
export declare function brandSlug(brand: unknown): string;
export declare function brandPageUrl(slug: string): string;
export interface BrandWideRow {
  brand: string;
  slug: string;
  total: number;
  confirmed: number;
  pct: number;
  official: number;
  retailer: number;
  pastRecord: number;
  unconfirmed: number;
  none: number;
  otherWide: number;
  major: boolean;
  models: unknown[];
}
export declare function brandWideStats(snapshot: unknown): BrandWideRow[];
export declare function majorBrandRows(snapshot: unknown): BrandWideRow[];
export declare function buildBrandTitle(row: { brand: string; total: number; confirmed: number }): string;
export declare function buildBrandDescription(row: BrandWideRow, snapshot: unknown): string;
export interface WidthLandingDef {
  key: string;
  grade: string;
  code: string;
  name: string;
}
export declare const WIDTH_LANDING_PAGES: WidthLandingDef[];
export declare function widthPageUrl(key: string): string;
export declare function widthDefByKey(key: string): WidthLandingDef | null;
export declare function modelsForGrade<T>(models: T[], sex?: string, grade?: string): T[];
export declare function buildWidthTitle(def: WidthLandingDef, count: number): string;
export declare function buildWidthDescription(def: WidthLandingDef, count: number, snapshot: unknown): string;
