/**
 * 04 매장 말하기 카드 — 측정값 + 후보 모델 + 2E/4E 체크 질문 한 장. 문구 복사 버튼 포함.
 */

import type { RecommendationModel, Snapshot } from '../data/types';
import type { GradeResult, Sex } from '../lib/grade';
import type { MeasurementResult } from '../lib/measure';
import { buildCardImageContent, cardImageFileName, renderCardBlob } from '../lib/card-image';
import { personalFitLine } from '../lib/recommend';
import { buildStoreCard, footWidthLegend, type StoreCardContent, type StoreCardInput } from '../lib/store-card';
import { el, qs } from './dom';
import { weekBadgeText } from './week-badge';

export interface StoreCardViewState {
  measurement: MeasurementResult | null;
  grade: GradeResult | null;
  model: RecommendationModel | null;
  alternate: RecommendationModel | null;
  /** 현재 선택한 성별 기준 — 하단 발볼 표기 안내에 반영한다. */
  sex?: Sex;
}

export interface StoreCardView {
  update: (state: StoreCardViewState) => void;
}

export interface StoreCardSaved {
  modelId: string | null;
  modelName: string | null;
  modelSlug: string | null;
  say: string;
  text: string;
}

export interface StoreCardCallbacks {
  /** '이 카드 저장하기' — 이 기기(localStorage)에 카드 문구를 남긴다 */
  onSave?: (card: StoreCardSaved) => boolean;
  /** '결과 링크 복사' — 측정값·고른 모델이 담긴 링크를 클립보드에 복사한다. 성공하면 true */
  onShareLink?: () => Promise<boolean>;
}

const COPY_LABEL = '카드 문구 복사';
const COPIED_LABEL = '복사됨';
const PNG_LABEL = '카드 이미지 저장 (PNG)';
const PNG_DONE_LABEL = 'PNG로 저장됨';
const SAVE_LABEL = '이 카드 저장하기';
const SAVED_LABEL = '저장됨';
const SHARE_LABEL = '결과 링크 복사';
const SHARE_DONE_LABEL = '링크 복사됨';

export async function copyToClipboard(text: string): Promise<boolean> {
  return copyText(text);
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 권한·비보안 컨텍스트면 아래 폴백 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function mountStoreCard(root: HTMLElement, snapshot: Snapshot, callbacks: StoreCardCallbacks = {}): StoreCardView {
  const mock = snapshot.meta.mode === 'MOCK';

  root.innerHTML = `
    <div class="talk-wrap">
      <article class="talk-card" aria-label="매장 말하기 카드">
        <header class="talk-head">
          <span class="talk-brand">한치수</span>
          <span class="talk-head-right">
            <span class="talk-kind">매장 말하기 카드</span>
            <span class="week-badge talk-week" data-out="weekBadge"></span>
          </span>
        </header>
        <p class="talk-measure" data-out="measure"></p>
        <p class="talk-size" data-out="size" hidden></p>
        <div class="talk-say-block" data-out="sayBlock" hidden>
          <p class="micro">말해 보세요</p>
          <p class="talk-say" data-out="say"></p>
          <p class="talk-fallback" data-out="fallback" hidden></p>
        </div>
        <div class="talk-checks-block">
          <p class="micro">매장에서 확인할 것</p>
          <ul class="talk-checks" data-out="checks"></ul>
        </div>
        <footer class="talk-foot">
          <p class="talk-evidence" data-out="evidenceLine" hidden></p>
          <p class="talk-boundary" data-out="boundaryNote" hidden></p>
          <p class="talk-legend" data-out="legend"></p>
          <p class="talk-note" data-out="note" hidden></p>
        </footer>
      </article>
      <button type="button" class="btn btn-primary btn-copy" data-act="copy">${COPY_LABEL}</button>
      <button type="button" class="btn btn-png" data-act="png" disabled>${PNG_LABEL}</button>
      <button type="button" class="btn btn-save" data-act="save" disabled>${SAVE_LABEL}</button>
      <button type="button" class="btn btn-share-link" data-act="share-link" disabled>${SHARE_LABEL}</button>
      <p class="copy-status" data-out="copyStatus" role="status" aria-live="polite"></p>
    </div>
  `;

  const out = {
    weekBadge: qs(root, '[data-out="weekBadge"]'),
    measure: qs(root, '[data-out="measure"]'),
    size: qs(root, '[data-out="size"]'),
    sayBlock: qs(root, '[data-out="sayBlock"]'),
    say: qs(root, '[data-out="say"]'),
    fallback: qs(root, '[data-out="fallback"]'),
    checks: qs<HTMLUListElement>(root, '[data-out="checks"]'),
    evidenceLine: qs(root, '[data-out="evidenceLine"]'),
    boundaryNote: qs(root, '[data-out="boundaryNote"]'),
    legend: qs(root, '[data-out="legend"]'),
    note: qs(root, '[data-out="note"]'),
    copyStatus: qs(root, '[data-out="copyStatus"]'),
  };
  const copyBtn = qs<HTMLButtonElement>(root, '[data-act="copy"]');
  const pngBtn = qs<HTMLButtonElement>(root, '[data-act="png"]');
  const saveBtn = qs<HTMLButtonElement>(root, '[data-act="save"]');
  const shareBtn = qs<HTMLButtonElement>(root, '[data-act="share-link"]');

  let current: StoreCardContent = buildStoreCard({
    measurement: null,
    grade: null,
    model: null,
    alternate: null,
    mock,
    sex: 'men',
  });
  let revertTimer: number | null = null;
  let pngRevertTimer: number | null = null;
  let pngBusy = false;
  let saveRevertTimer: number | null = null;
  let shareRevertTimer: number | null = null;
  let lastInput: StoreCardInput = { measurement: null, grade: null, model: null, alternate: null, mock, sex: 'men' };

  function update(state: StoreCardViewState): void {
    const sex = state.grade?.sex ?? state.sex ?? 'men';
    lastInput = {
      measurement: state.measurement,
      grade: state.grade,
      model: state.model,
      alternate: state.alternate,
      mock,
      sex,
    };
    current = buildStoreCard(lastInput);
    saveBtn.disabled = !current.ready;
    pngBtn.disabled = !current.ready || pngBusy;
    shareBtn.disabled = !current.ready;
    out.weekBadge.textContent = weekBadgeText(snapshot.meta);

    // '발 268mm · 발볼 107mm · 2E · 넓음' 을 토큰별로 나눠 줄바꿈이 항목 경계에서만 일어나게 한다.
    const rawParts = current.measurementLine.split(' · ');
    // 마지막 등급 표기('2E · 넓음')는 한 덩어리로 묶어 줄바꿈이 그 안에서 일어나지 않게 한다.
    const parts = rawParts.length > 3 ? [...rawParts.slice(0, 2), rawParts.slice(2).join(' · ')] : rawParts;
    const tokens: Node[] = [];
    parts.forEach((part, i) => {
      if (i > 0) tokens.push(document.createTextNode(' · '));
      tokens.push(el('span', { class: 'talk-token' }, [part]));
    });
    out.measure.replaceChildren(...tokens);
    out.size.hidden = !current.sizeLine;
    out.size.textContent = current.sizeLine ?? '';

    const hasSay = current.say.length > 0;
    out.sayBlock.hidden = !hasSay;
    out.say.textContent = current.say;
    out.fallback.hidden = !current.fallback;
    out.fallback.textContent = current.fallback ?? '';

    out.checks.replaceChildren(
      ...current.checks.map((c) =>
        el('li', { class: 'talk-check' }, [el('span', { class: 'check-box', 'aria-hidden': 'true' }), el('span', {}, [c])]),
      ),
    );

    out.note.hidden = !current.mockNote;
    out.note.textContent = current.mockNote ?? '';

    out.evidenceLine.hidden = !current.evidenceLine;
    out.evidenceLine.textContent = current.evidenceLine ?? '';

    out.boundaryNote.hidden = !current.boundaryNote;
    out.boundaryNote.textContent = current.boundaryNote ?? '';

    // 하단 발볼 표기 안내는 지금 선택한 성별 기준으로 바꾼다(측정 전에도 선택한 성별을 따른다).
    out.legend.textContent = footWidthLegend(sex);
  }

  copyBtn.addEventListener('click', async () => {
    const ok = await copyText(current.plainText);
    if (ok) {
      copyBtn.textContent = COPIED_LABEL;
      copyBtn.dataset.state = 'copied';
      out.copyStatus.textContent = '카드 문구를 클립보드에 복사했어요. 매장에서 그대로 보여 주세요.';
    } else {
      copyBtn.dataset.state = 'failed';
      out.copyStatus.textContent = '복사가 막혔어요. 카드 문구를 길게 눌러 직접 복사해 주세요.';
    }
    if (revertTimer !== null) window.clearTimeout(revertTimer);
    revertTimer = window.setTimeout(() => {
      copyBtn.textContent = COPY_LABEL;
      copyBtn.dataset.state = '';
      revertTimer = null;
    }, 2600);
  });

  pngBtn.addEventListener('click', async () => {
    if (!current.ready || pngBusy) return;
    pngBusy = true;
    pngBtn.disabled = true;
    pngBtn.dataset.state = 'working';
    try {
      if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.ready?.then === 'function') {
        await document.fonts.ready;
      }
    } catch {
      /* 글꼴 준비 확인은 선택 */
    }
    const content = buildCardImageContent(current, {
      weekBadge: weekBadgeText(snapshot.meta),
      sex: lastInput.sex ?? 'men',
      // 개인화 한 줄 요약 — 'AI 추천 28개 중 내 넓음(2E) 발에 맞는 신발 13개'
      personalLine: personalFitLine(snapshot.models, lastInput.measurement, lastInput.grade),
    });
    const rendered = await renderCardBlob(content, 2);
    pngBusy = false;
    pngBtn.disabled = !current.ready;
    if (!rendered) {
      pngBtn.dataset.state = 'failed';
      out.copyStatus.textContent = '카드 이미지를 만들지 못했어요. 화면을 캡처해 주세요.';
      return;
    }
    const url = URL.createObjectURL(rendered.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = cardImageFileName(snapshot.meta.edition);
    link.rel = 'noopener';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    pngBtn.dataset.state = 'saved';
    pngBtn.textContent = PNG_DONE_LABEL;
    out.copyStatus.textContent = `카드 이미지를 PNG 파일(${rendered.width}×${rendered.height})로 저장했어요. 매장에서 이미지로 보여 주세요.`;
    if (pngRevertTimer !== null) window.clearTimeout(pngRevertTimer);
    pngRevertTimer = window.setTimeout(() => {
      pngBtn.textContent = PNG_LABEL;
      pngBtn.dataset.state = '';
      pngRevertTimer = null;
    }, 2600);
  });

  shareBtn.addEventListener('click', async () => {
    if (!current.ready || !callbacks.onShareLink) return;
    const ok = await callbacks.onShareLink();
    shareBtn.dataset.state = ok ? 'copied' : 'failed';
    if (ok) shareBtn.textContent = SHARE_DONE_LABEL;
    out.copyStatus.textContent = ok
      ? '결과 링크를 클립보드에 복사했어요. 링크에는 발 길이·발볼 숫자와 고른 모델만 담겨요.'
      : '복사가 막혔어요. 주소를 직접 복사해 주세요.';
    if (shareRevertTimer !== null) window.clearTimeout(shareRevertTimer);
    shareRevertTimer = window.setTimeout(() => {
      shareBtn.textContent = SHARE_LABEL;
      shareBtn.dataset.state = '';
      shareRevertTimer = null;
    }, 2600);
  });

  saveBtn.addEventListener('click', () => {
    if (!current.ready) return;
    const model = lastInput.model;
    const saved = callbacks.onSave?.({
      modelId: model?.id ?? null,
      modelName: model?.name ?? null,
      modelSlug: model?.entitySlug ?? null,
      say: current.say,
      text: current.plainText,
    });
    if (!saved) {
      saveBtn.textContent = SAVE_LABEL;
      saveBtn.dataset.state = '';
      out.copyStatus.textContent = '매장 카드를 저장하지 못했어요. 이 브라우저의 저장 공간을 확인해 주세요.';
      return;
    }
    saveBtn.textContent = SAVED_LABEL;
    saveBtn.dataset.state = 'saved';
    out.copyStatus.textContent = '매장 카드를 이 기기에 저장했어요. 다시 오면 "다시 오면 이어서"에서 꺼내 쓸 수 있어요.';
    if (saveRevertTimer !== null) window.clearTimeout(saveRevertTimer);
    saveRevertTimer = window.setTimeout(() => {
      saveBtn.textContent = SAVE_LABEL;
      saveBtn.dataset.state = '';
      saveRevertTimer = null;
    }, 2600);
  });

  update({ measurement: null, grade: null, model: null, alternate: null });

  return { update };
}
