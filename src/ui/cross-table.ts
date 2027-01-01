/**
 * 02 내 발에 맞는 신발 — 모델 목록 + 내 발볼 필터 + 매장 카드 후보 선택.
 * 같은 카드 격자 대신 편집 목록(헤어라인 구분)으로 그린다.
 */

import type { RecommendationModel, Snapshot } from '../data/types';
import type { GradeResult } from '../lib/grade';
import { GRADE_KO, needsWideOption } from '../lib/grade';
import {
  evidenceCountsText,
  footFilterSummary,
  optionTierPhrase,
  partitionModelsForFoot,
  sizeRangeBadge,
  sizeRangeLabel,
  sizeRangeStatus,
  sortModelsConfirmedFirst,
  WIDE_TIER_LABEL,
  wideOptionCounts,
  wideOptionSummary,
  wideSourceTier,
  wideSummary,
  wideTierLabel,
  type SizeRangeStatus,
  type WideOptionCounts,
} from '../lib/recommend';
import { koreanCount } from '../lib/wording';
import { el, qs } from './dom';
import {
  evidenceLinkCounts,
  evidenceViewOf,
  GENRANK_FIXED_SOURCE_NOTE,
  modelsForGrade,
  widthDefByKey,
} from '../../scripts/lib/page-meta.mjs';
import { modelPagePath, questionPagePath, withSharedFit } from '../lib/url-state';
import { modelQuestionLinks } from './genrank-links';
import { weekBadgeEl } from './week-badge';

export interface CrossTableState {
  grade: GradeResult | null;
  filterMine: boolean;
  selectedId: string | null;
  /** 추천 발 사이즈 첫 값(mm) — 확인 범위(최소/최대 mm) 비교용 */
  requestedSizeMm?: number | null;
  /** 이 기기에 찜해 둔 모델 id 목록 */
  favorites?: readonly string[];
  /** `?question=<slug>` 페이지일 때 그 질문 id — 그 질문 답변에 나온 모델만 보여 준다 */
  questionId?: string | null;
  /** `?model=<slug>` 페이지일 때 그 모델 entitySlug — 행을 강조한다 */
  modelSlug?: string | null;
  /** 브랜드별 비교 카드에서 고른 브랜드 — 이 브랜드 모델만 보여 준다 */
  brand?: string | null;
  /** 발볼 등급 랜딩(/width/2e|4e/) — 그 등급 기준으로 확인된 모델만 보여 준다 */
  widthKey?: string | null;
}

export interface CrossTableCallbacks {
  onToggleFilter: (mine: boolean) => void;
  onSelect: (modelId: string) => void;
  onToggleFavorite?: (modelId: string) => boolean;
  /** 브랜드 필터를 해제해 전체 브랜드를 본다 */
  onClearBrand?: () => void;
}

/** 모델 행에 붙는 HTML id — `?model=` 페이지에서 이 행으로 스크롤할 때 찾는다. */
export function rowAnchorId(entitySlug: string): string {
  return `model-row-${encodeURIComponent(entitySlug)}`;
}

/** 모델 한 개 전용 정적 페이지 주소. */
export function modelPageHref(entitySlug: string): string {
  return modelPagePath(entitySlug);
}

/** 질문 한 개 전용 정적 페이지 주소. */
export function questionPageHref(slug: string): string {
  return questionPagePath(slug);
}

export interface CrossTableView {
  update: (state: CrossTableState) => void;
}

/** 처음에는 상위 4개만 보여 주고 나머지는 '더 보기'로 펼친다 — 모바일 페이지 길이를 줄이면서 전체 28개는 그대로 볼 수 있다. */
const COLLAPSED_LIMIT = 4;

/** 발볼 필터 버튼의 말 — 측정한 등급의 실제 코드(남성 2E·4E / 여성 D·2E)를 그대로 쓴다. */
export function filterButtonLabel(grade: GradeResult | null): string {
  if (!grade) return '발볼 넓은 버전 있는 신발';
  const women = grade.sex === 'women';
  if (needsWideOption(grade.grade)) {
    return `${women ? '여성 ' : ''}발볼 넓은 버전(${grade.gradeCode})이 나오는 신발`;
  }
  return `${women ? '여성 ' : ''}${GRADE_KO[grade.grade]}(${grade.gradeCode}) 폭 기준으로 보기`;
}

const ROLE_LABEL: Record<string, string> = {
  shoe: '러닝화 질문',
  gear: '장비 질문',
  wide: '발볼 질문',
};

/** 출처·조사 기준 접힘 영역의 조사 기준 문장 — 선정 기준(2곳 이상)과 모집단(전체 엔티티 150개 · 별칭 제외)을 밝힌다. */
export function crossSourceNote(snapshot: Snapshot): string {
  const shoeQuestions = snapshot.questions.filter((q) => (q.role ?? 'shoe') === 'shoe');
  const shoeAnswers = shoeQuestions.reduce((sum, q) => sum + q.responsesTotal, 0);
  const minAi = snapshot.stats?.minAiCount ?? 2;
  const entities = snapshot.stats?.shoeEntityCount;
  const entityClause = entities ? `전체 엔티티 ${entities}개 · 별칭 제외` : '별칭 제외';
  const checkedDates = [...new Set(
    snapshot.models.map((m) => m.wide.checkedAt).filter((d): d is string => Boolean(d)),
  )].sort();
  const checkedText = checkedDates.length > 0
    ? `모델별 발볼 넓은 사이즈 여부는 ${checkedDates[checkedDates.length - 1]}에 제조사 공식몰·공식 사이즈표·판매처에서 확인했어요.`
    : '모델별 발볼 넓은 사이즈 여부는 제조사 공식몰·공식 사이즈표·판매처에서 확인했어요.';
  return `러닝화 질문 ${shoeQuestions.length}개·답변 ${shoeAnswers}편에서 AI가 추천한 러닝화 중 ${koreanCount(minAi)} 곳 이상의 AI가 추천한 모델 ${snapshot.models.length}개를 골랐어요(${entityClause}). ${checkedText}`;
}

/** 근거 등급별 모델 수 — 발볼 넓은 사이즈 근거 5버킷(남성·2E 기준). */
export function crossEvidenceCounts(snapshot: Snapshot): WideOptionCounts {
  return wideOptionCounts(snapshot.models, 'men', 'wide');
}

/** 근거 등급 분리 안내 — 확인 못 함은 검증 근거가 아니라 참고 링크라고 밝히고, 링크 접속 상태를 따로 센다. */
export function crossEvidenceNote(snapshot: Snapshot): string {
  const c = crossEvidenceCounts(snapshot);
  const l = evidenceLinkCounts(snapshot);
  return `전체 ${snapshot.models.length}개 모델의 발볼 넓은 사이즈 근거(남성 기준): ${evidenceCountsText(c)}. 확인 못 함 ${c.unconfirmed}개는 검증 근거가 아니라 참고 링크예요. 링크 접속 상태: 정상 ${l.normal}개 · 스토어 운영 종료 안내 ${l.closed}개 · 접근 차단(403) ${l.blocked}개 · 응답 시간 초과 ${l.timeout}개. 링크 하나가 직접 입증하는 범위는 모델마다 따로 적었어요.`;
}

/** 모델 행 오른쪽 배지의 말 — 몇 번 추천됐는지만 짧게 보여 준다. */
export function modelAiBadgeText(aiCount: number): string {
  return `추천 ${aiCount}회`;
}

/** 출처·조사 기준 접힘 영역의 모델별 AI 추천 수 — 화면 배지에서 뺀 정확한 수치를 여기에만 남긴다. */
export function crossMentionNote(snapshot: Snapshot): string {
  const minAi = snapshot.stats?.minAiCount ?? 2;
  const list = snapshot.models.map((m) => `${m.name} ${m.aiCount}/${m.aiTotal}`).join(' · ');
  return `AI별 모델 추천 수 (선정 기준 ${koreanCount(minAi)} 곳 이상): ${list}`;
}

export function mountCrossTable(
  root: HTMLElement,
  snapshot: Snapshot,
  callbacks: CrossTableCallbacks,
): CrossTableView {
  const mock = snapshot.meta.mode === 'MOCK';
  let showAll = false;

  const panelLine = snapshot.panel && snapshot.panel.length
    ? `GenRank 답변 AI: ${snapshot.panel.map((p) => (p.provider ? `${p.name}(${p.provider})` : p.name)).join(' · ')}`
    : 'GenRank 답변 AI';

  // 출처·조사 기준 설명 — 측정 주와 AI 이름, 어떤 답변을 셌는지·발볼 넓은 사이즈 여부를 언제 확인했는지.
  const sourceNote = crossSourceNote(snapshot);
  const mentionNote = crossMentionNote(snapshot);
  const evidenceNote = crossEvidenceNote(snapshot);

  root.innerHTML = `
    <div class="cross-controls">
      <p class="cross-week" data-out="crossWeek"></p>
      <details class="source-details" data-out="sourceDetails">
        <summary>출처·조사 기준 보기</summary>
        <div class="source-details-body">
          <p class="panel-line" data-out="panel"></p>
          <p class="source-meta" data-out="sourceMeta"></p>
          <p class="source-note" data-out="sourceNote"></p>
          <p class="source-evidence" data-out="evidenceNote"></p>
          <p class="source-canon" data-out="genrankNote"></p>
          <p class="source-mentions" data-out="mentionNote"></p>
          <div class="width-key" role="note" aria-label="신발 발볼 표기 안내 (남성 기준)">
            <p class="width-key-label">신발 발볼 표기 (남성 기준)</p>
            <ul class="width-key-list">
              <li>보통(D)</li>
              <li class="is-wide">넓음(2E)</li>
              <li class="is-wide">아주 넓음(4E)</li>
            </ul>
            <p class="width-key-note">D는 보통, 2E는 넓은, 4E는 아주 넓은 폭이에요. 2E·4E처럼 숫자가 붙을수록 넓어요. 여성은 보통(B)·넓음(D)·아주 넓음(2E)으로 달라요.</p>
          </div>
        </div>
      </details>
      <div class="seg" role="group" aria-label="모델 필터">
        <button type="button" class="seg-btn" data-filter="mine" aria-pressed="false">발볼 넓은 버전 있는 신발</button>
        <button type="button" class="seg-btn" data-filter="all" aria-pressed="true">전체</button>
      </div>
      <p class="cross-count" data-out="count"></p>
      <p class="cross-brand" data-out="brandFilter" hidden></p>
      <p class="cross-brand" data-out="widthFilter" hidden></p>
      <p class="cross-wide-summary" data-out="wideSummaryLine" hidden></p>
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
  qs(root, '[data-out="crossWeek"]').replaceChildren(
    el('span', { class: 'micro' }, ['측정 주']),
    weekBadgeEl(snapshot.meta),
  );
  const sourceMetaEl = qs(root, '[data-out="sourceMeta"]');
  const sourceNoteEl = qs(root, '[data-out="sourceNote"]');
  const evidenceNoteEl = qs(root, '[data-out="evidenceNote"]');
  const genrankNoteEl = qs(root, '[data-out="genrankNote"]');
  const mentionNoteEl = qs(root, '[data-out="mentionNote"]');
  const btnMine = qs<HTMLButtonElement>(root, '[data-filter="mine"]');
  const btnAll = qs<HTMLButtonElement>(root, '[data-filter="all"]');
  const countEl = qs(root, '[data-out="count"]');
  const brandFilterEl = qs(root, '[data-out="brandFilter"]');
  const widthFilterEl = qs(root, '[data-out="widthFilter"]');
  const wideSummaryEl = qs(root, '[data-out="wideSummaryLine"]');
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
  sourceMetaEl.textContent = `측정 주: ${snapshot.meta.weekStart}부터 한 주 · 출처: ${snapshot.meta.source}`;
  sourceNoteEl.textContent = sourceNote;
  evidenceNoteEl.textContent = evidenceNote;
  genrankNoteEl.textContent = GENRANK_FIXED_SOURCE_NOTE;
  mentionNoteEl.textContent = mentionNote;
  qCountEl.textContent = `(${snapshot.questions.length}개)`;

  // 측정 질문 목록 — 질문마다 GenRank 공개 페이지 링크 + 이 앱 안의 질문 전용 주소
  qListEl.replaceChildren(
    ...snapshot.questions.map((q) => {
      const li = el('li', { class: 'question-row', 'data-question-id': q.id });
      const role = q.role ?? 'shoe';
      const link = el('a', {
        class: 'question-link',
        href: q.url,
        target: '_blank',
        rel: 'noopener noreferrer',
      }, [q.text]);
      const share = q.slug
        ? el('a', { class: 'question-share', href: withSharedFit(questionPageHref(q.slug), location.href) }, ['이 질문 전용 주소'])
        : null;
      const meta = el('p', { class: 'question-meta' }, [
        `${ROLE_LABEL[role] ?? '질문'} · 답변 ${q.responsesTotal}편` +
          (role === 'gear' ? ' · 신발 통계에서 제외' : ` · 발볼 관련 언급 ${q.wideMentionResponses}편`),
      ]);
      const top = el('div', { class: 'question-top' }, [
        el('a', { class: 'question-genrank', href: q.url, target: '_blank', rel: 'noopener noreferrer' }, ['GenRank.com 질문 페이지 ↗']),
        ...(share ? [el('span', { class: 'question-sep' }, [' · ']), share] : []),
      ]);
      li.append(link, meta, top);
      return li;
    }),
  );

  btnMine.addEventListener('click', () => {
    if (btnMine.disabled) return;
    callbacks.onToggleFilter(true);
  });
  btnAll.addEventListener('click', () => callbacks.onToggleFilter(false));
  brandFilterEl.addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).closest('[data-act="clear-brand"]')) callbacks.onClearBrand?.();
  });
  btnMore.addEventListener('click', () => {
    showAll = !showAll;
    lastState && update(lastState);
  });

  listEl.addEventListener('click', (ev) => {
    const fav = (ev.target as HTMLElement).closest<HTMLButtonElement>('.fav-btn');
    if (fav) {
      const favId = fav.dataset.modelId;
      if (favId && callbacks.onToggleFavorite?.(favId) === false) {
        noticeEl.hidden = false;
        noticeEl.textContent = '찜 목록을 변경하지 못했어요. 이 브라우저의 저장 권한을 확인해 주세요.';
      }
      return;
    }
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
      return { text: `제조사 여성 발볼 넓은 사이즈(${grade.gradeCode}) 표기 확인 필요`, status: 'unknown' };
    }
    if (!needsWideOption(grade.grade)) return null;
    const text = sizeRangeBadge(model.wide, req, grade.grade, grade.sex);
    if (!text) return null;
    return { text, status: sizeRangeStatus(model.wide, req, grade.grade) };
  }

  function renderExcludedRow(model: RecommendationModel, state: CrossTableState): HTMLLIElement {
    const req = state.requestedSizeMm ?? null;
    const grade = state.grade?.grade ?? null;
    const status = sizeRangeStatus(model.wide, req, grade);
    const text = sizeRangeBadge(model.wide, req, grade, state.grade?.sex) ?? '확인 범위 밖';
    const li = el('li', { class: 'excluded-row', 'data-size-status': status });
    const head = el('div', { class: 'excluded-head' }, [
      el('span', { class: 'excluded-name' }, [model.name]),
      el('span', { class: 'size-check', 'data-size-status': status }, [text]),
    ]);
    const range = sizeRangeLabel(model.wide);
    const options = model.wide.options.join(' · ');
    const meta = el('p', { class: 'excluded-meta' }, [
      range
        ? `${model.brand} · 발볼 넓은 사이즈 ${options}가 있고(확인 범위 ${range}), 추천에서는 뺐어요.`
        : `${model.brand} · 발볼 넓은 사이즈 ${options}가 있지만 추천에서는 뺐어요.`,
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
    const slug = model.entitySlug ?? model.id;
    const isRouteModel = Boolean(state.modelSlug && state.modelSlug === slug);
    const isFav = (state.favorites ?? []).includes(model.id);
    const li = el('li', {
      class: `model-row${isRouteModel ? ' is-route-model' : ''}`,
      id: rowAnchorId(slug),
      'data-selected': String(selected),
      'data-model-slug': slug,
      'data-model-id': model.id,
    });

    const questionCount = model.appearances.length;
    const firstAppearance = model.appearances[0] ?? null;
    const metaParts: string[] = [];
    metaParts.push(model.brand?.trim() || '브랜드 미상');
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
      el('span', { class: 'model-ai' }, [el('b', {}, [modelAiBadgeText(model.aiCount)])]),
    ]);

    const meta = el('span', { class: 'model-meta' }, [metaParts.join(' · ')]);

    const whyText = firstAppearance
      ? `“${firstAppearance.questionText}” 답변 ${firstAppearance.responseCount}편에서 언급${questionCount > 1 ? `(다른 ${questionCount - 1}개 질문에서도 언급)` : ''}`
      : '언급된 질문이 없어요';
    const why = el('span', { class: 'model-why' }, [whyText]);

    const wideParts: Node[] = [];
    const options = model.wide.options.filter((o) => o.trim().length > 0);
    // 필터 등급(2E·4E)이 있으면 그 등급에 맞는 옵션의 입증 등급을, 없으면 옵션별 등급을 보여 준다.
    const sex = state.grade?.sex ?? 'men';
    const filterGrade = state.filterMine && state.grade && needsWideOption(state.grade.grade) ? state.grade.grade : null;
    const grade = filterGrade ?? 'wide';
    const tier = wideSourceTier(model.wide, sex, grade);
    const phrase = optionTierPhrase(model.wide, sex);
    const badgeText = mock
      ? '샘플'
      : filterGrade
        ? wideTierLabel(model.wide, false, sex, filterGrade)
        : phrase ?? (tier === 'none' ? WIDE_TIER_LABEL.official : WIDE_TIER_LABEL[tier]);
    const badge = (label: string) =>
      el('span', { class: 'wide-note wide-source', 'data-wide-tier': mock ? 'mock' : tier }, [label]);
    const sizeInfo = options.length > 0 ? sizeBadgeFor(model, state) : null;
    if (options.length > 0) {
      const tag = el('span', { class: 'wide-tag wide-yes' }, [options.join(' · ')]);
      if (model.wide.note) tag.setAttribute('title', model.wide.note);
      wideParts.push(tag);
      const rangeText = sizeRangeLabel(model.wide);
      if (rangeText) {
        wideParts.push(el('span', { class: 'wide-size' }, [rangeText]));
      }
      wideParts.push(badge(badgeText));
      if (sizeInfo) {
        wideParts.push(el('span', { class: 'size-check', 'data-size-status': sizeInfo.status }, [sizeInfo.text]));
      }
    } else {
      const noneTag = el('span', { class: 'wide-tag wide-none' }, [wideSummary(model.wide, mock, sex)]);
      if (model.wide.note) noneTag.setAttribute('title', model.wide.note);
      wideParts.push(noneTag);
      // 없음 확인은 '제조사 공식', 차단·미확인은 '확인 못 함' — 확인 못 함은 태그 문구에 이미 드러난다.
      if (!mock && tier !== 'unconfirmed') wideParts.push(badge(badgeText));
    }
    if (model.inWideQuestion) wideParts.push(el('span', { class: 'wide-note q-note' }, ['발볼 질문에서도 언급']));
    if (selected) wideParts.push(el('span', { class: 'model-picked' }, ['매장 말하기 카드에 담김']));
    const wide = el('span', { class: 'model-wide', 'data-wide-tier': mock ? 'mock' : tier }, wideParts);

    select.append(top, meta, why, wide);
    li.append(select);

    const favBtn = el('button', {
      type: 'button',
      class: 'fav-btn',
      'data-model-id': model.id,
      'aria-pressed': String(isFav),
      'aria-label': `${model.name} 찜하기`,
    }, [isFav ? '찜됨' : '찜']);

    const share = el('a', {
      class: 'model-share',
      href: withSharedFit(modelPageHref(slug), location.href),
      title: '이 모델만 따로 여는 주소',
    }, ['모델 전용 주소']);

    // 근거 표시 — 옵션·성별별 근거 레코드(resolveOptionEvidence) 하나를 행·상세·정적 페이지·매장 카드가 같이 읽는다.
    // 링크 이름과 실제 이동 대상이 다른 옵션·성별 링크로 바뀌지 않게, 직접 링크가 없으면 '참고 근거 원문 미확인'으로 둔다.
    const evidenceView = evidenceViewOf(model.wide, sex, grade);
    const evidenceTier = mock ? 'mock' : evidenceView.tier;
    const evidenceParts: Node[] = [];
    if (evidenceView.link) {
      evidenceParts.push(
        el(
          'a',
          {
            class: 'model-evidence',
            href: evidenceView.link.url,
            target: '_blank',
            rel: 'noopener noreferrer',
            'data-evidence-tier': evidenceTier,
          },
          [evidenceView.link.text, el('span', { 'aria-hidden': 'true' }, [' ↗'])],
        ),
      );
    } else if (evidenceView.missingText) {
      evidenceParts.push(
        el('span', { class: 'model-evidence model-evidence-missing', 'data-evidence-tier': evidenceTier }, [evidenceView.missingText]),
      );
    } else {
      evidenceParts.push(el('span', { class: 'model-evidence', 'data-evidence-tier': evidenceTier }, ['근거 링크 없음']));
    }
    if (evidenceView.reference) {
      evidenceParts.push(
        el(
          'a',
          {
            class: 'model-evidence-reference',
            href: evidenceView.reference.url,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          [evidenceView.reference.text, el('span', { 'aria-hidden': 'true' }, [' ↗'])],
        ),
      );
    }
    evidenceParts.push(el('span', { class: 'evidence-meta' }, [evidenceView.metaText]));
    // 링크 하나가 모든 성별·폭 옵션을 다 입증하는 것처럼 보이지 않게 범위와 링크 접속 상태를 따로 적는다.
    if (evidenceView.scopeLine) evidenceParts.push(el('span', { class: 'evidence-scope' }, [evidenceView.scopeLine]));
    // 과거 기록상 확인됐지만 지금은 재고를 보장하지 않는다는 줄 — 확인 범위 안 표시와 섞지 않는다.
    if (evidenceView.availability && !(sizeInfo && sizeInfo.text.includes('과거 기록상'))) {
      evidenceParts.push(el('span', { class: 'evidence-availability' }, [evidenceView.availability]));
    }
    if (evidenceView.statusLine) {
      const linkStatus = evidenceView.record?.linkStatus ?? model.wide.linkStatus ?? null;
      evidenceParts.push(
        el('span', { class: 'evidence-link-status', 'data-link-status': String(linkStatus ?? '') }, [evidenceView.statusLine]),
      );
    }
    const evidence = el('span', { class: 'model-evidence-wrap', 'data-evidence-tier': evidenceTier }, evidenceParts);

    const link = el('a', {
      class: 'model-link',
      href: model.url,
      target: '_blank',
      rel: 'noopener noreferrer',
      title: GENRANK_FIXED_SOURCE_NOTE,
    }, ['GenRank.com 모델 페이지 ', el('span', { 'aria-hidden': 'true' }, ['↗'])]);

    // 이 모델이 언급된 질문의 GenRank 원문 링크 — 모델 행 바로 옆에 붙인다.
    const qLinks = modelQuestionLinks(snapshot, model.appearances.map((a) => a.questionId));
    const qLinksEl = qLinks.length
      ? el('span', { class: 'model-q-links' }, [
          el('span', { class: 'model-q-links-label' }, ['언급 질문 GenRank 원문: ']),
          ...qLinks.flatMap((item, i) => [
            ...(i > 0 ? [document.createTextNode(' · ')] : []),
            el('a', { class: 'inline-link model-q-link', href: item.url, target: '_blank', rel: 'noopener noreferrer' }, [
              item.label,
              el('span', { 'aria-hidden': 'true' }, [' ↗']),
            ]),
          ]),
        ])
      : null;

    li.append(el('div', { class: 'model-row-actions' }, [favBtn, share, evidence, link, ...(qLinksEl ? [qLinksEl] : [])]));
    return li;
  }

  let lastState: CrossTableState | null = null;

  function update(state: CrossTableState): void {
    lastState = state;
    const gradeInfo = state.grade;
    const canFilter = gradeInfo !== null;
    btnMine.disabled = !canFilter;
    btnMine.textContent = filterButtonLabel(gradeInfo);
    btnMine.setAttribute('aria-pressed', String(state.filterMine && canFilter));
    btnAll.setAttribute('aria-pressed', String(!state.filterMine || !canFilter));

    const requestedSizeMm = state.requestedSizeMm ?? null;
    // `?question=` 페이지면 그 질문 답변에 나온 모델만 먼저 고른다.
    const questionId = state.questionId ?? null;
    const brand = (state.brand ?? '').trim() || null;
    const afterQuestion = questionId
      ? snapshot.models.filter((m) => m.appearances.some((a) => a.questionId === questionId))
      : snapshot.models;
    let base = brand ? afterQuestion.filter((m) => (m.brand?.trim() || '브랜드 미상') === brand) : afterQuestion;
    const widthDef = state.widthKey ? widthDefByKey(state.widthKey) : null;
    if (widthDef) {
      const okIds = new Set(modelsForGrade(base, 'men', widthDef.grade).map((m) => m.id));
      base = base.filter((m) => okIds.has(m.id));
    }
    const total = base.length;

    widthFilterEl.hidden = !widthDef;
    widthFilterEl.textContent = widthDef
      ? `발볼 기준: 남성 ${widthDef.code}(${widthDef.name}) 기준으로 발볼 넓은 사이즈가 확인된 모델만 보는 중 · 전체 ${snapshot.models.length}개 중 ${total}개`
      : '';

    // 브랜드 필터가 켜져 있으면 무엇만 보는지 알려 주고 해제 버튼을 둔다.
    brandFilterEl.hidden = !brand;
    if (brand) {
      brandFilterEl.replaceChildren(
        el('span', {}, ['브랜드: ', el('b', {}, [brand]), `만 보는 중 · 전체 ${snapshot.models.length}개 중 ${total}개`]),
        el('button', { type: 'button', class: 'btn btn-small', 'data-act': 'clear-brand' }, ['전체 브랜드 보기']),
      );
    } else {
      brandFilterEl.replaceChildren();
    }
    const result = gradeInfo
      ? partitionModelsForFoot(base, {
          sex: gradeInfo.sex,
          grade: gradeInfo.grade,
          requestedSizeMm,
        })
      : null;
    const useFilter = state.filterMine && gradeInfo !== null && result !== null;
    // 측정 전·'전체' 기본 목록은 발볼 넓은 사이즈가 확인된 모델(제조사 공식 등)을 먼저 보여 준다.
    const allShown = useFilter && result ? result.recommended : sortModelsConfirmedFirst(base);
    const excluded = useFilter && result ? result.outOfRange : [];
    const hasMore = allShown.length > COLLAPSED_LIMIT;
    const shown = hasMore && !showAll ? allShown.slice(0, COLLAPSED_LIMIT) : allShown;

    if (useFilter && gradeInfo && result) {
      if (result.womenWideUnverified) {
        countEl.textContent = `전체 ${total}개 중 ${gradeInfo.label} 기준에 맞는 모델은 아직 없어요. 확인된 발볼 넓은 사이즈 데이터가 남성 기준이라 여성 추천은 보류했어요.`;
      } else if (result.allWidthBasis) {
        countEl.textContent = `${gradeInfo.gradeLabel} 폭 기준에서는 발볼 넓은 사이즈로 거르지 않으므로, 확인하지 못한 모델까지 전체 ${total}개를 표시해요.`;
      } else {
        countEl.textContent = footFilterSummary({
          total,
          label: gradeInfo.label,
          grade: gradeInfo.grade,
          sex: gradeInfo.sex,
          result,
        });
      }
    } else if (!gradeInfo) {
      countEl.textContent = `러닝화 ${total}개예요. 발을 재면 발볼 넓은 사이즈가 나오는 신발만 골라 드려요.`;
    } else {
      const req = result && result.requestedSizeMm != null && needsWideOption(gradeInfo.grade)
        ? `이고, 요청 ${result.requestedSizeMm}mm와 맞춰 봤어요.`
        : '이에요.';
      countEl.textContent = `내 발볼 등급은 ${gradeInfo.label}${req}`;
    }

    // '전체' 탭에서는 발볼 넓은 사이즈 확인 현황을 한 줄로 따로 보여 준다.
    // 발볼 필터 탭에서는 사이즈 범위 미확인 수만 말해, 뜻이 다른 두 숫자가 한 화면에 섞이지 않게 한다.
    const showWideSummary = !useFilter;
    wideSummaryEl.hidden = !showWideSummary;
    wideSummaryEl.textContent = showWideSummary ? `현재 목록 ${total}개 모델 · ${wideOptionSummary(base, gradeInfo?.sex ?? 'men')}` : '';

    if (gradeInfo && result && result.womenWideUnverified) {
      noticeEl.hidden = false;
      noticeEl.textContent = `확인된 발볼 넓은 사이즈 데이터는 남성 기준이에요. 그래서 여성 ${gradeInfo.gradeCode}(${gradeInfo.gradeLabel}) 기준 추천은 보류했고, 제조사에 여성 발볼 넓은 사이즈(${gradeInfo.gradeCode}) 표기가 있는지 확인해야 해요.`;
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
        emptyEl.textContent = `여성 ${gradeInfo.gradeCode}(${gradeInfo.gradeLabel}) 기준에 맞는 모델은 아직 없어요. 확인된 발볼 넓은 사이즈 데이터가 남성 기준이라 자동 추천을 보류했고, 제조사에 여성 발볼 넓은 사이즈(${gradeInfo.gradeCode}) 표기가 있는지 확인해야 해요. 위의 “전체”에서 모델별 발볼 넓은 사이즈를 본 뒤 매장에서 여성 표기를 확인해 보세요.`;
      } else if (useFilter && excluded.length > 0) {
        emptyEl.textContent = `확인 범위 안에 드는 신발이 없어요. 요청 사이즈 ${result?.requestedSizeMm ?? '—'}mm가 확인 범위를 넘는 모델 ${excluded.length}개는 아래 “확인 범위를 넘어 추천에서 뺀 모델”에 따로 모았어요. “전체”로 바꿔 더 보거나 매장에 재고를 물어보세요.`;
      } else {
        const needs4E = gradeInfo?.sex === 'men' && gradeInfo.grade === 'extraWide';
        emptyEl.textContent = needs4E
          ? '아주 넓음(4E)에 맞는 4E 옵션 모델이 아직 확인되지 않았어요. “전체”로 바꿔 확인하지 못한 모델을 보거나, 매장에서 4E·발볼 넓은 사이즈 재고를 물어보세요.'
          : '내 발볼에 맞는 모델이 없어요. “전체”로 바꾸거나 확인하지 못한 모델을 매장에서 물어보세요.';
      }
    } else {
      emptyEl.hidden = true;
      emptyEl.textContent = '';
    }
  }

  return { update };
}
