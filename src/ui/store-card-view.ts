/**
 * 04 매장 말하기 카드 — 측정값 + 후보 모델 + 2E/4E 체크 질문 한 장. 문구 복사 버튼 포함.
 */

import type { RecommendationModel, Snapshot } from '../data/types';
import type { GradeResult, Sex } from '../lib/grade';
import type { MeasurementResult } from '../lib/measure';
import { buildStoreCard, footWidthLegend, type StoreCardContent } from '../lib/store-card';
import { el, qs } from './dom';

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

const COPY_LABEL = '카드 문구 복사';
const COPIED_LABEL = '복사됨';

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

export function mountStoreCard(root: HTMLElement, snapshot: Snapshot): StoreCardView {
  const mock = snapshot.meta.mode === 'MOCK';

  root.innerHTML = `
    <div class="talk-wrap">
      <article class="talk-card" aria-label="매장 말하기 카드">
        <header class="talk-head">
          <span class="talk-brand">한치수</span>
          <span class="talk-kind">매장 말하기 카드</span>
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
          <p class="talk-boundary" data-out="boundaryNote" hidden></p>
          <p class="talk-legend" data-out="legend"></p>
          <p class="talk-note" data-out="note" hidden></p>
        </footer>
      </article>
      <button type="button" class="btn btn-primary btn-copy" data-act="copy">${COPY_LABEL}</button>
      <p class="copy-status" data-out="copyStatus" role="status" aria-live="polite"></p>
    </div>
  `;

  const out = {
    measure: qs(root, '[data-out="measure"]'),
    size: qs(root, '[data-out="size"]'),
    sayBlock: qs(root, '[data-out="sayBlock"]'),
    say: qs(root, '[data-out="say"]'),
    fallback: qs(root, '[data-out="fallback"]'),
    checks: qs<HTMLUListElement>(root, '[data-out="checks"]'),
    boundaryNote: qs(root, '[data-out="boundaryNote"]'),
    legend: qs(root, '[data-out="legend"]'),
    note: qs(root, '[data-out="note"]'),
    copyStatus: qs(root, '[data-out="copyStatus"]'),
  };
  const copyBtn = qs<HTMLButtonElement>(root, '[data-act="copy"]');

  let current: StoreCardContent = buildStoreCard({
    measurement: null,
    grade: null,
    model: null,
    alternate: null,
    mock,
    sex: 'men',
  });
  let revertTimer: number | null = null;

  function update(state: StoreCardViewState): void {
    const sex = state.grade?.sex ?? state.sex ?? 'men';
    current = buildStoreCard({
      measurement: state.measurement,
      grade: state.grade,
      model: state.model,
      alternate: state.alternate,
      mock,
      sex,
    });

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

  update({ measurement: null, grade: null, model: null, alternate: null });

  return { update };
}
