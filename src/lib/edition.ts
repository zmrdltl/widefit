/**
 * 측정 주 비교 — 최신 주 안내(status) · 새 주 비교(storage) · 저장 기록 갱신(main)이 함께 쓰는 규칙.
 *
 * GenRank 측정 주는 일요일 시작이고 edition은 `2026-52주`처럼 `YYYY-NN주`로 적는다.
 * ISO 주차로 바꿔 비교하지 않고 edition의 연·주 숫자와 weekStart(실제 달력 날짜)를 그대로 쓴다.
 *
 * 분류
 *  - same           : edition과 weekStart가 모두 같다
 *  - newer          : weekStart와 edition이 모두 뒤다
 *  - older          : weekStart와 edition이 모두 앞이다
 *  - conflict       : 같은 edition인데 날짜가 다르거나, 날짜 순서와 edition 순서가 반대다
 *  - invalid        : edition이 없거나 형식이 깨졌거나, weekStart가 비어 있지 않은데 실제 달력에 없는 날짜다
 *  - legacy_missing : 저장된 쪽(current)의 edition은 유효한 `YYYY-NN주`인데 weekStart만 예전 형식이라 빠져 있고,
 *                     새로 들어온 쪽(incoming)이 edition·weekStart 모두 유효하며, incoming의 edition이
 *                     저장된 edition과 같거나 더 새롭다
 *
 * legacy_missing은 손상(invalid)도 충돌(conflict)도 아니다. 지금 스냅샷을 믿을 수 있으니 날짜를 비교하지 않고
 * 저장된 기준선만 조용히 옮기고(새 주 알림·추가/삭제 목록 없음), 그 다음 주부터 다시 비교한다.
 * 다만 weekStart만 빠졌어도 edition 순서는 비교할 수 있다. 새 스냅샷의 edition이 저장된 edition보다
 * 이전이면 legacy_missing이 아니라 older다 — 과거 캐시가 들어와 기준선을 되돌리지 않게 한다.
 * 반대로 새로 들어온 쪽에 weekStart가 빠졌으면 언제나 invalid다(스냅샷 쪽 구버전 누락은 믿지 않는다).
 */

export type EditionRelation = 'older' | 'same' | 'newer' | 'conflict' | 'invalid' | 'legacy_missing';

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

/** weekStart가 아예 없거나 빈 문자열인지 — 구버전 저장값의 누락을 보는 데만 쓴다. */
export function isMissingWeekStart(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  return typeof value === 'string' && value.trim() === '';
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
  // 새로 들어온 쪽은 edition·weekStart가 모두 유효해야 믿는다. 하나라도 빠지거나 깨지면 invalid다.
  const inEdition = typeof incoming?.edition === 'string' ? incoming.edition.trim() : '';
  const inKey = parseEdition(inEdition);
  const inWeekRaw = incoming?.weekStart;
  if (!inKey || !isValidWeekStart(inWeekRaw)) return 'invalid';

  const curEdition = typeof current?.edition === 'string' ? current.edition.trim() : '';
  const curKey = parseEdition(curEdition);
  if (!curKey) return 'invalid';

  // 구버전 저장값 — edition은 유효한 YYYY-NN주인데 weekStart만 빠져 있다. 손상·충돌과 구분한다.
  // 날짜 비교는 못 해도 edition 순서는 비교할 수 있다: 새 스냅샷이 저장된 edition보다 이전이면 older다.
  // 이렇게 해야 오래된 캐시가 구버전 기준선을 과거로 되돌리고 가짜 새 주 알림을 만들지 않는다.
  if (isMissingWeekStart(current?.weekStart)) {
    return compareEditionKeys(inKey, curKey) < 0 ? 'older' : 'legacy_missing';
  }

  // weekStart가 빈 값이 아니면 실제 달력에 있는 날짜여야 한다. 아니면 형식이 깨진 기록이다.
  const curWeekRaw = current?.weekStart;
  if (!isValidWeekStart(curWeekRaw)) return 'invalid';

  const inWeek = inWeekRaw.trim();
  const curWeek = curWeekRaw.trim();

  const sameEdition = curEdition === inEdition;
  const dateCmp = compareDates(inWeek, curWeek);
  if (sameEdition) return dateCmp === 0 ? 'same' : 'conflict';
  if (dateCmp === 0) return 'conflict';

  const editionCmp = compareEditionKeys(inKey, curKey);
  if (editionCmp === 0) return 'conflict';
  if ((dateCmp > 0) !== (editionCmp > 0)) return 'conflict';
  return dateCmp > 0 ? 'newer' : 'older';
}
