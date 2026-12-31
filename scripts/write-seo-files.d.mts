export declare function buildAnswerFitHtml(snap: unknown): string;
export declare const SITE_URL: string;
export declare function xmlEscape(s: unknown): string;export declare function modelUrl(entitySlug: string): string;
export declare function questionUrl(slug: string): string;
export declare function buildSitemap(snap: unknown): string;
export declare function buildRobots(): string;
export declare function buildSnapshotMeta(snap: unknown): string;
export declare function syncIndexHtmlMeta(html: string, snap: unknown, prevSnap?: unknown | null): string;
export declare function writeSeoFiles(root?: string): { urls: number; edition: string; indexMetaUpdated: boolean };

export declare function examplePick(
  snap: unknown,
  lengthMm?: number,
): {
  requestedSizeMm: number;
  recommended: Array<{
    model: { id: string; name: string; brand?: string; entitySlug?: string; url: string };
    option: string;
    options: string[];
    range: { minMm: number | null; maxMm: number | null };
    status: 'ok' | 'unknown' | 'above' | 'below';
    tier: string;
    record: { url: string | null; label: string | null; reference: { url: string; label: string } | null } | null;
  }>;
  confirmed: number;
};
export declare function buildExampleResultHtml(snap: unknown): string;
export declare function buildHeroFindingHtml(snap: unknown, prevSnap?: unknown | null): string;
export declare const EXAMPLE_RULER: { lengthMm: number; widthMm: number; minMm: number; maxMm: number; bounds: { bd: number; d2e: number; e2e4: number } };
export declare function buildQuestionTableHtml(snap: unknown): string;
export declare function panelWidePctRows(snap: unknown): Array<{ id: string; recommended: number; confirmed: number; pct: number }>;
