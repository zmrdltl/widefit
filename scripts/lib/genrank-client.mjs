/**
 * GenRank.com API v2 최소 클라이언트 (Node 18+ 전역 fetch, 의존성 없음).
 *
 * - 인증: Authorization: Bearer $GENRANK_API_KEY (키는 환경변수에서만 온다. 로그·파일에 절대 쓰지 않는다)
 * - 모든 요청에 language=ko (한국어 지수)
 * - RateLimiter로 분·일 한도 가드, 429 RATE_LIMITED·5xx는 Retry-After/지수 백오프로 재시도,
 *   429 QUOTA_EXCEEDED는 재시도 없이 즉시 실패.
 * - 304는 요청하지 않는다(빌드 스냅샷은 매번 원문을 파일로 저장).
 * - 응답은 Cache-Control: private, max-age=60 + ETag, 서버 캐시 5분(/runs 60초).
 */

import { RateLimiter } from './rate-limit.mjs';

export const GENRANK_BASE_URL = 'https://www.genrank.com/api/v2';
export const GENRANK_SITE_URL = 'https://www.genrank.com';
export const ATTRIBUTION = '출처: GenRank.com';

export class GenRankApiError extends Error {
  constructor(message, { status = 0, code = '', details = null } = {}) {
    super(message);
    this.name = 'GenRankApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class GenRankQuotaError extends GenRankApiError {
  constructor(message, options) {
    super(message, options);
    this.name = 'GenRankQuotaError';
  }
}

function numberOf(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function backoffMs(attempt) {
  return Math.min(30_000, 1_000 * 2 ** (attempt - 1));
}

/**
 * @param {{
 *   apiKey: string,
 *   baseUrl?: string,
 *   fetchImpl?: typeof fetch,
 *   limiter?: RateLimiter,
 *   sleep?: (ms: number) => Promise<void>,
 *   maxAttempts?: number,
 *   log?: (line: string) => void,
 * }} options
 */
export function createGenRankClient(options = {}) {
  const {
    apiKey,
    baseUrl = GENRANK_BASE_URL,
    fetchImpl = globalThis.fetch,
    limiter = new RateLimiter(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    maxAttempts = 4,
    log = () => {},
  } = options;

  if (typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    throw new Error(
      'GENRANK_API_KEY 환경변수가 없습니다. https://www.genrank.com/api-key 에서 발급한 키를 환경변수로 넘겨 주세요. (.env.example 참고 — .env는 커밋 금지)',
    );
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch를 사용할 수 없습니다. Node 18 이상에서 실행해 주세요.');
  }

  const trimmedKey = apiKey.trim();
  const apiBase = baseUrl.replace(/\/+$/, '');

  /**
   * GET 한 번. 성공하면 JSON 본문을 그대로 돌려준다.
   * @param {string} path  예: '/runs'
   * @param {Record<string, string | number | undefined | null>} [params]
   */
  async function get(path, params = {}) {
    const url = new URL(apiBase + path);
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null) continue;
      url.searchParams.set(k, String(v));
    }
    if (!url.searchParams.has('language')) url.searchParams.set('language', 'ko');

    let attempt = 0;
    for (;;) {
      attempt += 1;
      await limiter.acquire();

      let res;
      try {
        res = await fetchImpl(url, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${trimmedKey}`,
            Accept: 'application/json',
            'User-Agent': 'hanchisu-build/0.1 (local build-time collector)',
          },
        });
      } catch (err) {
        if (attempt >= maxAttempts) {
          throw new GenRankApiError(`네트워크 오류로 GenRank에 닿지 못했습니다: ${err?.message ?? err}`, {
            code: 'NETWORK',
          });
        }
        const wait = backoffMs(attempt);
        log(`  · 네트워크 오류 — ${Math.round(wait / 1000)}초 후 재시도 (${attempt}/${maxAttempts})`);
        await sleep(wait);
        continue;
      }

      limiter.observeHeaders(res.headers);

      if (res.ok) {
        const data = await res.json();
        return data;
      }

      let body = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      const code = typeof body?.code === 'string' ? body.code : '';
      const message = typeof body?.error === 'string' ? body.error : `HTTP ${res.status}`;

      if (res.status === 429) {
        if (code === 'QUOTA_EXCEEDED') {
          throw new GenRankQuotaError(message, { status: 429, code, details: body });
        }
        const retryAfter = numberOf(res.headers.get('retry-after')) ?? numberOf(body?.retry_after_seconds) ?? 60;
        if (attempt >= maxAttempts) {
          throw new GenRankApiError(message, { status: 429, code: code || 'RATE_LIMITED', details: body });
        }
        log(`  · 분당 한도(429 ${code || 'RATE_LIMITED'}) — Retry-After ${retryAfter}초 대기`);
        await sleep((retryAfter + 1) * 1000);
        continue;
      }

      if (res.status >= 500) {
        if (attempt >= maxAttempts) {
          throw new GenRankApiError(message, { status: res.status, code: code || 'SERVER_ERROR', details: body });
        }
        const retryAfterSec = numberOf(res.headers.get('retry-after'));
        const wait = retryAfterSec !== null ? (retryAfterSec + 0.5) * 1000 : backoffMs(attempt) + 250;
        log(`  · 서버 ${res.status} ${code} — ${Math.round(wait / 1000)}초 후 재시도 (${attempt}/${maxAttempts})`);
        await sleep(wait);
        continue;
      }

      // 400·401·403·404·410 등은 재시도해도 같다.
      throw new GenRankApiError(message, { status: res.status, code, details: body });
    }
  }

  return { get, limiter, baseUrl: apiBase };
}
