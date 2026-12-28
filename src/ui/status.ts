/**
 * 안정성 안내 — 느린 응답 · 오프라인 · 최신 측정 주 확인 실패 · 새 주 알림 · 화면 오류.
 *
 * 화면 데이터(스냅샷)는 빌드에 들어 있어서 바로 열린다. 그 위에 페이지가 열릴 때
 * `snapshot-meta.json`(빌드가 같이 내보내는 작은 파일)을 한 번 확인해서
 *  - 더 새 측정 주가 있으면 "새 주 측정이 나왔어요" 안내
 *  - 응답이 늦거나 실패하거나 오프라인이면 기준일과 함께 안내하고 "다시 확인" 버튼
 *  - 화면을 그리다 오류가 나면 새로고침 버튼
 * 을 보여 준다. 어느 경우에도 지금 보는 자료의 기준일(측정 주)을 함께 적는다.
 */

import { classifyEdition, type EditionInfo } from '../lib/edition';

export interface StatusMeta {
  edition: string;
  weekLabel: string;
  weekStart: string;
}

export type MetaCheckClass =
  | { kind: 'same' }
  | { kind: 'older' }
  | { kind: 'newer'; edition: string; weekLabel: string }
  | { kind: 'conflict' }
  | { kind: 'invalid' };

/**
 * 최신 주 안내 파일(snapshot-meta.json) 응답을 현재 빌드와 비교한다.
 * edition 문자열만 보지 않고 edition과 weekStart를 함께 봐서 이전(older)·충돌(conflict)·무효(invalid)를 구분한다.
 * 오래된 응답이나 날짜가 빠진 응답은 새 주로 오표시하지 않는다.
 */
export function classifyMetaCheck(current: EditionInfo, payload: unknown): MetaCheckClass {
  if (!payload || typeof payload !== 'object') return { kind: 'invalid' };
  const p = payload as Record<string, unknown>;
  if (typeof p.edition !== 'string' || p.edition.trim().length === 0) return { kind: 'invalid' };
  const incoming: EditionInfo = {
    edition: p.edition,
    weekStart: typeof p.weekStart === 'string' ? p.weekStart : null,
  };
  const relation = classifyEdition(current, incoming);
  switch (relation) {
    case 'same':
      return { kind: 'same' };
    case 'older':
      return { kind: 'older' };
    case 'newer': {
      const edition = p.edition.trim();
      const weekLabel = typeof p.weekLabel === 'string' && p.weekLabel.trim().length > 0 ? p.weekLabel : edition;
      return { kind: 'newer', edition, weekLabel };
    }
    case 'conflict':
      return { kind: 'conflict' };
    case 'legacy_missing':
      // 지금 빌드 스냅샷은 언제나 edition·weekStart가 유효하고, 여기선 새로 받은 쪽(incoming)이 유효해야 통과한다.
      // 그래서 이 분기는 실제로는 닿지 않지만, 타입상 경우를 남기지 않기 위해 유효하지 않은 응답으로 둔다.
      return { kind: 'invalid' };
    default:
      return { kind: 'invalid' };
  }
}

/** 사이트 루트 기준으로 snapshot-meta.json 주소를 만든다(하위 모델·질문 페이지에서도 루트 파일을 읽는다). */
export function snapshotMetaUrl(origin: string, baseUrl: string): string {
  const base = baseUrl.length > 0 ? (baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`) : '/';
  return new URL('snapshot-meta.json', new URL(base, origin)).toString();
}

export type BannerTone = 'info' | 'warn' | 'error';

export interface BannerState {
  tone: BannerTone;
  text: string;
  actionLabel: string | null;
  onAction?: (() => void) | null;
}

export type ConnectionKind = 'checking' | 'ok' | 'slow' | 'offline' | 'warn';

/** 꼬리말 데이터 연결 상태 줄 — 화면 아래에 항상 보이는 한 줄. */
export function connectionLineText(kind: ConnectionKind, meta: StatusMeta): string {
  if (kind === 'offline') return `오프라인 · ${meta.edition} · 연결되면 자동으로 다시 확인해요`;
  if (kind === 'slow') return `응답 지연 확인 중 · ${meta.edition} · 오프라인/지연 시 자동 안내`;
  if (kind === 'warn') return `연결 확인 필요 · ${meta.edition} · 오프라인/지연 시 자동 안내`;
  if (kind === 'checking') return `연결 확인 중 · ${meta.edition} · 오프라인/지연 시 자동 안내`;
  return `정상 연결 · ${meta.edition} · 오프라인/지연 시 자동 안내`;
}

export interface StatusOptions {
  metaUrl?: string;
  /** 이 시간 안에 응답이 없으면 '느리다'고 안내한다 */
  slowMs?: number;
  /** 이 시간이 지나면 확인을 포기하고 실패 안내를 보여 준다 */
  timeoutMs?: number;
  /** 꼬리말의 데이터 연결 상태 줄 요소(선택) */
  connectionEl?: HTMLElement | null;
}

export interface StatusHandle {
  check: () => void;
}

export function mountStatus(root: HTMLElement, current: StatusMeta, options: StatusOptions = {}): StatusHandle {
  const slowMs = options.slowMs ?? 1800;
  const timeoutMs = options.timeoutMs ?? 6000;
  const metaUrl =
    options.metaUrl ??
    snapshotMetaUrl(window.location.origin, import.meta.env.BASE_URL ?? '/widefit/');
  const baseNote = `지금은 ${current.weekStart} (${current.edition}) 측정 자료로 보여 드려요.`;

  let state: BannerState | null = null;
  let abortTimer: number | null = null;
  let slowTimer: number | null = null;
  let currentAction: (() => void) | null = null;
  const connectionEl = options.connectionEl ?? null;
  // 화면을 그리다 난 오류(window.error·unhandledrejection)는 페이지를 새로고침하기 전까지
  // 늦게 끝난 상태 조회·offline·online 이벤트가 덮어쓰지 못하도록 잠근다.
  let runtimeError = false;

  function setConnection(kind: ConnectionKind): void {
    if (!connectionEl || runtimeError) return;
    connectionEl.dataset.connection = kind;
    connectionEl.textContent = connectionLineText(kind, current);
  }
  // 첫 확인이 끝나기 전에는 '정상 연결'이라고 단정하지 않는다.
  setConnection('checking');

  function paint(): void {
    if (!state) {
      root.replaceChildren();
      root.hidden = true;
      return;
    }
    root.hidden = false;
    root.dataset.tone = state.tone;

    const box = document.createElement('div');
    box.className = 'status-banner';
    box.dataset.tone = state.tone;
    box.setAttribute('role', state.tone === 'error' ? 'alert' : 'status');

    const text = document.createElement('p');
    text.className = 'status-text';
    text.textContent = state.text;
    box.append(text);

    if (state.actionLabel) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-small status-action';
      btn.textContent = state.actionLabel;
      btn.addEventListener('click', () => {
        if (currentAction) currentAction();
      });
      box.append(btn);
    }
    root.replaceChildren(box);
  }

  function set(next: BannerState | null): void {
    // 화면 오류 배너가 뜨면 그 뒤의 비-오류 쓰기(slow·deadline·info·null)는 모두 거부한다.
    // 타이머 콜백이 직접 set()을 부르더라도 오류 배너와 새로고침 버튼을 덮지 못한다.
    if (runtimeError && next?.tone !== 'error') return;
    state = next;
    currentAction = next?.onAction ?? null;
    paint();
  }

  function clearTimers(): void {
    if (abortTimer !== null) {
      window.clearTimeout(abortTimer);
      abortTimer = null;
    }
    if (slowTimer !== null) {
      window.clearTimeout(slowTimer);
      slowTimer = null;
    }
  }

  const reload = () => window.location.reload();
  const retry = () => check();

  function showOffline(): void {
    if (runtimeError) return;
    setConnection('offline');
    set({
      tone: 'warn',
      text: `인터넷이 끊겼어요. 지금 화면과 이 기기에 저장한 기록은 그대로 볼 수 있어요. 연결되면 최신 측정 주를 다시 확인해요. ${baseNote}`,
      actionLabel: '다시 확인',
      onAction: retry,
    });
  }

  function showFailure(message: string): void {
    if (runtimeError) return;
    setConnection('warn');
    set({
      tone: 'warn',
      text: `${message} ${baseNote}`,
      actionLabel: '다시 확인',
      onAction: retry,
    });
  }

  let seq = 0;
  let activeController: AbortController | null = null;

  /** 진행 중인 확인 요청을 취소하고 그 요청의 후속 처리를 무효화한다. */
  function invalidateInFlight(): void {
    seq += 1;
    clearTimers();
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
  }

  async function check(): Promise<void> {
    const mySeq = ++seq;
    clearTimers();
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
    // 화면 오류가 난 뒤에는 자동 확인(online 등)이 오류 배너를 다시 덮지 않는다.
    if (runtimeError) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showOffline();
      return;
    }
    setConnection('checking');
    set({ tone: 'info', text: `최신 측정 주를 확인하는 중이에요… ${baseNote}`, actionLabel: null, onAction: null });
    const controller = new AbortController();
    activeController = controller;
    abortTimer = window.setTimeout(() => {
      if (mySeq !== seq) return;
      // deadline 뒤에는 이 요청을 무효화해 늦게 도착하는 본문이 상태를 덮지 못하게 한다.
      seq += 1;
      clearTimers();
      activeController = null;
      controller.abort();
      showFailure('최신 측정 주 확인이 늦어지고 있어요(응답 없음).');
    }, timeoutMs);
    slowTimer = window.setTimeout(() => {
      if (mySeq === seq && abortTimer !== null) {
        setConnection('slow');
        set({
          tone: 'info',
          text: `응답이 조금 느려요. 최신 측정 주를 확인하는 중이에요… ${baseNote}`,
          actionLabel: null,
          onAction: null,
        });
      }
    }, slowMs);

    try {
      const res = await fetch(metaUrl, { cache: 'no-store', signal: controller.signal });
      if (mySeq !== seq) return;
      if (!res.ok) {
        clearTimers();
        activeController = null;
        showFailure(`최신 측정 주를 확인하지 못했어요(응답 ${res.status}).`);
        return;
      }
      // 본문 전체를 받을 때까지 slow·deadline 타이머를 유지한다.
      const payload: unknown = await res.json();
      // 본문을 기다리는 동안 타임아웃·오프라인·새 확인이 시작됐으면 이 응답은 버린다.
      if (mySeq !== seq) return;
      clearTimers();
      activeController = null;
      if (runtimeError) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        showOffline();
        return;
      }
      const result = classifyMetaCheck(current, payload);
      if (result.kind === 'same' || result.kind === 'older') {
        // 같은 주이거나 안내 파일이 지금 빌드보다 오래된 응답이면 새 주 알림을 하지 않는다.
        setConnection('ok');
        set(null);
        return;
      }
      if (result.kind === 'newer') {
        setConnection('ok');
        set({
          tone: 'warn',
          text: `새 주 측정이 나왔어요: ${result.weekLabel} (${result.edition}). 새로고침하면 새 측정으로 바뀌어요. ${baseNote}`,
          actionLabel: '새로고침',
          onAction: reload,
        });
        return;
      }
      if (result.kind === 'conflict') {
        showFailure('최신 측정 주 안내 파일이 지금 보고 있는 자료와 맞지 않아요.');
        return;
      }
      showFailure('최신 측정 주 안내 파일을 읽지 못했어요.');
    } catch {
      if (mySeq !== seq) return;
      clearTimers();
      activeController = null;
      if (runtimeError) return;
      showFailure('최신 측정 주를 확인하지 못했어요(연결 오류).');
    }
  }

  function showRuntimeError(): void {
    runtimeError = true;
    // 진행 중인 확인 요청·slow/deadline 타이머를 바로 취소하고 seq를 올려 늦은 응답·타이머를 무효화한다.
    invalidateInFlight();
    set({
      tone: 'error',
      text: `화면을 그리는 데 문제가 생겼어요. 새로고침해 주세요. 지금은 ${current.weekStart} (${current.edition}) 측정 자료예요.`,
      actionLabel: '새로고침',
      onAction: reload,
    });
  }

  // offline 이벤트: 진행 중인 요청·타이머를 취소하고 seq를 올려 늦게 오는 응답을 무시한다.
  window.addEventListener('offline', () => {
    invalidateInFlight();
    showOffline();
  });
  window.addEventListener('online', () => check());
  window.addEventListener('error', () => showRuntimeError());
  window.addEventListener('unhandledrejection', () => showRuntimeError());

  paint();
  void check();

  return { check: () => void check() };
}
