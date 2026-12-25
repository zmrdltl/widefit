/**
 * GenRank API v2 레이트 리밋·쿼터 가드 (의존성 없음).
 *
 * GenRank 한도(2026-12 기준):
 *  - 기본 키: 분당 10 / 하루 100 / 달 1,000
 *  - 공모전 개발 트랙 등록 계정: 분당 30 / 하루 1,000 / 달 10,000 (2027-01-19까지)
 *  - 일요일(KST, 주간 측정일)은 분·일 한도가 기본(10/100)으로 돌아가고 월 한도만 유지.
 *  - 모든 응답 헤더: X-RateLimit-Limit/Remaining/Reset, X-Quota-Limit/Remaining,
 *    X-Quota-Month-Limit/Remaining. 429에는 Retry-After.
 *  - 429 RATE_LIMITED 로 거절된 요청도 분 한도에는 계산된다 → Retry-After 만큼 기다린다.
 *  - 429 QUOTA_EXCEEDED 는 하루/달 한도 소진 → 재시도하지 않는다.
 *
 * 이 모듈은 시계(now)·잠자기(sleep)를 주입받아 테스트에서 시간을 가상으로 흐르게 할 수 있다.
 */

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const MINUTE_MS = 60_000;

/** KST 기준 날짜 키(YYYY-MM-DD)와 요일(0=일요일). */
export function kstParts(date) {
  const shifted = new Date(date.getTime() + KST_OFFSET_MS);
  const dateKey = shifted.toISOString().slice(0, 10);
  const dayOfWeek = shifted.getUTCDay();
  return { dateKey, dayOfWeek };
}

/**
 * 개발 트랙 기준 기본 한도. 서버 헤더가 오면 그 값이 우선한다(observeHeaders).
 * @returns {{perMinute:number, perDay:number, perMonth:number, sunday:boolean}}
 */
export function limitsFor(date) {
  const { dayOfWeek } = kstParts(date);
  if (dayOfWeek === 0) {
    return { perMinute: 10, perDay: 100, perMonth: 10_000, sunday: true };
  }
  return { perMinute: 30, perDay: 1000, perMonth: 10_000, sunday: false };
}

export class RateLimitError extends Error {
  constructor(message, code = 'LOCAL_LIMIT') {
    super(message);
    this.name = 'RateLimitError';
    this.code = code;
  }
}

function readHeader(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : null;
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export class RateLimiter {
  /**
   * @param {{ now?: () => number, sleep?: (ms: number) => Promise<void> }} [options]
   */
  constructor(options = {}) {
    this.now = options.now ?? (() => Date.now());
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    /**@type {number[]}*/ this.requestTimes = [];
    /**@type {string | null}*/ this.dayKey = null;
    this.dayCount = 0;
    this.serverPerMinuteLimit = null;
    this.serverPerDayLimit = null;
    this.serverQuotaRemaining = null;
    this.serverQuotaLimit = null;
    this.blockedUntilMs = 0;
    this.lastHeaders = null;
  }

  rollDay(nowMs) {
    const { dateKey } = kstParts(new Date(nowMs));
    if (this.dayKey !== dateKey) {
      this.dayKey = dateKey;
      this.dayCount = 0;
    }
  }

  /** 지금 적용되는 한도(서버 헤더가 있으면 그것, 없으면 KST 기준 기본값). */
  effectiveLimits(nowMs) {
    const base = limitsFor(new Date(nowMs));
    return {
      perMinute: this.serverPerMinuteLimit ?? base.perMinute,
      perDay: this.serverPerDayLimit ?? base.perDay,
      perMonth: base.perMonth,
      sunday: base.sunday,
    };
  }

  /** 다음 요청을 보내도 될 때까지 기다린다. 하루 한도를 넘으면 RateLimitError. */
  async acquire() {
    for (;;) {
      const nowMs = this.now();
      this.rollDay(nowMs);
      const limits = this.effectiveLimits(nowMs);

      if (this.serverQuotaRemaining !== null && this.serverQuotaRemaining <= 0) {
        throw new RateLimitError(
          `GenRank 하루/월 쿼터가 남지 않았습니다(X-Quota-Remaining=0). 다음 KST 날짜에 다시 실행하세요.`,
          'QUOTA_EXCEEDED',
        );
      }
      if (this.dayCount >= limits.perDay) {
        throw new RateLimitError(
          `오늘(KST ${this.dayKey}) 사용 한도 ${limits.perDay}회에 도달했습니다. 내일 다시 실행하세요.`,
          'DAILY_LIMIT',
        );
      }

      this.requestTimes = this.requestTimes.filter((t) => nowMs - t < MINUTE_MS);

      if (nowMs < this.blockedUntilMs) {
        await this.sleep(this.blockedUntilMs - nowMs + 50);
        continue;
      }
      if (this.requestTimes.length >= limits.perMinute) {
        const oldest = this.requestTimes[0];
        // 서버 분 창은 요청 시각 기준 60초 슬라이딩에 가깝게 다룬다. 안전하게 +100ms.
        await this.sleep(oldest + MINUTE_MS - nowMs + 100);
        continue;
      }

      this.requestTimes.push(nowMs);
      this.dayCount += 1;
      if (this.serverQuotaRemaining !== null) this.serverQuotaRemaining -= 1;
      return;
    }
  }

  /** 응답 헤더로 서버가 알려 준 실제 한도·잔여량을 반영한다. */
  observeHeaders(headers) {
    const rateLimit = toNumber(readHeader(headers, 'x-ratelimit-limit'));
    const rateRemaining = toNumber(readHeader(headers, 'x-ratelimit-remaining'));
    const rateReset = toNumber(readHeader(headers, 'x-ratelimit-reset'));
    const quotaLimit = toNumber(readHeader(headers, 'x-quota-limit'));
    const quotaRemaining = toNumber(readHeader(headers, 'x-quota-remaining'));
    const monthLimit = toNumber(readHeader(headers, 'x-quota-month-limit'));
    const monthRemaining = toNumber(readHeader(headers, 'x-quota-month-remaining'));

    if (rateLimit !== null && rateLimit > 0) this.serverPerMinuteLimit = rateLimit;
    if (quotaLimit !== null && quotaLimit > 0) {
      this.serverPerDayLimit = quotaLimit;
      this.serverQuotaLimit = quotaLimit;
    }
    if (quotaRemaining !== null) this.serverQuotaRemaining = quotaRemaining;
    if (rateRemaining !== null) {
      this.serverRateRemaining = rateRemaining;
      if (rateRemaining <= 0 && rateReset !== null) this.blockedUntilMs = rateReset * 1000;
    }
    this.lastHeaders = {
      rateLimit,
      rateRemaining,
      rateReset,
      quotaLimit,
      quotaRemaining,
      monthLimit,
      monthRemaining,
    };
    return this.lastHeaders;
  }
}
