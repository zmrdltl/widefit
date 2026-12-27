import './style.css';
import { snapshot, mockLabelOf } from './data/snapshot';
import type { RecommendationModel } from './data/types';
import type { GradeResult, Sex } from './lib/grade';
import { needsWideOption, suggestShoeSizes } from './lib/grade';
import type { MeasurementResult } from './lib/measure';
import { partitionModelsForFoot, pickDefaultStoreCardModel, sortModels, type FootFitSpec } from './lib/recommend';
import { qs, qsa } from './ui/dom';
import { mountCrossTable } from './ui/cross-table';
import { mountMeasureView } from './ui/measure-view';
import { mountStoreCard } from './ui/store-card-view';
import { mountUnspoken } from './ui/unspoken';

interface AppState {
  measurement: MeasurementResult | null;
  grade: GradeResult | null;
  /** 현재 선택한 성별 기준(매장 카드 발볼 표기 안내용) */
  sex: Sex;
  filterMine: boolean;
  selectedId: string | null;
  /** 사용자가 교차표에서 직접 고른 모델인지. 자동으로 고른 기본 모델은 측정값·필터가 바뀌면 다시 고른다. */
  selectedByUser: boolean;
}

const state: AppState = {
  measurement: null,
  grade: null,
  sex: 'men',
  filterMine: false,
  selectedId: null,
  selectedByUser: false,
};

const MOCK_LABEL = mockLabelOf(snapshot);
const mock = snapshot.meta.mode === 'MOCK';

// ── 정적 자리표시자 채우기 ──────────────────────────────
document.documentElement.dataset.dataMode = snapshot.meta.mode;

for (const el of qsa(document, '[data-meta="weekLabel"]')) {
  el.textContent = `${snapshot.meta.weekLabel.replace(/ 주$/, '')}부터 한 주 측정`;
}
for (const el of qsa(document, '[data-meta="edition"]')) {
  el.textContent = `${snapshot.meta.edition} · 방법론 ${snapshot.meta.methodologyVersion}`;
}
for (const el of qsa(document, '[data-meta="mockBadge"]')) {
  if (MOCK_LABEL) {
    el.textContent = MOCK_LABEL;
    el.hidden = false;
  } else {
    el.hidden = true;
  }
}
for (const el of qsa(document, '[data-mock-slot]')) {
  if (MOCK_LABEL) {
    el.textContent = `[${MOCK_LABEL}]`;
    el.hidden = false;
  } else {
    el.hidden = true;
  }
}

const sourceList = qs(document, '[data-sources]');
for (const s of snapshot.sources) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = s.url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = `${s.label} ↗`;
  li.append(a);
  sourceList.append(li);
}

// ── 뷰 ────────────────────────────────────────────────
const crossView = mountCrossTable(qs(document, '#cross-table-root'), snapshot, {
  onToggleFilter: (mine) => {
    state.filterMine = mine;
    reconcileSelection();
    render();
  },
  onSelect: (modelId) => {
    state.selectedId = modelId;
    state.selectedByUser = true;
    render();
  },
});

function footSpecOf(grade: GradeResult | null, measurement: MeasurementResult | null): FootFitSpec | null {
  if (!grade) return null;
  return {
    sex: grade.sex,
    grade: grade.grade,
    requestedSizeMm: measurement ? suggestShoeSizes(measurement.lengthMm)[0] : null,
  };
}

function visibleModels(grade: GradeResult | null, measurement: MeasurementResult | null): RecommendationModel[] {
  return partitionModelsForFoot(snapshot.models, footSpecOf(grade, measurement)).recommended;
}

function reconcileSelection(): void {
  const visible = state.filterMine
    ? visibleModels(state.grade, state.measurement)
    : sortModels(snapshot.models);
  if (!state.measurement) {
    state.selectedId = null;
    state.selectedByUser = false;
    return;
  }
  if (state.selectedId && !visible.some((m) => m.id === state.selectedId)) {
    state.selectedId = null;
    state.selectedByUser = false;
  }
  // 사용자가 직접 고른 모델은 유지하고, 자동 기본 선택은 요청 사이즈가 확인 범위 안인 모델을 먼저 고른다.
  if (!state.selectedByUser) {
    const requestedSizeMm = suggestShoeSizes(state.measurement.lengthMm)[0];
    const pick = pickDefaultStoreCardModel(visible, requestedSizeMm, state.grade?.grade ?? null);
    state.selectedId = pick?.id ?? null;
  }
}

function render(): void {
  const requestedSizeMm = state.measurement ? suggestShoeSizes(state.measurement.lengthMm)[0] : null;
  crossView.update({
    grade: state.grade,
    filterMine: state.filterMine,
    selectedId: state.selectedId,
    requestedSizeMm,
  });

  const model = snapshot.models.find((m) => m.id === state.selectedId) ?? null;
  let alternate: RecommendationModel | null = null;
  if (model) {
    const fitting = visibleModels(state.grade, state.measurement);
    alternate = fitting.find((m) => m.id !== model.id) ?? null;
  }

  storeView.update({
    measurement: state.measurement,
    grade: state.grade,
    model,
    alternate,
    sex: state.sex,
  });
}

const storeView = mountStoreCard(qs(document, '#store-card-root'), snapshot);

mountMeasureView(qs(document, '#measure-root'), {
  onChange: ({ measurement, grade, sex }) => {
    const prevGrade = state.grade ? state.grade.grade : null;
    const nextGrade = grade ? grade.grade : null;
    state.measurement = measurement;
    state.grade = grade;
    state.sex = sex;

    // 입력이 실패하거나 검증에서 보류되면 직전 선택·추천·매장 카드 선택을 지운다.
    if (!measurement || !grade) {
      state.selectedId = null;
      state.selectedByUser = false;
      state.filterMine = false;
      render();
      return;
    }

    // 등급이 새로 정해지거나 바꿔질 때만 필터를 자동으로 맞춘다(드래그 중 임의 전환 방지).
    if (prevGrade !== nextGrade) {
      state.filterMine = nextGrade !== null && needsWideOption(nextGrade);
    }
    reconcileSelection();
    render();
  },
});

mountUnspoken(qs(document, '#unspoken-root'), snapshot);

// 첫 렌더 (측정 전: 전체 모델 목록 + 빈 매장 카드)
crossView.update({ grade: null, filterMine: false, selectedId: null });
storeView.update({ measurement: null, grade: null, model: null, alternate: null, sex: 'men' });

export { mock, MOCK_LABEL };
