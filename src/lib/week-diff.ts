/**
 * 두 측정 주 스냅샷 비교 — 지난주(previous)와 이번 주(current).
 *
 * 모든 수치는 넘겨받은 두 스냅샷에서 계산한다 — 화면에 숫자를 하드코딩하지 않는다.
 * `data/`에 새 측정 주 스냅샷(`genrank-<주>.snapshot.json`)이 쌓이면
 * `pickWeekPair()`가 최신 2주를 자동으로 고르므로, 2027-01주·2027-02주가 와도 같은 로직이 그대로 돈다.
 *
 * 계산 항목
 *  - 모델: 총 수 변화, 새로 들어온 모델(entered), 빠진 모델(dropped), 그대로 남은 수(keptCount)
 *  - 답변 비율: 발볼·넓은 사이즈 언급률(wideMention), 2E·4E 폭 표기율(gradeMention)
 *  - AI별 비율: AI별 각각의 위 두 비율 변화(Δpp)
 *  - 두 측정 주 사이 날짜 간격(dayGap) — 7일이 아니면 '지난주'가 아니라 '직전 측정 주(N일 전)'로 부른다
 */

import type { AnswerEvidence, RecommendationModel, Snapshot } from '../data/types';

export type DeltaDirection = 'up' | 'down' | 'same';

/** 한 비율의 지난주 → 이번 주 변화. 퍼센트는 반올림한 정수(%), deltaPct는 그 차이(%포인트)다. */
export interface RateChange {
  prevCount: number;
  prevTotal: number;
  prevPct: number;
  currCount: number;
  currTotal: number;
  currPct: number;
  /** currPct - prevPct (퍼센트포인트) */
  deltaPct: number;
  direction: DeltaDirection;
  /** 두 주 모두 비교할 답(분모)이 있을 때만 true */
  comparable: boolean;
}

export interface DiffModel {
  key: string;
  name: string;
  brand: string;
  aiCount: number;
}

export interface AiWeekChange {
  aiId: string;
  name: string;
  provider: string;
  /** 발볼·넓은 사이즈 언급률 변화 */
  wide: RateChange;
  /** 2E·4E 폭 표기율 변화 */
  grade: RateChange;
  /** AI 패널에서의 자리(동률 정렬용) */
  order: number;
}

export interface WeekSnapshotMeta {
  edition: string;
  weekLabel: string;
  weekStart: string;
  /** 원천 측정 방법론 버전 — 다르면 두 주 차이에 기준 변경이 섞여 있을 수 있다 */
  methodologyVersion: string;
}

export interface WeekDiff {
  previous: WeekSnapshotMeta;
  current: WeekSnapshotMeta;
  totalModels: { prev: number; curr: number; delta: number; direction: DeltaDirection };
  entered: DiffModel[];
  dropped: DiffModel[];
  keptCount: number;
  wideMention: RateChange;
  gradeMention: RateChange;
  aiChanges: AiWeekChange[];
  panelCount: number;
  /** 러닝화 답변 수(분모) */
  answersTotal: number;
  /** 러닝화 질문 수(이번 주) */
  questionCount: number;
  /** 러닝화 질문 수(이전 주) — 주마다 질문 구성이 달라지면 각 주 질문 수를 따로 적는다 */
  prevQuestionCount: number;
  /** 두 측정 주 시작일 사이 일수 — 7이면 '지난주', 아니면 '직전 측정 주(N일 전)' */
  dayGap: number;
}

export interface WeekPair {
  previous: Snapshot;
  current: Snapshot;
}

function isValidSnapshot(s: Snapshot | null | undefined): s is Snapshot {
  if (!s || typeof s !== 'object') return false;
  const start = s.meta?.weekStart;
  if (typeof start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return false;
  const d = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== start) return false;
  return Array.isArray(s.models);
}

function directionOf(delta: number): DeltaDirection {
  return delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
}

/** 두 날짜(YYYY-MM-DD) 사이 일수. 잘못된 날짜면 0. */
export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

/**
 * 이전 측정 주를 부르는 말 — 정확히 7일 전이면 '지난주',
 * 측정이 빠져 간격이 다르면 '직전 측정 주(N일 전)'.
 */
export function previousWeekLabel(previous: { weekStart: string }, current: { weekStart: string }): string {
  const gap = daysBetween(previous.weekStart, current.weekStart);
  return gap === 7 ? '지난주' : `직전 측정 주(${gap}일 전)`;
}

/**
 * `data/`에 쌓인 스냅샷에서 비교할 두 주를 고른다.
 *  - currentWeekStart를 주면 그 주와 그 바로 전 주를 고른다(화면이 지금 보여 주는 주 기준).
 *  - 주지 않으면 가장 최근 주 2개를 고른다.
 *  - 같은 주 스냅샷이 여러 개면 정렬상 마지막 것 하나만 쓴다.
 *  - 비교할 이전 주가 없으면 null.
 */
export function pickWeekPair(snapshots: Snapshot[], currentWeekStart?: string): WeekPair | null {
  const unique = new Map<string, Snapshot>();
  for (const s of snapshots.filter(isValidSnapshot)) {
    unique.set(s.meta.weekStart, s);
  }
  const weeks = [...unique.keys()].sort((a, b) => a.localeCompare(b));
  if (weeks.length < 2) return null;

  let idx: number;
  if (currentWeekStart) {
    idx = weeks.indexOf(currentWeekStart);
    if (idx < 0) return null;
  } else {
    idx = weeks.length - 1;
  }
  if (idx <= 0) return null;
  const previous = unique.get(weeks[idx - 1]!);
  const current = unique.get(weeks[idx]!);
  if (!previous || !current) return null;
  return { previous, current };
}

function modelKey(m: RecommendationModel): string {
  const slug = typeof m.entitySlug === 'string' ? m.entitySlug.trim() : '';
  return slug.length > 0 ? slug : m.id;
}

function shoeQuestionIds(s: Snapshot): Set<string> {
  const questions = Array.isArray(s.questions) ? s.questions : [];
  const shoe = questions.filter((q) => (q.role ?? 'shoe') === 'shoe').map((q) => q.id);
  return new Set(shoe);
}

/** 러닝화 질문(장비·발볼 질문 제외)의 답변만 고른다. 질문 목록이 없으면 전체 답변을 쓴다. */
function shoeAnswersOf(s: Snapshot): AnswerEvidence[] {
  const answers = Array.isArray(s.answers) ? s.answers : [];
  const ids = shoeQuestionIds(s);
  if (ids.size === 0) return answers;
  return answers.filter((a) => ids.has(a.questionId));
}

interface MentionCounts {
  wide: { count: number; total: number };
  grade: { count: number; total: number };
}

/** 발볼 언급·2E·4E 폭 표기 답의 수. stats가 있으면 그 값을 먼저 쓰고, 없으면 answers에서 센다. */
function mentionCountsOf(s: Snapshot): MentionCounts {
  const answers = shoeAnswersOf(s);
  const st = s.stats;
  const total = typeof st?.shoeAnswers === 'number' && st.shoeAnswers > 0 ? st.shoeAnswers : answers.length;
  const wideCount =
    typeof st?.shoeWideAny === 'number' ? st.shoeWideAny : answers.filter((a) => a.wideMention).length;
  const gradeCount =
    typeof st?.shoeWideGrade === 'number' ? st.shoeWideGrade : answers.filter((a) => a.gradeMention).length;
  return { wide: { count: wideCount, total }, grade: { count: gradeCount, total } };
}

function rateChangeOf(prev: { count: number; total: number }, curr: { count: number; total: number }): RateChange {
  const prevComparable = prev.total > 0;
  const currComparable = curr.total > 0;
  const prevPct = prevComparable ? Math.round((prev.count / prev.total) * 100) : 0;
  const currPct = currComparable ? Math.round((curr.count / curr.total) * 100) : 0;
  const comparable = prevComparable && currComparable;
  const deltaPct = comparable ? currPct - prevPct : 0;
  return {
    prevCount: prev.count,
    prevTotal: prev.total,
    prevPct,
    currCount: curr.count,
    currTotal: curr.total,
    currPct,
    deltaPct,
    direction: directionOf(deltaPct),
    comparable,
  };
}

interface AiCounts {
  aiId: string;
  name: string;
  provider: string;
  order: number;
  total: number;
  wide: number;
  grade: number;
}

function perAiCountsOf(s: Snapshot): Map<string, AiCounts> {
  const map = new Map<string, AiCounts>();
  (s.panel ?? []).forEach((p, i) => {
    map.set(p.id, { aiId: p.id, name: p.name, provider: p.provider, order: i, total: 0, wide: 0, grade: 0 });
  });
  for (const a of shoeAnswersOf(s)) {
    let row = map.get(a.aiId);
    if (!row) {
      row = { aiId: a.aiId, name: a.aiId, provider: '', order: map.size, total: 0, wide: 0, grade: 0 };
      map.set(a.aiId, row);
    }
    row.total += 1;
    if (a.wideMention) row.wide += 1;
    if (a.gradeMention) row.grade += 1;
  }
  return map;
}

function aiOrderIndex(s: Snapshot): string[] {
  return (s.panel ?? []).map((p) => p.id);
}

function byChangeThenName(a: DiffModel, b: DiffModel): number {
  return b.aiCount - a.aiCount || a.name.localeCompare(b.name, 'ko');
}

/** 두 스냅샷을 비교해 지난주 → 이번 주 변화를 계산한다. */
export function diffWeeks(previous: Snapshot, current: Snapshot): WeekDiff {
  const prevModels = new Map<string, RecommendationModel>();
  for (const m of previous.models ?? []) prevModels.set(modelKey(m), m);
  const currModels = new Map<string, RecommendationModel>();
  for (const m of current.models ?? []) currModels.set(modelKey(m), m);

  const entered: DiffModel[] = [];
  for (const [key, m] of currModels) {
    if (!prevModels.has(key)) entered.push({ key, name: m.name, brand: m.brand, aiCount: m.aiCount });
  }
  const dropped: DiffModel[] = [];
  for (const [key, m] of prevModels) {
    if (!currModels.has(key)) dropped.push({ key, name: m.name, brand: m.brand, aiCount: m.aiCount });
  }
  entered.sort(byChangeThenName);
  dropped.sort(byChangeThenName);

  let keptCount = 0;
  for (const key of currModels.keys()) {
    if (prevModels.has(key)) keptCount += 1;
  }

  const prevMentions = mentionCountsOf(previous);
  const currMentions = mentionCountsOf(current);
  const wideMention = rateChangeOf(prevMentions.wide, currMentions.wide);
  const gradeMention = rateChangeOf(prevMentions.grade, currMentions.grade);

  const prevAi = perAiCountsOf(previous);
  const currAi = perAiCountsOf(current);
  const ordered = [...aiOrderIndex(current), ...aiOrderIndex(previous).filter((id) => !currAi.has(id))];
  const aiIds: string[] = [];
  for (const id of [...ordered, ...currAi.keys(), ...prevAi.keys()]) {
    if (!aiIds.includes(id)) aiIds.push(id);
  }
  const aiChanges: AiWeekChange[] = aiIds.map((aiId) => {
    const c = currAi.get(aiId);
    const p = prevAi.get(aiId);
    return {
      aiId,
      name: c?.name ?? p?.name ?? aiId,
      provider: c?.provider || p?.provider || '',
      wide: rateChangeOf({ count: p?.wide ?? 0, total: p?.total ?? 0 }, { count: c?.wide ?? 0, total: c?.total ?? 0 }),
      grade: rateChangeOf(
        { count: p?.grade ?? 0, total: p?.total ?? 0 },
        { count: c?.grade ?? 0, total: c?.total ?? 0 },
      ),
      order: c?.order ?? p?.order ?? 0,
    };
  });
  // 가장 크게 바뀐 AI가 위로 오게 정렬한다(발볼 언급률 + 2E·4E 폭 표기율 변화의 합, 절댓값).
  const score = (r: AiWeekChange) => Math.abs(r.wide.deltaPct) + Math.abs(r.grade.deltaPct);
  aiChanges.sort(
    (a, b) =>
      score(b) - score(a) ||
      Math.abs(b.wide.deltaPct) - Math.abs(a.wide.deltaPct) ||
      a.order - b.order ||
      a.name.localeCompare(b.name, 'ko'),
  );

  const prevCount = previous.models?.length ?? 0;
  const currCount = current.models?.length ?? 0;
  const questions = (current.questions ?? []).filter((q) => (q.role ?? 'shoe') === 'shoe');
  const prevQuestions = (previous.questions ?? []).filter((q) => (q.role ?? 'shoe') === 'shoe');
  const panelCount = current.panel?.length ?? current.models?.[0]?.aiTotal ?? 0;

  return {
    previous: {
      edition: previous.meta.edition,
      weekLabel: previous.meta.weekLabel,
      weekStart: previous.meta.weekStart,
      methodologyVersion: previous.meta.methodologyVersion ?? '',
    },
    current: {
      edition: current.meta.edition,
      weekLabel: current.meta.weekLabel,
      weekStart: current.meta.weekStart,
      methodologyVersion: current.meta.methodologyVersion ?? '',
    },
    totalModels: {
      prev: prevCount,
      curr: currCount,
      delta: currCount - prevCount,
      direction: directionOf(currCount - prevCount),
    },
    entered,
    dropped,
    keptCount,
    wideMention,
    gradeMention,
    aiChanges,
    panelCount,
    answersTotal: currMentions.wide.total,
    questionCount: questions.length,
    prevQuestionCount: prevQuestions.length,
    dayGap: daysBetween(previous.meta.weekStart, current.meta.weekStart),
  };
}
