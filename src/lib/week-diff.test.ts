import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { AnswerEvidence, PanelModel, QuestionSummary, RecommendationModel, Snapshot, SnapshotStats } from '../data/types';
import { dataSnapshots } from '../data/week-history';
import { daysBetween, diffWeeks, pickWeekPair, previousWeekLabel } from './week-diff';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataOf = (file: string): Snapshot =>
  JSON.parse(readFileSync(path.join(ROOT, 'data', file), 'utf8')) as Snapshot;

const panel: PanelModel[] = [
  { id: 'ai-a', name: 'AI A', provider: 'Alpha' },
  { id: 'ai-b', name: 'AI B', provider: 'Beta' },
];
const shoeQuestions: QuestionSummary[] = [
  { id: 'q1', slug: 'q1', text: '질문 1', role: 'shoe', categoryKey: null, categoryName: '', responsesTotal: 2, wideMentionResponses: 1, url: '' },
  { id: 'q2', slug: 'q2', text: '질문 2', role: 'shoe', categoryKey: null, categoryName: '', responsesTotal: 2, wideMentionResponses: 1, url: '' },
];
const gearQuestion: QuestionSummary = {
  id: 'gear', slug: 'gear', text: '러닝 벨트 추천', role: 'gear', categoryKey: null, categoryName: '', responsesTotal: 2, wideMentionResponses: 0, url: '',
};

function modelOf(slug: string, name: string, brand: string, aiCount = 2): RecommendationModel {
  return {
    id: `id-${slug}`,
    name,
    brand,
    entitySlug: slug,
    url: '',
    aiCount,
    aiTotal: 6,
    bestRank: 1,
    appearances: [],
    wide: { options: [], sizesMinMm: null, sizesMaxMm: null, verified: false, sourceUrl: null, checkedAt: null },
  };
}

function answerOf(aiId: string, questionId: string, wideMention: boolean, gradeMention: boolean): AnswerEvidence {
  return { aiId, questionId, wideMention, gradeMention, modelSlugs: [], excerpt: '' };
}

interface SnapOptions {
  stats?: SnapshotStats;
  panel?: PanelModel[];
  answers?: AnswerEvidence[];
  questions?: QuestionSummary[];
}

function snapOf(
  edition: string,
  weekStart: string,
  models: RecommendationModel[],
  options: SnapOptions = {},
): Snapshot {
  return {
    meta: {
      mode: 'LIVE',
      mockLabel: null,
      source: 'GenRank.com',
      weekStart,
      weekLabel: `${weekStart} 주`,
      edition,
      methodologyVersion: '7.3',
      fetchedAt: `${weekStart}T06:00:00.000Z`,
      note: '',
    },
    questions: options.questions ?? shoeQuestions,
    models,
    unspoken: [],
    sources: [],
    stats: options.stats,
    panel: options.panel,
    answers: options.answers,
  };
}

function statsOf(shoeAnswers: number, shoeWideAny: number, shoeWideGrade: number): SnapshotStats {
  return {
    shoeQuestionCount: 2,
    shoeAnswers,
    shoeWideAny,
    shoeWideGrade,
    wideAnswers: 2,
    wideWideMentions: 2,
    wideGradeMentions: 2,
    wideNamedEntityCount: 1,
    shoeEntityCount: 10,
    wideEntityCount: 5,
    intersectionCount: 1,
    topModelCount: 5,
    topModelIntersection: 1,
    minAiCount: 2,
  };
}

describe('pickWeekPair — 최신 2주 자동 선택', () => {
  const make = (weekStart: string, edition: string) => snapOf(edition, weekStart, [modelOf('m1', '모델 1', '브랜드')]);

  it('파일 순서와 상관없이 가장 최근 주 2개를 고른다', () => {
    const list = [
      make('2027-01-03', '2027-01주'),
      make('2026-12-20', '2026-52주'),
      make('2026-12-27', '2026-53주'),
    ];
    const pair = pickWeekPair(list);
    expect(pair?.previous.meta.weekStart).toBe('2026-12-27');
    expect(pair?.current.meta.weekStart).toBe('2027-01-03');
  });

  it('주를 지정하면 그 주와 바로 전 주를 고른다(더 새 주가 있어도 무시)', () => {
    const list = [make('2026-12-20', '2026-52주'), make('2026-12-27', '2026-53주'), make('2027-01-03', '2027-01주')];
    const pair = pickWeekPair(list, '2026-12-27');
    expect(pair?.previous.meta.edition).toBe('2026-52주');
    expect(pair?.current.meta.edition).toBe('2026-53주');
  });

  it('첫 주(이전 주 없음)·목록에 없는 주·잘못된 날짜는 null이다', () => {
    expect(pickWeekPair([make('2026-12-20', '2026-52주')])).toBeNull();
    expect(pickWeekPair([make('2026-12-20', '2026-52주'), make('2026-12-27', '2026-53주')], '2026-12-20')).toBeNull();
    expect(pickWeekPair([make('2026-12-20', '2026-52주'), make('2026-12-27', '2026-53주')], '2027-02-02')).toBeNull();
    const broken = { ...make('2026-13-40', '2026-99주') } as Snapshot;
    expect(pickWeekPair([broken, make('2026-12-27', '2026-53주')])).toBeNull();
  });

  it('같은 주 스냅샷이 두 번 있으면 하나만 세어 이전 주가 자기 자신이 되지 않는다', () => {
    const list = [make('2026-12-20', '2026-52주'), make('2026-12-27', '2026-53주'), make('2026-12-27', '2026-53주')];
    const pair = pickWeekPair(list);
    expect(pair?.previous.meta.weekStart).toBe('2026-12-20');
    expect(pair?.current.meta.weekStart).toBe('2026-12-27');
  });
});

describe('diffWeeks — 모델 변화', () => {
  const prev = snapOf('2026-52주', '2026-12-20', [
    modelOf('keep-1', '유지 하나', '브랜드A', 4),
    modelOf('keep-2', '유지 둘', '브랜드B', 2),
    modelOf('gone-1', '빠진 모델', '브랜드C', 3),
    modelOf('gone-2', '빠진 둘', '브랜드C', 2),
  ]);
  const curr = snapOf('2026-53주', '2026-12-27', [
    modelOf('keep-1', '유지 하나', '브랜드A', 4),
    modelOf('keep-2', '유지 둘', '브랜드B', 2),
    modelOf('new-1', '새 모델 하나', '브랜드D', 5),
    modelOf('new-2', '새 모델 둘', '브랜드E', 2),
    modelOf('new-3', '새 모델 셋', '브랜드E', 2),
  ]);

  it('총 모델 수 · 신규 진입 · 빠진 모델 · 유지 수를 계산한다', () => {
    const d = diffWeeks(prev, curr);
    expect(d.totalModels).toEqual({ prev: 4, curr: 5, delta: 1, direction: 'up' });
    expect(d.entered.map((m) => m.key)).toEqual(['new-1', 'new-2', 'new-3']);
    expect(d.entered[0]).toMatchObject({ name: '새 모델 하나', brand: '브랜드D', aiCount: 5 });
    expect(d.dropped.map((m) => m.key)).toEqual(['gone-1', 'gone-2']);
    expect(d.keptCount).toBe(2);
    expect(d.keptCount + d.entered.length).toBe(curr.models.length);
    expect(d.keptCount + d.dropped.length).toBe(prev.models.length);
  });

  it('모델 수가 줄면 direction이 down이다', () => {
    const d = diffWeeks(curr, prev);
    expect(d.totalModels).toEqual({ prev: 5, curr: 4, delta: -1, direction: 'down' });
    expect(d.entered.map((m) => m.key)).toEqual(['gone-1', 'gone-2']);
    expect(d.dropped.map((m) => m.key)).toEqual(['new-1', 'new-2', 'new-3']);
  });

  it('entitySlug가 없으면 id로 모델을 맞춘다', () => {
    const noSlug = (id: string, name: string): RecommendationModel => ({ ...modelOf('', name, '브랜드'), id, entitySlug: null });
    const d = diffWeeks(
      snapOf('2026-52주', '2026-12-20', [noSlug('id-1', '같은 모델'), noSlug('id-2', '빠질 모델')]),
      snapOf('2026-53주', '2026-12-27', [noSlug('id-1', '같은 모델'), noSlug('id-3', '새 모델')]),
    );
    expect(d.keptCount).toBe(1);
    expect(d.entered.map((m) => m.key)).toEqual(['id-3']);
    expect(d.dropped.map((m) => m.key)).toEqual(['id-2']);
  });
});

describe('diffWeeks — 답변 발볼 언급률 · 2E·4E 폭 표기율', () => {
  it('stats 기준으로 비율과 퍼센트포인트 변화를 계산한다(오름 · 내림 · 그대로)', () => {
    const prev = snapOf('2026-52주', '2026-12-20', [modelOf('a', 'A', 'B')], { stats: statsOf(36, 28, 5) });
    const curr = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')], { stats: statsOf(36, 27, 6) });
    const d = diffWeeks(prev, curr);
    expect(d.wideMention).toMatchObject({
      prevCount: 28, prevTotal: 36, prevPct: 78,
      currCount: 27, currTotal: 36, currPct: 75,
      deltaPct: -3, direction: 'down', comparable: true,
    });
    expect(d.gradeMention).toMatchObject({
      prevCount: 5, prevTotal: 36, prevPct: 14,
      currCount: 6, currTotal: 36, currPct: 17,
      deltaPct: 3, direction: 'up', comparable: true,
    });
    expect(d.answersTotal).toBe(36);
    expect(d.questionCount).toBe(2);
    expect(d.prevQuestionCount).toBe(2);
  });

  it('변화가 없으면 direction이 same이고 deltaPct는 0이다', () => {
    const s = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')], { stats: statsOf(36, 27, 6) });
    const d = diffWeeks(s, s);
    expect(d.wideMention.deltaPct).toBe(0);
    expect(d.wideMention.direction).toBe('same');
    expect(d.gradeMention.direction).toBe('same');
    expect(d.totalModels.direction).toBe('same');
  });

  it('stats가 없으면 answers에서 직접 센다(장비 질문 답변은 제외)', () => {
    const prevAnswers = [
      answerOf('ai-a', 'q1', true, false),
      answerOf('ai-a', 'q2', false, false),
      answerOf('ai-b', 'q1', true, true),
      answerOf('ai-b', 'q2', true, false),
      answerOf('ai-a', 'gear', true, true),
    ];
    const currAnswers = [
      answerOf('ai-a', 'q1', true, true),
      answerOf('ai-a', 'q2', true, false),
      answerOf('ai-b', 'q1', true, false),
      answerOf('ai-b', 'q2', false, false),
    ];
    const prev = snapOf('2026-52주', '2026-12-20', [modelOf('a', 'A', 'B')], {
      panel,
      answers: prevAnswers,
      questions: [...shoeQuestions, gearQuestion],
    });
    const curr = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')], {
      panel,
      answers: currAnswers,
      questions: [...shoeQuestions, gearQuestion],
    });
    const d = diffWeeks(prev, curr);
    expect(d.wideMention).toMatchObject({ prevCount: 3, prevTotal: 4, prevPct: 75, currCount: 3, currTotal: 4, currPct: 75, deltaPct: 0, direction: 'same' });
    expect(d.gradeMention).toMatchObject({ prevCount: 1, prevTotal: 4, prevPct: 25, currCount: 1, currTotal: 4, currPct: 25, deltaPct: 0 });
  });

  it('한쪽 주에 답변이 없으면 comparable=false, deltaPct=0이다', () => {
    const prev = snapOf('2026-52주', '2026-12-20', [modelOf('a', 'A', 'B')], { stats: statsOf(36, 28, 5) });
    const curr = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')], { stats: statsOf(0, 0, 0) });
    const d = diffWeeks(prev, curr);
    expect(d.wideMention.comparable).toBe(false);
    expect(d.wideMention.deltaPct).toBe(0);
    expect(d.wideMention.direction).toBe('same');
    expect(d.answersTotal).toBe(0);
  });
});

describe('diffWeeks — AI별 비율 변화(Δpp)', () => {
  const prevAnswers = [
    answerOf('ai-a', 'q1', true, false),
    answerOf('ai-a', 'q2', false, false),
    answerOf('ai-b', 'q1', true, true),
    answerOf('ai-b', 'q2', true, true),
  ];
  const currAnswers = [
    answerOf('ai-a', 'q1', true, true),
    answerOf('ai-a', 'q2', true, true),
    answerOf('ai-b', 'q1', true, false),
    answerOf('ai-b', 'q2', false, false),
  ];
  const prev = snapOf('2026-52주', '2026-12-20', [modelOf('a', 'A', 'B')], { panel, answers: prevAnswers });
  const curr = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')], { panel, answers: currAnswers });

  it('AI마다 발볼 언급률·2E·4E 폭 표기율의 %포인트 변화와 방향을 계산한다', () => {
    const d = diffWeeks(prev, curr);
    expect(d.aiChanges).toHaveLength(2);
    const a = d.aiChanges.find((r) => r.aiId === 'ai-a')!;
    const b = d.aiChanges.find((r) => r.aiId === 'ai-b')!;
    expect(a.name).toBe('AI A');
    expect(a.provider).toBe('Alpha');
    expect(a.wide).toMatchObject({ prevCount: 1, prevTotal: 2, prevPct: 50, currCount: 2, currTotal: 2, currPct: 100, deltaPct: 50, direction: 'up' });
    expect(a.grade).toMatchObject({ prevCount: 0, prevTotal: 2, prevPct: 0, currCount: 2, currTotal: 2, currPct: 100, deltaPct: 100, direction: 'up' });
    expect(b.wide).toMatchObject({ prevPct: 100, currPct: 50, deltaPct: -50, direction: 'down' });
    expect(b.grade).toMatchObject({ prevPct: 100, currPct: 0, deltaPct: -100, direction: 'down' });
  });

  it('변화 크기(|Δpp| 합)가 큰 AI가 먼저 온다', () => {
    const d = diffWeeks(prev, curr);
    expect(d.aiChanges.map((r) => r.aiId)).toEqual(['ai-a', 'ai-b']);
  });

  it('AI별 답변 합이 전체 답변 수·발볼 언급 수·폭 표기 수와 맞는다', () => {
    const d = diffWeeks(prev, curr);
    for (const [key, answers] of [['prev', prevAnswers], ['curr', currAnswers]] as const) {
      const total = d.aiChanges.reduce((n, r) => n + (key === 'prev' ? r.wide.prevTotal : r.wide.currTotal), 0);
      const wide = d.aiChanges.reduce((n, r) => n + (key === 'prev' ? r.wide.prevCount : r.wide.currCount), 0);
      const grade = d.aiChanges.reduce((n, r) => n + (key === 'prev' ? r.grade.prevCount : r.grade.currCount), 0);
      expect(total).toBe(answers.length);
      expect(wide).toBe(answers.filter((x) => x.wideMention).length);
      expect(grade).toBe(answers.filter((x) => x.gradeMention).length);
    }
  });

  it('한 주에만 나온 AI도 0/0(비교 불가)으로 빠짐없이 들어간다', () => {
    const prevOnly = snapOf('2026-52주', '2026-12-20', [modelOf('a', 'A', 'B')], {
      panel: [...panel, { id: 'ai-c', name: 'AI C', provider: 'Gamma' }],
      answers: [...prevAnswers, answerOf('ai-c', 'q1', true, true)],
    });
    const d = diffWeeks(prevOnly, curr);
    const c = d.aiChanges.find((r) => r.aiId === 'ai-c')!;
    expect(c).toBeDefined();
    expect(c.wide).toMatchObject({ prevTotal: 1, currTotal: 0, comparable: false, deltaPct: 0, direction: 'same' });
  });

  it('AI 답변이 하나도 없는 스냅샷(샘플)은 AI 변화 행 없이 안전하게 돈다', () => {
    const mockPrev = snapOf('2026-52주', '2026-12-20', [modelOf('a', 'A', 'B')]);
    const mockCurr = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')]);
    const d = diffWeeks(mockPrev, mockCurr);
    expect(d.aiChanges).toEqual([]);
    expect(d.wideMention.comparable).toBe(false);
  });
});

describe('실제 2026-52주 vs 2026-53주 스냅샷 자동 비교', () => {
  const prev = dataOf('genrank-2026-12-20.snapshot.json');
  const curr = dataOf('genrank-2026-12-27.snapshot.json');
  const d = diffWeeks(prev, curr);

  it('두 스냅샷에서 계산한 변화 수치가 실측과 맞는다', () => {
    expect(d.previous.edition).toBe('2026-52주');
    expect(d.current.edition).toBe('2026-53주');
    expect(d.totalModels).toEqual({ prev: 28, curr: 30, delta: 2, direction: 'up' });
    expect(d.entered).toHaveLength(12);
    expect(d.dropped).toHaveLength(10);
    expect(d.keptCount).toBe(18);
    expect(d.entered.some((m) => m.name === 'Brooks Adrenaline GTS')).toBe(true);
    expect(d.dropped.some((m) => m.name === '나이키 보메로 플러스')).toBe(true);
    expect(d.wideMention).toMatchObject({
      prevCount: 28, prevTotal: 36, prevPct: 78,
      currCount: 27, currTotal: 36, currPct: 75,
      deltaPct: -3, direction: 'down',
    });
    expect(d.gradeMention).toMatchObject({
      prevCount: 5, prevTotal: 36, prevPct: 14,
      currCount: 6, currTotal: 36, currPct: 17,
      deltaPct: 3, direction: 'up',
    });
    expect(d.answersTotal).toBe(36);
    expect(d.questionCount).toBe(6);
  });

  it('AI별 비율 변화가 실측과 맞고, 합이 전체 수치와 일치한다', () => {
    expect(d.aiChanges).toHaveLength(6);
    const byName = Object.fromEntries(d.aiChanges.map((r) => [r.name, r]));
    expect(byName['Naver AI Tab']?.wide).toMatchObject({ prevPct: 50, currPct: 33, deltaPct: -17, direction: 'down' });
    expect(byName['GPT-6 Luna']?.grade).toMatchObject({ prevPct: 0, currPct: 17, deltaPct: 17, direction: 'up' });
    expect(byName['Google AI Overviews']?.grade).toMatchObject({ prevPct: 33, currPct: 50, deltaPct: 17, direction: 'up' });
    expect(byName['Claude Haiku 5.5']?.wide.direction).toBe('same');
    expect(byName['Claude Haiku 5.5']?.grade.direction).toBe('same');
    // AI별 합 = 전체 답변·언급 수
    expect(d.aiChanges.reduce((n, r) => n + r.wide.currCount, 0)).toBe(d.wideMention.currCount);
    expect(d.aiChanges.reduce((n, r) => n + r.wide.prevCount, 0)).toBe(d.wideMention.prevCount);
    expect(d.aiChanges.reduce((n, r) => n + r.grade.currCount, 0)).toBe(d.gradeMention.currCount);
    expect(d.aiChanges.reduce((n, r) => n + r.grade.prevCount, 0)).toBe(d.gradeMention.prevCount);
    for (const row of d.aiChanges) {
      expect(row.wide.currTotal).toBe(6);
      expect(row.wide.prevTotal).toBe(6);
    }
  });

  it('data/에 쌓인 스냅샷이 빌드에 자동으로 읽히고 최신 2주를 고른다', () => {
    const weeks = [...new Set(dataSnapshots.map((s) => s.meta.weekStart))].sort();
    expect(weeks.length).toBeGreaterThanOrEqual(2);
    const latest = pickWeekPair(dataSnapshots);
    expect(latest?.current.meta.weekStart).toBe(weeks[weeks.length - 1]);
    expect(latest?.previous.meta.weekStart).toBe(weeks[weeks.length - 2]);
    const pair53 = pickWeekPair(dataSnapshots, '2026-12-27');
    expect(pair53?.previous.meta.weekStart).toBe('2026-12-20');
    expect(pair53?.current.meta.weekStart).toBe('2026-12-27');
  });
});

describe('daysBetween · previousWeekLabel — 7일 간격과 측정 누락 구분', () => {
  it('두 weekStart 사이 일수를 UTC 날짜로 센다', () => {
    expect(daysBetween('2026-12-20', '2026-12-27')).toBe(7);
    expect(daysBetween('2026-12-13', '2026-12-27')).toBe(14);
    expect(daysBetween('2026-12-27', '2026-12-27')).toBe(0);
    expect(daysBetween('not-a-date', '2026-12-27')).toBe(0);
  });

  it('7일이면 지난주, 아니면 직전 측정 주(N일 전)로 부른다', () => {
    expect(previousWeekLabel({ weekStart: '2026-12-20' }, { weekStart: '2026-12-27' })).toBe('지난주');
    expect(previousWeekLabel({ weekStart: '2026-12-13' }, { weekStart: '2026-12-27' })).toBe('직전 측정 주(14일 전)');
    expect(previousWeekLabel({ weekStart: '2026-12-25' }, { weekStart: '2026-12-27' })).toBe('직전 측정 주(2일 전)');
  });

  it('diffWeeks가 두 측정 주 간격(dayGap)을 계산해 들고 온다', () => {
    const a = snapOf('2026-51주', '2026-12-13', [modelOf('a', 'A', 'B')]);
    const b = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')]);
    expect(diffWeeks(a, b).dayGap).toBe(14);
    expect(diffWeeks(b, snapOf('2027-01주', '2027-01-03', [modelOf('a', 'A', 'B')])).dayGap).toBe(7);
  });

  it('두 주의 methodologyVersion을 담는다', () => {
    const prevS = snapOf('2026-52주', '2026-12-20', [modelOf('a', 'A', 'B')]);
    prevS.meta.methodologyVersion = '7.2';
    const currS = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')]);
    const d = diffWeeks(prevS, currS);
    expect(d.previous.methodologyVersion).toBe('7.2');
    expect(d.current.methodologyVersion).toBe('7.3');
  });

  it('이전 주에 답이 없어 비교할 수 없는 AI는 comparable=false로 남는다', () => {
    const prevNoAnswers = snapOf('2026-52주', '2026-12-20', [modelOf('a', 'A', 'B')], { panel, answers: [] });
    const currAnswers = [
      answerOf('ai-a', 'q1', true, true),
      answerOf('ai-a', 'q2', true, false),
      answerOf('ai-b', 'q1', true, false),
      answerOf('ai-b', 'q2', false, false),
    ];
    const currWithAnswers = snapOf('2026-53주', '2026-12-27', [modelOf('a', 'A', 'B')], { panel, answers: currAnswers });
    const d = diffWeeks(prevNoAnswers, currWithAnswers);
    expect(d.aiChanges).toHaveLength(2);
    for (const row of d.aiChanges) {
      expect(row.wide.comparable).toBe(false);
      expect(row.grade.comparable).toBe(false);
      expect(row.wide.prevTotal).toBe(0);
      expect(row.wide.currTotal).toBe(2);
    }
  });
});
