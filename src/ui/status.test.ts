import { afterEach, describe, expect, it, vi } from 'vitest';
import { classifyMetaCheck, connectionLineText, mountStatus, snapshotMetaUrl } from './status';

const current = { edition: '2026-52주', weekStart: '2026-12-20' };

describe('classifyMetaCheck — 최신 측정 주 안내 파일 해석(edition + weekStart)', () => {
  it('같은 주(edition·weekStart 모두 같음)면 same', () => {
    expect(classifyMetaCheck(current, { edition: '2026-52주', weekStart: '2026-12-20', weekLabel: '2026년 12월 20일 주' })).toEqual({
      kind: 'same',
    });
  });

  it('더 새 주면 newer와 주 이름을 돌려준다', () => {
    expect(classifyMetaCheck(current, { edition: '2026-53주', weekStart: '2026-12-27', weekLabel: '2026년 12월 27일 주' })).toEqual({
      kind: 'newer',
      edition: '2026-53주',
      weekLabel: '2026년 12월 27일 주',
    });
    // weekLabel이 없으면 edition을 그대로 쓴다
    expect(classifyMetaCheck(current, { edition: '2026-53주', weekStart: '2026-12-27' })).toEqual({
      kind: 'newer',
      edition: '2026-53주',
      weekLabel: '2026-53주',
    });
  });

  it('이전 주 응답은 새 주로 오표시하지 않고 older로 돌려준다', () => {
    expect(classifyMetaCheck(current, { edition: '2026-51주', weekStart: '2026-12-13', weekLabel: '2026년 12월 13일 주' })).toEqual({
      kind: 'older',
    });
  });

  it('같은 edition인데 날짜가 다르거나 순서가 반대면 conflict', () => {
    expect(classifyMetaCheck(current, { edition: '2026-52주', weekStart: '2026-12-27' })).toEqual({ kind: 'conflict' });
    expect(classifyMetaCheck(current, { edition: '2026-51주', weekStart: '2026-12-27' })).toEqual({ kind: 'conflict' });
  });

  it('모양이 틀리거나 날짜가 없거나 잘못된 날짜면 invalid', () => {
    expect(classifyMetaCheck(current, null)).toEqual({ kind: 'invalid' });
    expect(classifyMetaCheck(current, 'x')).toEqual({ kind: 'invalid' });
    expect(classifyMetaCheck(current, { edition: '' })).toEqual({ kind: 'invalid' });
    // weekStart 누락 — 구버전 안내 파일이어도 새 주로 추정하지 않는다
    expect(classifyMetaCheck(current, { edition: '2026-53주' })).toEqual({ kind: 'invalid' });
    expect(classifyMetaCheck(current, { edition: '2026-53주', weekStart: '2026-02-30' })).toEqual({ kind: 'invalid' });
  });
});

describe('connectionLineText — 꼬리말 데이터 연결 상태 줄', () => {
  const meta = { edition: '2026-52주', weekLabel: '2026년 12월 20일 주', weekStart: '2026-12-20' };

  it('정상 연결이면 측정 주와 자동 안내 문구를 그대로 보여 준다', () => {
    expect(connectionLineText('ok', meta)).toBe('정상 연결 · 2026-52주 · 오프라인/지연 시 자동 안내');
  });

  it('지연·오프라인·확인 필요 상태를 구분해 적는다', () => {
    expect(connectionLineText('checking', meta)).toBe('연결 확인 중 · 2026-52주 · 오프라인/지연 시 자동 안내');
    expect(connectionLineText('slow', meta)).toBe('응답 지연 확인 중 · 2026-52주 · 오프라인/지연 시 자동 안내');
    expect(connectionLineText('offline', meta)).toBe('오프라인 · 2026-52주 · 연결되면 자동으로 다시 확인해요');
    expect(connectionLineText('warn', meta)).toBe('연결 확인 필요 · 2026-52주 · 오프라인/지연 시 자동 안내');
    for (const kind of ['checking', 'ok', 'slow', 'offline', 'warn'] as const) {
      expect(connectionLineText(kind, meta)).toContain('2026-52주');
      expect(connectionLineText(kind, meta)).not.toContain('습니다');
    }
  });
});

describe('snapshotMetaUrl — 하위 페이지에서도 루트의 안내 파일을 읽는다', () => {
  it('base 경로 기준 루트 주소를 만든다', () => {
    expect(snapshotMetaUrl('https://zmrdltl.github.io', '/widefit/')).toBe(
      'https://zmrdltl.github.io/widefit/snapshot-meta.json',
    );
    expect(snapshotMetaUrl('http://127.0.0.1:4173', '/widefit/')).toBe(
      'http://127.0.0.1:4173/widefit/snapshot-meta.json',
    );
    expect(snapshotMetaUrl('https://zmrdltl.github.io', './')).toBe('https://zmrdltl.github.io/snapshot-meta.json');
  });
});

/* ── mountStatus 경합 회귀 — 제어된 fetch·DOM으로 지연 본문·offline·역순 완료를 재현 ── */

class FakeElement {
  tag: string;
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  className = '';
  type = '';
  hidden = false;
  textContent = '';
  children: FakeElement[] = [];
  private listeners: Record<string, Array<() => void>> = {};

  constructor(tag: string) {
    this.tag = tag;
  }

  setAttribute(name: string, value: string): void {
    this.attrs[name] = value;
  }

  append(...nodes: Array<FakeElement | string>): void {
    for (const node of nodes) {
      if (node instanceof FakeElement) this.children.push(node);
    }
  }

  replaceChildren(...nodes: Array<FakeElement | string>): void {
    this.children = nodes.filter((node): node is FakeElement => node instanceof FakeElement);
  }

  addEventListener(type: string, fn: () => void): void {
    (this.listeners[type] ??= []).push(fn);
  }

  click(): void {
    for (const fn of this.listeners.click ?? []) fn();
  }
}

interface FakeResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}

interface Env {
  win: { dispatch: (type: string) => void };
  setOnline: (value: boolean) => void;
}

let pendingTimers = new Set<ReturnType<typeof setTimeout>>();

afterEach(() => {
  for (const t of pendingTimers) clearTimeout(t);
  pendingTimers = new Set();
  vi.unstubAllGlobals();
});

function setupEnv(): Env {
  let online = true;
  const listeners = new Map<string, Array<() => void>>();
  const win = {
    location: { origin: 'http://127.0.0.1:4173', reload: () => {} },
    addEventListener(type: string, fn: () => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    setTimeout(fn: () => void, ms?: number) {
      const t = setTimeout(fn, ms);
      pendingTimers.add(t);
      return t as unknown as number;
    },
    clearTimeout(id: number) {
      const t = id as unknown as ReturnType<typeof setTimeout>;
      clearTimeout(t);
      pendingTimers.delete(t);
    },
    dispatch(type: string) {
      for (const fn of listeners.get(type) ?? []) fn();
    },
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', { createElement: (tag: string) => new FakeElement(tag) });
  vi.stubGlobal('navigator', {
    get onLine() {
      return online;
    },
  });
  return {
    win,
    setOnline: (value: boolean) => {
      online = value;
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

const statusMeta = { edition: '2026-52주', weekLabel: '2026년 12월 20일 주', weekStart: '2026-12-20' };
const metaUrl = 'http://127.0.0.1:4173/widefit/snapshot-meta.json';
const sameWeek = { edition: '2026-52주', weekStart: '2026-12-20', weekLabel: '2026년 12월 20일 주' };

function bannerText(root: FakeElement): string {
  return root.children[0]?.children[0]?.textContent ?? '';
}

describe('mountStatus — 지연 본문·offline 전환·역순 완료 회귀', () => {
  it('첫 확인 전에는 초기 꼬리말이 확인 중 상태이고, 같은 주 응답이 오면 ok가 된다', async () => {
    setupEnv();
    const body = deferred<unknown>();
    vi.stubGlobal('fetch', vi.fn(async (): Promise<FakeResponse> => ({ ok: true, status: 200, json: () => body.promise })));
    const root = new FakeElement('div');
    const connectionEl = new FakeElement('p');
    mountStatus(root as unknown as HTMLElement, statusMeta, {
      metaUrl,
      connectionEl: connectionEl as unknown as HTMLElement,
    });
    expect(connectionEl.dataset.connection).toBe('checking');
    expect(connectionEl.textContent).toBe('연결 확인 중 · 2026-52주 · 오프라인/지연 시 자동 안내');
    expect(root.hidden).toBe(false);
    expect(bannerText(root)).toContain('최신 측정 주를 확인하는 중이에요');
    body.resolve(sameWeek);
    await flush();
    expect(connectionEl.dataset.connection).toBe('ok');
    expect(connectionEl.textContent).toBe('정상 연결 · 2026-52주 · 오프라인/지연 시 자동 안내');
    expect(root.hidden).toBe(true);
  });

  it('본문 대기 중 offline 이벤트가 오면 진행 요청을 취소하고 늦게 온 본문이 ok로 되돌리지 않는다', async () => {
    const env = setupEnv();
    const body = deferred<unknown>();
    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit): Promise<FakeResponse> => {
        capturedSignal = init?.signal ?? undefined;
        return Promise.resolve({ ok: true, status: 200, json: () => body.promise });
      }),
    );
    const root = new FakeElement('div');
    const connectionEl = new FakeElement('p');
    mountStatus(root as unknown as HTMLElement, statusMeta, {
      metaUrl,
      connectionEl: connectionEl as unknown as HTMLElement,
    });
    await flush(); // 헤더 도착 → res.json() 대기 중
    expect(capturedSignal?.aborted).toBe(false);
    env.setOnline(false);
    env.win.dispatch('offline');
    expect(capturedSignal?.aborted).toBe(true);
    expect(connectionEl.dataset.connection).toBe('offline');
    expect(connectionEl.textContent).toContain('오프라인 · 2026-52주');
    expect(root.dataset.tone).toBe('warn');
    expect(bannerText(root)).toContain('인터넷이 끊겼어요');
    // 이전 body가 뒤늦게 도착해도 offline 상태를 유지한다
    body.resolve(sameWeek);
    await flush();
    expect(connectionEl.dataset.connection).toBe('offline');
    expect(root.dataset.tone).toBe('warn');
    expect(root.hidden).toBe(false);
    expect(bannerText(root)).toContain('인터넷이 끊겼어요');
  });

  it('첫 요청 본문 대기 중 다시 확인 → 두 번째 503 뒤 첫 본문이 늦게 와도 ok로 덮지 않는다', async () => {
    setupEnv();
    const firstBody = deferred<unknown>();
    const fetchMock = vi
      .fn()
      .mockImplementationOnce((): Promise<FakeResponse> => Promise.resolve({ ok: true, status: 200, json: () => firstBody.promise }))
      .mockImplementationOnce((): Promise<FakeResponse> =>
        Promise.resolve({ ok: false, status: 503, json: () => Promise.reject(new Error('본문 없음')) }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const root = new FakeElement('div');
    const connectionEl = new FakeElement('p');
    const handle = mountStatus(root as unknown as HTMLElement, statusMeta, {
      metaUrl,
      connectionEl: connectionEl as unknown as HTMLElement,
    });
    await flush(); // 첫 요청: 헤더 도착, 본문 대기
    handle.check(); // 다시 확인
    await flush(); // 두 번째 요청: 503 → warn
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(connectionEl.dataset.connection).toBe('warn');
    expect(root.dataset.tone).toBe('warn');
    expect(bannerText(root)).toContain('응답 503');
    // 첫 요청 본문이 뒤늦게 완료돼도 warn 상태를 유지한다
    firstBody.resolve(sameWeek);
    await flush();
    expect(connectionEl.dataset.connection).toBe('warn');
    expect(root.dataset.tone).toBe('warn');
    expect(root.hidden).toBe(false);
    expect(bannerText(root)).toContain('응답 503');
  });

  it('본문이 끝나는 시점에 navigator.onLine이 false면 이벤트 없이도 ok로 바꾸지 않고 오프라인 안내를 보여 준다', async () => {
    const env = setupEnv();
    const body = deferred<unknown>();
    vi.stubGlobal('fetch', vi.fn(async (): Promise<FakeResponse> => ({ ok: true, status: 200, json: () => body.promise })));
    const root = new FakeElement('div');
    const connectionEl = new FakeElement('p');
    mountStatus(root as unknown as HTMLElement, statusMeta, {
      metaUrl,
      connectionEl: connectionEl as unknown as HTMLElement,
    });
    await flush();
    env.setOnline(false);
    body.resolve(sameWeek);
    await flush();
    expect(connectionEl.dataset.connection).toBe('offline');
    expect(root.dataset.tone).toBe('warn');
    expect(bannerText(root)).toContain('인터넷이 끊겼어요');
  });
});

describe('mountStatus — 전체 본문까지 타이머 유지·화면 오류 우선 회귀', () => {
  it('헤더 200 뒤 본문이 지연되면 slow 안내를 보여 주고, deadline이 지나면 abort하며 늦은 본문을 무시한다', async () => {
    vi.useFakeTimers();
    try {
      setupEnv();
      const firstBody = deferred<unknown>();
      const secondBody = deferred<unknown>();
      let firstSignal: AbortSignal | undefined;
      const fetchMock = vi
        .fn()
        .mockImplementationOnce((_url: string, init?: RequestInit): Promise<FakeResponse> => {
          firstSignal = init?.signal ?? undefined;
          return Promise.resolve({ ok: true, status: 200, json: () => firstBody.promise });
        })
        .mockImplementationOnce(
          (): Promise<FakeResponse> => Promise.resolve({ ok: true, status: 200, json: () => secondBody.promise }),
        );
      vi.stubGlobal('fetch', fetchMock);
      const root = new FakeElement('div');
      const connectionEl = new FakeElement('p');
      mountStatus(root as unknown as HTMLElement, statusMeta, {
        metaUrl,
        connectionEl: connectionEl as unknown as HTMLElement,
        slowMs: 30,
        timeoutMs: 75,
      });
      await vi.advanceTimersByTimeAsync(0); // 헤더 도착, 본문 대기
      expect(firstSignal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(45);
      expect(firstSignal?.aborted).toBe(false);
      expect(connectionEl.dataset.connection).toBe('slow');
      expect(root.dataset.tone).toBe('info');
      expect(bannerText(root)).toContain('응답이 조금 느려요');
      await vi.advanceTimersByTimeAsync(60); // 누적 105ms — deadline(75ms) 경과
      expect(firstSignal?.aborted).toBe(true);
      expect(connectionEl.dataset.connection).toBe('warn');
      expect(root.hidden).toBe(false);
      expect(root.dataset.tone).toBe('warn');
      expect(bannerText(root)).toContain('최신 측정 주 확인이 늦어지고 있어요');
      // 늦게 도착한 본문은 무시한다
      firstBody.resolve(sameWeek);
      await vi.advanceTimersByTimeAsync(0);
      expect(connectionEl.dataset.connection).toBe('warn');
      expect(root.dataset.tone).toBe('warn');
      expect(bannerText(root)).toContain('최신 측정 주 확인이 늦어지고 있어요');
      // 다시 확인 버튼으로 재시도하면 새 요청으로 복구된다
      const retryButton = root.children[0]?.children[1] as FakeElement | undefined;
      expect(retryButton?.textContent).toBe('다시 확인');
      retryButton?.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      secondBody.resolve(sameWeek);
      await vi.advanceTimersByTimeAsync(0);
      expect(connectionEl.dataset.connection).toBe('ok');
      expect(root.hidden).toBe(true);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('본문 대기 중 window.error가 나면 늦은 같은 주 본문·offline·online 이벤트에도 오류 배너를 유지한다', async () => {
    const env = setupEnv();
    const body = deferred<unknown>();
    const fetchMock = vi.fn((): Promise<FakeResponse> => Promise.resolve({ ok: true, status: 200, json: () => body.promise }));
    vi.stubGlobal('fetch', fetchMock);
    const root = new FakeElement('div');
    const connectionEl = new FakeElement('p');
    mountStatus(root as unknown as HTMLElement, statusMeta, {
      metaUrl,
      connectionEl: connectionEl as unknown as HTMLElement,
    });
    await flush(); // 헤더 도착, 본문 대기
    env.win.dispatch('error');
    expect(root.hidden).toBe(false);
    expect(root.dataset.tone).toBe('error');
    expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
    // 늦은 같은 주 본문이 완료돼도 오류 배너를 유지한다
    body.resolve(sameWeek);
    await flush();
    expect(root.dataset.tone).toBe('error');
    expect(root.hidden).toBe(false);
    expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
    expect(connectionEl.dataset.connection).not.toBe('ok');
    // offline·online 이벤트에도 오류 배너를 유지한다
    env.setOnline(false);
    env.win.dispatch('offline');
    expect(root.dataset.tone).toBe('error');
    expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
    env.setOnline(true);
    env.win.dispatch('online');
    await flush();
    expect(root.dataset.tone).toBe('error');
    expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
    expect(connectionEl.dataset.connection).not.toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('본문 대기 중 unhandledrejection이 나도 늦은 본문·offline·online 이벤트에 오류 배너를 유지한다', async () => {
    const env = setupEnv();
    const body = deferred<unknown>();
    vi.stubGlobal('fetch', vi.fn((): Promise<FakeResponse> => Promise.resolve({ ok: true, status: 200, json: () => body.promise })));
    const root = new FakeElement('div');
    const connectionEl = new FakeElement('p');
    mountStatus(root as unknown as HTMLElement, statusMeta, {
      metaUrl,
      connectionEl: connectionEl as unknown as HTMLElement,
    });
    await flush();
    env.win.dispatch('unhandledrejection');
    expect(root.dataset.tone).toBe('error');
    body.resolve(sameWeek);
    await flush();
    env.setOnline(false);
    env.win.dispatch('offline');
    env.setOnline(true);
    env.win.dispatch('online');
    await flush();
    expect(root.dataset.tone).toBe('error');
    expect(root.hidden).toBe(false);
    expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
    expect(connectionEl.dataset.connection).not.toBe('ok');
  });

  it('slow 타이머가 지난 뒤 window.error가 나면 진행 요청을 바로 취소하고, deadline이 지나도 새로고침 오류 배너를 유지한다', async () => {
    vi.useFakeTimers();
    try {
      const env = setupEnv();
      const body = deferred<unknown>();
      let signal: AbortSignal | undefined;
      const fetchMock = vi.fn((_url: string, init?: RequestInit): Promise<FakeResponse> => {
        signal = init?.signal ?? undefined;
        return Promise.resolve({ ok: true, status: 200, json: () => body.promise });
      });
      vi.stubGlobal('fetch', fetchMock);
      const root = new FakeElement('div');
      const connectionEl = new FakeElement('p');
      mountStatus(root as unknown as HTMLElement, statusMeta, {
        metaUrl,
        connectionEl: connectionEl as unknown as HTMLElement,
        slowMs: 30,
        timeoutMs: 75,
      });
      await vi.advanceTimersByTimeAsync(0); // 헤더 도착, 본문 대기
      expect(signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(45); // slow(30ms) 경과 → 지연 안내
      expect(root.dataset.tone).toBe('info');
      expect(bannerText(root)).toContain('응답이 조금 느려요');
      env.win.dispatch('error');
      // 오류가 나면 진행 요청을 즉시 취소한다
      expect(signal?.aborted).toBe(true);
      expect(root.dataset.tone).toBe('error');
      expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
      expect(root.children[0]?.children[1]?.textContent).toBe('새로고침');
      // deadline(75ms)이 지나도 slow·deadline 타이머가 오류 배너를 info/warn으로 덮지 않는다
      await vi.advanceTimersByTimeAsync(60);
      expect(root.dataset.tone).toBe('error');
      expect(root.hidden).toBe(false);
      expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
      expect(bannerText(root)).not.toContain('응답이 조금 느려요');
      expect(root.children[0]?.children[1]?.textContent).toBe('새로고침');
      expect(connectionEl.dataset.connection).not.toBe('ok');
      // 늦은 본문·online 이벤트도 오류 배너를 덮지 않고, 새 요청도 시작하지 않는다
      body.resolve(sameWeek);
      await vi.advanceTimersByTimeAsync(0);
      env.win.dispatch('online');
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(root.dataset.tone).toBe('error');
      expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('slow 타이머가 지난 뒤 unhandledrejection이 나도 deadline 뒤까지 새로고침 오류 배너를 유지한다', async () => {
    vi.useFakeTimers();
    try {
      const env = setupEnv();
      const body = deferred<unknown>();
      let signal: AbortSignal | undefined;
      const fetchMock = vi.fn((_url: string, init?: RequestInit): Promise<FakeResponse> => {
        signal = init?.signal ?? undefined;
        return Promise.resolve({ ok: true, status: 200, json: () => body.promise });
      });
      vi.stubGlobal('fetch', fetchMock);
      const root = new FakeElement('div');
      const connectionEl = new FakeElement('p');
      mountStatus(root as unknown as HTMLElement, statusMeta, {
        metaUrl,
        connectionEl: connectionEl as unknown as HTMLElement,
        slowMs: 30,
        timeoutMs: 75,
      });
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(45);
      expect(root.dataset.tone).toBe('info');
      env.win.dispatch('unhandledrejection');
      expect(signal?.aborted).toBe(true);
      expect(root.dataset.tone).toBe('error');
      expect(root.children[0]?.children[1]?.textContent).toBe('새로고침');
      await vi.advanceTimersByTimeAsync(60);
      expect(root.dataset.tone).toBe('error');
      expect(root.hidden).toBe(false);
      expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
      expect(root.children[0]?.children[1]?.textContent).toBe('새로고침');
      expect(connectionEl.dataset.connection).not.toBe('ok');
      body.resolve(sameWeek);
      await vi.advanceTimersByTimeAsync(0);
      expect(root.dataset.tone).toBe('error');
      expect(bannerText(root)).toContain('화면을 그리는 데 문제가 생겼어요');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });
});
