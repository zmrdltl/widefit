export declare function escapeHtml(value: unknown): string;
export declare function ogImageFor(canonical: string): string;
export declare function modelCanonical(entitySlug: string): string;
export declare function questionCanonical(slug: string): string;
export declare function widthCanonical(key: string): string;
export declare function brandCanonical(slug: string): string;
export declare function renderModelPage(rootHtml: string, model: unknown, snapshot: unknown): string;
export declare function renderQuestionPage(rootHtml: string, question: unknown, snapshot: unknown): string;
export declare function renderWidthPage(rootHtml: string, def: unknown, snapshot: unknown): string;
export declare function renderBrandPage(rootHtml: string, row: unknown, snapshot: unknown): string;
export declare function renderNotFoundPage(rootHtml: string): string;
export declare function renderBrandAliasPage(targetSlug: string, targetBrand: string): string;
export declare function buildStaticPages(
  distDir?: string,
  snapshotPath?: string,
): { models: number; questions: number; widths: number; brands: number; aliases: number; pages: number };
