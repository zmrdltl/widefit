export declare const SITE_URL: string;
export declare const ROOT_TITLE: string;
export interface WideOptionStats {
  total: number;
  wideYes: number;
  exact2E: number;
  exact4E: number;
  union2E4E: number;
  otherWide: number;
}
export declare function wideOptionStats(snapshot: unknown): WideOptionStats;
export declare function buildSiteDescription(snapshot: unknown): string;
export declare function buildModelTitle(model: { name: string }): string;
export declare function buildQuestionTitle(question: { text: string }): string;
export declare function wideTierOf(wide: unknown): 'manufacturer' | 'third_party' | 'none';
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
export declare function evidenceLinkText(wide: unknown): string;
export declare function evidenceTierLabel(wide: unknown): string;
export declare function evidenceLinkStatusLabel(wide: unknown): string | null;
export declare function evidenceScopeNote(wide: unknown): string | null;
export declare function evidenceLinkCounts(snapshot: unknown): { normal: number; closed: number; blocked: number; timeout: number };
export declare const GENRANK_FIXED_SOURCE_NOTE: string;
