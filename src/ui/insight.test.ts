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

  it('추천 모델 28개 = 있음 13 · 없음 7 · 확인 못 함 8, 출처 등급 16·4·8', () => {
    const d = insightOf(live);
    expect(d.totalModels).toBe(28);
    expect(d.yes).toBe(13);
    expect(d.no).toBe(7);
    expect(d.unknown).toBe(8);
    expect(d.yes + d.no + d.unknown).toBe(d.totalModels);
    expect(d.manufacturer).toBe(16);
    expect(d.thirdParty).toBe(4);
    expect(d.unverified).toBe(8);
    expect(d.weekStart).toBe('2026-12-20');
    expect(d.wideQuestionUrl).toContain('/q/fashion-shoes-best-wide-feet');
  });
});
