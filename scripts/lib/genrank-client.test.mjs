import { describe, expect, it } from 'vitest';
import { createGenRankClient, GenRankApiError, GenRankQuotaError } from './genrank-client.mjs';
import { RateLimiter } from './rate-limit.mjs';

const TEST_TOKEN = 'unit-test-token-not-a-secret';

function makeClock(startMs = Date.UTC(2026, 11, 25, 10, 0, 0)) {
  let t = startMs;
  const waits = [];
  return {
    now: () => t,
    sleep: async (ms) => {
      waits.push(ms);
      t += ms;
    },
    waits,
  };
}

function makeResponse(status, body, headers = {}) {
  const h = new Headers(headers);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: h,
    json: async () => body,
  };
}

function setup(responses, { maxAttempts = 4 } = {}) {
  const clock = makeClock();
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    return typeof next === 'function' ? next() : next;
  };
  const limiter = new RateLimiter({ now: clock.now, sleep: clock.sleep });
  const client = createGenRankClient({ apiKey: TEST_TOKEN, fetchImpl, limiter, sleep: clock.sleep, maxAttempts });
  return { client, calls, clock };
}

describe('createGenRankClient', () => {
  it('키가 없으면 바로 실패한다', () => {
    expect(() => createGenRankClient({ apiKey: '' })).toThrow(/GENRANK_API_KEY/);
    expect(() => createGenRankClient({})).toThrow(/GENRANK_API_KEY/);
  });

  it('Bearer 인증과 language=ko 를 붙이고 JSON을 돌려준다', async () => {
    const { client, calls } = setup([makeResponse(200, { runs: [], meta: { api_version: 'v2' } })]);
    const data = await client.get('/runs', { weeks: 4 });
    expect(data.runs).toEqual([]);
    expect(calls.length).toBe(1);
    const url = new URL(calls[0].url);
    expect(url.origin + url.pathname).toBe('https://www.genrank.com/api/v2/runs');
    expect(url.searchParams.get('language')).toBe('ko');
    expect(url.searchParams.get('weeks')).toBe('4');
    expect(calls[0].init.headers.Authorization).toBe(`Bearer ${TEST_TOKEN}`);
    client.limiter.observeHeaders({ 'x-quota-limit': '1000', 'x-quota-remaining': '999' });
    client.limiter.observeHeaders(makeResponse(200, {}, { 'x-quota-limit': '1000', 'x-quota-remaining': '998' }).headers);
    expect(client.limiter.lastHeaders.quotaRemaining).toBe(998);
  });

  it('503 + Retry-After 는 기다렸다가 재시도한다', async () => {
    const { client, calls, clock } = setup([
      makeResponse(503, { code: 'UNAVAILABLE', error: 'index busy' }, { 'retry-after': '2' }),
      makeResponse(200, { ok: true }),
    ]);
    const data = await client.get('/runs');
    expect(data.ok).toBe(true);
    expect(calls.length).toBe(2);
    expect(clock.waits[0]).toBeGreaterThanOrEqual(2000);
    expect(clock.waits[0]).toBeLessThan(3000);
  });

  it('429 RATE_LIMITED 는 Retry-After 만큼 기다린 뒤 재시도', async () => {
    const { client, calls, clock } = setup([
      makeResponse(429, { code: 'RATE_LIMITED', error: 'too many', retry_after_seconds: 5 }, { 'retry-after': '5' }),
      makeResponse(200, { ok: true }),
    ]);
    const data = await client.get('/runs');
    expect(data.ok).toBe(true);
    expect(calls.length).toBe(2);
    expect(clock.waits[0]).toBe(6000);
  });

  it('429 QUOTA_EXCEEDED 는 재시도하지 않고 GenRankQuotaError', async () => {
    const { client, calls } = setup([
      makeResponse(429, { code: 'QUOTA_EXCEEDED', error: 'daily quota used up' }),
      makeResponse(200, { ok: true }),
    ]);
    await expect(client.get('/runs')).rejects.toBeInstanceOf(GenRankQuotaError);
    expect(calls.length).toBe(1);
  });

  it('401·400 은 재시도하지 않고 상태·코드를 담아 던진다', async () => {
    const a = setup([makeResponse(401, { code: 'UNAUTHORIZED', error: 'unknown key' })]);
    await expect(a.client.get('/runs')).rejects.toMatchObject({ name: 'GenRankApiError', status: 401, code: 'UNAUTHORIZED' });
    expect(a.calls.length).toBe(1);
    expect(String(a.calls[0].init.headers.Authorization)).not.toBe('');

    const b = setup([makeResponse(400, { code: 'VALIDATION_ERROR', error: 'language is required' })]);
    await expect(b.client.get('/runs')).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    expect(b.calls.length).toBe(1);
  });

  it('500 이 계속되면 maxAttempts 후 GenRankApiError', async () => {
    const { client, calls, clock } = setup([makeResponse(500, { code: 'INTERNAL_ERROR', error: 'bug' })], { maxAttempts: 3 });
    await expect(client.get('/runs')).rejects.toBeInstanceOf(GenRankApiError);
    expect(calls.length).toBe(3);
    expect(clock.waits.length).toBe(2);
    expect(clock.waits[0]).toBeLessThan(clock.waits[1]);
  });

  it('네트워크 오류는 백오프 후 재시도하고, 최종 오류 메시지에 키를 남기지 않는다', async () => {
    const clock = makeClock();
    let calls = 0;
    const client = createGenRankClient({
      apiKey: TEST_TOKEN,
      fetchImpl: async () => {
        calls += 1;
        throw new Error('fetch failed: ECONNRESET');
      },
      limiter: new RateLimiter({ now: clock.now, sleep: clock.sleep }),
      sleep: clock.sleep,
      maxAttempts: 2,
    });
    let caught = null;
    try {
      await client.get('/runs');
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GenRankApiError);
    expect(caught.code).toBe('NETWORK');
    expect(caught.message).not.toContain(TEST_TOKEN);
    expect(calls).toBe(2);
  });

  it('요청 파라미터의 undefined/null 은 빼고 보낸다', async () => {
    const { client, calls } = setup([makeResponse(200, {})]);
    await client.get('/questions/x/results', { week: undefined, language: 'ko', region_id: null });
    const url = new URL(calls[0].url);
    expect(url.searchParams.has('week')).toBe(false);
    expect(url.searchParams.has('region_id')).toBe(false);
    expect(url.searchParams.get('language')).toBe('ko');
  });
});
