import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { insightOf } from './insight';

const live = liveJson as unknown as Snapshot;
/** 2026-52주 기준선에서만 도는 고정 수치 회귀. 새 주에서는 아래 일반 불변조건만 돈다. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

describe('insightOf — AI 추천에 빠진 것 수치', () => {
  it.skipIf(!IS_BASELINE_WEEK)('답변 36편 중 발볼 언급 78% vs 2E·4E 표기 14% [2026-52주 고정]', () => {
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

  it.skipIf(!IS_BASELINE_WEEK)('추천 모델 28개 = 제조사 공식 5 · 판매처 참고 7 · 과거 확인 1 · 확인 못 함 10 · 없음 5 (합 28) [고정]', () => {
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

  it('수치가 스냅샷 통계·모델 수와 서로 맞는다 [일반]', () => {
    const d = insightOf(live);
    const s = live.stats!;
    expect(d.answers).toBe(s.shoeAnswers);
    expect(d.mentioned).toBe(s.shoeWideAny);
    expect(d.gradeMentions).toBe(s.shoeWideGrade);
    expect(d.wideAnswers).toBe(s.wideAnswers);
    expect(d.wideGradeMentions).toBe(s.wideGradeMentions);
    expect(d.panelCount).toBe(live.panel?.length ?? 6);
    expect(d.mentionedPct).toBe(d.answers > 0 ? Math.round((d.mentioned / d.answers) * 100) : 0);
    expect(d.gradePct).toBe(d.answers > 0 ? Math.round((d.gradeMentions / d.answers) * 100) : 0);
    expect(d.totalModels).toBe(live.models.length);
    expect(d.official + d.retailer + d.pastRecord + d.unconfirmed + d.none).toBe(d.totalModels);
    expect(d.weekStart).toBe(live.meta.weekStart);
    expect(d.weekLabel).toBe(live.meta.weekLabel);
    expect(d.wideQuestionUrl).toContain('/q/fashion-shoes-best-wide-feet');
  });
});
