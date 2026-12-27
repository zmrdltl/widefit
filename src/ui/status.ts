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

export interface StatusMeta {
  edition: string;
  weekLabel: string;
  weekStart: string;
}

export type MetaCheckClass =
  | { kind: 'same' }
  | { kind: 'newer'; edition: string; weekLabel: string }
  | { kind: 'invalid' };

/** 최신 주 안내 파일(snapshot-meta.json) 응답을 현재 빌드와 비교한다. */
export function classifyMetaCheck(currentEdition: string, payload: unknown): MetaCheckClass {
  if (!payload || typeof payload !== 'object') return { kind: 'invalid' };
  const p = payload as Record<string, unknown>;
  if (typeof p.edition !== 'string' || p.edition.trim().length === 0) return { kind: 'invalid' };
  if (p.edition === currentEdition) return { kind: 'same' };
  return {
    kind: 'newer',
    edition: p.edition,
    weekLabel: typeof p.weekLabel === 'string' ? p.weekLabel : p.edition,
  };
}

export type BannerTone = 'info' | 'warn' | 'error';

export interface BannerState {
  tone: BannerTone;
  text: string;
  actionLabel: string | null;
  onAction?: (() => void) | null;
}

export interface StatusOptions {
  metaUrl?: string;
  /** 이 시간 안에 응답이 없으면 '느리다'고 안내한다 */
  slowMs?: number;
  /** 이 시간이 지나면 확인을 포기하고 실패 안내를 보여 준다 */
  timeoutMs?: number;
}

export interface StatusHandle {
  check: () => void;
}

export function mountStatus(root: HTMLElement, current: StatusMeta, options: StatusOptions = {}): StatusHandle {
  const slowMs = options.slowMs ?? 1800;
  const timeoutMs = options.timeoutMs ?? 6000;
  const metaUrl = options.metaUrl ?? new URL('snapshot-meta.json', document.baseURI).toString();
  const baseNote = `지금은 ${current.weekStart} (${current.edition}) 측정 자료로 보여 드려요.`;

  let state: BannerState | null = null;
  let abortTimer: number | null = null;
  let slowTimer: number | null = null;
  let currentAction: (() => void) | null = null;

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
    set({
      tone: 'warn',
      text: `인터넷이 끊겼어요. 지금 화면과 이 기기에 저장한 기록은 그대로 볼 수 있어요. 연결되면 최신 측정 주를 다시 확인해요. ${baseNote}`,
      actionLabel: '다시 확인',
      onAction: retry,
    });
  }

  function showFailure(message: string): void {
    set({
      tone: 'warn',
      text: `${message} ${baseNote}`,
      actionLabel: '다시 확인',
      onAction: retry,
    });
  }

  let seq = 0;

  async function check(): Promise<void> {
    const mySeq = ++seq;
    clearTimers();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showOffline();
      return;
    }
    set({ tone: 'info', text: `최신 측정 주를 확인하는 중이에요… ${baseNote}`, actionLabel: null, onAction: null });
    const controller = new AbortController();
    let timedOut = false;
    abortTimer = window.setTimeout(() => {
      if (mySeq !== seq) return;
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    slowTimer = window.setTimeout(() => {
      if (mySeq === seq && abortTimer !== null) {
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
      clearTimers();
      if (!res.ok) {
        showFailure(`최신 측정 주를 확인하지 못했어요(응답 ${res.status}).`);
        return;
      }
      const payload: unknown = await res.json();
      const result = classifyMetaCheck(current.edition, payload);
      if (result.kind === 'same') {
        set(null);
        return;
      }
      if (result.kind === 'newer') {
        set({
          tone: 'warn',
          text: `새 주 측정이 나왔어요: ${result.weekLabel} (${result.edition}). 새로고침하면 새 측정으로 바뀌어요. ${baseNote}`,
          actionLabel: '새로고침',
          onAction: reload,
        });
        return;
      }
      showFailure('최신 측정 주 안내 파일을 읽지 못했어요.');
    } catch {
      if (mySeq !== seq) return;
      clearTimers();
      if (timedOut) {
        showFailure('최신 측정 주 확인이 늦어지고 있어요(응답 없음).');
      } else {
        showFailure('최신 측정 주를 확인하지 못했어요(연결 오류).');
      }
    }
  }

  window.addEventListener('offline', showOffline);
  window.addEventListener('online', () => check());
  window.addEventListener('error', () => {
    set({
      tone: 'error',
      text: `화면을 그리는 데 문제가 생겼어요. 새로고침해 주세요. 지금은 ${current.weekStart} (${current.edition}) 측정 자료예요.`,
      actionLabel: '새로고침',
      onAction: reload,
    });
  });
  window.addEventListener('unhandledrejection', () => {
    set({
      tone: 'error',
      text: `화면을 그리는 데 문제가 생겼어요. 새로고침해 주세요. 지금은 ${current.weekStart} (${current.edition}) 측정 자료예요.`,
      actionLabel: '새로고침',
      onAction: reload,
    });
  });

  paint();
  void check();

  return { check: () => void check() };
}
