/**
 * 02 AI 추천 × 발볼 교차표 — 모델 목록 + 내 발볼 필터 + 매장 카드 후보 선택.
 * 같은 카드 격자 대신 편집 목록(헤어라인 구분)으로 그린다.
 */

import type { RecommendationModel, Snapshot } from '../data/types';
import type { GradeResult } from '../lib/grade';
import { needsWideOption } from '../lib/grade';
import {
  partitionModelsForFoot,
  sizeRangeBadge,
  sizeRangeLabel,
  sizeRangeStatus,
  sortModels,
  WIDE_TIER_LABEL,
  wideSourceTier,
  wideTierLabel,
  wideSummary,
  type SizeRangeStatus,
} from '../lib/recommend';
import { el, qs } from './dom';

export interface CrossTableState {
  grade: GradeResult | null;
  filterMine: boolean;
  selectedId: string | null;
  /** 추천 발 사이즈 첫 값(mm) — 확인 범위(최소/최대 mm) 비교용 */
  requestedSizeMm?: number | null;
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
  shoe: '러닝화 질문',
  gear: '장비 질문',
  wide: '발볼 질문',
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
      <p class="cross-notice" data-out="notice" hidden></p>
    </div>
    <ol class="model-list" data-out="list"></ol>
    <button type="button" class="btn btn-small btn-more" data-act="more" hidden></button>
    <p class="cross-empty" data-out="empty" hidden></p>
    <section class="excluded-block" data-out="excludedBlock" hidden aria-label="확인 범위를 넘어 추천에서 뺀 모델">
      <h3 class="excluded-title" data-out="excludedTitle"></h3>
      <ul class="excluded-list" data-out="excludedList"></ul>
    </section>
    <details class="question-index">
      <summary>이번 주 측정 질문 <span class="summary-note" data-out="qcount"></span></summary>
      <ol class="question-list" data-out="questions"></ol>
    </details>
  `;

  const panelEl = qs(root, '[data-out="panel"]');
  const btnMine = qs<HTMLButtonElement>(root, '[data-filter="mine"]');
  const btnAll = qs<HTMLButtonElement>(root, '[data-filter="all"]');
  const countEl = qs(root, '[data-out="count"]');
  const noticeEl = qs(root, '[data-out="notice"]');
  const listEl = qs<HTMLOListElement>(root, '[data-out="list"]');
  const btnMore = qs<HTMLButtonElement>(root, '[data-act="more"]');
  const emptyEl = qs(root, '[data-out="empty"]');
  const excludedBlock = qs(root, '[data-out="excludedBlock"]');
  const excludedTitle = qs(root, '[data-out="excludedTitle"]');
  const excludedList = qs<HTMLUListElement>(root, '[data-out="excludedList"]');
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

  function sizeBadgeFor(
    model: RecommendationModel,
    state: CrossTableState,
  ): { text: string; status: SizeRangeStatus } | null {
    const grade = state.grade;
    const req = state.requestedSizeMm ?? null;
    if (!grade || req == null) return null;
    const options = model.wide.options.filter((o) => o.trim().length > 0);
    if (options.length === 0) return null;
    if (grade.sex === 'women' && needsWideOption(grade.grade)) {
      return { text: `제조사 여성 와이드·${grade.gradeCode} 표기 확인 필요`, status: 'unknown' };
    }
    if (!needsWideOption(grade.grade)) return null;
    const text = sizeRangeBadge(model.wide, req, grade.grade);
    if (!text) return null;
    return { text, status: sizeRangeStatus(model.wide, req, grade.grade) };
  }

  function renderExcludedRow(model: RecommendationModel, state: CrossTableState): HTMLLIElement {
    const req = state.requestedSizeMm ?? null;
    const grade = state.grade?.grade ?? null;
    const status = sizeRangeStatus(model.wide, req, grade);
    const text = sizeRangeBadge(model.wide, req, grade) ?? '확인 범위 밖';
    const li = el('li', { class: 'excluded-row', 'data-size-status': status });
    const head = el('div', { class: 'excluded-head' }, [
      el('span', { class: 'excluded-name' }, [model.name]),
      el('span', { class: 'size-check', 'data-size-status': status }, [text]),
    ]);
    const range = sizeRangeLabel(model.wide);
    const options = model.wide.options.join(' · ');
    const meta = el('p', { class: 'excluded-meta' }, [
      range
        ? `${model.brand} · 와이드 ${options} 옵션이 있고(확인 범위 ${range}), 추천에서는 뺐습니다.`
        : `${model.brand} · 와이드 ${options} 옵션이 있지만 추천에서는 뺐습니다.`,
    ]);
    const link = el('a', {
      class: 'model-link',
      href: model.url,
      target: '_blank',
      rel: 'noopener noreferrer',
    }, ['GenRank에서 보기 ', el('span', { 'aria-hidden': 'true' }, ['↗'])]);
    li.append(head, meta, link);
    return li;
  }

  function renderRow(model: RecommendationModel, index: number, state: CrossTableState): HTMLLIElement {
    const selected = state.selectedId === model.id;
    const li = el('li', { class: 'model-row', 'data-selected': String(selected) });

    const questionCount = model.appearances.length;
    const firstAppearance = model.appearances[0] ?? null;
    const metaParts: string[] = [];
    if (model.brand) metaParts.push(model.brand);
    metaParts.push(questionCount === 1 ? '질문 1개 답변에서 언급' : `질문 ${questionCount}개 답변에서 언급`);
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
        el('small', {}, ['AI 언급']),
      ]),
    ]);

    const meta = el('span', { class: 'model-meta' }, [metaParts.join(' · ')]);

    const whyText = firstAppearance
      ? `“${firstAppearance.questionText}” 답변 ${firstAppearance.responseCount}편에서 언급${questionCount > 1 ? `(다른 ${questionCount - 1}개 질문에서도 언급)` : ''}`
      : '언급된 질문이 없습니다';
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
      const rangeText = sizeRangeLabel(model.wide);
      if (rangeText) {
        wideParts.push(el('span', { class: 'wide-size' }, [rangeText]));
      }
      wideParts.push(badge(wideTierLabel(model.wide, mock)));
      const sizeInfo = sizeBadgeFor(model, state);
      if (sizeInfo) {
        wideParts.push(el('span', { class: 'size-check', 'data-size-status': sizeInfo.status }, [sizeInfo.text]));
      }
    } else {
      const noneTag = el('span', { class: 'wide-tag wide-none' }, [wideSummary(model.wide, mock)]);
      if (model.wide.note) noneTag.setAttribute('title', model.wide.note);
      wideParts.push(noneTag);
      // '와이드 옵션 없음'은 제조사 공식 근거로 확인된 경우에만 — 근거 등급을 함께 표시한다.
      if (!mock && tier === 'manufacturer') wideParts.push(badge(WIDE_TIER_LABEL.manufacturer));
    }
    if (model.inWideQuestion) wideParts.push(el('span', { class: 'wide-note q-note' }, ['발볼 질문에서도 언급']));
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
    const gradeInfo = state.grade;
    const canFilter = gradeInfo !== null;
    btnMine.disabled = !canFilter;
    btnMine.setAttribute('aria-pressed', String(state.filterMine && canFilter));
    btnAll.setAttribute('aria-pressed', String(!state.filterMine || !canFilter));

    const requestedSizeMm = state.requestedSizeMm ?? null;
    const result = gradeInfo
      ? partitionModelsForFoot(snapshot.models, {
          sex: gradeInfo.sex,
          grade: gradeInfo.grade,
          requestedSizeMm,
        })
      : null;
    const useFilter = state.filterMine && gradeInfo !== null && result !== null;
    const allShown = useFilter && result ? result.recommended : sortModels(snapshot.models);
    const excluded = useFilter && result ? result.outOfRange : [];
    const hasMore = allShown.length > COLLAPSED_LIMIT;
    const shown = hasMore && !showAll ? allShown.slice(0, COLLAPSED_LIMIT) : allShown;

    if (useFilter && gradeInfo && result) {
      if (result.womenWideUnverified) {
        countEl.textContent = `전체 ${total}개 중 ${gradeInfo.label} 기준에 맞는 모델은 아직 없습니다. 확인된 와이드 옵션 데이터가 남성 기준이라 여성 추천은 보류했습니다.`;
      } else if (result.allWidthBasis) {
        countEl.textContent = `${gradeInfo.gradeLabel} 폭 기준에서는 와이드 옵션으로 거르지 않으므로, 확인하지 못한 모델까지 전체 ${total}개를 표시합니다.`;
      } else {
        const reqPhrase = result.requestedSizeMm != null ? `과 요청 ${result.requestedSizeMm}mm` : '';
        const ex =
          excluded.length > 0 ? ` 확인 범위를 넘는 ${excluded.length}개는 아래에 따로 모았습니다.` : '';
        countEl.textContent = `전체 ${total}개 중 ${gradeInfo.label} 기준${reqPhrase}에 맞는 ${allShown.length}개만 보여 줍니다.${ex}`;
      }
    } else if (!gradeInfo) {
      countEl.textContent = `러닝화 질문에서 AI 2곳 이상이 부른 모델은 ${total}개입니다. 발을 재면 '내 발에 맞는 모델만'으로 좁혀 드립니다.`;
    } else {
      const req = result && result.requestedSizeMm != null && needsWideOption(gradeInfo.grade)
        ? `이고, 요청 ${result.requestedSizeMm}mm와 맞춰 봤습니다.`
        : '입니다.';
      countEl.textContent = `러닝화 질문에서 AI 2곳 이상이 부른 모델은 ${total}개입니다. 내 발볼 등급은 ${gradeInfo.label}${req}`;
    }

    if (gradeInfo && result && result.womenWideUnverified) {
      noticeEl.hidden = false;
      noticeEl.textContent = `확인된 와이드 옵션 데이터는 남성 기준입니다. 그래서 여성 ${gradeInfo.gradeCode}(${gradeInfo.gradeLabel}) 기준 추천은 보류했고, 제조사에 여성 와이드·${gradeInfo.gradeCode} 표기가 있는지 확인해야 합니다.`;
    } else {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
    }

    listEl.replaceChildren(...shown.map((m, i) => renderRow(m, i, state)));

    btnMore.hidden = !hasMore;
    if (hasMore) {
      btnMore.textContent = showAll ? '접기' : `나머지 ${allShown.length - COLLAPSED_LIMIT}개 모델 더 보기`;
    }

    if (useFilter && excluded.length > 0) {
      excludedBlock.hidden = false;
      excludedTitle.textContent = `확인 범위를 넘어 추천에서 뺀 모델 (${excluded.length}개)`;
      excludedList.replaceChildren(...excluded.map((m) => renderExcludedRow(m, state)));
    } else {
      excludedBlock.hidden = true;
      excludedTitle.textContent = '';
      excludedList.replaceChildren();
    }

    if (shown.length === 0) {
      emptyEl.hidden = false;
      if (useFilter && gradeInfo && result?.womenWideUnverified) {
        emptyEl.textContent = `여성 ${gradeInfo.gradeCode}(${gradeInfo.gradeLabel}) 기준에 맞는 모델은 아직 없습니다. 확인된 와이드 옵션 데이터가 남성 기준이라 자동 추천을 보류했고, 제조사에 여성 와이드·${gradeInfo.gradeCode} 표기가 있는지 확인해야 합니다. 위의 “전체”에서 모델별 와이드 옵션을 본 뒤 매장에서 여성 표기를 확인해 보세요.`;
      } else if (useFilter && excluded.length > 0) {
        emptyEl.textContent = `확인 범위 안에 드는 추천 후보가 없습니다. 요청 사이즈 ${result?.requestedSizeMm ?? '—'}mm가 확인 범위를 넘는 모델 ${excluded.length}개는 아래 “확인 범위를 넘어 추천에서 뺀 모델”에 따로 모았습니다. “전체”로 바꿔 더 보거나 매장에 재고를 물어보세요.`;
      } else {
        const needs4E = gradeInfo?.sex === 'men' && gradeInfo.grade === 'extraWide';
        emptyEl.textContent = needs4E
          ? '아주 넓음(4E)에 맞는 4E 옵션 모델이 아직 확인되지 않았어요. “전체”로 바꿔 확인하지 못한 모델을 보거나, 매장에서 4E·와이드 재고를 물어보세요.'
          : '내 발볼에 맞는 모델이 없어요. “전체”로 바꾸거나 확인하지 못한 모델을 매장에서 물어보세요.';
      }
    } else {
      emptyEl.hidden = true;
      emptyEl.textContent = '';
    }
  }

  return { update };
}
