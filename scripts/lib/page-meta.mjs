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

/**
 * 옵션·성별별 입증 등급 — 2026-12-28 분리.
 *  - official   : 클릭 가능한 최신 공식 링크가 그 성별·폭 옵션을 직접 입증
 *  - retailer   : 판매처·매물·리뷰·기사 참고(제조사 직접 입증 아님)
 *  - past_record: 과거 확인 기록 — 링크 종료 등으로 지금은 원문을 열 수 없음
 *  - unconfirmed: 원문 차단·확인 못 함
 * 옵션이 없다고 확인된 경우('none')까지 포함한 5단계가 모델 근거 등급이다.
 */
export const OPTION_TIER_LABELS = {
  official: '제조사 공식',
  retailer: '판매처 참고',
  past_record: '과거 확인 · 링크 종료',
  unconfirmed: '확인 못 함',
};

export const EVIDENCE_TIER_LABELS = {
  ...OPTION_TIER_LABELS,
  none: '발볼 넓은 사이즈 없음',
};

/** 집계 한 줄에 쓰는 짧은 등급 이름 */
export const EVIDENCE_COUNT_LABELS = {
  official: '제조사 공식',
  retailer: '판매처 참고',
  past_record: '과거 확인',
  unconfirmed: '확인 못 함',
  none: '없음',
};

function cleanOptions(wide) {
  return (Array.isArray(wide?.options) ? wide.options : []).map((o) => String(o ?? '').trim()).filter(Boolean);
}

/** 이 등급에 맞는 옵션을 우선순위대로 고른다 (recommend.ts optionCandidates와 같은 순서). */
export function matchedOptionsForGrade(options, grade) {
  const clean = (Array.isArray(options) ? options : []).map((o) => String(o ?? '').trim()).filter(Boolean);
  const pick = (re, excludeExtra = false) => clean.filter((o) => re.test(o) && !(excludeExtra && RE_EXTRA.test(o)));
  const groups = grade === 'extraWide'
    ? [pick(RE_4E), pick(RE_EXTRA)]
    : [pick(RE_2E), pick(RE_WIDE, true), pick(RE_4E), pick(RE_EXTRA)];
  const ordered = [];
  for (const group of groups) for (const o of group) if (!ordered.includes(o)) ordered.push(o);
  return ordered;
}

function validOptionTier(t) {
  return t === 'official' || t === 'retailer' || t === 'past_record' || t === 'unconfirmed' ? t : null;
}

/** optionTier가 없는 샘플(mock)·구데이터 폴백 — 예전 verified/sourceKind/linkStatus에서 계산한다. */
function legacyOptionTier(wide) {
  if (!wide?.verified) return 'unconfirmed';
  if (wide.linkStatus === 'blocked' || wide.linkStatus === 'timeout') return 'unconfirmed';
  if (wide.linkStatus === 'closed') return 'past_record';
  if (wide.sourceKind === 'third_party') return 'retailer';
  return 'official';
}

/** 옵션 하나·성별 하나의 입증 등급. 옵션은 있는데 그 성별 입증이 없으면 'unconfirmed'.
 *  optionEvidence[옵션][성별].tier를 먼저 보고, 없으면 옛 optionTier·verified/sourceKind로 계산한다. */
export function optionTierOf(wide, option, sex = 'men') {
  const key = String(option ?? '').trim();
  const evidence = wide && typeof wide.optionEvidence === 'object' && wide.optionEvidence && !Array.isArray(wide.optionEvidence) ? wide.optionEvidence : null;
  if (evidence && key) {
    const bySex = evidence[key];
    if (bySex && typeof bySex === 'object') {
      const record = bySex[sex];
      if (record && typeof record === 'object') return validOptionTier(record.tier) ?? 'unconfirmed';
    }
    return 'unconfirmed';
  }
  const map = wide && typeof wide.optionTier === 'object' && wide.optionTier && !Array.isArray(wide.optionTier) ? wide.optionTier : null;
  if (map && key) {
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      const entry = map[key];
      if (entry && typeof entry === 'object') return validOptionTier(entry[sex]) ?? 'unconfirmed';
      return 'unconfirmed';
    }
    return 'unconfirmed';
  }
  return legacyOptionTier(wide);
}

/** 옵션이 비어 있을 때의 판정 — 'none'이면 제조사 공식으로 없음 확인, 'unconfirmed'면 차단·미확인. */
export function absenceTierOf(wide) {
  if (!wide?.verified) return 'unconfirmed';
  if (wide.linkStatus === 'blocked' || wide.linkStatus === 'timeout') return 'unconfirmed';
  if (wide.linkStatus === 'closed') return 'past_record';
  if (wide.sourceKind === 'third_party') return 'unconfirmed';
  return 'none';
}

/**
 * 이 성별·등급(기본 'wide' = 2E) 기준 모델의 대표 입증 등급.
 * 옵션이 있으면 이 등급에 맞는 첫 옵션(2E → 와이드 → 4E → 엑스트라 와이드)의 성별 등급,
 * 옵션이 아예 없으면 absenceTierOf('none' = 제조사 공식으로 발볼 넓은 사이즈 없음 확인).
 */
export function footEvidenceTier(wide, sex = 'men', grade = 'wide') {
  const options = cleanOptions(wide);
  if (options.length === 0) return absenceTierOf(wide);
  const matched = matchedOptionsForGrade(options, grade);
  if (matched.length === 0) return 'unconfirmed';
  return optionTierOf(wide, matched[0], sex);
}

/**
 * 한 성별·등급 기준 모델 근거 버킷 — 합이 전체 모델 수와 같다.
 *  official · retailer · past_record · unconfirmed : 이 등급에 맞는 옵션이 있을 때 그 옵션의 입증 등급
 *  none      : 발볼 넓은 사이즈가 없다고 제조사 공식으로 확인됨
 *  otherWide : 다른 폭 옵션은 있으나 이 등급에 맞는 옵션은 없음
 */
export function evidenceCountsForGrade(models, sex = 'men', grade = 'wide') {
  const counts = { official: 0, retailer: 0, past_record: 0, unconfirmed: 0, none: 0, otherWide: 0 };
  for (const m of Array.isArray(models) ? models : []) {
    const wide = m?.wide ?? m;
    const options = cleanOptions(wide);
    const matched = options.length > 0 ? matchedOptionsForGrade(options, grade) : [];
    if (matched.length > 0) {
      counts[optionTierOf(wide, matched[0], sex)] += 1;
    } else if (options.length > 0) {
      counts.otherWide += 1;
    } else {
      const t = absenceTierOf(wide);
      if (t === 'none') counts.none += 1;
      else counts[t] += 1;
    }
  }
  return counts;
}

/** 옵션 하나·성별 하나의 표시 문구 — 예: '2E 판매처 참고 · 4E 제조사 공식' (한 등급이면 등급 이름만). */
export function optionTierPhrase(wide, sex = 'men') {
  const options = cleanOptions(wide);
  if (options.length === 0) return null;
  const entries = options.map((option) => ({ option, tier: optionTierOf(wide, option, sex) }));
  const tiers = [...new Set(entries.map((e) => e.tier))];
  if (tiers.length === 1) return OPTION_TIER_LABELS[tiers[0]];
  return entries.map((e) => `${e.option} ${OPTION_TIER_LABELS[e.tier]}`).join(' · ');
}

/** 옵션이 없는 모델의 한 줄 라벨 — 차단(403)은 '확인 못 함 (링크 차단 403)'으로 구분한다. */
export function absenceLabelOf(wide) {
  const tier = absenceTierOf(wide);
  if (tier === 'none') return '발볼 넓은 사이즈 없음';
  if (tier === 'past_record') return '과거 확인 · 링크 종료';
  if (wide?.linkStatus === 'blocked') return '확인 못 함 (링크 차단 403)';
  return '확인 못 함';
}

/** '발볼 넓은 사이즈: …' 뒤에 붙는 옵션 없는 모델의 값 — 없음 확인은 '없음 (제조사 공식)'. */
export function absenceValueOf(wide) {
  const tier = absenceTierOf(wide);
  if (tier === 'none') return '없음 (제조사 공식)';
  return absenceLabelOf(wide);
}

/** 직접 입증 링크가 없는 옵션에 보여 주는 문구 — 다른 옵션·성별 링크로 대신하지 않는다. */
export const EVIDENCE_MISSING_DIRECT_LINK_TEXT = '참고 근거 원문 미확인';

const UNAVAILABLE_LINK_STATUSES = new Set(['closed', 'blocked', 'timeout']);

function cleanText(value) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function validLinkStatus(value) {
  return value === 'ok' || value === 'closed' || value === 'blocked' || value === 'timeout' ? value : null;
}

function normalizeEvidenceReference(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const url = cleanText(raw.url);
  const label = cleanText(raw.label);
  const option = cleanText(raw.option);
  const sex = raw.sex === 'men' || raw.sex === 'women' ? raw.sex : null;
  if (!url || !label || !option || !sex) return null;
  return {
    url,
    label,
    option,
    sex,
    tier: validOptionTier(raw.tier),
    sku: cleanText(raw.sku),
    checkedAt: cleanText(raw.checkedAt),
    linkStatus: validLinkStatus(raw.linkStatus),
  };
}

/**
 * 옵션 하나·성별 하나의 근거 레코드 — 링크 이름과 실제 이동 대상을 같은 레코드에서 읽는다(단일 출처).
 * optionEvidence가 있으면 그 레코드만 쓰고, 직접 링크(url)가 없으면 모델의 다른 링크로 대신하지 않는다.
 * optionEvidence가 없는 샘플·구데이터만 모델 단위 sourceUrl/optionTier로 폴백한다.
 */
export function resolveOptionEvidence(wide, option, sex = 'men') {
  const key = String(option ?? '').trim();
  const s = sex === 'women' ? 'women' : 'men';
  const evidence = wide && typeof wide.optionEvidence === 'object' && wide.optionEvidence && !Array.isArray(wide.optionEvidence) ? wide.optionEvidence : null;
  const raw = evidence && key && evidence[key] && typeof evidence[key] === 'object' ? evidence[key][s] : null;
  if (raw && typeof raw === 'object') {
    const tier = validOptionTier(raw.tier) ?? 'unconfirmed';
    const url = cleanText(raw.url);
    const linkStatus = validLinkStatus(raw.linkStatus) ?? (url ? 'ok' : null);
    const reference = normalizeEvidenceReference(raw.reference);
    return {
      option: key,
      sex: s,
      tier,
      url,
      label: cleanText(raw.label),
      sku: cleanText(raw.sku),
      checkedAt: cleanText(raw.checkedAt) ?? cleanText(wide?.checkedAt),
      linkStatus,
      note: cleanText(raw.note),
      reference: reference && reference.url !== url ? reference : null,
      fromOptionEvidence: true,
      unavailable: tier === 'past_record' || (linkStatus !== null && UNAVAILABLE_LINK_STATUSES.has(linkStatus)),
    };
  }
  if (evidence) {
    // optionEvidence가 있는데 이 옵션·성별 레코드가 없으면 그 성별·폭은 입증되지 않았다.
    const tier = optionTierOf(wide, key, s);
    return {
      option: key,
      sex: s,
      tier,
      url: null,
      label: null,
      sku: null,
      checkedAt: cleanText(wide?.checkedAt),
      linkStatus: null,
      note: null,
      reference: null,
      fromOptionEvidence: false,
      unavailable: tier === 'past_record',
    };
  }
  // 옛 데이터·샘플 폴백 — 모델 단위 sourceUrl을 그 옵션의 링크로 본다.
  const tier = optionTierOf(wide, key, s);
  const url = cleanText(wide?.sourceUrl);
  const linkStatus = validLinkStatus(wide?.linkStatus) ?? (url ? 'ok' : null);
  return {
    option: key,
    sex: s,
    tier,
    url,
    label: null,
    sku: null,
    checkedAt: cleanText(wide?.checkedAt),
    linkStatus,
    note: cleanText(wide?.note),
    reference: null,
    fromOptionEvidence: false,
    unavailable: tier === 'past_record' || (linkStatus !== null && UNAVAILABLE_LINK_STATUSES.has(linkStatus)),
  };
}

/** 등급(2E→와이드→4E→엑스트라 와이드 우선순위)에 맞는 옵션의 근거 레코드를 고른다. 옵션이 없으면 null. */
export function resolveEvidenceForGrade(wide, sex = 'men', grade = 'wide') {
  const options = cleanOptions(wide);
  if (options.length === 0) return null;
  const matched = matchedOptionsForGrade(options, grade);
  if (matched.length === 0) return null;
  return resolveOptionEvidence(wide, matched[0], sex);
}

function defaultLinkTextForTier(tier) {
  if (tier === 'official' || tier === 'none') return '제조사 공식 근거 보기';
  if (tier === 'retailer') return '판매처 참고 링크 보기';
  if (tier === 'past_record') return '과거 확인 기록 링크 보기';
  return '미확인 · 참고 링크(검증 근거 아님)';
}

/** 레코드의 실제 링크 이름. 직접 링크가 없으면 '참고 근거 원문 미확인'. */
export function evidenceRecordLinkText(record) {
  if (!record) return null;
  if (record.url) return record.label || defaultLinkTextForTier(record.tier);
  return EVIDENCE_MISSING_DIRECT_LINK_TEXT;
}

/** 다른 옵션·성별 링크를 보조로 보여 줄 때의 이름 — 예: '다른 옵션 참고: 여성 와이드 공식몰'. */
export function evidenceReferenceText(reference) {
  return reference && reference.label ? `다른 옵션 참고: ${reference.label}` : null;
}

/** 근거 레코드의 한 줄 메타 — 등급 · 품번 · 확인일. */
export function evidenceRecordMetaText(record) {
  if (!record) return '';
  const parts = [OPTION_TIER_LABELS[record.tier] ?? '확인 못 함'];
  if (record.sku) parts.push(`품번 ${record.sku}`);
  if (record.checkedAt) parts.push(`확인일 ${record.checkedAt}`);
  return parts.join(' · ');
}

/** 과거 기록·접근 불가 레코드의 재고 안내 — 확인 범위 안 표시와 분리해 '실제 재고 미확인'을 밝힌다. */
export function evidenceAvailabilityNote(record, requestedSizeMm = null) {
  if (!record || !record.unavailable) return null;
  return requestedSizeMm != null
    ? `과거 기록상 ${requestedSizeMm}mm 포함(실제 재고 미확인)`
    : '과거 기록상 확인(실제 재고 미확인)';
}

/**
 * 모델 하나의 근거 표시 묶음 — 교차표 행·모델 상세·정적 모델 페이지·매장 카드가 같은 레코드를 읽는다.
 * 옵션이 있으면 resolveEvidenceForGrade() 결과를, 없으면 옛 부재 판정(sourceKind·linkStatus)을 쓴다.
 */
export function evidenceViewOf(wide, sex = 'men', grade = 'wide') {
  const record = resolveEvidenceForGrade(wide, sex, grade);
  if (record) {
    return {
      hasRecord: true,
      tier: record.tier,
      tierLabel: OPTION_TIER_LABELS[record.tier] ?? '확인 못 함',
      link: record.url ? { url: record.url, text: evidenceRecordLinkText(record), label: record.label } : null,
      missingText: record.url ? null : EVIDENCE_MISSING_DIRECT_LINK_TEXT,
      reference: record.reference ? { url: record.reference.url, text: evidenceReferenceText(record.reference), label: record.reference.label } : null,
      metaText: evidenceRecordMetaText(record),
      availability: evidenceAvailabilityNote(record),
      statusLine: evidenceLinkStatusLabel(record),
      scopeLine: evidenceScopeNote(wide),
      unconfirmedNote: record.tier === 'unconfirmed' ? '검증 근거가 아니라 참고 링크예요.' : null,
      record,
    };
  }
  const tier = footEvidenceTier(wide, sex, grade);
  const tierLabel = tier === 'none' ? '제조사 공식' : OPTION_TIER_LABELS[tier];
  const sourceUrl = cleanText(wide?.sourceUrl);
  const absence = absenceTierOf(wide);
  return {
    hasRecord: false,
    tier,
    tierLabel,
    link: sourceUrl ? { url: sourceUrl, text: defaultLinkTextForTier(tier), label: null } : null,
    missingText: sourceUrl ? null : '근거 링크 없음',
    reference: null,
    metaText: `${tierLabel}${wide?.checkedAt ? ` · 확인일 ${wide.checkedAt}` : ''}`,
    availability: absence === 'past_record' ? '과거 기록상 확인(실제 재고 미확인)' : null,
    statusLine: evidenceLinkStatusLabel(wide),
    scopeLine: evidenceScopeNote(wide),
    unconfirmedNote: tier === 'unconfirmed' ? '검증 근거가 아니라 참고 링크예요.' : null,
    record: null,
  };
}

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
  // 근거 등급 5버킷(남성·넓음 기준) — 단일 집계 함수 evidenceCountsForGrade 결과를 그대로 싣는다.
  const ev = evidenceCountsForGrade(models, 'men', 'wide');
  return {
    total: models.length,
    wideYes,
    exact2E,
    exact4E,
    union2E4E,
    otherWide,
    official: ev.official,
    retailer: ev.retailer,
    pastRecord: ev.past_record,
    unconfirmed: ev.unconfirmed,
    none: ev.none,
    otherGradeWide: ev.otherWide,
  };
}

/** 한 줄 근거 집계 문장 — 예: '제조사 공식 5개 · 판매처 참고 7개 · 과거 확인 1개 · 확인 못 함 10개 · 없음 5개' */
export function evidenceCountsLine(ev) {
  return `제조사 공식 ${ev.official}개 · 판매처 참고 ${ev.retailer}개 · 과거 확인 ${ev.past_record}개 · 확인 못 함 ${ev.unconfirmed}개 · 없음 ${ev.none}개`;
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
    `발볼 넓은 사이즈 옵션이 있는 ${s.wideYes}개 모델(제조사 공식 ${s.official}개·판매처 참고 ${s.retailer}개·과거 확인 ${s.pastRecord}개, ` +
    `이 중 2E ${s.exact2E}개·4E ${s.exact4E}개 중복 포함)만 골라 주는 무료 웹앱. ` +
    `매장 말하기 카드 문구 복사까지. 출처: GenRank.com`
  );
}

export function buildModelTitle(model) {
  return `${model.name} — 발볼 넓은 사이즈 확인 · 한치수`;
}

export function buildQuestionTitle(question) {
  return `${question.text} — AI 답변 살펴보기 · 한치수`;
}

/** 모델 대표 근거 등급 — 옵션·성별 입증 등급(optionTier)을 먼저 보고, 없으면 옛 필드로 계산한다. */
export function wideTierOf(wide, sex = 'men', grade = 'wide') {
  return footEvidenceTier(wide, sex, grade);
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
  const options = cleanOptions(wide);
  if (options.length > 0) {
    const range = sizeRangeLabel(wide);
    const entries = options.map((option) => ({ option, tier: optionTierOf(wide, option, 'men') }));
    const tiers = [...new Set(entries.map((e) => e.tier))];
    if (tiers.length === 1) {
      return `발볼 넓은 사이즈 ${options.join('·')}${range ? ` (${range})` : ''} (${OPTION_TIER_LABELS[tiers[0]]})`;
    }
    const parts = entries.map((e) => `${e.option} ${OPTION_TIER_LABELS[e.tier]}`).join(' · ');
    return `발볼 넓은 사이즈 ${parts}${range ? ` (${range})` : ''}`;
  }
  if (mock) return '확인 못 함 (샘플)';
  return absenceLabelOf(wide);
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

/** 근거 등급별 링크 문구 — 옵션 모델은 같은 옵션·성별 레코드의 실제 링크 이름을 쓴다. */
export function evidenceLinkText(wide, sex = 'men', grade = 'wide') {
  const record = resolveEvidenceForGrade(wide, sex, grade);
  if (record) return evidenceRecordLinkText(record);
  const tier = wideTierOf(wide, sex, grade);
  return defaultLinkTextForTier(tier);
}

export function evidenceTierLabel(wide, sex = 'men', grade = 'wide') {
  const tier = wideTierOf(wide, sex, grade);
  return tier === 'none' ? '제조사 공식' : OPTION_TIER_LABELS[tier];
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
  return label ? `현재 링크 상태: ${label}` : null;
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

/** GenRank.com 러닝화 및 러닝 장비 카테고리 공개 페이지 — 데이터 카드 출처 링크·랜딩 페이지가 함께 쓴다. */
export const GENRANK_RUNNING_CATEGORY_URL = 'https://www.genrank.com/ko-kr/c/products-sports-running';

/**
 * 영문 브랜드 예상 주소(/brand/nike/ 등) → 실제 한글 브랜드 페이지 slug.
 * 정적 빌드는 이 별칭 주소에 안내 리다이렉트 HTML을 만들어 404를 막고, sitemap에는 대표 주소만 넣는다.
 */
export const BRAND_ALIASES = {
  nike: '나이키',
  hoka: '호카',
  'new-balance': '뉴발란스',
  adidas: '아디다스',
};

// ── 브랜드별 발볼 넓은 사이즈 비교 (표본 28개 안 · 남성 2E 기준) ─────────────

/** 브랜드 이름 → 주소용 slug. 한글 브랜드는 그대로 쓰고, 영문 브랜드는 소문자·공백을 하이픈으로 바꾼다. */
export function brandSlug(brand) {
  return String(brand ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
}

/** 브랜드 한 곳의 정적 페이지 주소(/widefit/brand/<slug>/). */
export function brandPageUrl(slug) {
  return `${SITE_URL}brand/${encodeURIComponent(slug)}/`;
}

/** 브랜드별 집계 — 그 브랜드 모델 수(분모), 남성 2E 기준 발볼 넓은 사이즈 확인 수(분자)·비율·근거 등급.
 *  확인 수 = 제조사 공식 + 판매처 참고 + 과거 확인. 확인 못 함과 없음은 분모에만 들어간다. */
export function brandWideStats(snapshot) {
  const models = Array.isArray(snapshot?.models) ? snapshot.models : [];
  const groups = new Map();
  for (const m of models) {
    const brand = String(m?.brand ?? '').trim() || '브랜드 미상';
    if (!groups.has(brand)) groups.set(brand, []);
    groups.get(brand).push(m);
  }
  const rows = [];
  for (const [brand, list] of groups) {
    const c = evidenceCountsForGrade(list, 'men', 'wide');
    const confirmed = c.official + c.retailer + c.past_record;
    rows.push({
      brand,
      slug: brandSlug(brand),
      total: list.length,
      confirmed,
      pct: list.length > 0 ? Math.round((confirmed / list.length) * 100) : 0,
      official: c.official,
      retailer: c.retailer,
      pastRecord: c.past_record,
      unconfirmed: c.unconfirmed,
      none: c.none,
      otherWide: c.otherWide,
      /** 모델이 2개 이상인 브랜드만 비교·전용 페이지 대상으로 삼는다(1개 표본은 일반화 금지). */
      major: list.length >= 2,
      models: list,
    });
  }
  rows.sort(
    (a, b) =>
      b.pct - a.pct || b.confirmed - a.confirmed || b.total - a.total || a.brand.localeCompare(b.brand, 'ko'),
  );
  return rows;
}

/** 주요 브랜드(모델 2개 이상)만 — 브랜드 전용 정적 페이지·sitemap 대상. */
export function majorBrandRows(snapshot) {
  return brandWideStats(snapshot).filter((r) => r.major);
}

export function buildBrandTitle(row) {
  return `${row.brand} 러닝화 발볼 넓은 사이즈 — ${row.total}개 중 ${row.confirmed}개 확인 · 한치수`;
}

export function buildBrandDescription(row, snapshot) {
  const panel = panelCount(snapshot);
  return (
    `${row.brand} 러닝화 ${row.total}개 중 남성 2E 기준 발볼 넓은 사이즈가 확인된 모델은 ${row.confirmed}개(${row.pct}%)예요. ` +
    `제조사 공식 ${row.official}개·판매처 참고 ${row.retailer}개·과거 확인 ${row.pastRecord}개·확인 못 함 ${row.unconfirmed}개·없음 ${row.none}개. ` +
    `GenRank.com AI ${panel}곳 추천 모델 안에서 집계한 표본이에요. 출처: GenRank.com`
  );
}

// ── 발볼 등급(2E·4E) 정적 랜딩 페이지 ─────────────────────────────

/** 2E(넓음)는 앱의 '넓음(2E)' 기준 그대로, 4E(아주 넓음)는 4E·엑스트라 와이드 옵션 기준. */
export const WIDTH_LANDING_PAGES = [
  { key: '2e', grade: 'wide', code: '2E', name: '넓음' },
  { key: '4e', grade: 'extraWide', code: '4E', name: '아주 넓음' },
];

export function widthPageUrl(key) {
  return `${SITE_URL}width/${key}/`;
}

export function widthDefByKey(key) {
  return WIDTH_LANDING_PAGES.find((d) => d.key === key) ?? null;
}

/** 성별·등급 기준으로 발볼 넓은 사이즈가 확인된 모델 목록 — 앱 fitsFoot과 같은 기준(입증 등급 unconfirmed는 뺀다). */
export function modelsForGrade(models, sex = 'men', grade = 'wide') {
  const out = [];
  for (const m of Array.isArray(models) ? models : []) {
    const options = cleanOptions(m?.wide);
    if (options.length === 0) continue;
    const matched = matchedOptionsForGrade(options, grade);
    if (matched.length === 0) continue;
    if (optionTierOf(m.wide, matched[0], sex) === 'unconfirmed') continue;
    out.push(m);
  }
  return out;
}

export function buildWidthTitle(def, count) {
  return `${def.code}(${def.name}) 러닝화 ${count}개 — 발볼 넓은 사이즈가 확인된 모델 · 한치수`;
}

export function buildWidthDescription(def, count, snapshot) {
  const panel = panelCount(snapshot);
  const total = Array.isArray(snapshot?.models) ? snapshot.models.length : 0;
  return (
    `GenRank.com AI ${panel}곳이 추천한 러닝화 ${total}개 중 남성 ${def.code}(${def.name}) 기준 발볼 넓은 사이즈가 확인된 모델 ${count}개를 모았어요. ` +
    `모델별 옵션·근거 등급·사이즈 범위를 나란히 보고, 신용카드로 내 발볼을 재서 걸러 보세요. 출처: GenRank.com`
  );
}
