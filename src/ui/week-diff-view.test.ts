import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../data/types';
import { diffWeeks } from '../lib/week-diff';
import { rateValueText, weekDiffBasis, weekDiffInsight } from './week-diff-view';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataOf = (file: string): Snapshot =>
  JSON.parse(readFileSync(path.join(ROOT, 'data', file), 'utf8')) as Snapshot;

const prev = dataOf('genrank-2026-12-20.snapshot.json');
const curr = dataOf('genrank-2026-12-27.snapshot.json');
const diff = diffWeeks(prev, curr);

describe('지난주 변화 탭 문구 — 실제 두 주 자료에서 계산', () => {
  it('한 줄 요약이 실측 변화 수치를 담고, 하드코딩이 아니라 계산값이다', () => {
    const text = weekDiffInsight(diff);
    expect(text).toContain('지난주 28개에서 이번 주 30개로 2개 늘었어요');
    expect(text).toContain('28/36편(78%)에서 27/36편(75%)으로 3%포인트 줄었어요');
    expect(text).toContain('5/36편(14%)에서 6/36편(17%)으로 3%포인트 늘었어요');
    expect(text).toContain('Naver AI Tab ▼ 17%포인트(50% → 33%)');
    expect(text).toContain('GPT-6 Luna ▲ 17%포인트(0% → 17%)');
    expect(text).toContain('Google AI Overviews ▲ 17%포인트(33% → 50%)');
    // 바뀌지 않은 AI는 AI별 변화 문장에 넣지 않는다
    expect(text).not.toContain('Claude Haiku 5.5 ▲');
    expect(text).not.toContain('Claude Haiku 5.5 ▼');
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
    expect(basis).toContain('AI 6곳 중 2곳 이상');
    expect(basis).toContain('표본 밖');
  });

  it('비율 문자열은 "지난주 → 이번 주" 형식이고, 비교 불가면 안내 문구다', () => {
    expect(rateValueText(diff.wideMention)).toBe('28/36 78% → 27/36 75%');
    expect(rateValueText(diff.gradeMention)).toBe('5/36 14% → 6/36 17%');
    expect(rateValueText({ ...diff.wideMention, comparable: false })).toBe('비교할 답이 없어요');
  });

  it('변화가 없는 주끼리 비교하면 "그대로" 문장이 나온다', () => {
    const same = diffWeeks(curr, curr);
    const text = weekDiffInsight(same);
    expect(text).toContain('지난주와 같은 30개예요');
    expect(text).toContain('지난주와 같았어요');
    expect(text).toContain('두 비율 모두 지난주와 같았어요');
    expect(weekDiffBasis(same)).toContain('2026-53주(2026-12-27)와 2026-53주(2026-12-27)');
  });
});
