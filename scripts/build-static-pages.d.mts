export declare function escapeHtml(value: unknown): string;
export declare function modelCanonical(entitySlug: string): string;
export declare function questionCanonical(slug: string): string;
export declare function renderModelPage(rootHtml: string, model: unknown, snapshot: unknown): string;
export declare function renderQuestionPage(rootHtml: string, question: unknown, snapshot: unknown): string;
export declare function renderNotFoundPage(rootHtml: string): string;
export declare function buildStaticPages(
  distDir?: string,
  snapshotPath?: string,
): { models: number; questions: number; pages: number };
