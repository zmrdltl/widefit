import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { insightOf } from './insight';

const live = liveJson as unknown as Snapshot;

describe('insightOf — AI 추천에 빠진 것 수치', () => {
  it('답변 36편 중 발볼 언급 78% vs 2E·4E 표기 14%', () => {
    const d = insightOf(live);
    expect(d.answers).toBe(36);
    expect(d.mentioned).toBe(28);
    expect(d.mentionedPct).toBe(78);
    expect(d.gradeMentions).toBe(5);
    expect(d.gradePct).toBe(14);
    expect(d.wideAnswers).toBe(6);
    expect(d.wideGradeMentions).toBe(6);
    expect(d.panelCount).toBe(6);
  });

  it('추천 모델 28개 = 제조사 공식 5 · 판매처 참고 7 · 과거 확인 1 · 확인 못 함 10 · 없음 5 (합 28)', () => {
    const d = insightOf(live);
    expect(d.totalModels).toBe(28);
    expect(d.official).toBe(5);
    expect(d.retailer).toBe(7);
    expect(d.pastRecord).toBe(1);
    expect(d.unconfirmed).toBe(10);
    expect(d.none).toBe(5);
    expect(d.official + d.retailer + d.pastRecord + d.unconfirmed + d.none).toBe(d.totalModels);
    expect(d.weekStart).toBe('2026-12-20');
    expect(d.wideQuestionUrl).toContain('/q/fashion-shoes-best-wide-feet');
  });
});
