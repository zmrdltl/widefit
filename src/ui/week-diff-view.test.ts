import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../data/types';
import { diffWeeks, previousWeekLabel } from '../lib/week-diff';
import {
  MODEL_NAME_NOTE,
  methodologyNote,
  rateMissingText,
  rateValueText,
  weekDiffBasis,
  weekDiffInsight,
  weekDiffOverline,
  weekDiffTabText,
  weekDiffTitle,
} from './week-diff-view';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataOf = (file: string): Snapshot =>
  JSON.parse(readFileSync(path.join(ROOT, 'data', file), 'utf8')) as Snapshot;

const prev = dataOf('genrank-2026-12-20.snapshot.json');
const curr = dataOf('genrank-2026-12-27.snapshot.json');
const diff = diffWeeks(prev, curr);

const withWeek = (base: Snapshot, weekStart: string, edition: string): Snapshot => ({
  ...base,
  meta: { ...base.meta, weekStart, edition, weekLabel: `${weekStart} 주` },
});

describe('지난주 변화 탭 문구 — 실제 두 주 자료에서 계산', () => {
  it('한 줄 요약이 실측 변화 수치를 담고, 하드코딩이 아니라 계산값이다', () => {
    const text = weekDiffInsight(diff);
    expect(text).toContain('AI가 추천한 러닝화는 지난주 28개에서 이번 주 30개로 2개 늘었어요');
    expect(text).toContain('러닝화 답변 중 발볼·넓은 사이즈를 말한 답은 28/36편 → 27/36편: 1건 감소(77.8%→75%, 표본 36편·2주라 추세 단정 불가)');
    expect(text).toContain('2E·4E 폭 표기까지 말한 답은 5/36편 → 6/36편: 1건 증가(13.9%→16.7%, 표본 36편·2주라 추세 단정 불가)');
    expect(text).toContain('Naver AI Tab ▼ 1건 감소(3/6 50% → 2/6 33.3%, 표본 6편·2주라 추세 단정 불가)');
    expect(text).toContain('GPT-6 Luna ▲ 1건 증가(0/6 0% → 1/6 16.7%, 표본 6편·2주라 추세 단정 불가)');
    expect(text).toContain('Google AI Overviews ▲ 1건 증가(2/6 33.3% → 3/6 50%, 표본 6편·2주라 추세 단정 불가)');
    // 바뀌지 않은 AI는 AI별 변화 문장에 넣지 않는다
    expect(text).not.toContain('Claude Haiku 5.5 ▲');
    expect(text).not.toContain('Claude Haiku 5.5 ▼');
    expect(text).not.toContain('AI 6곳');
  });

  it('말투: ~습니다/입니다 0건 · 내부 이름 0건', () => {
    const text = `${weekDiffInsight(diff)} ${weekDiffBasis(diff)}`;
    expect(text).not.toMatch(/습니다|입니다/);
    expect(text.toLowerCase()).not.toContain('meenseek');
    expect(text).not.toContain('스냅샷');
  });

  it('기준 문장에 비교한 두 측정 주·질문 수·답변 수·표본 한계가 들어간다', () => {
    const basis = weekDiffBasis(diff);
    expect(basis).toContain('2026-52주(2026-12-20)');
    expect(basis).toContain('2026-53주(2026-12-27)');
    expect(basis).toContain('러닝화 질문 6개');
    expect(basis).toContain('답변 36편');
    expect(basis).toContain('AI가 추천한 러닝화 중 두 곳 이상이 추천한 모델');
    expect(basis).toContain('표본 밖');
    // 'AI 6곳' 숫자·AI 이름 줄줄이 나열은 쓰지 않는다
    expect(basis).not.toContain('AI 6곳');
    expect(basis).not.toContain('6곳');
    expect(basis).not.toContain('GPT-6 Luna');
    expect(basis).not.toContain('Claude Haiku 5.5');
    // 원천 측정 기준이 7.2 → 7.3으로 바뀐 것을 밝힌다
    expect(basis).toContain('측정 기준이 바뀌었어요(7.2 → 7.3)');
    // 출처에 적힌 이름 기준이라 표기만 다른 신발이 따로 잡힐 수 있음을 밝힌다
    expect(basis).toContain(MODEL_NAME_NOTE);
    expect(basis).toContain('클리프턴/클리프톤');
  });

  it('측정 기준 표시: 방법론이 다르면 변경, 같으면 동일 기준', () => {
    expect(methodologyNote(diff)).toBe('측정 기준 7.2 → 7.3 변경');
    const same = diffWeeks(withWeek(curr, '2027-01-03', '2027-01주'), withWeek(curr, '2027-01-10', '2027-02주'));
    expect(methodologyNote(same)).toBe('측정 기준 7.3 동일');
  });

  it('비율 문자열은 "지난주 → 이번 주" 형식이고, 비교 불가면 어느 쪽 답이 없는지 밝힌다', () => {
    expect(rateValueText(diff.wideMention)).toBe('28/36 78% → 27/36 75%');
    expect(rateValueText(diff.gradeMention)).toBe('5/36 14% → 6/36 17%');
    expect(rateValueText({ ...diff.wideMention, comparable: false })).toBe('비교할 답이 없어요');
    expect(
      rateValueText({ ...diff.wideMention, comparable: false, prevTotal: 0, prevCount: 0, prevPct: 0 }),
    ).toBe('지난주 답이 없어요 · 이번 주 27/36 75%');
    expect(
      rateValueText({ ...diff.wideMention, comparable: false, currTotal: 0, currCount: 0, currPct: 0 }),
    ).toBe('이번 주 답이 없어요 · 지난주 28/36 78%');
    expect(
      rateValueText({ ...diff.wideMention, comparable: false, prevTotal: 0, prevCount: 0, prevPct: 0, currTotal: 0, currCount: 0, currPct: 0 }),
    ).toBe('두 주 모두 답이 없어요');
    expect(rateMissingText(diff.wideMention)).toBe('');
    expect(rateMissingText({ ...diff.wideMention, comparable: false, prevTotal: 0, prevCount: 0, prevPct: 0 })).toBe(
      '지난주 답이 없어 비교할 수 없어요',
    );
    expect(rateMissingText({ ...diff.wideMention, comparable: false, currTotal: 0, currCount: 0, currPct: 0 })).toBe(
      '이번 주 답이 없어 비교할 수 없어요',
    );
    expect(
      rateMissingText({ ...diff.wideMention, comparable: false, prevTotal: 0, prevCount: 0, prevPct: 0, currTotal: 0, currCount: 0, currPct: 0 }),
    ).toBe('두 주 모두 답이 없어요');
  });

  it('변화가 없는 7일 뒤 주끼리 비교하면 "그대로" 문장이 나온다', () => {
    const same = diffWeeks(withWeek(curr, '2027-01-03', '2027-01주'), withWeek(curr, '2027-01-10', '2027-02주'));
    const text = weekDiffInsight(same);
    expect(text).toContain('지난주와 같은 30개예요');
    expect(text).toContain('지난주와 같았어요');
    expect(text).toContain('두 비율 모두 지난주와 같았어요');
    expect(weekDiffBasis(same)).toContain('2027-01주(2027-01-03)와 2027-02주(2027-01-10)');
  });
});

describe('측정 간격이 7일이 아니면 "지난주"라고 하지 않는다', () => {
  it('7일 간격은 그대로 "지난주"이고 방법론 버전을 들고 온다', () => {
    expect(diff.dayGap).toBe(7);
    expect(previousWeekLabel(diff.previous, diff.current)).toBe('지난주');
    expect(diff.previous.methodologyVersion).toBe('7.2');
    expect(diff.current.methodologyVersion).toBe('7.3');
    expect(weekDiffTabText(diff)).toBe('지난주 변화');
    expect(weekDiffOverline(diff)).toBe('지난주와 달라진 점');
    expect(weekDiffTitle(diff)).toContain('지난주와 비교하면');
  });

  it('14일 간격이면 탭·제목도 "직전 측정 주"로 바꾼다', () => {
    const d = diffWeeks(withWeek(prev, '2026-12-13', '2026-51주'), curr);
    expect(weekDiffTabText(d)).toBe('직전 측정 주 변화');
    expect(weekDiffOverline(d)).toBe('직전 측정 주와 달라진 점');
    expect(weekDiffTitle(d)).toContain('직전 측정 주와 비교하면');
    expect(weekDiffTitle(d)).not.toContain('지난주');
  });

  it('14일 간격이면 "직전 측정 주(14일 전)"로 부른다', () => {
    const prev14 = withWeek(prev, '2026-12-13', '2026-51주');
    const d = diffWeeks(prev14, curr);
    expect(d.dayGap).toBe(14);
    expect(previousWeekLabel(d.previous, d.current)).toBe('직전 측정 주(14일 전)');
    const text = weekDiffInsight(d);
    expect(text).toContain('직전 측정 주(14일 전)');
    expect(text).not.toContain('지난주');
    expect(text).toContain('AI가 추천한 러닝화는 직전 측정 주(14일 전) 28개에서 이번 주 30개로 2개 늘었어요');
  });
});

describe('이전 주 답이 없는 AI가 있을 때 — 비교 가능한 쌍만 집계하고 미확인을 밝힌다', () => {
  it('이전 주에 AI별 답이 하나도 없으면 "변화 없음"이라고 하지 않는다', () => {
    const prevNone: Snapshot = { ...prev, answers: [] };
    const d = diffWeeks(prevNone, curr);
    const text = weekDiffInsight(d);
    expect(text).toContain('지난주 AI별 답이 없어 변화를 확인하지 못했어요');
    expect(text).not.toContain('이번 주 AI별 답이 없어');
    expect(text).not.toContain('같았어요');
    expect(text).not.toContain('변화 없음');
  });

  it('일부 AI만 이전 주 답이 없으면 비교 가능한 N곳 기준과 나머지 미확인을 밝힌다', () => {
    const prevPartial: Snapshot = {
      ...prev,
      answers: (prev.answers ?? []).filter((a) => a.aiId !== 'openai/gpt-6-luna'),
    };
    const d = diffWeeks(prevPartial, curr);
    const text = weekDiffInsight(d);
    expect(text).toContain('비교 가능한 5곳 기준으로 보면');
    expect(text).toContain('나머지 1곳은 지난주 답이 없어 미확인으로 남겼어요');
    expect(text).not.toContain('이번 주 답이 없어');
    // 비교 불가인 AI는 변화 문장에 넣지 않는다
    expect(text).not.toContain('GPT-6 Luna');
  });
});

describe('이번 주 AI 답만 빠진 경우 — 지난주 누락으로 잘못 말하지 않는다 (Dots 반례 ①)', () => {
  it('이번 주 한 AI 답만 빠지면 "이번 주 답이 없어"로 밝히고 "지난주 답이 없어"라고 하지 않는다', () => {
    const currPartial: Snapshot = {
      ...curr,
      answers: (curr.answers ?? []).filter((a) => a.aiId !== 'openai/gpt-6-luna'),
    };
    const d = diffWeeks(prev, currPartial);
    const text = weekDiffInsight(d);
    expect(text).toContain('비교 가능한 5곳 기준으로 보면');
    expect(text).toContain('나머지 1곳은 이번 주 답이 없어 미확인으로 남겼어요');
    expect(text).not.toContain('지난주 답이 없어');
    expect(text).not.toContain('이전 주 답이 없어');
    const row = d.aiChanges.find((r) => r.aiId === 'openai/gpt-6-luna')!;
    expect(row.wide.comparable).toBe(false);
    expect(rateMissingText(row.wide)).toBe('이번 주 답이 없어 비교할 수 없어요');
    expect(rateValueText(row.wide)).toBe(
      `이번 주 답이 없어요 · 지난주 ${row.wide.prevCount}/${row.wide.prevTotal} ${row.wide.prevPct}%`,
    );
    expect(rateValueText(row.wide)).not.toContain('지난주 답이 없어요');
  });

  it('이번 주 AI 답이 하나도 없으면 "이번 주 AI별 답이 없어"로 밝힌다', () => {
    const currNone: Snapshot = { ...curr, answers: [] };
    const d = diffWeeks(prev, currNone);
    const text = weekDiffInsight(d);
    expect(text).toContain('이번 주 AI별 답이 없어 변화를 확인하지 못했어요');
    expect(text).not.toContain('지난주 AI별 답이 없어');
    expect(text).not.toContain('이전 주 AI별 답이 없어');
  });

  it('이번 주 답변 자체가 없으면(통계 포함) 비율 비교 불가 이유도 이번 주로 밝히고 분모를 양쪽 다 적는다', () => {
    const currEmpty: Snapshot = { ...curr, answers: [], stats: undefined };
    const d = diffWeeks(prev, currEmpty);
    expect(d.wideMention.comparable).toBe(false);
    expect(d.wideMention.prevTotal).toBe(36);
    expect(d.wideMention.currTotal).toBe(0);
    expect(rateMissingText(d.wideMention)).toBe('이번 주 답이 없어 비교할 수 없어요');
    const text = weekDiffInsight(d);
    expect(text).toContain('이번 주 AI별 답이 없어 변화를 확인하지 못했어요');
    expect(text).not.toContain('지난주 답이 없어');
    expect(weekDiffBasis(d)).toContain('답변이 36편 → 0편으로');
    expect(weekDiffBasis(d)).toContain('각 주 답변 수를 분모로 따로 센 값');
  });

  it('두 주 모두 답이 없는 AI와 한쪽만 빠진 AI가 섞이면 쪽별로 나눠 적는다', () => {
    const extra = { id: 'x-ai', name: 'Extra AI', provider: 'Test' };
    const prevMix: Snapshot = {
      ...prev,
      panel: [...(prev.panel ?? []), extra],
      answers: (prev.answers ?? []).filter((a) => a.aiId !== 'openai/gpt-6-luna'),
    };
    const currMix: Snapshot = {
      ...curr,
      panel: [...(curr.panel ?? []), extra],
      answers: (curr.answers ?? []).filter((a) => a.aiId !== 'serpapi/naver-ai-mode'),
    };
    const d = diffWeeks(prevMix, currMix);
    const text = weekDiffInsight(d);
    expect(text).toContain('비교 가능한 4곳 기준으로 보면');
    expect(text).toContain('나머지 3곳은 지난주 답 1곳·이번 주 답 1곳·두 주 모두 답 1곳이 없어 미확인으로 남겼어요');
  });

  it('두 주 모두에 답이 있는 AI가 하나도 없으면 어느 쪽이 없는지 구분한다', () => {
    const prevNone: Snapshot = { ...prev, answers: [] };
    const currNone: Snapshot = { ...curr, answers: [] };
    expect(weekDiffInsight(diffWeeks(prevNone, currNone))).toContain('두 주 모두 AI별 답이 없어 변화를 확인하지 못했어요');
    const disjointPrev: Snapshot = { ...prev, answers: (prev.answers ?? []).filter((a) => a.aiId === 'openai/gpt-6-luna') };
    const disjointCurr: Snapshot = { ...curr, answers: (curr.answers ?? []).filter((a) => a.aiId === 'serpapi/naver-ai-mode') };
    const disjoint = weekDiffInsight(diffWeeks(disjointPrev, disjointCurr));
    expect(disjoint).toContain('두 주를 함께 비교할 수 있는 AI가 없어 변화를 확인하지 못했어요');
    expect(disjoint).not.toContain('지난주 AI별 답이 없어');
    expect(disjoint).not.toContain('이번 주 AI별 답이 없어');
  });
});

describe('측정 기준(방법론)이 미상일 때 — "동일"이라고 단정하지 않는다 (Dots 반례 ②)', () => {
  it('이전 주 기준만 미상이면 "이전 주 기준 미확인"이라고 밝히고 동일·두 주 모두라고 하지 않는다', () => {
    const prevUnknown: Snapshot = { ...prev, meta: { ...prev.meta, methodologyVersion: '' } };
    const d = diffWeeks(prevUnknown, curr);
    expect(methodologyNote(d)).toBe('이전 주 기준 미확인');
    const basis = weekDiffBasis(d);
    expect(basis).toContain('이전 주 기준 미확인');
    expect(basis).not.toContain('동일');
    expect(basis).not.toContain('두 주 모두 측정 기준');
  });

  it('이번 주 기준만 미상이면 "이번 주 기준 미확인"이라고 밝힌다', () => {
    const currUnknown: Snapshot = { ...curr, meta: { ...curr.meta, methodologyVersion: '' } };
    const d = diffWeeks(prev, currUnknown);
    expect(methodologyNote(d)).toBe('이번 주 기준 미확인');
    const basis = weekDiffBasis(d);
    expect(basis).toContain('이번 주 기준 미확인');
    expect(basis).not.toContain('동일');
    expect(basis).not.toContain('두 주 모두 측정 기준');
  });

  it('두 주 모두 미상이면 "두 주 모두 기준 미확인"이라고 밝힌다', () => {
    const prevUnknown: Snapshot = { ...prev, meta: { ...prev.meta, methodologyVersion: '' } };
    const currUnknown: Snapshot = { ...curr, meta: { ...curr.meta, methodologyVersion: '' } };
    const d = diffWeeks(prevUnknown, currUnknown);
    expect(methodologyNote(d)).toBe('두 주 모두 기준 미확인');
    const basis = weekDiffBasis(d);
    expect(basis).toContain('두 주 모두 측정 기준을 확인하지 못해');
    expect(basis).not.toContain('동일');
  });
});

describe('두 주 답변 수(분모)가 다를 때 — 양쪽 분모를 모두 적는다 (Dots 반례 ③)', () => {
  it('36편 → 30편처럼 분모가 바뀌면 셈 기준에 양쪽 분모와 따로 셌음을 적는다', () => {
    const curr30: Snapshot = { ...curr, stats: curr.stats ? { ...curr.stats, shoeAnswers: 30 } : undefined };
    const d = diffWeeks(prev, curr30);
    expect(d.wideMention.prevTotal).toBe(36);
    expect(d.wideMention.currTotal).toBe(30);
    const basis = weekDiffBasis(d);
    expect(basis).toContain('답변이 36편 → 30편으로');
    expect(basis).toContain('각 주 답변 수를 분모로 따로 센 값');
    expect(basis).not.toContain('답변 30편을');
    expect(rateValueText(d.wideMention)).toBe(
      `28/36 78% → ${d.wideMention.currCount}/30 ${d.wideMention.currPct}%`,
    );
    const text = weekDiffInsight(d);
    expect(text).toContain('28/36편 → 27/30편');
    expect(text).toContain('표본 30편·2주라 추세 단정 불가');
  });

  it('비율이 같아도 분모가 다르면 "같았어요" 문장에 양쪽 개수·분모를 적는다', () => {
    const prev36: Snapshot = { ...prev, stats: prev.stats ? { ...prev.stats, shoeAnswers: 36, shoeWideAny: 27, shoeWideGrade: 6 } : undefined };
    const curr32: Snapshot = { ...curr, stats: curr.stats ? { ...curr.stats, shoeAnswers: 32, shoeWideAny: 24, shoeWideGrade: 6 } : undefined };
    const d = diffWeeks(prev36, curr32);
    expect(d.wideMention.deltaPct).toBe(0);
    const text = weekDiffInsight(d);
    expect(text).toContain('러닝화 답변 중 발볼·넓은 사이즈를 말한 답은 27/36편(75%)에서 24/32편(75%)으로, 비율은 지난주와 같았어요');
  });
});

describe('질문 수가 주마다 다를 때 — 각 주 질문 수를 따로 적는다 (Dots 반례 ④)', () => {
  const droppedId = 'proposal-ko-4f8bf187';
  const currFiveQ: Snapshot = (() => {
    const answers = (curr.answers ?? []).filter((a) => a.questionId !== droppedId);
    const st = curr.stats;
    return {
      ...curr,
      questions: (curr.questions ?? []).filter((q) => q.id !== droppedId),
      answers,
      stats: st
        ? {
            ...st,
            shoeQuestionCount: 5,
            shoeAnswers: answers.length,
            shoeWideAny: answers.filter((a) => a.wideMention).length,
            shoeWideGrade: answers.filter((a) => a.gradeMention).length,
          }
        : undefined,
    };
  })();

  it('이전 질문 6개·답변 36편 → 이번 질문 5개·답변 30편이면 이번 주 질문 수를 이전 주 답변에 붙이지 않는다', () => {
    const d = diffWeeks(prev, currFiveQ);
    expect(d.prevQuestionCount).toBe(6);
    expect(d.questionCount).toBe(5);
    expect(d.wideMention.currTotal).toBe(30);
    const basis = weekDiffBasis(d);
    expect(basis).toContain('러닝화 질문 6개·답변 36편 → 질문 5개·답변 30편으로 달라');
    expect(basis).not.toContain('질문 5개에 달린');
    expect(basis).toContain('각 주 답변 수를 분모로 따로 센 값');
  });

  it('질문 수만 다르고 답변 수가 같아도 각 주 질문 수를 따로 적는다', () => {
    const currFiveQuestions: Snapshot = {
      ...curr,
      questions: (curr.questions ?? []).filter((q) => q.id !== droppedId),
    };
    const d = diffWeeks(prev, currFiveQuestions);
    expect(d.wideMention.prevTotal).toBe(36);
    expect(d.wideMention.currTotal).toBe(36);
    const basis = weekDiffBasis(d);
    expect(basis).toContain('러닝화 질문 6개·답변 36편 → 질문 5개·답변 36편으로 달라');
    expect(basis).not.toContain('질문 5개에 달린 답변 36편을');
  });

  it('장비 질문이 늘어도 러닝화 질문 수가 같으면 기존 문구를 유지한다', () => {
    const gear = (curr.questions ?? []).find((q) => q.role === 'gear');
    expect(gear).toBeTruthy();
    const withExtraGear: Snapshot = {
      ...curr,
      questions: [...(curr.questions ?? []), { ...gear!, id: 'gear-extra', slug: 'gear-extra' }],
    };
    const d = diffWeeks(prev, withExtraGear);
    expect(d.prevQuestionCount).toBe(6);
    expect(d.questionCount).toBe(6);
    expect(weekDiffBasis(d)).toContain('러닝화 질문 6개에 달린 답변 36편을 AI별로 센 값이고');
  });
});
