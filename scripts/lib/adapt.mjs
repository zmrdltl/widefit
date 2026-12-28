/**
 * GenRank API v2 응답(docs.md 스펙) → 한치수 스냅샷 스키마(types.ts) 변환.
 *
 * 입력은 docs.md의 QuestionResultsResponse 형태(2026-12-25 실호출로 필드 확인):
 *   { meta:{...}, question:{id,slug,text,status,...}, week_start, methodology_version,
 *     models:[{model_id,name,provider,weight}],
 *     responses:[{model_id,response_text,entities:[{id,slug,name,rank,role}],citations:[{url,domain,title,type,status}],status}],
 *     cells_4w:{from_week,to_week,cells:[...]}, entities:[...] }
 *
 * 실제 호출 없이도 단위 테스트할 수 있게 순수 함수로 둔다.
 */

import { GENRANK_SITE_URL } from './genrank-client.mjs';

/** 답 원문이 '발볼·와이드·2E/4E'를 말하고 있는지 (넓은 의미). */
const WIDE_RE = /발볼|와이드|엑스트라\s*와이드|extra\s*wide|(^|[^a-z0-9])[24]e([^a-z0-9]|$)/i;
/** 폭 표기(2E / 4E)까지 구체적으로 말했는지. */
const GRADE_RE = /(^|[^a-z0-9])[24]e([^a-z0-9]|$)/i;
/** 러닝화가 아닌 장비 질문(러닝 벨트 등) — 신발 통계에서 뺀다. */
const GEAR_RE = /벨트|양말|모자|장갑|물통|조끼|시계|이어폰|헤드램프/;
/** 와이드 전용 모델명(엔티티 이름에 폭 표기가 들어간 것). */
const WIDE_NAMED_RE = /와이드|wide|(^|[^a-z0-9])[24]e([^a-z0-9]|$)/i;

/**
 * 발볼 옵션 확인표(data/wide-options.json)에 아직 없는 새 모델의 브랜드 이름을
 * 모델 이름 앞부분에서만 읽어 브랜드별 비교·목록이 '브랜드 미상'으로 뭉치지 않게 한다.
 * 확인표에 brand가 있으면 그 값을 먼저 쓰고, 없을 때만 이 함수를 쓴다.
 */
const BRAND_NAME_PATTERNS = [
  [/^(?:아식스|asics)(?=\s|$)/i, 'ASICS'],
  [/^(?:나이키|nike)(?=\s|$)/i, '나이키'],
  [/^(?:아디다스|adidas)(?=\s|$)/i, '아디다스'],
  [/^(?:뉴발란스|new balance)(?=\s|$)/i, '뉴발란스'],
  [/^(?:호카|hoka)(?=\s|$)/i, '호카'],
  [/^(?:리복|reebok)(?=\s|$)/i, '리복'],
  [/^(?:브룩스|brooks)(?=\s|$)/i, '브룩스'],
  [/^(?:미즈노|mizuno)(?=\s|$)/i, '미즈노'],
  [/^(?:노스랜드)(?=\s|$)/, '노스랜드'],
  [/^(?:온|on)(?=\s)/i, '온'],
];

export function inferBrandFromName(name) {
  const s = String(name ?? '').trim();
  for (const [re, brand] of BRAND_NAME_PATTERNS) {
    if (re.test(s)) return brand;
  }
  return '';
}

/**
 * 답 원문에서 화면에 보여 줄 발췌(요약이 아니라 원문 일부)를 뽑는다.
 * - 마크다운 장식(**·##·링크·URL)을 걷어내고
 * - 2E·4E 표기(GRADE) → 발볼·넓은 사이즈(WIDE) → 첫 문장 순으로 그 말이 나온 문장을 고른다.
 * - 문장이 maxLen을 넘으면 그 말 주변만 잘라 앞뒤를 말줄임표로 표시한다.
 */
export function excerptOf(text, maxLen = 120) {
  const cleaned = String(text ?? '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/[*`]+/g, '')
    .replace(/\[\d+(?:,\s*\d+)*\][ \t]*/g, '')
    .replace(/^\s*(?:[-+•]|\d+[.)])\s+/gm, '')
    .replace(/\s*[-—]{3,}\s*/g, ' ')
    .replace(/^[\s\p{Extended_Pictographic}\uFE0F·•-]+/u, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const pick = (re) => {
    const m = new RegExp(re.source, re.flags.replace('g', '')).exec(cleaned);
    return m ? m.index : -1;
  };
  let at = pick(GRADE_RE);
  if (at < 0) at = pick(WIDE_RE);
  let segment;
  let rel = 0;
  if (at < 0) {
    // 언급이 없으면 첫 문장을 그대로 쓴다.
    const firstEnd = /[.?!。](?:\s|$)/.exec(cleaned);
    segment = firstEnd ? cleaned.slice(0, firstEnd.index + 1).trim() : cleaned;
  } else {
    // 이 말이 들어간 문장만 고른다.
    const before = cleaned.slice(0, at);
    const startAt = (sep) => {
      const i = before.lastIndexOf(sep);
      return i >= 0 ? i + sep.length : 0;
    };
    const start = Math.max(startAt('. '), startAt('? '), startAt('! '), startAt('。'), startAt('\n'), 0);
    const rest = cleaned.slice(at);
    const ends = ['. ', '? ', '! ', '。', '\n']
      .map((sep) => rest.indexOf(sep))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b);
    const end = ends.length > 0 ? at + ends[0] + 1 : cleaned.length;
    segment = cleaned.slice(start, end).trim();
    rel = Math.max(0, at - start);
  }
  if (segment.length <= maxLen) return segment;
  if (at < 0) return `${segment.slice(0, maxLen - 1).trimEnd()}…`;
  const localStart = Math.max(0, rel - Math.floor(maxLen / 2));
  const cut = segment.slice(localStart, localStart + maxLen - 1).trim();
  const prefix = localStart > 0 ? '…' : '';
  const suffix = localStart + maxLen - 1 < segment.length ? '…' : '';
  return `${prefix}${cut}${suffix}`;
}

export function mentionsWide(text) {
  return WIDE_RE.test(String(text ?? ''));
}

export function mentionsWideGrade(text) {
  return GRADE_RE.test(String(text ?? ''));
}

export function questionPublicUrl(slug) {
  return `${GENRANK_SITE_URL}/ko-kr/q/${encodeURIComponent(slug)}`;
}

export function entityPublicUrl(slug) {
  return `${GENRANK_SITE_URL}/ko-kr/e/${encodeURIComponent(slug)}`;
}

export function categoryPublicUrl(key) {
  return `${GENRANK_SITE_URL}/ko-kr/c/${encodeURIComponent(key)}`;
}

/** "2026-12-20" → "2026년 12월 20일 주" */
export function weekLabelFromStart(weekStart) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(weekStart));
  if (!m) return String(weekStart);
  return `${Number(m[1])}년 ${Number(m[2])}월 ${Number(m[3])}일 주`;
}

function toUtcDate(weekStart) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(weekStart));
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

/**
 * 편집 주 라벨. "1월 1일이 속한 주(일요일 시작)"를 1주로 세어 +1씩.
 * 예) 2026-12-20 → "2026-52주". 연말·연초 경계 주(2027-01-03)의 공식 표기는 추가 확인 필요 —
 * 화면에는 날짜 라벨(weekLabel: "2026년 12월 20일 주")을 함께 표시한다.
 */
export function editionLabelFromStart(weekStart) {
  const d = toUtcDate(weekStart);
  if (!d) return String(weekStart);
  const year = d.getUTCFullYear();
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const jan1Dow = jan1.getUTCDay();
  const week1Start = new Date(jan1.getTime() - jan1Dow * 86_400_000);
  const weekIndex = Math.round((d.getTime() - week1Start.getTime()) / (7 * 86_400_000)) + 1;
  return `${year}-${weekIndex}주`;
}

function okResponsesOf(result) {
  const responses = Array.isArray(result?.responses) ? result.responses : [];
  return responses.filter(
    (r) => r && r.status !== 'failed' && typeof r.response_text === 'string' && r.response_text.trim().length > 0,
  );
}

const SOURCE_KINDS = new Set(['manufacturer', 'third_party', 'none']);
const LINK_STATUSES = new Set(['ok', 'closed', 'blocked', 'timeout']);
const OPTION_TIERS = new Set(['official', 'retailer', 'past_record', 'unconfirmed']);

/**
 * 옵션·성별별 입증 등급(optionTier)을 정리한다.
 * wide-options.json의 예) { "2E": { "men": "official" }, "4E": { "men": "retailer", "women": "official" } }
 * 알 수 없는 등급 값·빈 성별은 버리고, 남은 항목이 없으면 null.
 */
function normalizeOptionTier(record) {
  const raw = record?.optionTier;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  /** @type {Record<string, {men?: string, women?: string}>} */
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    const name = String(key).trim();
    if (!name || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    const entry = {};
    for (const sex of ['men', 'women']) {
      if (OPTION_TIERS.has(value[sex])) entry[sex] = value[sex];
    }
    if (Object.keys(entry).length > 0) out[name] = entry;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * 옵션·성별별 근거 레코드(optionEvidence)를 정리한다.
 * wide-options.json의 예) { "2E": { "men": { url, label, sku, checkedAt, linkStatus, tier, note, reference } } }
 * 링크 이름·품번·확인일·접속 상태·등급·메모를 한 레코드로 묶고, 모르는 값은 버린다.
 */
function normalizeOptionEvidenceReference(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const url = typeof raw.url === 'string' && raw.url.trim().length > 0 ? raw.url.trim() : null;
  const label = typeof raw.label === 'string' && raw.label.trim().length > 0 ? raw.label.trim() : null;
  const option = typeof raw.option === 'string' && raw.option.trim().length > 0 ? raw.option.trim() : null;
  const sex = raw.sex === 'men' || raw.sex === 'women' ? raw.sex : null;
  if (!url || !label || !option || !sex) return null;
  return {
    url,
    label,
    option,
    sex,
    tier: OPTION_TIERS.has(raw.tier) ? raw.tier : null,
    sku: typeof raw.sku === 'string' && raw.sku.trim().length > 0 ? raw.sku.trim() : null,
    checkedAt: typeof raw.checkedAt === 'string' && raw.checkedAt.trim().length > 0 ? raw.checkedAt.trim() : null,
    linkStatus: LINK_STATUSES.has(raw.linkStatus) ? raw.linkStatus : null,
  };
}

function normalizeOptionEvidence(record) {
  const raw = record?.optionEvidence;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  /** @type {Record<string, any>} */
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    const option = String(key).trim();
    if (!option || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    /** @type {Record<string, any>} */
    const bySex = {};
    for (const sex of ['men', 'women']) {
      const entry = value[sex];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      if (!OPTION_TIERS.has(entry.tier)) continue;
      const url = typeof entry.url === 'string' && entry.url.trim().length > 0 ? entry.url.trim() : null;
      const linkStatus = LINK_STATUSES.has(entry.linkStatus) ? entry.linkStatus : url ? 'ok' : null;
      const reference = normalizeOptionEvidenceReference(entry.reference);
      bySex[sex] = {
        url,
        label: typeof entry.label === 'string' && entry.label.trim().length > 0 ? entry.label.trim() : null,
        sku: typeof entry.sku === 'string' && entry.sku.trim().length > 0 ? entry.sku.trim() : null,
        checkedAt: typeof entry.checkedAt === 'string' && entry.checkedAt.trim().length > 0 ? entry.checkedAt.trim() : null,
        linkStatus,
        tier: entry.tier,
        note: typeof entry.note === 'string' && entry.note.trim().length > 0 ? entry.note.trim() : null,
        reference: reference && reference.url !== url ? reference : null,
      };
    }
    if (Object.keys(bySex).length > 0) out[option] = bySex;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** optionEvidence의 tier에서 호환용 optionTier 투영을 만든다. */
function optionTierFromEvidence(optionEvidence) {
  if (!optionEvidence) return null;
  /** @type {Record<string, {men?: string, women?: string}>} */
  const out = {};
  for (const [option, bySex] of Object.entries(optionEvidence)) {
    const entry = {};
    for (const sex of ['men', 'women']) {
      const tier = bySex?.[sex]?.tier;
      if (OPTION_TIERS.has(tier)) entry[sex] = tier;
    }
    if (Object.keys(entry).length > 0) out[option] = entry;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * 옵션별 확인 사이즈 범위(optionRanges)를 정리한다.
 * wide-options.json의 예) { "2E": { "minMm": 250, "maxMm": 300 }, "4E": { "minMm": 255, "maxMm": 300 } }
 * 값이 없거나 비면 null.
 */
function normalizeOptionRanges(record) {
  const raw = record?.optionRanges;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  /** @type {Record<string, {minMm: number|null, maxMm: number|null}>} */
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    const name = String(key).trim();
    if (!name || !value || typeof value !== 'object') continue;
    const minMm = Number.isFinite(value.minMm) ? value.minMm : null;
    const maxMm = Number.isFinite(value.maxMm) ? value.maxMm : null;
    if (minMm == null && maxMm == null) continue;
    out[name] = { minMm, maxMm };
  }
  return Object.keys(out).length > 0 ? out : null;
}

function normalizeWideOption(record) {
  if (!record) {
    return {
      options: [],
      sizesMinMm: null,
      sizesMaxMm: null,
      optionRanges: null,
      verified: false,
      sourceKind: 'none',
      sourceUrl: null,
      checkedAt: null,
      note: null,
      linkStatus: null,
      evidenceScope: null,
      optionTier: null,
      optionEvidence: null,
    };
  }
  const options = Array.isArray(record.options) ? record.options.map(String).filter((s) => s.trim().length > 0) : [];
  const verified = Boolean(record.verified);
  // 근거 출처 3단계: manufacturer = 제조사 공식, third_party = 제3자 참고(판매처·리뷰·기사), none = 확인 못 함.
  // 확인한 모델(verified)에 sourceKind가 없으면 기존 데이터 호환상 제조사 공식으로 본다. 명시적으로 third_party만 분리한다.
  const sourceKind = !verified ? 'none' : record.sourceKind === 'third_party' ? 'third_party' : 'manufacturer';
  const optionEvidence = normalizeOptionEvidence(record);
  return {
    options,
    sizesMinMm: Number.isFinite(record.sizesMinMm) ? record.sizesMinMm : null,
    sizesMaxMm: Number.isFinite(record.sizesMaxMm) ? record.sizesMaxMm : null,
    optionRanges: normalizeOptionRanges(record),
    verified,
    sourceKind: SOURCE_KINDS.has(sourceKind) ? sourceKind : 'none',
    sourceUrl: typeof record.sourceUrl === 'string' && record.sourceUrl.length > 0 ? record.sourceUrl : null,
    checkedAt: typeof record.checkedAt === 'string' && record.checkedAt.length > 0 ? record.checkedAt : null,
    note: typeof record.note === 'string' && record.note.length > 0 ? record.note : null,
    // 근거 링크 접속 상태(없으면 null = 정상 응답 확인)와 링크가 직접 입증하는 범위 메모.
    linkStatus: LINK_STATUSES.has(record.linkStatus) ? record.linkStatus : null,
    evidenceScope: typeof record.evidenceScope === 'string' && record.evidenceScope.trim().length > 0 ? record.evidenceScope.trim() : null,
    // 옵션·성별별 근거 레코드(optionEvidence)가 있으면 그 tier에서 optionTier를 계산한다 — 단일 출처.
    optionTier: optionEvidence ? optionTierFromEvidence(optionEvidence) : normalizeOptionTier(record),
    optionEvidence,
  };
}

/** 같은 모델의 별칭 엔티티인지 (wide-options 레코드의 aliasOf). */
function isAliasRecord(record) {
  return typeof record?.aliasOf === 'string' && record.aliasOf.trim().length > 0;
}

function questionRole(isWide, text) {
  if (isWide) return 'wide';
  return GEAR_RE.test(String(text ?? '')) ? 'gear' : 'shoe';
}

const MIN_MODEL_AI_COUNT = 2;

/**
 * @param {{
 *   weekStart: string,
 *   fetchedAt: string,
 *   methodologyVersion?: string,
 *   runningCategoryKey?: string,
 *   runningQuestions: Array<{slug:string, text:string, rankScore?: number|null}>,
 *   wideQuestion: {slug:string, text:string, categoryKey?: string|null, categoryName?: string|null} | null,
 *   resultsBySlug: Record<string, any>,
 *   wideOptions?: Record<string, any>,
 *   minAiCount?: number,
 * }} input
 */
export function adaptToSnapshot(input) {
  const {
    weekStart,
    fetchedAt,
    methodologyVersion: methodologyInput,
    runningCategoryKey = 'products-sports-running',
    runningQuestions = [],
    wideQuestion = null,
    resultsBySlug = {},
    wideOptions = {},
    minAiCount = MIN_MODEL_AI_COUNT,
  } = input;

  const panelMap = new Map();
  let methodologyVersion = methodologyInput ?? null;

  // ── 질문 목록·답변 집계 ──────────────────────────────────
  const allQuestionDefs = [
    ...runningQuestions.map((q) => ({ ...q, isWide: false })),
    ...(wideQuestion ? [{ ...wideQuestion, isWide: true }] : []),
  ];

  const questions = [];
  const perQuestion = new Map();
  /** @type {Map<string, any>} */
  const shoeModels = new Map();
  /** 답변별 근거(질문·AI·발볼/폭 표기 언급·언급 모델·원문 발췌)를 모아 둔다 — 목록 확정 뒤 추린다. */
  const shoeAnswerDrafts = [];
  const wideEntitySlugs = new Set();
  let wideNamedEntityCount = 0;

  let shoeQuestionCount = 0;
  let shoeAnswers = 0;
  let shoeWideAny = 0;
  let shoeWideGrade = 0;

  let wideAnswers = 0;
  let wideWideMentions = 0;
  let wideGradeMentions = 0;

  // 인용 집계(전체 질문 합산)
  let citationTotal = 0;
  let answersWithCitations = 0;
  let answersTotal = 0;
  const domainCounts = new Map();
  const typeCounts = new Map();

  for (const q of allQuestionDefs) {
    const result = resultsBySlug[q.slug];
    if (!result) continue;
    if (!methodologyVersion && typeof result.methodology_version === 'string') {
      methodologyVersion = result.methodology_version;
    } else if (!methodologyVersion && typeof result.meta?.methodology_version === 'string') {
      methodologyVersion = result.meta.methodology_version;
    }
    for (const m of result.models ?? []) {
      if (m && m.model_id) panelMap.set(m.model_id, { id: m.model_id, name: m.name ?? m.model_id, provider: m.provider ?? '' });
    }

    const responses = okResponsesOf(result);
    const wideMentions = responses.filter((r) => mentionsWide(r.response_text)).length;
    const gradeMentions = responses.filter((r) => mentionsWideGrade(r.response_text)).length;
    const questionText = result.question?.text ?? q.text ?? q.slug;
    const role = questionRole(q.isWide, questionText);

    questions.push({
      id: q.slug,
      slug: q.slug,
      text: questionText,
      role,
      categoryKey: q.isWide ? q.categoryKey ?? null : runningCategoryKey,
      categoryName: q.isWide ? q.categoryName ?? '신발 및 스니커즈' : '러닝화 및 러닝 장비',
      responsesTotal: responses.length,
      wideMentionResponses: wideMentions,
      url: questionPublicUrl(q.slug),
    });
    perQuestion.set(q.slug, { role, responses, wideMentions, gradeMentions, questionText });

    for (const r of responses) {
      answersTotal += 1;
      const cits = Array.isArray(r.citations) ? r.citations : [];
      if (cits.length > 0) answersWithCitations += 1;
      citationTotal += cits.length;
      for (const c of cits) {
        const domain = c?.domain || '(unknown)';
        domainCounts.set(domain, (domainCounts.get(domain) ?? 0) + 1);
        const type = c?.type || 'other';
        typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
      }
    }

    if (role === 'shoe') {
      shoeQuestionCount += 1;
      shoeAnswers += responses.length;
      shoeWideAny += wideMentions;
      shoeWideGrade += gradeMentions;

      for (const r of responses) {
        shoeAnswerDrafts.push({
          aiId: r.model_id,
          questionId: q.slug,
          wideMention: mentionsWide(r.response_text),
          gradeMention: mentionsWideGrade(r.response_text),
          excerpt: excerptOf(r.response_text),
          entitySlugs: (r.entities ?? []).map((e) => e?.slug ?? e?.id).filter(Boolean),
        });
        for (const e of r.entities ?? []) {
          const slug = e?.slug ?? e?.id;
          if (!slug) continue;
          let entry = shoeModels.get(slug);
          if (!entry) {
            entry = {
              id: e.id ?? slug,
              slug,
              name: e.name ?? slug,
              models: new Set(),
              appearances: new Map(),
              bestRank: null,
            };
            shoeModels.set(slug, entry);
          }
          entry.models.add(r.model_id);
          const rank = Number.isFinite(e.rank) ? e.rank : null;
          const app = entry.appearances.get(q.slug) ?? {
            questionId: q.slug,
            questionText,
            responseCount: 0,
            bestRank: null,
          };
          app.responseCount += 1;
          if (rank !== null && (app.bestRank === null || rank < app.bestRank)) app.bestRank = rank;
          entry.appearances.set(q.slug, app);
          if (rank !== null && (entry.bestRank === null || rank < entry.bestRank)) entry.bestRank = rank;
        }
      }
    } else if (role === 'wide') {
      wideAnswers += responses.length;
      wideWideMentions += wideMentions;
      wideGradeMentions += gradeMentions;
      for (const r of responses) {
        for (const e of r.entities ?? []) {
          const slug = e?.slug ?? e?.id;
          if (!slug) continue;
          wideEntitySlugs.add(slug);
          if (WIDE_NAMED_RE.test(String(e.name ?? '')) || WIDE_NAMED_RE.test(String(slug))) {
            wideNamedEntityCount += 1;
          }
        }
      }
    }
  }

  // 와이드 질문에서만 이름이 나온 모델도 '호명 질문' 기록에 보탠다(aiCount에는 넣지 않음).
  if (wideQuestion) {
    const pq = perQuestion.get(wideQuestion.slug);
    if (pq) {
      for (const r of pq.responses) {
        for (const e of r.entities ?? []) {
          const slug = e?.slug ?? e?.id;
          const entry = slug ? shoeModels.get(slug) : null;
          if (!entry) continue;
          const rank = Number.isFinite(e.rank) ? e.rank : null;
          const app = entry.appearances.get(wideQuestion.slug) ?? {
            questionId: wideQuestion.slug,
            questionText: pq.questionText,
            responseCount: 0,
            bestRank: null,
          };
          app.responseCount += 1;
          if (rank !== null && (app.bestRank === null || rank < app.bestRank)) app.bestRank = rank;
          entry.appearances.set(wideQuestion.slug, app);
        }
      }
    }
  }

  const aiTotal = panelMap.size > 0 ? panelMap.size : 6;
  const questionOrder = new Map(questions.map((q, i) => [q.id, i]));
  const panelOrder = [...panelMap.keys()];
  const panelOrderOf = (id) => {
    const i = panelOrder.indexOf(id);
    return i < 0 ? panelOrder.length : i;
  };

  const models = [...shoeModels.values()]
    .map((entry) => {
      const optionRecord = wideOptions[entry.slug] ?? wideOptions[entry.name] ?? null;
      // 별칭 엔티티(같은 품번·같은 모델)는 추천 목록에서 중복 노출하지 않는다.
      if (isAliasRecord(optionRecord)) return null;
      const appearances = [...entry.appearances.values()].sort(
        (a, b) => (questionOrder.get(a.questionId) ?? 99) - (questionOrder.get(b.questionId) ?? 99),
      );
      return {
        id: entry.id,
        name: entry.name,
        brand:
          typeof optionRecord?.brand === 'string' && optionRecord.brand.trim().length > 0
            ? optionRecord.brand
            : inferBrandFromName(entry.name),
        entitySlug: entry.slug,
        url: entityPublicUrl(entry.slug),
        aiCount: entry.models.size,
        aiTotal,
        // 이 모델을 부른 AI의 panel id 목록 — AI별 성적표·답변 근거가 쓴다.
        aiIds: [...entry.models].sort((a, b) => panelOrderOf(a) - panelOrderOf(b)),
        bestRank: entry.bestRank,
        appearances,
        wide: normalizeWideOption(optionRecord),
        inWideQuestion: wideEntitySlugs.has(entry.slug),
      };
    })
    .filter(Boolean)
    .filter((m) => m.aiCount >= minAiCount)
    .sort((a, b) => {
      if (b.aiCount !== a.aiCount) return b.aiCount - a.aiCount;
      const ra = a.bestRank ?? Number.POSITIVE_INFINITY;
      const rb = b.bestRank ?? Number.POSITIVE_INFINITY;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name, 'ko');
    });

  // ── 답변별 근거(러닝화 답변 36편) ───────────────────────────
  // 질문 순서 → AI 패널 순서. 언급 모델은 추천 목록 28개에 남은 모델만 담는다(별칭·1곳 언급 제외).
  const trackedSlugs = new Set(models.map((m) => m.entitySlug));
  const answers = shoeAnswerDrafts
    .slice()
    .sort(
      (a, b) =>
        (questionOrder.get(a.questionId) ?? 99) - (questionOrder.get(b.questionId) ?? 99) ||
        panelOrderOf(a.aiId) - panelOrderOf(b.aiId),
    )
    .map((a) => ({
      aiId: a.aiId,
      questionId: a.questionId,
      wideMention: a.wideMention,
      gradeMention: a.gradeMention,
      modelSlugs: [...new Set(a.entitySlugs)].filter((slug) => trackedSlugs.has(slug)),
      excerpt: a.excerpt,
    }));

  // ── 발견 문장용 교차 통계 ────────────────────────────────
  const shoeEntityCount = shoeModels.size;
  const wideEntityCount = wideEntitySlugs.size;
  let intersectionCount = 0;
  let topModelCount = 0;
  let topModelIntersection = 0;
  for (const entry of shoeModels.values()) {
    const inWide = wideEntitySlugs.has(entry.slug);
    if (inWide) intersectionCount += 1;
    if (entry.models.size >= 3) {
      topModelCount += 1;
      if (inWide) topModelIntersection += 1;
    }
  }
  const pct = shoeAnswers > 0 ? Math.round((shoeWideAny / shoeAnswers) * 100) : 0;

  const shoeQuestionTexts = questions.filter((q) => q.role === 'shoe').map((q) => q.text);
  const shoeWithFoot = questions.filter((q) => q.role === 'shoe' && /발볼/.test(q.text)).length;
  const wideQuestionSummary = wideQuestion ? questions.find((q) => q.id === wideQuestion.slug) : null;

  const topDomains = [...domainCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([domain, count]) => ({ domain, count }));
  const types = [...typeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({ type, count }));

  const unspoken = [
    {
      id: 'u1',
      kind: 'confirmed',
      stat: `${shoeWideAny}/${shoeAnswers}편`,
      statement: `러닝화 질문 ${shoeQuestionCount}개에 달린 답변 ${shoeAnswers}편 가운데 ${shoeWideAny}편(${pct}%)이 '발볼'이나 '넓은 사이즈'를 언급했어요.`,
      basis: `GenRank API 답 원문을 직접 센 값(${weekStart} 주)이고, 대부분은 "발볼이 넓으면 넓은 사이즈를 고르라"는 일반적인 조언이거나 발볼 정보를 묻는 말이었어요.`,
    },
    {
      id: 'u2',
      kind: 'confirmed',
      stat: `${shoeWideGrade}편`,
      statement: `그중 '2E·4E' 같은 폭 표기까지 꺼낸 답은 ${shoeWideGrade}편뿐이에요.`,
      basis: `답 원문에 '2E·4E' 같은 폭 표기가 등장한 답의 수이며, 모델별 폭·사이즈를 확인한 횟수는 아니에요. 일반적인 폭 안내도 포함돼요.`,
    },
    {
      id: 'u3',
      kind: 'confirmed',
      stat: `${wideGradeMentions}/${wideAnswers}편`,
      statement:
        wideAnswers > 0 && wideGradeMentions === wideAnswers
          ? `'발볼 넓은 사람' 질문의 답변 ${wideAnswers}편은 모두 2E·4E·넓은 사이즈를 언급했어요.`
          : `'발볼 넓은 사람' 질문의 답변 ${wideAnswers}편 가운데 ${wideGradeMentions}편이 2E·4E·넓은 사이즈를 언급했어요.`,
      basis: `같은 주 GenRank '신발 및 스니커즈' 질문의 답 원문을 센 값이고, 답변에서 넓은 사이즈 전용으로 불린 모델명은 ${wideNamedEntityCount}개(호카 클리프톤 와이드, 아식스 젤 컨텐드 10 엑스트라 와이드, 뉴발란스 E430 4E 등)였어요.`,
    },
    {
      id: 'u4',
      kind: 'confirmed',
      stat: `${intersectionCount}개`,
      statement: `러닝화 질문에 나온 모델 ${shoeEntityCount}개와 '발볼 넓은 사람' 질문에 나온 모델 ${wideEntityCount}개 가운데 겹치는 모델은 ${intersectionCount}개예요.`,
      basis: `AI 3곳 이상이 부른 러닝화 모델 ${topModelCount}개 중 겹친 모델은 ${topModelIntersection}개뿐이라서, '발볼이 넓다'는 조건을 넣으면 AI가 부르는 모델이 크게 바뀌어요.`,
    },
    {
      id: 'u5',
      kind: 'confirmed',
      stat: `${shoeWithFoot}개`,
      statement:
        shoeWithFoot === 0
          ? `러닝화 질문 ${shoeQuestionCount}개 가운데 '발볼'을 물은 질문은 없었어요.`
          : `러닝화 질문 ${shoeQuestionCount}개 가운데 '발볼'을 물은 질문은 ${shoeWithFoot}개예요.`,
      basis: shoeQuestionTexts.length ? `질문 목록은 다음과 같아요. ${shoeQuestionTexts.join(' / ')}.` : '질문 목록이 없어요.',
    },
    {
      id: 'u6',
      kind: 'confirmed',
      stat: '0개',
      statement: "GenRank에는 '러닝화 × 발볼'을 함께 물은 질문이 없어요.",
      basis:
        "러닝화 질문은 '러닝화 및 러닝 장비' 카테고리에, 발볼 질문은 '신발 및 스니커즈' 카테고리에 나뉘어 있어서 따로 측정하고 있어요.",
    },
  ];

  const sources = [
    { label: 'GenRank · 러닝화 및 러닝 장비 카테고리', url: categoryPublicUrl(runningCategoryKey) },
  ];
  if (wideQuestion) {
    sources.push({
      label: 'GenRank · 발볼 넓은 사람한테 편한 운동화 질문',
      url: questionPublicUrl(wideQuestion.slug),
    });
    if (wideQuestion.categoryKey) {
      sources.push({ label: 'GenRank · 신발 및 스니커즈 카테고리', url: categoryPublicUrl(wideQuestion.categoryKey) });
    }
  }
  sources.push({ label: '발볼 등급 참고 — 뉴발란스 폭 차트 정리본', url: 'https://sizeruler.com/foot-width/' });

  return {
    meta: {
      mode: 'LIVE',
      mockLabel: null,
      source: 'GenRank.com',
      weekStart,
      weekLabel: weekLabelFromStart(weekStart),
      edition: editionLabelFromStart(weekStart),
      methodologyVersion: methodologyVersion ?? 'v?',
      fetchedAt,
      note: `GenRank.com API v2에서 ${fetchedAt}에 내려받은 스냅샷입니다. 측정 주 ${weekStart}(일요일 KST 시작), 방법론 ${methodologyVersion ?? 'v?'}. 와이드 옵션 '확인 못 함'은 제조사·판매 페이지를 아직 확인하지 않은 모델입니다. 옵션·성별별 근거 레코드(optionEvidence)에 url·label·sku·checkedAt·linkStatus·tier·note를 같은 레코드로 묶었습니다.`,
    },
    questions,
    models,
    unspoken,
    stats: {
      shoeQuestionCount,
      shoeAnswers,
      shoeWideAny,
      shoeWideGrade,
      wideAnswers,
      wideWideMentions,
      wideGradeMentions,
      wideNamedEntityCount,
      shoeEntityCount,
      wideEntityCount,
      intersectionCount,
      topModelCount,
      topModelIntersection,
      minAiCount,
    },
    citationSummary: {
      total: citationTotal,
      answersWithCitations,
      answersTotal,
      distinctDomains: domainCounts.size,
      topDomains,
      types,
    },
    answers,
    panel: [...panelMap.values()],
    sources,
  };
}
