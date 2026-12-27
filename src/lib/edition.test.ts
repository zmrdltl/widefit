import { describe, expect, it } from 'vitest';
import { classifyEdition, isMissingWeekStart, isValidWeekStart, parseEdition } from './edition';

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
    // 새로 들어온 쪽에 weekStart가 빠진 경우는 언제나 invalid — 구버전 스냅샷은 믿지 않는다
    expect(classifyEdition(cur, { edition: '2026-51주', weekStart: undefined })).toBe('invalid');
    expect(classifyEdition(cur, { edition: '2027-01주', weekStart: '' })).toBe('invalid');
    // weekStart가 빈 값이 아니지만 형식이 깨진 기록도 invalid
    expect(classifyEdition({ edition: '2026-52주', weekStart: '2026-02-30' }, cur)).toBe('invalid');
    expect(classifyEdition({ edition: '2026-52주', weekStart: 'abc' }, cur)).toBe('invalid');
    expect(classifyEdition({ edition: '2026-53', weekStart: '' }, cur)).toBe('invalid');
  });

  it('구버전 저장값(edition은 유효, weekStart만 없음·빈 문자열)은 legacy_missing — invalid와 구분한다', () => {
    expect(isMissingWeekStart(undefined)).toBe(true);
    expect(isMissingWeekStart(null)).toBe(true);
    expect(isMissingWeekStart('')).toBe(true);
    expect(isMissingWeekStart('  ')).toBe(true);
    expect(isMissingWeekStart('2026-12-20')).toBe(false);
    expect(isMissingWeekStart(20261220)).toBe(false);

    const jan = { edition: '2027-01주', weekStart: '2027-01-03' };
    expect(classifyEdition({ edition: '2026-52주', weekStart: '' }, jan)).toBe('legacy_missing');
    expect(classifyEdition({ edition: '2026-52주' }, jan)).toBe('legacy_missing');
    expect(classifyEdition({ edition: '2026-52주', weekStart: undefined }, jan)).toBe('legacy_missing');
    expect(classifyEdition({ edition: '2026-52주', weekStart: null }, cur)).toBe('legacy_missing');
    // 현재 스냅샷이 형식 나빠지면 legacy_missing이 아니라 invalid
    expect(classifyEdition({ edition: '2026-52주', weekStart: '' }, { edition: '2027-01주', weekStart: '2027-02-30' })).toBe('invalid');
    expect(classifyEdition({ edition: '2026-52주', weekStart: '' }, { edition: '2027-01', weekStart: '2027-01-03' })).toBe('invalid');
    // edition 자체가 깨진 저장값은 손상(invalid)
    expect(classifyEdition({ edition: '2026-53', weekStart: '' }, jan)).toBe('invalid');
    expect(classifyEdition({ edition: '', weekStart: '' }, jan)).toBe('invalid');
    expect(classifyEdition({ edition: '2026-52주', weekStart: 20261220 as unknown as string }, jan)).toBe('invalid');
  });

  it('구버전 저장본도 edition 순서를 먼저 본다 — 역순 3단계에서 기준선이 과거로 돌아가지 않는다', () => {
    // 저장된 쪽은 2027-02주인데 weekStart만 빠진 구버전 기록
    const storedFeb = { edition: '2027-02주', weekStart: '' };
    // 1) 오래된 캐시 2026-52/12-20 → older (기준선 보호, 갱신 금지)
    expect(classifyEdition(storedFeb, { edition: '2026-52주', weekStart: '2026-12-20' })).toBe('older');
    // 2) 이어 2027-01/12-27 → 저장된 edition(2027-02)보다 이전이므로 여전히 older
    expect(classifyEdition(storedFeb, { edition: '2027-01주', weekStart: '2026-12-27' })).toBe('older');
    // 3) 이어 2027-03/01-10 → 저장된 edition보다 새로우므로 legacy_missing (조용한 기준선 복구)
    expect(classifyEdition(storedFeb, { edition: '2027-03주', weekStart: '2027-01-10' })).toBe('legacy_missing');
    // 같은 edition이면 날짜는 채우고 legacy_missing으로 조용히 복구한다
    expect(classifyEdition(storedFeb, { edition: '2027-02주', weekStart: '2027-01-10' })).toBe('legacy_missing');
    // weekStart가 빈 문자열이 아니고 깨진 구버전 기록은 그대로 invalid
    expect(classifyEdition({ edition: '2027-02주', weekStart: '2026-02-30' }, { edition: '2026-52주', weekStart: '2026-12-20' })).toBe('invalid');
  });

  it('정상 순서 2026-51 → 2026-52 → 2027-01 → 2027-02는 구버전 기준선 복구 뒤에도 newer다', () => {
    const order = [
      { edition: '2026-51주', weekStart: '2026-12-13' },
      { edition: '2026-52주', weekStart: '2026-12-20' },
      { edition: '2027-01주', weekStart: '2027-01-03' },
      { edition: '2027-02주', weekStart: '2027-01-10' },
    ];
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        expect(classifyEdition(order[i]!, order[j]!)).toBe('newer');
        expect(classifyEdition(order[j]!, order[i]!)).toBe('older');
      }
    }
    // 구버전 2026-51(weekStart 누락) → 2026-52는 legacy_missing으로 조용히 기준선 복구,
    // 그 뒤 2027-01·2027-02는 정상 newer
    const legacy = { edition: '2026-51주', weekStart: undefined };
    expect(classifyEdition(legacy, order[1]!)).toBe('legacy_missing');
    expect(classifyEdition(order[1]!, order[2]!)).toBe('newer');
    expect(classifyEdition(order[2]!, order[3]!)).toBe('newer');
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
