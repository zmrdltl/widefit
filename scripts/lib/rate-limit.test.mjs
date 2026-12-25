import { describe, expect, it } from 'vitest';
import { MINUTE_MS, RateLimiter, RateLimitError, kstParts, limitsFor } from './rate-limit.mjs';

function makeClock(startMs) {
  let t = startMs;
  const waits = [];
  return {
    now: () => t,
    sleep: async (ms) => {
      waits.push(ms);
      t += ms;
    },
    waits,
    advance: (ms) => {
      t += ms;
    },
  };
}

describe('KST 기준 한도', () => {
  it('UTC 18:00 은 KST 다음 날 03:00 — 일요일 판별', () => {
    const sundayKst = kstParts(new Date('2026-12-26T18:00:00Z'));
    expect(sundayKst.dateKey).toBe('2026-12-27');
    expect(sundayKst.dayOfWeek).toBe(0);
    const fridayKst = kstParts(new Date('2026-12-25T10:00:00Z'));
    expect(fridayKst.dateKey).toBe('2026-12-25');
    expect(fridayKst.dayOfWeek).toBe(5);
  });

  it('일요일(KST)은 기본 한도 10/분·100/일, 평일은 개발 트랙 30/분·1,000/일', () => {
    expect(limitsFor(new Date('2026-12-26T18:00:00Z'))).toMatchObject({ perMinute: 10, perDay: 100, sunday: true });
    expect(limitsFor(new Date('2026-12-25T10:00:00Z'))).toMatchObject({ perMinute: 30, perDay: 1000, sunday: false });
  });
});

describe('RateLimiter', () => {
  it('일요일에는 10번까지 바로, 11번째는 분 창이 돌 때까지 기다린다', async () => {
    const start = Date.UTC(2026, 11, 26, 18, 0, 0); // 일요일 03:00 KST
    const clock = makeClock(start);
    const limiter = new RateLimiter({ now: clock.now, sleep: clock.sleep });
    for (let i = 0; i < 10; i++) await limiter.acquire();
    expect(clock.waits.length).toBe(0);
    expect(clock.now()).toBe(start);
    await limiter.acquire();
    expect(clock.waits.length).toBe(1);
    expect(clock.waits[0]).toBeGreaterThanOrEqual(MINUTE_MS);
    expect(clock.waits[0]).toBeLessThan(MINUTE_MS + 500);
  });

  it('평일에는 30번까지 바로, 31번째가 기다린다', async () => {
    const clock = makeClock(Date.UTC(2026, 11, 25, 10, 0, 0)); // 금요일 19:00 KST
    const limiter = new RateLimiter({ now: clock.now, sleep: clock.sleep });
    for (let i = 0; i < 30; i++) await limiter.acquire();
    expect(clock.waits.length).toBe(0);
    await limiter.acquire();
    expect(clock.waits.length).toBe(1);
  });

  it('하루 한도에 도달하면 RateLimitError(DAILY_LIMIT)', async () => {
    const clock = makeClock(Date.UTC(2026, 11, 25, 10, 0, 0));
    const limiter = new RateLimiter({ now: clock.now, sleep: clock.sleep });
    limiter.serverPerDayLimit = 3;
    for (let i = 0; i < 3; i++) await limiter.acquire();
    await expect(limiter.acquire()).rejects.toMatchObject({ name: 'RateLimitError', code: 'DAILY_LIMIT' });
  });

  it('서버 헤더의 쿼터 한도·잔여량을 우선한다', async () => {
    const clock = makeClock(Date.UTC(2026, 11, 25, 10, 0, 0));
    const limiter = new RateLimiter({ now: clock.now, sleep: clock.sleep });
    const headers = limiter.observeHeaders({ 'x-quota-limit': '3', 'x-quota-remaining': '3', 'x-ratelimit-limit': '5' });
    expect(headers.quotaLimit).toBe(3);
    expect(limiter.serverPerMinuteLimit).toBe(5);
    for (let i = 0; i < 3; i++) await limiter.acquire();
    await expect(limiter.acquire()).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
  });

  it('X-RateLimit-Remaining=0 이면 Reset 시각까지 기다린다', async () => {
    const start = Date.UTC(2026, 11, 25, 10, 0, 0);
    const clock = makeClock(start);
    const limiter = new RateLimiter({ now: clock.now, sleep: clock.sleep });
    const resetSec = Math.floor(start / 1000) + 20;
    limiter.observeHeaders({ 'x-ratelimit-limit': '30', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(resetSec) });
    await limiter.acquire();
    expect(clock.waits.length).toBe(1);
    expect(clock.waits[0]).toBeGreaterThanOrEqual(20_000);
    expect(clock.waits[0]).toBeLessThan(21_000);
  });

  it('날짜가 바뀌면 하루 사용량이 초기화된다', async () => {
    const clock = makeClock(Date.UTC(2026, 11, 25, 14, 50, 0)); // 금요일 23:50 KST
    const limiter = new RateLimiter({ now: clock.now, sleep: clock.sleep });
    limiter.serverPerDayLimit = 2;
    await limiter.acquire();
    await limiter.acquire();
    clock.advance(20 * MINUTE_MS); // KST 자정 넘김
    await limiter.acquire();
    expect(limiter.dayCount).toBe(1);
  });

  it('RateLimitError 는 코드를 갖는다', () => {
    const err = new RateLimitError('stop', 'X');
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe('X');
  });
});
