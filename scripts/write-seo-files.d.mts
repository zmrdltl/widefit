export declare const SITE_URL: string;
export declare function xmlEscape(s: unknown): string;export declare function modelUrl(entitySlug: string): string;
export declare function questionUrl(slug: string): string;
export declare function buildSitemap(snap: unknown): string;
export declare function buildRobots(): string;
export declare function buildSnapshotMeta(snap: unknown): string;
export declare function syncIndexHtmlMeta(html: string, snap: unknown): string;
export declare function writeSeoFiles(root?: string): { urls: number; edition: string; indexMetaUpdated: boolean };
