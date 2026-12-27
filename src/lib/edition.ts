/**
 * 측정 주 비교 — 최신 주 안내(status) · 새 주 비교(storage) · 저장 기록 갱신(main)이 함께 쓰는 규칙.
 *
 * GenRank 측정 주는 일요일 시작이고 edition은 `2026-52주`처럼 `YYYY-NN주`로 적는다.
 * ISO 주차로 바꿔 비교하지 않고 edition의 연·주 숫자와 weekStart(실제 달력 날짜)를 그대로 쓴다.
 *
 * 분류
 *  - same     : edition과 weekStart가 모두 같다
 *  - newer    : weekStart와 edition이 모두 뒤다
 *  - older    : weekStart와 edition이 모두 앞이다
 *  - conflict : 같은 edition인데 날짜가 다르거나, 날짜 순서와 edition 순서가 반대다
 *  - invalid  : edition·weekStart가 없거나 weekStart가 실제 달력에 없는 날짜다
 *               (구버전 저장값처럼 weekStart가 빠진 경우도 여기 — 새 주로 추정하지 않는다)
 */

export type EditionRelation = 'older' | 'same' | 'newer' | 'conflict' | 'invalid';

export interface EditionInfo {
  edition?: string | null;
  weekStart?: string | null;
}

export interface ParsedEdition {
  year: number;
  week: number;
}

/** `YYYY-MM-DD`가 실제 달력에 있는 날짜인지 확인한다. */
export function isValidWeekStart(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

/** `2026-52주` → { year: 2026, week: 52 } */
export function parseEdition(edition: unknown): ParsedEdition | null {
  if (typeof edition !== 'string') return null;
  const m = /^(\d{4})-(\d{1,2})주$/.exec(edition.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const week = Number(m[2]);
  if (!Number.isInteger(year) || !Number.isInteger(week) || week < 1 || week > 53) return null;
  return { year, week };
}

function compareDates(a: string, b: string): -1 | 0 | 1 {
  if (a === b) return 0;
  // 둘 다 검증된 YYYY-MM-DD라 문자열 비교가 날짜 순서와 같다.
  return a < b ? -1 : 1;
}

function compareEditionKeys(a: ParsedEdition, b: ParsedEdition): -1 | 0 | 1 {
  if (a.year !== b.year) return a.year < b.year ? -1 : 1;
  if (a.week !== b.week) return a.week < b.week ? -1 : 1;
  return 0;
}

/** `incoming`이 `current`보다 이전인지 같은지 최신인지 분류한다. */
export function classifyEdition(current: EditionInfo, incoming: EditionInfo): EditionRelation {
  const curEdition = typeof current?.edition === 'string' ? current.edition.trim() : '';
  const inEdition = typeof incoming?.edition === 'string' ? incoming.edition.trim() : '';
  const curWeek = typeof current?.weekStart === 'string' ? current.weekStart.trim() : '';
  const inWeek = typeof incoming?.weekStart === 'string' ? incoming.weekStart.trim() : '';
  if (!curEdition || !inEdition || !isValidWeekStart(curWeek) || !isValidWeekStart(inWeek)) return 'invalid';

  const curKey = parseEdition(curEdition);
  const inKey = parseEdition(inEdition);
  if (!curKey || !inKey) return 'invalid';

  const sameEdition = curEdition === inEdition;
  const dateCmp = compareDates(inWeek, curWeek);
  if (sameEdition) return dateCmp === 0 ? 'same' : 'conflict';
  if (dateCmp === 0) return 'conflict';

  const editionCmp = compareEditionKeys(inKey, curKey);
  if (editionCmp === 0) return 'conflict';
  if ((dateCmp > 0) !== (editionCmp > 0)) return 'conflict';
  return dateCmp > 0 ? 'newer' : 'older';
}
