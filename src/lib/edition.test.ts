import { describe, expect, it } from 'vitest';
import { classifyEdition, isValidWeekStart, parseEdition } from './edition';

const cur = { edition: '2026-52주', weekStart: '2026-12-20' };

describe('isValidWeekStart — 실제 달력 날짜 검증', () => {
  it('실제 있는 YYYY-MM-DD만 통과한다', () => {
    expect(isValidWeekStart('2026-12-20')).toBe(true);
    expect(isValidWeekStart('2028-02-29')).toBe(true); // 윤년
    expect(isValidWeekStart('2026-02-29')).toBe(false); // 평년엔 2월 29일 없음
    expect(isValidWeekStart('2026-02-30')).toBe(false);
    expect(isValidWeekStart('2026-13-01')).toBe(false);
    expect(isValidWeekStart('2026-00-10')).toBe(false);
    expect(isValidWeekStart('2026-12-32')).toBe(false);
    expect(isValidWeekStart('2026-12-1')).toBe(false);
    expect(isValidWeekStart('2026/12/20')).toBe(false);
    expect(isValidWeekStart('')).toBe(false);
    expect(isValidWeekStart(null)).toBe(false);
    expect(isValidWeekStart(20261220)).toBe(false);
  });

  it('edition 표기 YYYY-NN주를 연·주로 읽는다', () => {
    expect(parseEdition('2026-52주')).toEqual({ year: 2026, week: 52 });
    expect(parseEdition('2027-01주')).toEqual({ year: 2027, week: 1 });
    expect(parseEdition('2026-53주')).toEqual({ year: 2026, week: 53 });
    expect(parseEdition('2026-54주')).toBeNull();
    expect(parseEdition('2026-00주')).toBeNull();
    expect(parseEdition('2026-W52')).toBeNull();
    expect(parseEdition('')).toBeNull();
    expect(parseEdition(null)).toBeNull();
  });
});

describe('classifyEdition — edition과 weekStart를 함께 비교', () => {
  it('같은 edition·같은 날짜는 same', () => {
    expect(classifyEdition(cur, { edition: '2026-52주', weekStart: '2026-12-20' })).toBe('same');
  });

  it('이전 주는 older, 다음 주는 newer', () => {
    expect(classifyEdition(cur, { edition: '2026-51주', weekStart: '2026-12-13' })).toBe('older');
    expect(classifyEdition(cur, { edition: '2026-53주', weekStart: '2026-12-27' })).toBe('newer');
  });

  it('연말연초 — 해가 바뀌어도 날짜와 edition 순서가 같으면 맞게 분류한다', () => {
    const dec27 = { edition: '2026-53주', weekStart: '2026-12-27' };
    const jan03 = { edition: '2027-01주', weekStart: '2027-01-03' };
    expect(classifyEdition(dec27, jan03)).toBe('newer');
    expect(classifyEdition(jan03, dec27)).toBe('older');
    expect(classifyEdition(cur, jan03)).toBe('newer');
    expect(classifyEdition(cur, { edition: '2025-52주', weekStart: '2025-12-21' })).toBe('older');
  });

  it('잘못된 날짜·누락은 invalid — 새 주로 추정하지 않는다', () => {
    expect(classifyEdition(cur, { edition: '2026-53주', weekStart: '2026-02-30' })).toBe('invalid');
    expect(classifyEdition(cur, { edition: '2026-53주', weekStart: null })).toBe('invalid');
    expect(classifyEdition(cur, { edition: '2026-53주' })).toBe('invalid');
    expect(classifyEdition(cur, { edition: '2026-53주', weekStart: '' })).toBe('invalid');
    expect(classifyEdition(cur, { edition: '', weekStart: '2026-12-27' })).toBe('invalid');
    expect(classifyEdition(cur, { edition: '2026-53', weekStart: '2026-12-27' })).toBe('invalid');
    // 구버전 저장값처럼 weekStart가 빠진 경우도 invalid
    expect(classifyEdition(cur, { edition: '2026-51주', weekStart: undefined })).toBe('invalid');
    expect(classifyEdition({ edition: '2026-52주', weekStart: '' }, cur)).toBe('invalid');
  });

  it('충돌 — 같은 edition에 날짜가 다르거나, 날짜와 edition 순서가 반대', () => {
    expect(classifyEdition(cur, { edition: '2026-52주', weekStart: '2026-12-27' })).toBe('conflict');
    expect(classifyEdition(cur, { edition: '2026-51주', weekStart: '2026-12-20' })).toBe('conflict');
    // 날짜는 뒤지만 edition은 앞 — 반대
    expect(classifyEdition(cur, { edition: '2026-51주', weekStart: '2026-12-27' })).toBe('conflict');
    // 날짜는 앞이지만 edition은 뒤
    expect(classifyEdition(cur, { edition: '2026-53주', weekStart: '2026-12-13' })).toBe('conflict');
    // 연말연초 반대
    expect(classifyEdition({ edition: '2027-01주', weekStart: '2027-01-03' }, { edition: '2026-53주', weekStart: '2026-12-27' })).toBe('older');
    expect(classifyEdition({ edition: '2027-01주', weekStart: '2026-12-27' }, { edition: '2026-53주', weekStart: '2027-01-03' })).toBe('conflict');
  });
});
