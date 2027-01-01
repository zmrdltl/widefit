/**
 * 다시 오면 이어서 — 이 기기(localStorage)에 남는 기록 UI.
 *  - 새 주 측정 비교(지난 방문에 본 추천 목록 vs 지금)
 *  - 최근 측정 숫자(최대 5개) + '이 값 다시 보기' + 지난 측정 대비 변화
 *  - 찜한 모델 / 저장한 매장 카드
 */

import type { RecommendationModel } from '../data/types';
import { formatMeasuredMm } from '../lib/grade';
import { absenceValueOf, wideSummary } from '../lib/recommend';
import {
  compareMeasurements,
  formatSavedAt,
  type SeenDiff,
  type StoreData,
  type StoredCard,
  type StoredMeasurement,
} from '../lib/storage';
import { el } from './dom';

export interface RevisitState {
  store: StoreData;
  seenDiff: SeenDiff;
  models: readonly RecommendationModel[];
  currentEdition: string;
  currentWeekLabel: string;
  currentWeekStart: string;
  currentModelCount: number;
}

export interface RevisitCallbacks {
  onApplyMeasurement: (m: StoredMeasurement) => void;
  onSelectModel: (modelId: string) => void;
  onCopyCard: (text: string) => Promise<boolean>;
  onRemoveCard: (id: string) => boolean;
  onRemoveFavorite: (modelId: string) => boolean;
  onClearAll: () => boolean;
}

export interface RevisitView {
  update: (state: RevisitState) => void;
}

function modelNameOf(id: string, models: readonly RecommendationModel[]): string {
  return models.find((m) => m.id === id)?.name ?? '알 수 없는 모델';
}

/**
 * 찜한 모델 한 줄 요약 — 옵션이 있는 모델만 '발볼 넓은 사이즈 …' 접두를 붙인다.
 * 옵션이 없는 모델은 absenceValueOf()의 값('없음 (제조사 공식)'·'확인 못 함 (링크 차단 403)' 등)만 적어
 * '발볼 넓은 사이즈 발볼 넓은 사이즈 없음'처럼 접두가 겹치지 않게 한다.
 */
export function favoriteOptionLine(model: RecommendationModel): string {
  const hasOptions = model.wide.options.some((o) => o.trim().length > 0);
  return hasOptions ? `발볼 넓은 사이즈 ${wideSummary(model.wide, false)}` : absenceValueOf(model.wide);
}

function namesLine(ids: string[], models: readonly RecommendationModel[]): string {
  const names = ids.map((id) => modelNameOf(id, models));
  if (names.length <= 3) return names.join(', ');
  return `${names.slice(0, 3).join(', ')} 외 ${names.length - 3}개`;
}

/**
 * 찜한 모델 하나의 새 주 변화 알림 — 새 측정 주가 들어왔을 때만 붙인다.
 * 발볼 넓은 사이즈 확인이 새로 생기거나 빠진 것이 가장 중요하고, 그 다음이 추천 목록 진입·이탈이다.
 */
export function favoriteChangeNote(id: string, seenDiff: SeenDiff, modelExists: boolean): string | null {
  if (!seenDiff.newWeek) {
    if (!modelExists && seenDiff.hasPrevious && seenDiff.relation === 'older') return '지금 보는 자료보다 새 기록에 있던 모델이에요';
    return null;
  }
  if (!modelExists) {
    return seenDiff.removed.includes(id) ? '이번 주 추천 목록에서 빠졌어요' : '지금 목록에 없는 모델이에요';
  }
  if (seenDiff.wideAdded.includes(id)) return '이번 주에 발볼 넓은 사이즈가 새로 확인됐어요';
  if (seenDiff.wideRemoved.includes(id)) return '이번 주에 발볼 넓은 사이즈 확인이 빠졌어요';
  if (seenDiff.added.includes(id)) return '이번 주에 AI 추천 목록에 새로 들어왔어요';
  return null;
}

/** 저장한 측정 한 줄 — 소수 첫째 자리 정밀도를 그대로 보여 준다(101.2mm / 101mm). */
export function measurementRowText(m: StoredMeasurement): string {
  return `${formatMeasuredMm(m.lengthMm)}mm · ${formatMeasuredMm(m.widthMm)}mm · ${m.gradeLabel}`;
}

export function mountRevisit(root: HTMLElement, callbacks: RevisitCallbacks): RevisitView {
  let statusText = '';

  function render(state: RevisitState): void {
    const { store, seenDiff, models } = state;
    const latest = store.measurements[0] ?? null;
    const prev = store.measurements[1] ?? null;
    const cmp = latest ? compareMeasurements(prev, latest) : null;

    const weekTitle = seenDiff.newWeek ? '새 주 측정이 나왔어요' : `측정 주 ${state.currentWeekStart} (${state.currentEdition})`;
    let weekLines: string[] = [];
    if (seenDiff.newWeek) {
      weekLines = [
        `${seenDiff.previousWeekLabel} → ${state.currentWeekLabel}`,
        `AI 추천 모델 ${state.currentModelCount}개 중 새로 들어온 모델 ${seenDiff.added.length}개, 빠진 모델 ${seenDiff.removed.length}개예요.`,
        `발볼 넓은 사이즈가 새로 확인된 모델 ${seenDiff.wideAdded.length}개, 빠진 모델 ${seenDiff.wideRemoved.length}개예요.`,
      ];
      if (seenDiff.added.length > 0) weekLines.push(`새로 들어온 모델: ${namesLine(seenDiff.added, models)}`);
      if (seenDiff.removed.length > 0) weekLines.push(`빠진 모델: ${namesLine(seenDiff.removed, models)}`);
    } else if (seenDiff.hasPrevious && seenDiff.relation === 'older') {
      weekLines = [
        '지금 보고 있는 자료가 지난 방문보다 오래된 자료예요. 기존에 본 기록과 추천 목록은 그대로 두었어요.',
      ];
    } else if (seenDiff.hasPrevious && (seenDiff.relation === 'conflict' || seenDiff.relation === 'invalid')) {
      weekLines = [
        '지난 방문 기록과 지금 자료의 측정 주를 맞춰 확인할 수 없어요. 기존에 본 기록은 그대로 두었어요.',
      ];
    } else if (seenDiff.hasPrevious && seenDiff.relation === 'legacy_missing') {
      weekLines = [
        '지난 방문 기록에 측정 주 날짜가 비어 있어서, 이번에 본 측정 주를 새 기준으로 맞춰 두었어요. 찜한 모델·측정 기록·저장한 카드는 그대로 남아 있고, 월요일 갱신 후 바뀐 모델을 여기서 확인하세요.',
      ];
    } else if (seenDiff.hasPrevious) {
      weekLines = [
        '지난 방문과 같은 주 데이터예요. 월요일 갱신 후 바뀐 모델을 여기서 확인하세요.',
      ];
    } else {
      weekLines = [
        '매주 월요일에 새 측정 자료를 확인해요. 이 기기에 지난 방문 기록이 남아서, 다음에 오면 바뀐 모델을 여기서 알려 드려요.',
      ];
    }

    const weekCard = el('div', { class: 'revisit-card revisit-week', 'data-week-state': seenDiff.newWeek ? 'new' : seenDiff.hasPrevious ? 'same' : 'first' }, [
      el('p', { class: 'revisit-card-title' }, [weekTitle]),
      ...weekLines.map((line) => el('p', { class: 'revisit-line' }, [line])),
      ...(seenDiff.newWeek
        ? [
            el('a', { href: '#fit', class: 'btn btn-small btn-primary' }, [
              '내 사이즈로 두 주 비교하기',
            ]),
          ]
        : []),
    ]);

    // ── 최근 측정 ───────────────────────────────────────────
    const hasAny = !!store.watchFit || store.measurements.length > 0 || store.favorites.length > 0 || store.cards.length > 0;
    // 첫 방문에 저장한 기록이 하나도 없으면 빈 카드 4장을 쌓지 않고 한 줄로 압축한다(모바일 길이 절약).
    // 새 주·충돌·구버전 안내가 있거나 저장한 기록이 생기면 아래 전체 카드 그리드를 그린다.
    if (!hasAny && !seenDiff.newWeek && !seenDiff.hasPrevious) {
      root.replaceChildren(
        el('section', { class: 'revisit revisit-compact', id: 'revisit', 'aria-labelledby': 'revisit-title' }, [
          el('header', { class: 'revisit-head' }, [
            el('p', { class: 'overline' }, ['다시 오면 이어서']),
            el('h2', { id: 'revisit-title', class: 'revisit-title' }, ['지난 측정 · 찜한 모델 · 저장한 카드']),
            el('p', { class: 'revisit-sub' }, [
              '사진은 저장하거나 보내지 않아요. 이 브라우저에 측정 숫자·선택해 저장한 조건·찜·매장 카드·비교용 모델 목록이 남아요.',
            ]),
            el('p', { class: 'revisit-line' }, [
              '아직 저장한 기록이 없어요. 발을 재면 숫자만 이 기기에 남아, 다음에 왔을 때 바로 이어 볼 수 있어요.',
            ]),
          ]),
        ]),
      );
      return;
    }

    const measureItems = store.measurements.map((m, i) => {
      const row = el('li', { class: 'revisit-row', 'data-latest': String(i === 0) }, [
        el('div', { class: 'revisit-row-main' }, [
          el('p', { class: 'revisit-row-value' }, [measurementRowText(m)]),
          el('p', { class: 'revisit-row-sub' }, [
            `${formatSavedAt(m.at)} · ${m.weekLabel}${i === 0 ? ' · 최근' : ''}`,
          ]),
        ]),
        el('button', { type: 'button', class: 'btn btn-small', 'data-act': 'apply', 'data-index': String(i) }, [
          '이 값 다시 보기',
        ]),
      ]);
      return row;
    });
    const measureCard = el('div', { class: 'revisit-card' }, [
      el('p', { class: 'revisit-card-title' }, [`최근 측정 ${store.measurements.length}개`]),
      ...(store.measurements.length === 0
        ? [
            el('p', { class: 'revisit-line' }, [
              '아직 측정 기록이 없어요. 발을 재면 숫자만 이 기기에 남아, 다음에 왔을 때 바로 이어 볼 수 있어요.',
            ]),
          ]
        : []),
      ...(cmp ? [el('p', { class: 'revisit-compare' }, [cmp])] : []),
      ...(measureItems.length > 0 ? [el('ol', { class: 'revisit-list' }, measureItems)] : []),
    ]);

    // ── 찜한 모델 ───────────────────────────────────────────
    const favRows = store.favorites.map((id) => {
      const model = models.find((m) => m.id === id);
      const change = favoriteChangeNote(id, seenDiff, Boolean(model));
      return el('li', { class: 'revisit-row' }, [
        el('div', { class: 'revisit-row-main' }, [
          el('p', { class: 'revisit-row-value' }, [model?.name ?? '알 수 없는 모델']),
          el('p', { class: 'revisit-row-sub' }, [
            model ? `${model.brand} · ${favoriteOptionLine(model)}` : '지금 목록에 없는 모델이에요',
          ]),
          ...(change ? [el('p', { class: 'revisit-fav-change' }, [change])] : []),
        ]),
        el('div', { class: 'revisit-row-actions' }, [
          el('button', { type: 'button', class: 'btn btn-small', 'data-act': 'fav-view', 'data-model-id': id }, ['보기']),
          el('button', { type: 'button', class: 'btn btn-small btn-ghost', 'data-act': 'fav-remove', 'data-model-id': id }, ['빼기']),
        ]),
      ]);
    });
    const favCard = el('div', { class: 'revisit-card' }, [
      el('p', { class: 'revisit-card-title' }, [`찜한 모델 ${store.favorites.length}개`]),
      ...(store.favorites.length === 0
        ? [el('p', { class: 'revisit-line' }, ['교차표에서 "찜"을 누르면 여기에 모아 둬요.'])]
        : [el('ul', { class: 'revisit-list' }, favRows)]),
    ]);

    // ── 저장한 매장 카드 ─────────────────────────────────────
    const cardRows = store.cards.map((c: StoredCard) =>
      el('li', { class: 'revisit-row', 'data-card-id': c.id }, [
        el('div', { class: 'revisit-row-main' }, [
          el('p', { class: 'revisit-row-value' }, [c.say || c.modelName || '매장 말하기 카드']),
          el('p', { class: 'revisit-row-sub' }, [`${formatSavedAt(c.at)} · ${c.weekLabel}`]),
        ]),
        el('div', { class: 'revisit-row-actions' }, [
          el('button', { type: 'button', class: 'btn btn-small', 'data-act': 'card-copy', 'data-card-id': c.id }, ['복사']),
          el('button', { type: 'button', class: 'btn btn-small btn-ghost', 'data-act': 'card-remove', 'data-card-id': c.id }, ['지우기']),
        ]),
      ]),
    );
    const cardsCard = el('div', { class: 'revisit-card' }, [
      el('p', { class: 'revisit-card-title' }, [`저장한 매장 카드 ${store.cards.length}장`]),
      ...(store.cards.length === 0
        ? [el('p', { class: 'revisit-line' }, ['매장 말하기 카드에서 "이 카드 저장하기"를 누르면 여기에 남아요.'])]
        : [el('ul', { class: 'revisit-list' }, cardRows)]),
    ]);

    const foot = el('div', { class: 'revisit-foot' }, [
      el('p', { class: 'revisit-status', role: 'status', 'aria-live': 'polite' }, [statusText]),
      ...(hasAny
        ? [el('button', { type: 'button', class: 'btn btn-small btn-ghost', 'data-act': 'clear-all' }, ['이 기기의 저장 기록 지우기'])]
        : []),
    ]);

    root.replaceChildren(
      el('section', { class: 'revisit', id: 'revisit', 'aria-labelledby': 'revisit-title' }, [
        el('header', { class: 'revisit-head' }, [
          el('p', { class: 'overline' }, ['다시 오면 이어서']),
          el('h2', { id: 'revisit-title', class: 'revisit-title' }, ['지난 측정 · 찜한 모델 · 저장한 카드']),
          el('p', { class: 'revisit-sub' }, [
            '사진은 저장하거나 보내지 않아요. 이 브라우저에 측정 숫자·선택해 저장한 조건·찜·매장 카드·비교용 모델 목록이 남아요.',
          ]),
        ]),
        el('div', { class: 'revisit-grid' }, [weekCard, measureCard, favCard, cardsCard]),
        foot,
      ]),
    );

    // 이벤트 (다시 그릴 때마다 새 노드에 붙인다)
    root.querySelector('[data-act="clear-all"]')?.addEventListener('click', () => {
      statusText = '';
      if (!callbacks.onClearAll()) {
        statusText = '기록을 지우지 못했어요. 이 브라우저의 저장 권한을 확인해 주세요.';
        render(state);
      }
    });
    for (const btn of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-act="apply"]'))) {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.index);
        const record = store.measurements[idx];
        if (record) callbacks.onApplyMeasurement(record);
      });
    }
    for (const btn of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-act="fav-view"]'))) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.modelId;
        if (id) callbacks.onSelectModel(id);
      });
    }
    for (const btn of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-act="fav-remove"]'))) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.modelId;
        statusText = '';
        if (id && !callbacks.onRemoveFavorite(id)) {
          statusText = '기록을 지우지 못했어요. 저장 권한을 확인해 주세요.';
          render(state);
        }
      });
    }
    for (const btn of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-act="card-remove"]'))) {
      btn.addEventListener('click', () => {
        const id = btn.dataset.cardId;
        statusText = '';
        if (id && !callbacks.onRemoveCard(id)) {
          statusText = '기록을 지우지 못했어요. 저장 권한을 확인해 주세요.';
          render(state);
        }
      });
    }
    for (const btn of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-act="card-copy"]'))) {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.cardId;
        const card = store.cards.find((c) => c.id === id);
        if (!card) return;
        const ok = await callbacks.onCopyCard(card.text);
        statusText = ok ? '저장한 카드 문구를 클립보드에 복사했어요.' : '복사가 막혔어요. 카드 문구를 길게 눌러 직접 복사해 주세요.';
        render(state);
      });
    }
  }

  return { update: render };
}
