/**
 * 02 AI 추천 × 발볼 교차표 — 모델 목록 + 내 발볼 필터 + 매장 카드 후보 선택.
 * 같은 카드 격자 대신 편집 목록(헤어라인 구분)으로 그린다.
 */

import type { RecommendationModel, Snapshot } from '../data/types';
import type { GradeResult } from '../lib/grade';
import { filterModelsForFoot, sortModels, WIDE_TIER_LABEL, wideSourceTier, wideTierLabel, wideSummary } from '../lib/recommend';
import { el, qs } from './dom';

export interface CrossTableState {
  grade: GradeResult | null;
  filterMine: boolean;
  selectedId: string | null;
}

export interface CrossTableCallbacks {
  onToggleFilter: (mine: boolean) => void;
  onSelect: (modelId: string) => void;
}

export interface CrossTableView {
  update: (state: CrossTableState) => void;
}

const COLLAPSED_LIMIT = 10;

const ROLE_LABEL: Record<string, string> = {
  shoe: '러닝화',
  gear: '장비',
  wide: '발볼',
};

export function mountCrossTable(
  root: HTMLElement,
  snapshot: Snapshot,
  callbacks: CrossTableCallbacks,
): CrossTableView {
  const mock = snapshot.meta.mode === 'MOCK';
  const total = snapshot.models.length;
  let showAll = false;

  const panelLine = snapshot.panel && snapshot.panel.length
    ? `GenRank 답변 AI ${snapshot.panel.length}곳: ${snapshot.panel.map((p) => p.name).join(' · ')}`
    : `GenRank 답변 AI ${snapshot.models[0]?.aiTotal ?? 6}곳`;

  root.innerHTML = `
    <div class="cross-controls">
      <p class="panel-line" data-out="panel"></p>
      <div class="seg" role="group" aria-label="모델 필터">
        <button type="button" class="seg-btn" data-filter="mine" aria-pressed="false">내 발에 맞는 모델만</button>
        <button type="button" class="seg-btn" data-filter="all" aria-pressed="true">전체</button>
      </div>
      <p class="cross-count" data-out="count"></p>
    </div>
    <ol class="model-list" data-out="list"></ol>
    <button type="button" class="btn btn-small btn-more" data-act="more" hidden></button>
    <p class="cross-empty" data-out="empty" hidden></p>
    <details class="question-index">
      <summary>이번 주 측정 질문 <span class="summary-note" data-out="qcount"></span></summary>
      <ol class="question-list" data-out="questions"></ol>
    </details>
  `;

  const panelEl = qs(root, '[data-out="panel"]');
  const btnMine = qs<HTMLButtonElement>(root, '[data-filter="mine"]');
  const btnAll = qs<HTMLButtonElement>(root, '[data-filter="all"]');
  const countEl = qs(root, '[data-out="count"]');
  const listEl = qs<HTMLOListElement>(root, '[data-out="list"]');
  const btnMore = qs<HTMLButtonElement>(root, '[data-act="more"]');
  const emptyEl = qs(root, '[data-out="empty"]');
  const qListEl = qs<HTMLOListElement>(root, '[data-out="questions"]');
  const qCountEl = qs(root, '[data-out="qcount"]');

  panelEl.textContent = panelLine;
  qCountEl.textContent = `(${snapshot.questions.length}개)`;

  // 측정 질문 목록 — 질문마다 GenRank 공개 페이지 링크
  qListEl.replaceChildren(
    ...snapshot.questions.map((q) => {
      const li = el('li', { class: 'question-row' });
      const role = q.role ?? 'shoe';
      const link = el('a', {
        class: 'question-link',
        href: q.url,
        target: '_blank',
        rel: 'noopener noreferrer',
      }, [q.text]);
      const meta = el('p', { class: 'question-meta' }, [
        `${ROLE_LABEL[role] ?? '질문'} · 답변 ${q.responsesTotal}편` +
          (role === 'gear' ? ' · 신발 통계에서 제외' : ` · 발볼·와이드 언급 ${q.wideMentionResponses}편`),
      ]);
      li.append(link, meta);
      return li;
    }),
  );

  btnMine.addEventListener('click', () => {
    if (btnMine.disabled) return;
    callbacks.onToggleFilter(true);
  });
  btnAll.addEventListener('click', () => callbacks.onToggleFilter(false));
  btnMore.addEventListener('click', () => {
    showAll = !showAll;
    lastState && update(lastState);
  });

  listEl.addEventListener('click', (ev) => {
    const target = (ev.target as HTMLElement).closest<HTMLButtonElement>('.model-select');
    if (!target) return;
    const id = target.dataset.modelId;
    if (id) callbacks.onSelect(id);
  });

  function renderRow(model: RecommendationModel, index: number, state: CrossTableState): HTMLLIElement {
    const selected = state.selectedId === model.id;
    const li = el('li', { class: 'model-row', 'data-selected': String(selected) });

    const questionCount = model.appearances.length;
    const firstAppearance = model.appearances[0] ?? null;
    const metaParts: string[] = [];
    if (model.brand) metaParts.push(model.brand);
    metaParts.push(questionCount === 1 ? '질문 1개에서 호명' : `질문 ${questionCount}개에서 호명`);
    if (model.bestRank != null) metaParts.push(`최고 ${model.bestRank}위`);

    const select = el('button', {
      type: 'button',
      class: 'model-select',
      'data-model-id': model.id,
      'aria-pressed': String(selected),
    });

    const top = el('span', { class: 'model-top' }, [
      el('span', { class: 'model-index' }, [String(index + 1).padStart(2, '0')]),
      el('span', { class: 'model-name' }, [model.name]),
      el('span', { class: 'model-ai' }, [
        el('b', {}, [String(model.aiCount)]),
        el('span', { class: 'model-ai-total' }, [`/${model.aiTotal}`]),
        el('small', {}, ['AI 호명']),
      ]),
    ]);

    const meta = el('span', { class: 'model-meta' }, [metaParts.join(' · ')]);

    const whyText = firstAppearance
      ? `“${firstAppearance.questionText}” ${firstAppearance.responseCount}편${questionCount > 1 ? ` 외 ${questionCount - 1}개 질문` : ''}`
      : '호명 질문 없음';
    const why = el('span', { class: 'model-why' }, [whyText]);

    const wideParts: Node[] = [];
    const options = model.wide.options.filter((o) => o.trim().length > 0);
    const tier = wideSourceTier(model.wide);
    const badge = (label: string) =>
      el('span', { class: 'wide-note wide-source', 'data-wide-tier': mock ? 'mock' : tier }, [label]);
    if (options.length > 0) {
      const tag = el('span', { class: 'wide-tag wide-yes' }, [options.join(' · ')]);
      if (model.wide.note) tag.setAttribute('title', model.wide.note);
      wideParts.push(tag);
      if (model.wide.sizesMinMm != null && model.wide.sizesMaxMm != null) {
        wideParts.push(el('span', { class: 'wide-size' }, [`${model.wide.sizesMinMm}–${model.wide.sizesMaxMm}mm`]));
      }
      wideParts.push(badge(wideTierLabel(model.wide, mock)));
    } else {
      const noneTag = el('span', { class: 'wide-tag wide-none' }, [wideSummary(model.wide, mock)]);
      if (model.wide.note) noneTag.setAttribute('title', model.wide.note);
      wideParts.push(noneTag);
      // '와이드 옵션 없음'은 제조사 공식 근거로 확인된 경우에만 — 근거 등급을 함께 표시한다.
      if (!mock && tier === 'manufacturer') wideParts.push(badge(WIDE_TIER_LABEL.manufacturer));
    }
    if (model.inWideQuestion) wideParts.push(el('span', { class: 'wide-note q-note' }, ['발볼 질문에도 호명']));
    if (selected) wideParts.push(el('span', { class: 'model-picked' }, ['매장 카드 후보']));
    const wide = el('span', { class: 'model-wide', 'data-wide-tier': mock ? 'mock' : tier }, wideParts);

    select.append(top, meta, why, wide);
    li.append(select);

    const link = el('a', {
      class: 'model-link',
      href: model.url,
      target: '_blank',
      rel: 'noopener noreferrer',
    }, ['GenRank에서 보기 ', el('span', { 'aria-hidden': 'true' }, ['↗'])]);
    li.append(link);
    return li;
  }

  let lastState: CrossTableState | null = null;

  function update(state: CrossTableState): void {
    lastState = state;
    const canFilter = state.grade !== null;
    btnMine.disabled = !canFilter;
    btnMine.setAttribute('aria-pressed', String(state.filterMine && canFilter));
    btnAll.setAttribute('aria-pressed', String(!state.filterMine || !canFilter));

    const grade = state.grade ? state.grade.grade : null;
    const useFilter = state.filterMine && grade !== null;
    const allShown = useFilter ? filterModelsForFoot(snapshot.models, grade) : sortModels(snapshot.models);
    const hasMore = allShown.length > COLLAPSED_LIMIT;
    const shown = hasMore && !showAll ? allShown.slice(0, COLLAPSED_LIMIT) : allShown;

    if (useFilter && state.grade) {
      countEl.textContent = `전체 ${total}개 중 ${allShown.length}개 — ${state.grade.label} 기준, 와이드 옵션이 있는 모델만`;
    } else if (!canFilter) {
      countEl.textContent = `러닝화 질문에서 2곳 이상의 AI가 부른 모델 ${total}개 · 발을 재면 '내 발에 맞는 모델만'으로 좁혀집니다`;
    } else {
      countEl.textContent = `러닝화 질문에서 2곳 이상의 AI가 부른 모델 ${total}개 · 내 발볼 등급은 ${state.grade!.label}`;
    }

    listEl.replaceChildren(...shown.map((m, i) => renderRow(m, i, state)));

    btnMore.hidden = !hasMore;
    if (hasMore) {
      btnMore.textContent = showAll ? '접기' : `나머지 ${allShown.length - COLLAPSED_LIMIT}개 모델 더 보기`;
    }

    if (shown.length === 0) {
      emptyEl.hidden = false;
      const needs4E = grade === 'extraWide';
      emptyEl.textContent = needs4E
        ? '아주 넓음(4E)에 맞는 4E 옵션 모델이 아직 확인되지 않았어요. “전체”로 바꿔 확인 못 한 모델을 보거나, 매장에서 4E·와이드 재고를 물어보세요.'
        : '내 발볼에 맞는 모델이 없어요. “전체”로 바꾸거나 확인 못 한 모델을 매장에서 물어보세요.';
    } else {
      emptyEl.hidden = true;
      emptyEl.textContent = '';
    }
  }

  return { update };
}
