/**
 * 화면이 읽는 스냅샷 스키마.
 *
 * - 지금 저장소에 들어 있는 값은 `snapshot.sample.json` (mode: "MOCK") — API 키 발급 전 화면 확인용 샘플.
 * - API 키가 도착하면 `scripts/fetch-genrank.mjs` 가 `data/genrank-{week}.snapshot.json` (mode: "LIVE")을
 *   만들고, 그 파일을 `snapshot.sample.json` 자리에 덮어써 빌드한다. 스키마는 동일하다.
 */

export type DataMode = 'MOCK' | 'LIVE';

export interface SnapshotMeta {
  mode: DataMode;
  /** MOCK일 때 화면 모든 데이터 영역에 붙는 배지 문구. LIVE면 null. */
  mockLabel: string | null;
  source: 'GenRank.com';
  /** 주 시작 일요일(YYYY-MM-DD) */
  weekStart: string;
  /** 사람이 읽는 주 표기. 예) "2026년 12월 20일 주" */
  weekLabel: string;
  /** 예) "2026-52주" */
  edition: string;
  methodologyVersion: string;
  fetchedAt: string;
  note: string;
}

export interface QuestionSummary {
  id: string;
  /** API 프로브 전에는 모르는 slug는 null (가짜 주소를 만들지 않는다) */
  slug: string | null;
  text: string;
  /** 'shoe' = 러닝화 질문, 'gear' = 러닝 벨트 등 장비 질문, 'wide' = 발볼 질문 */
  role?: 'shoe' | 'gear' | 'wide';
  categoryKey: string | null;
  categoryName: string;
  responsesTotal: number;
  /** 답변 중 '발볼·와이드·2E·4E'를 말한 답의 수 */
  wideMentionResponses: number;
  /** GenRank.com 공개 페이지 주소 */
  url: string;
}

export interface ModelAppearance {
  questionId: string;
  questionText: string;
  /** 이 질문 답변 중 이 모델을 부른 답의 수 */
  responseCount: number;
  /** 이 질문 답변들에서 가장 좋았던 순서 */
  bestRank: number | null;
}

export type WideSourceKind = 'manufacturer' | 'third_party' | 'none';

/**
 * 근거 링크 접속 상태 — 2026-12-27 전수 점검 실측.
 *  - ok      : 정상 응답(HTTP 200). 필드가 없으면 이 상태다
 *  - closed  : HTTP 200이지만 페이지에 운영 종료 안내가 떠 있다 (예: '현재 운영되고 있지 않습니다.')
 *  - blocked : 접근 차단(HTTP 403)
 *  - timeout : 응답 시간 초과
 */
export type EvidenceLinkStatus = 'ok' | 'closed' | 'blocked' | 'timeout';

/** 옵션 하나(예: 2E·4E·와이드)의 확인된 신발 사이즈 범위(mm). 모르는 쪽은 null. */
export interface OptionRangeInfo {
  minMm: number | null;
  maxMm: number | null;
}

/**
 * 옵션·성별별 입증 등급 — 2026-12-28 분리.
 *  - official   : 클릭 가능한 최신 공식 링크가 그 성별·폭 옵션을 직접 입증
 *  - retailer   : 판매처·매물·리뷰·기사 참고(제조사 직접 입증 아님)
 *  - past_record: 과거 확인 기록 — 링크 종료 등으로 지금은 원문을 열 수 없음
 *  - unconfirmed: 원문 차단·확인 못 함
 */
export type OptionEvidenceTier = 'official' | 'retailer' | 'past_record' | 'unconfirmed';

/** 성별별 입증 등급 — 없는 성별은 그 성별·폭이 입증되지 않았다는 뜻이다. */
export interface OptionTierInfo {
  men?: OptionEvidenceTier | null;
  women?: OptionEvidenceTier | null;
}

export interface WideOptionInfo {
  /** 공식 와이드 옵션 표기. 예) ["2E", "4E"], ["와이드", "엑스트라 와이드"] */
  options: string[];
  sizesMinMm: number | null;
  sizesMaxMm: number | null;
  /**
   * 옵션별 확인 사이즈 범위(mm). 옵션 문자열을 키로 쓴다. 예) { "2E": { minMm: 250, maxMm: 300 }, "4E": { minMm: 255, maxMm: 300 } }
   * 옵션마다 범위가 다른 모델(뉴발란스 1080 v15·아식스 젤 님버스 28)을 정확히 비교하기 위한 값이다.
   */
  optionRanges?: Record<string, OptionRangeInfo> | null;
  /** 근거를 확인한 모델인지. true + 빈 options = "와이드 옵션 없음", false = "확인 못 함" */
  verified: boolean;
  /** 모델 단위 기존 출처 구분(호환·폴백용): manufacturer = 제조사 공식, third_party = 제3자 참고, none = 확인 못 함. 화면·추천 판단은 optionTier를 먼저 쓴다. */
  sourceKind?: WideSourceKind | null;
  sourceUrl: string | null;
  checkedAt: string | null;
  note?: string | null;
  /** 근거 링크 접속 상태. 없거나 null이면 정상 응답(HTTP 200)을 확인한 링크다. */
  linkStatus?: EvidenceLinkStatus | null;
  /** 근거 링크 하나가 직접 입증하는 범위 메모 — 예: '남성 4E만'. 성별·폭 제한이 없으면 null. */
  evidenceScope?: string | null;
  /**
   * 옵션·성별별 입증 등급. 옵션 표기(예: "2E", "와이드") → 성별(men·women) → 등급.
   * 옵션이 없는 모델은 null이고, 부재 판정은 verified·sourceKind·linkStatus로 계산한다.
   */
  optionTier?: Record<string, OptionTierInfo> | null;
}

export interface RecommendationModel {
  id: string;
  name: string;
  brand: string;
  entitySlug: string | null;
  /** GenRank.com 브랜드 페이지 주소 */
  url: string;
  /** 6곳 중 몇 곳의 답변이 이 모델을 불렀는지 */
  aiCount: number;
  aiTotal: number;
  /** 러닝화 질문들에서의 최고 순서 (1이 가장 먼저) */
  bestRank: number | null;
  appearances: ModelAppearance[];
  wide: WideOptionInfo;
  /** 발볼 넓은 사람 질문에서도 호명된 모델인지 */
  inWideQuestion?: boolean;
}

export interface UnspokenFact {
  id: string;
  /** 'confirmed' = 공개 페이지에서 직접 확인한 사실, 'sample' = API 프로브 전 샘플 값 */
  kind: 'confirmed' | 'sample';
  stat: string;
  statement: string;
  basis: string;
}

export interface SourceLink {
  label: string;
  url: string;
}

export interface SnapshotStats {
  shoeQuestionCount: number;
  shoeAnswers: number;
  shoeWideAny: number;
  shoeWideGrade: number;
  wideAnswers: number;
  wideWideMentions: number;
  wideGradeMentions: number;
  wideNamedEntityCount: number;
  shoeEntityCount: number;
  wideEntityCount: number;
  intersectionCount: number;
  topModelCount: number;
  topModelIntersection: number;
  minAiCount: number;
}

export interface CitationSummary {
  total: number;
  answersWithCitations: number;
  answersTotal: number;
  distinctDomains: number;
  topDomains: Array<{ domain: string; count: number }>;
  types: Array<{ type: string; count: number }>;
}

export interface PanelModel {
  id: string;
  name: string;
  provider: string;
}

export interface Snapshot {
  meta: SnapshotMeta;
  questions: QuestionSummary[];
  models: RecommendationModel[];
  unspoken: UnspokenFact[];
  sources: SourceLink[];
  stats?: SnapshotStats;
  citationSummary?: CitationSummary;
  panel?: PanelModel[];
}

export function isMock(snapshot: Snapshot): boolean {
  return snapshot.meta.mode === 'MOCK';
}
