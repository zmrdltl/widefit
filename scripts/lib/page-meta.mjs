/**
 * 페이지 제목·설명·공유 문구 — 스냅샷에서 직접 계산한다.
 * 빌드 스크립트(write-seo-files·build-static-pages)와 앱(main.ts)이 같은 함수를 써서
 * index.html·정적 모델/질문 페이지·화면 제목이 같은 숫자와 문장을 쓰게 한다.
 */

export const SITE_URL = 'https://zmrdltl.github.io/widefit/';
export const ROOT_TITLE = '한치수 — 신용카드로 발볼 재고, 발볼 넓은 사이즈 있는 신발만 골라 줘요';

const RE_2E = /(^|[^a-z0-9])2e([^a-z0-9]|$)/i;
const RE_4E = /(^|[^a-z0-9])4e([^a-z0-9]|$)/i;
const RE_EXTRA = /extra\s*wide|엑스트라\s*와이드|아주\s*넓|슈퍼\s*와이드|super\s*wide/i;
const RE_WIDE = /와이드|wide/i;

/** 스냅샷 모델별 옵션 배열에서 정확한 2E·4E 라벨 유무를 센다. */
function flagsOf(options) {
  const list = Array.isArray(options) ? options : [];
  let has2E = false;
  let has4E = false;
  let hasOtherWide = false;
  for (const raw of list) {
    const s = String(raw ?? '').trim();
    if (!s) continue;
    // 정확한 2E·4E는 옵션 라벨에 2E·4E가 그대로 적힌 경우만 센다.
    // '와이드·엑스트라 와이드' 표기는 4E로 합치지 않고 otherWide로 따로 센다.
    const e4 = RE_4E.test(s);
    const e2 = RE_2E.test(s);
    if (e4) has4E = true;
    if (e2) has2E = true;
    if (!e2 && !e4 && (RE_WIDE.test(s) || RE_EXTRA.test(s))) hasOtherWide = true;
  }
  return { has2E, has4E, hasOtherWide };
}

/**
 * 스냅샷의 와이드 옵션 수치.
 *  - wideYes      : 와이드 옵션이 하나라도 있는 모델 수 (발볼 넓은 사이즈 옵션이 있는 모델)
 *  - exact2E      : 옵션 라벨에 정확히 2E가 있는 모델 수
 *  - exact4E      : 옵션 라벨에 정확히 4E가 있는 모델 수
 *  - union2E4E    : 2E 또는 4E가 있는 모델 수(중복 제거)
 *  - otherWide    : 2E·4E가 아니라 와이드·엑스트라 와이드 표기만 있는 모델 수
 */
export function wideOptionStats(snapshot) {
  const models = Array.isArray(snapshot?.models) ? snapshot.models : [];
  let wideYes = 0;
  let exact2E = 0;
  let exact4E = 0;
  let union2E4E = 0;
  let otherWide = 0;
  for (const m of models) {
    const options = (m?.wide?.options ?? []).map((o) => String(o ?? '').trim()).filter(Boolean);
    if (options.length === 0) continue;
    wideYes += 1;
    const f = flagsOf(options);
    if (f.has2E) exact2E += 1;
    if (f.has4E) exact4E += 1;
    if (f.has2E || f.has4E) union2E4E += 1;
    else otherWide += 1;
  }
  return { total: models.length, wideYes, exact2E, exact4E, union2E4E, otherWide };
}

function panelCount(snapshot) {
  const panel = Array.isArray(snapshot?.panel) ? snapshot.panel.length : 0;
  if (panel > 0) return panel;
  return snapshot?.models?.[0]?.aiTotal ?? 6;
}

/** 첫 화면·모든 페이지가 공유하는 대표 설명 문장. */
export function buildSiteDescription(snapshot) {
  const s = wideOptionStats(snapshot);
  const panel = panelCount(snapshot);
  return (
    `신용카드로 발볼을 재서 내 발볼 등급을 확인하고, AI ${panel}곳이 추천한 러닝화 ${s.total}개 중 ` +
    `발볼 넓은 사이즈 옵션이 있는 ${s.wideYes}개 모델(이 중 2E ${s.exact2E}개·4E ${s.exact4E}개, 중복 포함)만 골라 주는 무료 웹앱. ` +
    `매장 말하기 카드 문구 복사까지. 출처: GenRank.com`
  );
}

export function buildModelTitle(model) {
  return `${model.name} — 발볼 넓은 사이즈 확인 · 한치수`;
}

export function buildQuestionTitle(question) {
  return `${question.text} — AI 답변 살펴보기 · 한치수`;
}

const WIDE_TIER_LABEL = { manufacturer: '제조사 공식', third_party: '제3자 참고', none: '확인 못 함' };

export function wideTierOf(wide) {
  if (!wide?.verified) return 'none';
  return wide.sourceKind === 'third_party' ? 'third_party' : 'manufacturer';
}

function formatRange(minMm, maxMm) {
  const min = minMm ?? null;
  const max = maxMm ?? null;
  if (min != null && max != null) return `${min}–${max}mm`;
  if (max != null) return `${max}mm 이하`;
  if (min != null) return `${min}mm 이상`;
  return null;
}

export function sizeRangeLabel(wide) {
  const optionRanges = wide?.optionRanges ?? null;
  if (optionRanges) {
    const parts = [];
    for (const opt of (wide.options ?? []).filter((o) => String(o).trim().length > 0)) {
      const r = optionRanges[opt];
      if (!r) continue;
      const text = formatRange(r.minMm, r.maxMm);
      if (text) parts.push(`${String(opt).trim()} ${text}`);
    }
    if (parts.length > 0) return parts.join(' · ');
  }
  return formatRange(wide?.sizesMinMm, wide?.sizesMaxMm);
}

function wideDescriptionText(wide, mock) {
  const options = (wide?.options ?? []).map((o) => String(o).trim()).filter(Boolean);
  const tier = wideTierOf(wide);
  if (options.length > 0) {
    const range = sizeRangeLabel(wide);
    const tag = tier === 'third_party' ? '제3자 참고' : tier === 'none' ? '확인 못 함' : '제조사 공식';
    return `발볼 넓은 사이즈 ${options.join('·')}${range ? ` (${range})` : ''} (${tag})`;
  }
  if (mock) return '확인 못 함 (샘플)';
  return tier === 'manufacturer' ? '발볼 넓은 사이즈 없음' : '발볼 넓은 사이즈 확인 못 함';
}

export function buildModelDescription(model, snapshot) {
  const mock = snapshot?.meta?.mode === 'MOCK';
  const week = snapshot?.meta?.weekStart ?? '';
  return (
    `${model.name}(${model.brand}) — GenRank.com AI ${model.aiTotal}곳 중 ${model.aiCount}곳이 언급한 러닝화. ` +
    `${wideDescriptionText(model.wide, mock)}. 출처: GenRank.com ${week} 주 측정.`
  );
}

export function buildQuestionDescription(question) {
  return (
    `${question.text} — GenRank.com 질문 답변 ${question.responsesTotal}편 중 발볼 관련 언급 ${question.wideMentionResponses}편. ` +
    `이 질문에 나온 러닝화 모델과 발볼 넓은 사이즈를 한치수에서 봐요.`
  );
}

/** 근거 등급별 링크 문구 — none은 검증 근거가 아니라 참고 링크로 분리한다. */
export function evidenceLinkText(wide) {
  const tier = wideTierOf(wide);
  if (tier === 'manufacturer') return '제조사 공식 근거 보기';
  if (tier === 'third_party') return '판매처·리뷰 참고 링크 보기';
  return '미확인 · 참고 링크(검증 근거 아님)';
}

export function evidenceTierLabel(wide) {
  return WIDE_TIER_LABEL[wideTierOf(wide)];
}

/** 근거 링크 접속 상태 문구 — closed·blocked·timeout만 표시하고 정상(ok·없음)이면 null. */
const LINK_STATUS_LABEL = {
  closed: '스토어 운영 종료 안내',
  blocked: '접근 차단(403)',
  timeout: '응답 시간 초과',
};

export function evidenceLinkStatusLabel(wide) {
  const s = wide?.linkStatus;
  if (!s || s === 'ok') return null;
  const label = LINK_STATUS_LABEL[s];
  return label ? `링크 상태: ${label}` : null;
}

/** 근거 링크 하나가 직접 입증하는 범위 메모 — 예: '링크 입증 범위: 남성 4E만'. 없으면 null. */
export function evidenceScopeNote(wide) {
  const scope = typeof wide?.evidenceScope === 'string' ? wide.evidenceScope.trim() : '';
  return scope ? `링크 입증 범위: ${scope}` : null;
}

/** 링크 접속 상태별 모델 수 — normal(상태 표기 없음·정상 200) · closed · blocked · timeout */
export function evidenceLinkCounts(snapshot) {
  const out = { normal: 0, closed: 0, blocked: 0, timeout: 0 };
  for (const m of Array.isArray(snapshot?.models) ? snapshot.models : []) {
    const s = m?.wide?.linkStatus;
    if (s === 'closed' || s === 'blocked' || s === 'timeout') out[s] += 1;
    else out.normal += 1;
  }
  return out;
}

/** GenRank 모델·질문 링크가 최신 공개 페이지라는 것과 2026-52 고정 원문 링크가 없다는 안내. */
export const GENRANK_FIXED_SOURCE_NOTE = 'GenRank.com 링크는 현재 공개 페이지예요. 당시 스냅샷 기준 · 고정 원문 링크 미확보';
