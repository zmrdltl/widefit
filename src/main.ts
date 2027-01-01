import { SITE_BASE_PATH } from './lib/url-state';
import './style.css';
import { snapshot, mockLabelOf } from './data/snapshot';
import type { RecommendationModel, Snapshot } from './data/types';
import type { GradeResult, Sex } from './lib/grade';
import { needsWideOption, suggestShoeSizes } from './lib/grade';
import type { MeasurementResult } from './lib/measure';
import { partitionModelsForFoot, pickDefaultStoreCardModel, sortModelsConfirmedFirst, modelPanelView, type FootFitSpec } from './lib/recommend';
import {
  addCard,
  addMeasurement,
  diffSeen,
  emptyStore,
  readStore,
  removeCard,
  shouldReplaceSeen,
  toggleFavorite,
  changeStore,
  readLatestStore,
  STORE_KEY,
  type MeasurementSource,
  type SeenDiff,
  type SeenSnapshot,
  type StoreData,
  type StoredMeasurement,
  type StorageLike,
} from './lib/storage';
import { homePath, modelPagePath, questionPagePath, parseRoute, replaceRoute, routeTitle, withSharedFit, type RouteState } from './lib/url-state';
import { buildShareUrl, parseShareParams, shouldAutoSaveMeasurement } from './lib/share-link';
import { buildFindingShareText, FINDING_SHARE_TITLE } from './lib/share-finding';
import { qs, qsa } from './ui/dom';
import { answerStatus } from '../scripts/lib/answer-fit.mjs';
import { mountFit } from './ui/answer-fit';
import { mountAiReport } from './ui/ai-report';
import { mountBrandReport } from './ui/brand-report';
import { mountCompareTabs } from './ui/compare-tabs';
import { mountCrossTable, rowAnchorId } from './ui/cross-table';
import { mountInsight } from './ui/insight';
import { mountMeasureView } from './ui/measure-view';
import { mountRevisit } from './ui/revisit';
import { mountStatus } from './ui/status';
import { copyToClipboard, mountStoreCard } from './ui/store-card-view';
import { mountUnspoken } from './ui/unspoken';
import { mountWeekDiff, mountWeekDiffUnavailable, weekDiffOverline, weekDiffTabText } from './ui/week-diff-view';
import { diffWeeks, pickWeekPair } from './lib/week-diff';
import { dataSnapshots } from './data/week-history';
import pageOgManifest from '../scripts/og-manifest.json';
import {
  brandPageUrl as brandPageUrlOf,
  brandWideStats,
  buildBrandDescription,
  buildBrandTitle,
  buildModelDescription,
  buildQuestionDescription,
  buildSiteDescription,
  buildWidthDescription,
  buildWidthTitle,
  evidenceViewOf,
  GENRANK_FIXED_SOURCE_NOTE,
  modelsForGrade,
  ROOT_TITLE,
  SITE_URL,
  widthDefByKey,
  widthPageUrl as widthPageUrlOf,
} from '../scripts/lib/page-meta.mjs';

interface AppState {
  measurement: MeasurementResult | null;
  grade: GradeResult | null;
  /** 현재 선택한 성별 기준(매장 카드 발볼 표기 안내용) */
  sex: Sex;
  filterMine: boolean;
  selectedId: string | null;
  /** 사용자가 교차표에서 직접 고른 모델인지. 자동으로 고른 기본 모델은 측정값·필터가 바뀌면 다시 고른다. */
  selectedByUser: boolean;
  route: RouteState;
  /** 첫 방문과 비교용 — 이번에 본 스냅샷과 지난 방문의 차이 */
  seenDiff: SeenDiff;
  store: StoreData;
  /** 브랜드별 비교 카드를 눌러 고른 브랜드 — 모델 목록을 이 브랜드만 남긴다 */
  brandFilter: string | null;
}

const BASE_TITLE = ROOT_TITLE;
const BASE_DESCRIPTION = buildSiteDescription(snapshot);

function safeLocalStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    localStorage.getItem('__hanchisu_probe__');
    localStorage.removeItem('__hanchisu_probe__');
    return localStorage;
  } catch {
    return null;
  }
}

const storage = safeLocalStorage();
const initialStore = readStore(storage);
// 공유 링크(?len=&width=&gender=&model=)로 열었는지 먼저 확인한다.
// 공유 조회는 수신자 개인 기록을 바꾸지 않는 read-only 모드다 — 아래 seen 기준선 갱신도 건너뛴다.
const sharedResult = parseShareParams(window.location.search);

function seenOf(s: Snapshot): SeenSnapshot {
  return {
    edition: s.meta.edition,
    weekLabel: s.meta.weekLabel,
    weekStart: s.meta.weekStart,
    modelIds: s.models.map((m) => m.id),
    wideYesIds: s.models.filter((m) => m.wide.options.some((o) => o.trim().length > 0)).map((m) => m.id),
    at: new Date().toISOString(),
  };
}

const currentSeen = seenOf(snapshot);
const initialSeenDiff = diffSeen(initialStore.seen, currentSeen);

const BRAND_ROWS = brandWideStats(snapshot);
const initialRoute = parseRoute(window.location.search, window.location.pathname);
const initialBrand = initialRoute.brandSlug ? BRAND_ROWS.find((r) => r.slug === initialRoute.brandSlug) ?? null : null;

const state: AppState = {
  measurement: null,
  grade: null,
  sex: 'men',
  filterMine: false,
  selectedId: null,
  selectedByUser: false,
  route: initialRoute,
  seenDiff: initialSeenDiff,
  store: initialStore,
  brandFilter: initialBrand?.brand ?? null,
};

// 지난 방문 기록을 이번 스냅샷으로 갱신해 둔다(다음 방문에서 새 주 변화를 비교할 수 있게).
//  - 지금 스냅샷이 저장된 기록보다 분명히 새 주(newer)이거나
//  - 구버전 저장값(legacy_missing — edition은 유효하고 weekStart만 빠짐)이면 이번 스냅샷을 새 기준선으로 옮긴다.
//    이때는 seen만 바꾸고 measurements·favorites·cards는 그대로 둔다(이미 본 스냅샷이므로 새 주 알림도 없다).
//  - 오래된 캐시(older)·충돌(conflict)·형식 손상(invalid)이면 기존 기록을 보존한다.
if (!sharedResult && shouldReplaceSeen(initialStore.seen, currentSeen)) {
  state.store = changeStore(storage, latest =>
    shouldReplaceSeen(latest.seen, currentSeen) ? { ...latest, seen: currentSeen } : latest,
  ) ?? initialStore;
}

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

// ── 처음 주소(?model= / ?question=)를 화면 상태에 반영 ──────────────
function activeModel(): RecommendationModel | null {
  if (!state.route.modelSlug) return null;
  return snapshot.models.find((m) => m.entitySlug === state.route.modelSlug) ?? null;
}

function activeQuestion() {
  if (!state.route.questionSlug) return null;
  return snapshot.questions.find((q) => q.slug === state.route.questionSlug || q.id === state.route.questionSlug) ?? null;
}

function activeBrand() {
  if (!state.route.brandSlug) return null;
  return BRAND_ROWS.find((r) => r.slug === state.route.brandSlug) ?? null;
}

function activeWidthDef() {
  if (!state.route.widthKey) return null;
  return widthDefByKey(state.route.widthKey);
}

if (state.route.modelSlug && activeModel()) {
  state.selectedId = activeModel()!.id;
  state.selectedByUser = true;
}

// ── 상태 저장 ──────────────────────────────────────────
function applyStore(change: (latest: StoreData) => StoreData): boolean {
  const next = changeStore(storage, change);
  if (!next) return false;
  state.store = next;
  return true;
}

// storage는 다른 탭에서 발생한다. 지연된 이벤트도 현재 저장본을 다시 읽어 처리한다.
window.addEventListener('storage', event => {
  if (!storage || event.storageArea !== storage || (event.key !== STORE_KEY && event.key !== null)) return;
  const latest = readLatestStore(storage);
  if (!latest) return;
  state.store = latest;
  render();
});

// ── 뷰 ────────────────────────────────────────────────
const weekPair = pickWeekPair(dataSnapshots, snapshot.meta.weekStart);
const fitView = mountFit(qs(document, '#fit'), snapshot, weekPair?.previous ?? null, {
  read: () => state.store.watchFit,
  save: (watchFit) => {
    if (!applyStore(latest => {
      const next = { ...latest };
      if (watchFit) next.watchFit = watchFit;
      else delete next.watchFit;
      return next;
    })) return false;
    render();
    return true;
  },
});

const crossView = mountCrossTable(qs(document, '#cross-table-root'), snapshot, {
  onToggleFilter: (mine) => {
    state.filterMine = mine;
    reconcileSelection();
    render();
  },
  onSelect: (modelId) => {
    state.selectedId = modelId;
    state.selectedByUser = true;
    const model = snapshot.models.find((m) => m.id === modelId);
    if (model) {
      state.route = { ...state.route, modelSlug: model.entitySlug, brandSlug: null, widthKey: null };
      replaceRouteIntoHistory({ modelSlug: model.entitySlug, brandSlug: null, widthKey: null });
    }
    render();
  },
  onToggleFavorite: (modelId) => {
    const ok = applyStore(latest => toggleFavorite(latest, modelId));
    if (ok) render();
    return ok;
  },
  onClearBrand: () => {
    state.brandFilter = null;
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
    : sortModelsConfirmedFirst(snapshot.models);
  if (!state.measurement) {
    // 측정 전에는 주소로 지정된 모델만 선택 상태로 둔다.
    const routed = activeModel();
    state.selectedId = routed?.id ?? null;
    state.selectedByUser = Boolean(routed);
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

function replaceRouteIntoHistory(next: Partial<RouteState>, hash: string | null = null): void {
  const href = replaceRoute(window.location.href, next, { hash });
  window.history.replaceState(null, '', href);
}

function updateDocMeta(): void {
  const model = activeModel();
  const question = activeQuestion();
  const brand = activeBrand();
  const widthDef = activeWidthDef();
  const title = model || question ? routeTitle(state.route, model?.name ?? null, question?.text ?? null) : brand ? buildBrandTitle(brand) : widthDef ? buildWidthTitle(widthDef, modelsForGrade(snapshot.models, 'men', widthDef.grade).length) : null;
  // 공유 전용 정적 주소는 선택 조건과 이미지가 이미 생성돼 있다.
  if (!title && location.pathname.startsWith(SITE_BASE_PATH+'fit/') && document.querySelector('meta[name=fit-filter]')) return;
  document.title = title ?? BASE_TITLE;
  const descText = model
    ? buildModelDescription(model, snapshot)
    : question
      ? buildQuestionDescription(question)
      : brand
        ? buildBrandDescription(brand, snapshot)
        : widthDef
          ? buildWidthDescription(widthDef, modelsForGrade(snapshot.models, 'men', widthDef.grade).length, snapshot)
          : BASE_DESCRIPTION;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', descText);
  // 화면 안에서 모델·질문·브랜드·발볼 등급·홈으로 옮길 때 공유·검색 메타도 함께 맞춘다.
  const canonical = model
    ? new URL(`model/${encodeURIComponent(model.entitySlug ?? model.id)}/`, SITE_URL).toString()
    : question
      ? new URL(`question/${encodeURIComponent(question.slug ?? question.id)}/`, SITE_URL).toString()
      : brand
        ? brandPageUrlOf(brand.slug)
        : widthDef
          ? widthPageUrlOf(widthDef.key)
          : SITE_URL;
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical);
  // 주소별 공유 그림(og:image·twitter:image) — scripts/export-og-specs.mjs가 만든 매니페스트에서 찾고, 없으면 루트 그림.
  const ogImage = (pageOgManifest as Record<string, string>)[canonical] ?? `${SITE_URL}og-image.png`;
  setMeta('property', 'og:image', ogImage);
  setMeta('name', 'twitter:image', ogImage);
  setMeta('property', 'og:url', canonical);
  setMeta('property', 'og:title', document.title);
  setMeta('property', 'og:description', descText);
  setMeta('name', 'twitter:title', document.title);
  setMeta('name', 'twitter:description', descText);
}

function setMeta(attr: 'name' | 'property', key: string, content: string): void {
  document.querySelector(`meta[${attr}="${key}"]`)?.setAttribute('content', content);
}

// ── 모델·질문 전용 페이지 패널 ───────────────────────────────
function renderRoutePanel(): void {
  const root = qs(document, '#route-root');
  const model = activeModel();
  const question = activeQuestion();
  const brand = activeBrand();
  const widthDef = activeWidthDef();
  // 주소창에는 측정 결과를 별도로 공유한 원측정값이 있을 수 있다.
  // 일반 상세 주소는 실제 데이터의 정적 경로와 검증된 공개 규격만으로 다시 만든다.
  async function copyDetail(path: string, kind: '모델' | '질문') {
    const clean = new URL(withSharedFit(path,location.href),SITE_URL).href;
    const status = root.querySelector<HTMLElement>('[data-out="routeStatus"]');
    const ok = await copyToClipboard(clean);
    if (status) status.textContent = ok ? `이 ${kind} 주소를 클립보드에 복사했어요.`
      : `복사가 막혔어요. 아래 주소를 선택해 복사해 주세요.\n${clean}`;
  }

  // 브랜드·발볼 등급 랜딩 페이지: 빌드 때 넣어 둔 첫 HTML 요약을 그대로 둔다(같은 내용을 JS로 다시 그리지 않는다).
  if (!model && !question && (brand || widthDef)) return;

  function buildModelPanel(m: RecommendationModel): HTMLElement {
    const panelSex = state.grade?.sex ?? state.sex ?? 'men';
    const reqGrade = state.grade && needsWideOption(state.grade.grade) ? state.grade.grade : null;
    const panelInfo = modelPanelView(m.wide, panelSex, reqGrade, mock, state.grade?.gradeCode ?? null);
    const evidenceView = evidenceViewOf(m.wide, panelSex, panelInfo.evidenceGrade);
    const wideText = panelInfo.wideText;
    const tier = evidenceView.tier;
    const panel = document.createElement('section');
    panel.className = 'route-panel';
    panel.setAttribute('aria-labelledby', 'route-title');
    panel.dataset.routeKind = 'model';

    const micro = document.createElement('p');
    micro.className = 'micro';
    micro.textContent = '모델 전용 주소';
    const h3 = document.createElement('h3');
    h3.id = 'route-title';
    h3.className = 'route-title';
    h3.textContent = m.name;
    const meta = document.createElement('p');
    meta.className = 'route-meta';
    meta.textContent = `${m.brand} · AI 추천 ${m.aiCount}회${m.bestRank != null ? ` · 최고 ${m.bestRank}위` : ''} · 질문 ${m.appearances.length}개 답변에서 언급`;
    const wide = document.createElement('p');
    wide.className = 'route-wide';
    wide.dataset.tier = mock ? 'mock' : tier;
    wide.textContent = wideText;
    panel.append(micro, h3, meta, wide);

    // 요청 등급 옵션이 없는 모델 — '제조사 공식'과 '근거: 확인 못 함'이 나란히 뜨지 않게 안내를 따로 둔다.
    if (panelInfo.missingNotice) {
      const missing = document.createElement('p');
      missing.className = 'route-unavailable';
      missing.dataset.out = 'routeUnavailable';
      missing.textContent = panelInfo.missingNotice;
      panel.append(missing);
    }

    if (m.wide.note) {
      const note = document.createElement('p');
      note.className = 'route-note';
      note.textContent = m.wide.note;
      panel.append(note);
    }

    // 근거 링크 — 옵션·성별별 근거 레코드(resolveOptionEvidence)의 링크 이름·대상·품번·확인일·링크 상태를 그대로 보여 준다.
    const evidence = document.createElement('p');
    evidence.className = 'route-evidence';
    evidence.dataset.tier = mock ? 'mock' : evidenceView.tier;
    evidence.append(document.createTextNode(`${panelInfo.evidencePrefix ?? '근거: '}${evidenceView.metaText}`));
    if (evidenceView.link) {
      evidence.append(document.createTextNode(' · '));
      const evLink = document.createElement('a');
      evLink.className = 'inline-link';
      evLink.href = evidenceView.link.url;
      evLink.target = '_blank';
      evLink.rel = 'noopener noreferrer';
      evLink.textContent = `${evidenceView.link.text} ↗`;
      evidence.append(evLink);
    } else if (evidenceView.missingText) {
      evidence.append(document.createTextNode(` · ${evidenceView.missingText}`));
    } else {
      evidence.append(document.createTextNode(' · 근거 링크 없음'));
    }
    if (evidenceView.reference) {
      evidence.append(document.createTextNode(' · '));
      const refLink = document.createElement('a');
      refLink.className = 'inline-link model-evidence-reference';
      refLink.href = evidenceView.reference.url;
      refLink.target = '_blank';
      refLink.rel = 'noopener noreferrer';
      refLink.textContent = `${evidenceView.reference.text} ↗`;
      evidence.append(refLink);
    }
    if (evidenceView.unconfirmedNote) {
      evidence.append(document.createTextNode(` — ${evidenceView.unconfirmedNote}`));
    }
    panel.append(evidence);

    // 과거 기록·링크 접근 불가를 확인 범위 안 표시와 분리한다.
    if (evidenceView.availability) {
      const availability = document.createElement('p');
      availability.className = 'route-availability';
      availability.textContent = evidenceView.availability;
      panel.append(availability);
    }
    // 링크 하나가 모든 성별·폭 옵션을 다 입증하는 것처럼 보이지 않게 범위와 링크 접속 상태를 따로 적는다.
    if (evidenceView.scopeLine) {
      const scope = document.createElement('p');
      scope.className = 'route-scope';
      scope.textContent = evidenceView.scopeLine;
      panel.append(scope);
    }
    if (evidenceView.statusLine) {
      const linkStatus = document.createElement('p');
      linkStatus.className = 'route-link-status';
      linkStatus.dataset.linkStatus = String(evidenceView.record?.linkStatus ?? m.wide.linkStatus ?? '');
      linkStatus.textContent = evidenceView.statusLine;
      panel.append(linkStatus);
    }

    const actions = document.createElement('div');
    actions.className = 'route-actions';

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'btn btn-small btn-primary';
    selectBtn.dataset.act = 'route-select';
    selectBtn.textContent = state.measurement ? '매장 말하기 카드에 담기' : '발을 재고 이 모델로 카드 만들기';
    if (!panelInfo.canAddToCard) {
      // 요청 등급 옵션이 없는 모델은 카드에 담지 않는다 — 담으면 다른 등급 기준의 카드가 만들어진다.
      selectBtn.disabled = true;
      selectBtn.textContent = `매장 말하기 카드에 담을 수 없어요`;
      selectBtn.title = panelInfo.missingNotice ?? '';
    }
    selectBtn.addEventListener('click', () => {
      if (!state.measurement) {
        document.getElementById('measure')?.scrollIntoView({ block: 'start' });
        return;
      }
      state.selectedId = m.id;
      state.selectedByUser = true;
      render();
    });

    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'btn btn-small';
    shareBtn.dataset.act = 'route-share';
    shareBtn.textContent = '이 모델 주소 복사';
    shareBtn.addEventListener('click', () => copyDetail(modelPagePath(m.entitySlug ?? m.id), '모델'));

    const allLink = document.createElement('a');
    allLink.className = 'inline-link';
    allLink.href = withSharedFit(homePath(),location.href);
    allLink.textContent = '전체 목록으로';
    allLink.addEventListener('click', (ev) => {
      ev.preventDefault();
      state.route = { modelSlug: null, questionSlug: null, brandSlug: null, widthKey: null };
      state.brandFilter = null;
      replaceRouteIntoHistory({ modelSlug: null, questionSlug: null, brandSlug: null, widthKey: null }, 'cross');
      state.selectedByUser = false;
      reconcileSelection();
      render();
    });

    const genrank = document.createElement('a');
    genrank.className = 'model-link';
    genrank.href = m.url;
    genrank.target = '_blank';
    genrank.rel = 'noopener noreferrer';
    genrank.textContent = 'GenRank.com 모델 페이지 ↗';
    genrank.title = GENRANK_FIXED_SOURCE_NOTE;

    const genrankNote = document.createElement('p');
    genrankNote.className = 'route-note route-source-note';
    genrankNote.textContent = GENRANK_FIXED_SOURCE_NOTE;

    actions.append(selectBtn, shareBtn, allLink, genrank);
    panel.append(actions, genrankNote);

    const st = document.createElement('p');
    st.className = 'route-status';
    st.dataset.out = 'routeStatus';
    st.setAttribute('role', 'status');
    panel.append(st);
    return panel;
  }

  function buildQuestionPanel(q: (typeof snapshot.questions)[number]): HTMLElement {
    const panel = document.createElement('section');
    panel.className = 'route-panel';
    panel.setAttribute('aria-labelledby', 'route-title');
    panel.dataset.routeKind = 'question';

    const micro = document.createElement('p');
    micro.className = 'micro';
    micro.textContent = '질문 전용 주소';
    const h3 = document.createElement('h3');
    h3.id = 'route-title';
    h3.className = 'route-title';
    h3.textContent = q.text;
    const meta = document.createElement('p');
    meta.className = 'route-meta';
    const roleLabel = q.role === 'wide' ? '발볼 질문' : q.role === 'gear' ? '장비 질문' : '러닝화 질문';
    meta.textContent = `${roleLabel} · 답변 ${q.responsesTotal}편 · 발볼 관련 언급 ${q.wideMentionResponses}편 · 측정 주 ${snapshot.meta.weekStart}`;
    const count = snapshot.models.filter((m) => m.appearances.some((a) => a.questionId === q.id)).length;
    const note = document.createElement('p');
    note.className = 'route-note';
    note.textContent = `아래 목록은 이 질문 답변에서 언급된 모델 ${count}개만 보여 줘요.`;
    panel.append(micro, h3, meta, note);

    const actions = document.createElement('div');
    actions.className = 'route-actions';

    const genrank = document.createElement('a');
    genrank.className = 'model-link';
    genrank.href = q.url;
    genrank.target = '_blank';
    genrank.rel = 'noopener noreferrer';
    genrank.textContent = 'GenRank.com 질문 페이지 ↗';
    genrank.dataset.act = 'route-genrank';
    genrank.title = GENRANK_FIXED_SOURCE_NOTE;

    const genrankNote = document.createElement('p');
    genrankNote.className = 'route-note route-source-note';
    genrankNote.textContent = GENRANK_FIXED_SOURCE_NOTE;

    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'btn btn-small';
    shareBtn.dataset.act = 'route-share';
    shareBtn.textContent = '이 질문 주소 복사';
    shareBtn.addEventListener('click', () => copyDetail(questionPagePath(q.slug ?? q.id), '질문'));

    const allLink = document.createElement('a');
    allLink.className = 'inline-link';
    allLink.href = withSharedFit(homePath(),location.href);
    allLink.textContent = '전체 목록으로';
    allLink.addEventListener('click', (ev) => {
      ev.preventDefault();
      state.route = { modelSlug: null, questionSlug: null, brandSlug: null, widthKey: null };
      state.brandFilter = null;
      replaceRouteIntoHistory({ modelSlug: null, questionSlug: null, brandSlug: null, widthKey: null }, 'cross');
      render();
    });

    actions.append(genrank, shareBtn, allLink);
    panel.append(actions, genrankNote);

    const st = document.createElement('p');
    st.className = 'route-status';
    st.dataset.out = 'routeStatus';
    st.setAttribute('role', 'status');
    panel.append(st);
    return panel;
  }

  if (model) {
    root.replaceChildren(buildModelPanel(model));
    return;
  }
  if (state.route.modelSlug && !model) {
    const missing = document.createElement('section');
    missing.className = 'route-panel route-missing';
    const p = document.createElement('p');
    p.textContent = '주소에 적힌 모델을 찾지 못했어요. 측정 주가 바뀌면서 목록이 달라졌을 수 있어요.';
    const a = document.createElement('a');
    a.className = 'inline-link';
    a.href = withSharedFit(homePath(),location.href);
    a.textContent = '전체 목록으로';
    missing.append(p, a);
    root.replaceChildren(missing);
    return;
  }
  if (question) {
    root.replaceChildren(buildQuestionPanel(question));
    return;
  }
  if (state.route.questionSlug && !question) {
    const missing = document.createElement('section');
    missing.className = 'route-panel route-missing';
    const p = document.createElement('p');
    p.textContent = '주소에 적힌 질문을 찾지 못했어요. 질문 목록은 아래 "이번 주 측정 질문"에서 볼 수 있어요.';
    const a = document.createElement('a');
    a.className = 'inline-link';
    a.href = withSharedFit(homePath(),location.href);
    a.textContent = '전체 목록으로';
    missing.append(p, a);
    root.replaceChildren(missing);
    return;
  }
  if (state.route.brandSlug && !brand) {
    const missing = document.createElement('section');
    missing.className = 'route-panel route-missing';
    const p = document.createElement('p');
    p.textContent = '주소에 적힌 브랜드를 찾지 못했어요. 측정 주가 바뀌면서 목록이 달라졌을 수 있어요.';
    const a = document.createElement('a');
    a.className = 'inline-link';
    a.href = withSharedFit(homePath(),location.href);
    a.textContent = '전체 목록으로';
    missing.append(p, a);
    root.replaceChildren(missing);
    return;
  }
  root.replaceChildren();
}

// ── 렌더 ───────────────────────────────────────────────
const revisitView = mountRevisit(qs(document, '#revisit-root'), {
  onApplyMeasurement: (m: StoredMeasurement) => {
    measureView.applySaved({ lengthMm: m.lengthMm, widthMm: m.widthMm, sex: m.sex, source: m.source });
    document.getElementById('measure')?.scrollIntoView({ block: 'start' });
  },
  onSelectModel: (modelId) => {
    state.selectedId = modelId;
    state.selectedByUser = true;
    const model = snapshot.models.find((m) => m.id === modelId);
    if (model) {
      state.route = { ...state.route, modelSlug: model.entitySlug, brandSlug: null, widthKey: null };
      replaceRouteIntoHistory({ modelSlug: model.entitySlug, brandSlug: null, widthKey: null }, 'cross');
    }
    render();
    document.getElementById('cross')?.scrollIntoView({ block: 'start' });
  },
  onCopyCard: (text) => copyToClipboard(text),
  onRemoveCard: (id) => {
    const ok = applyStore(latest => removeCard(latest, id));
    if (ok) render();
    return ok;
  },
  onRemoveFavorite: (modelId) => {
    const ok = applyStore(latest => latest.favorites.includes(modelId) ? toggleFavorite(latest, modelId) : latest);
    if (ok) render();
    return ok;
  },
  onClearAll: () => {
    if (!applyStore(latest => ({ ...emptyStore(), seen: latest.seen ?? currentSeen }))) return false;
    render();
    return true;
  },
});

async function shareResultLink(): Promise<boolean> {
  if (!state.measurement || !state.grade) return false;
  const selected = snapshot.models.find((m) => m.id === state.selectedId) ?? null;
  const url = buildShareUrl(window.location.href, {
    lengthMm: state.measurement.lengthMm,
    widthMm: state.measurement.widthMm,
    sex: state.grade.sex,
    modelSlug: selected?.entitySlug ?? null,
  });
  if (!url) return false;
  return copyToClipboard(url);
}

const storeView = mountStoreCard(qs(document, '#store-card-root'), snapshot, {
  onSave: (card) => {
    const ok = applyStore(latest => addCard(latest, {
      ...card,
      weekLabel: snapshot.meta.weekLabel,
      edition: snapshot.meta.edition,
    }).data);
    if (ok) render();
    return ok;
  },
  onShareLink: () => shareResultLink(),
});

/**
 * 데모 클릭 뒤 착지 목표 — 발 재기 결과(측정값·등급이 나오는 readout)로 바로 맞춘다.
 * 웹폰트가 로드되기 전에 스크롤하면 폰트 적용 후 레이아웃이 줄어 착지가 어긋나므로,
 * document.fonts.ready 뒤에 한 번 더 레이아웃을 잡고 즉시(instant) 스크롤한다.
 */
function scrollToMeasureResult(): void {
  const target = document.querySelector<HTMLElement>('#measure-root .readout');
  if (!target) {
    document.getElementById('measure')?.scrollIntoView({ block: 'start' });
    return;
  }
  const go = () => target.scrollIntoView({ block: 'start', behavior: 'instant' });
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts && fonts.status === 'loading') {
    fonts.ready.then(() => requestAnimationFrame(go));
  } else {
    requestAnimationFrame(go);
  }
}

/** 브랜드 줄 클릭 뒤 착지 목표 — 목록 상단이 아니라 적용된 브랜드 필터 칩으로 맞춘다. */
function scrollToBrandFilter(): void {
  const chip = document.querySelector<HTMLElement>('#cross-table-root [data-out="brandFilter"]');
  if (!chip || chip.hidden) {
    document.getElementById('cross')?.scrollIntoView({ block: 'start' });
    return;
  }
  chip.setAttribute('tabindex', '-1');
  requestAnimationFrame(() => {
    chip.scrollIntoView({ block: 'center', behavior: 'instant' });
    chip.focus({ preventScroll: true });
  });
}

function render(): void {
  const requestedSizeMm = state.measurement ? suggestShoeSizes(state.measurement.lengthMm)[0] : null;
  const model = activeModel();
  const question = activeQuestion();
  const questionFilterId = !model && question ? question.id : null;
  fitView.update(footSpecOf(state.grade, state.measurement), sharedResult ? null : state.store.measurements.find(m => m.source === 'manual' || m.source === 'photo'));
  crossView.update({
    grade: state.grade,
    filterMine: state.filterMine,
    selectedId: state.selectedId,
    requestedSizeMm,
    favorites: state.store.favorites,
    questionId: questionFilterId,
    modelSlug: model?.entitySlug ?? null,
    brand: state.brandFilter,
    widthKey: activeWidthDef()?.key ?? null,
  });

  const selectedModel = snapshot.models.find((m) => m.id === state.selectedId) ?? null;
  let alternate: RecommendationModel | null = null;
  if (selectedModel) {
    const fitting = visibleModels(state.grade, state.measurement);
    alternate = fitting.find((m) => m.id !== selectedModel.id) ?? null;
  }

  storeView.update({
    measurement: state.measurement,
    grade: state.grade,
    model: selectedModel,
    alternate,
    sex: state.sex,
  });

  revisitView.update({
    store: state.store,
    seenDiff: state.seenDiff,
    models: snapshot.models,
    currentEdition: snapshot.meta.edition,
    currentWeekLabel: snapshot.meta.weekLabel,
    currentWeekStart: snapshot.meta.weekStart,
    currentModelCount: snapshot.models.length,
  });

  renderRoutePanel();
  updateDocMeta();
}

function modeToSource(mode: string, m: MeasurementResult): MeasurementSource {
  if (mode === 'demo') return 'demo';
  if (mode === 'manual' || m.source === 'manual') return 'manual';
  return 'photo';
}

const measureView = mountMeasureView(qs(document, '#measure-root'), {
  onShareResult: () => shareResultLink(),
  onChange: ({ measurement, grade, sex, mode }) => {
    const prevGrade = state.grade ? state.grade.grade : null;
    const nextGrade = grade ? grade.grade : null;
    state.measurement = measurement;
    state.grade = grade;
    state.sex = sex;

    // 입력이 실패하거나 검증에서 보류되면 직전 선택·추천·매장 카드 선택을 지운다.
    if (!measurement || !grade) {
      state.selectedId = activeModel()?.id ?? null;
      state.selectedByUser = Boolean(activeModel());
      state.filterMine = false;
      render();
      return;
    }

    // 등급이 새로 정해지거나 바뀌질 때만 필터를 자동으로 맞춘다(드래그 중 임의 전환 방지).
    if (prevGrade !== nextGrade) {
      state.filterMine = nextGrade !== null && needsWideOption(nextGrade);
    }
    reconcileSelection();
    render();

    // 측정 숫자만 이 기기에 저장하고, 지난 측정과 비교한다.
    // 공유 링크로 연 화면('shared')은 조회 전용이라 자동 저장하지 않는다 — '이 결과 내 기록에 저장'을 눌렀을 때만 저장한다.
    if (shouldAutoSaveMeasurement(mode)) {
      const ok = applyStore(latest => addMeasurement(latest, {
        lengthMm: measurement.lengthMm,
        widthMm: measurement.widthMm,
        sex,
        gradeLabel: grade.label,
        gradeCode: grade.gradeCode,
        source: modeToSource(mode, measurement),
        weekLabel: snapshot.meta.weekLabel,
        edition: snapshot.meta.edition,
      }).data);
      if (ok) render();
    }
  },
  onSaveShared: () => {
    const { measurement, grade } = state;
    if (!measurement || !grade) return false;
    const ok = applyStore(latest => addMeasurement(latest, {
      lengthMm: measurement.lengthMm,
      widthMm: measurement.widthMm,
      sex: grade.sex,
      gradeLabel: grade.label,
      gradeCode: grade.gradeCode,
      source: 'shared',
      weekLabel: snapshot.meta.weekLabel,
      edition: snapshot.meta.edition,
    }).data);
    if (ok) render();
    return ok;
  },
});

// 첫 화면의 '데모 사진으로 바로 해보기' 버튼 — 누르면 데모를 시작하고 발 재기 결과로 착지한다.
qs(document, '[data-act="hero-demo"]').addEventListener('click', () => {
  measureView.startDemo();
  scrollToMeasureResult();
});

// 첫 화면의 '이 발견 한 줄 복사해 보내기' — 모바일이면 공유 창(Web Share), 아니면 클립보드 복사.
const shareFindingBtn = document.querySelector('[data-act="share-finding"]');
shareFindingBtn?.addEventListener('click', async () => {
  const out = qs(document, '[data-out="shareFinding"]');
  const lines = qsa(document, '.hero-finding .finding-line').map((node) => (node.textContent ?? '').replace(/\s+/g, ' ').trim());
  const text = buildFindingShareText(lines, SITE_URL);
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: FINDING_SHARE_TITLE, text });
      out.textContent = '공유 창을 열었어요.';
      return;
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') {
        out.textContent = '공유를 취소했어요.';
        return;
      }
      /* 공유가 안 되면 클립보드 복사로 이어 간다 */
    }
  }
  const ok = await copyToClipboard(text);
  out.textContent = ok
    ? '발견 한 줄을 복사했어요. 카톡 대화창에 붙여 넣어 보내 보세요.'
    : '복사가 막혔어요. 화면의 문장을 길게 눌러 복사해 주세요.';
});

mountInsight(qs(document, '#insight-root'), snapshot);
const reportRoot = qs(document, '#ai-report-root');
if (answerStatus(snapshot) === 'ok') mountAiReport(reportRoot, snapshot);
else reportRoot.textContent = 'AI별 비교에 필요한 답변과 집계를 확인할 수 없어요.';
mountBrandReport(qs(document, '#brand-report-root'), snapshot, {
  onSelectBrand: (brand) => {
    state.brandFilter = brand;
    render();
    scrollToBrandFilter();
  },
});
mountCompareTabs(qs(document, '#compare-root'));
// 지난주 변화 — data/에 쌓인 주간 스냅샷에서 지금 측정 주의 바로 전 주를 찾아 자동 비교한다.
if (weekPair) {
  const weekDiff = diffWeeks(weekPair.previous, snapshot);
  mountWeekDiff(qs(document, '#week-diff-root'), weekDiff);
  // 측정이 빠져 7일 간격이 아니면 '지난주'라고 부르지 않는다(7일이면 '지난주 변화').
  qs<HTMLButtonElement>(document, '[data-compare-tab="week"]').textContent = weekDiffTabText(weekDiff);
  qs(document, '#week-diff-root').setAttribute('aria-label', weekDiffOverline(weekDiff));
} else {
  mountWeekDiffUnavailable(qs(document, '#week-diff-root'), {
    edition: snapshot.meta.edition,
    weekStart: snapshot.meta.weekStart,
  });
}
mountUnspoken(qs(document, '#unspoken-root'), snapshot);
mountStatus(
  qs(document, '#status-root'),
  {
    edition: snapshot.meta.edition,
    weekLabel: snapshot.meta.weekLabel,
    weekStart: snapshot.meta.weekStart,
  },
  { connectionEl: qs(document, '[data-out="connectionStatus"]') },
);

// 첫 렌더 (측정 전: 전체 모델 목록 + 빈 매장 카드)
crossView.update({
  grade: null,
  filterMine: false,
  selectedId: state.selectedId,
  favorites: state.store.favorites,
  questionId: !activeModel() && activeQuestion() ? activeQuestion()!.id : null,
  modelSlug: activeModel()?.entitySlug ?? null,
  brand: state.brandFilter,
  widthKey: activeWidthDef()?.key ?? null,
});
storeView.update({ measurement: null, grade: null, model: null, alternate: null, sex: 'men' });
render();

// 공유 링크(?len=&width=&gender=&model=)로 열면 같은 측정값·등급·추천·매장 카드를 복원한다.
// 단, 수신자의 개인 이력(localStorage)에는 자동 저장하지 않는 조회 전용(shared) 모드다.
if (sharedResult) {
  if (sharedResult.modelSlug) {
    const sharedModel = snapshot.models.find((m) => m.entitySlug === sharedResult.modelSlug);
    if (sharedModel) {
      state.route = { ...state.route, modelSlug: sharedModel.entitySlug };
      state.selectedId = sharedModel.id;
      state.selectedByUser = true;
    } else {
      state.route = { ...state.route, modelSlug: null };
    }
  }
  measureView.applyShared({ lengthMm: sharedResult.lengthMm, widthMm: sharedResult.widthMm, sex: sharedResult.sex });
}

// 주소로 열린 모델 행으로 스크롤 (공유 링크로 열면 측정 결과 자리로)
const routedModel = activeModel();
if (routedModel && !sharedResult) {
  const row = document.getElementById(rowAnchorId(routedModel.entitySlug ?? routedModel.id));
  if (row) row.scrollIntoView({ block: 'center' });
}
if (sharedResult) {
  if (window.location.hash === '#cross') {
    // 첫 화면 '예시 결과 바로 보기' — 측정 결과가 아니라 걸러진 02 추천 목록으로 바로 내려간다.
    requestAnimationFrame(() => document.getElementById('cross')?.scrollIntoView({ block: 'start', behavior: 'instant' }));
  } else {
    scrollToMeasureResult();
  }
} else if (initialRoute.brandSlug || initialRoute.widthKey) {
  document.getElementById('cross')?.scrollIntoView({ block: 'start' });
}

export { mock, MOCK_LABEL };
