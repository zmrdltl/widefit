import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import mockJson from '../data/snapshot.mock.json';
import type { Snapshot } from '../data/types';
import { answerItemsOf, filterAnswers, isWideConfirmedTier } from './evidence-drawer';
import { aiReportOf } from './ai-report';

const live = liveJson as unknown as Snapshot;
const mock = mockJson as unknown as Snapshot;

describe('답변 근거(answers) — 인사이트 숫자와 실제 답변 목록이 맞는다', () => {
  it('발볼·넓은 사이즈 언급 수와 2E·4E 폭 표기 수가 통계와 같다 [일반]', () => {
    expect(live.answers).toHaveLength(live.stats?.shoeAnswers ?? -1);
    expect(filterAnswers(live, { kind: 'wide' })).toHaveLength(live.stats?.shoeWideAny ?? -1);
    expect(filterAnswers(live, { kind: 'grade' })).toHaveLength(live.stats?.shoeWideGrade ?? -1);
  });

  it('폭 표기 5편의 발췌에는 실제로 2E·4E가 들어 있다', () => {
    for (const a of filterAnswers(live, { kind: 'grade' })) {
      expect(a.gradeMention).toBe(true);
      expect(a.excerpt).toMatch(/(^|[^a-z0-9])[24]e([^a-z0-9]|$)/i);
      expect(a.excerpt.length).toBeGreaterThan(10);
    }
  });

  it('답변마다 AI 이름·질문·GenRank.com 질문 링크·언급 모델 링크가 있다', () => {
    const items = answerItemsOf(live, { kind: 'wide' });
    expect(items).toHaveLength(live.stats?.shoeWideAny ?? -1);
    for (const item of items) {
      expect(item.aiName.length).toBeGreaterThan(0);
      expect(item.questionText.length).toBeGreaterThan(0);
      expect(item.questionUrl).toContain('https://www.genrank.com/ko-kr/q/');
      expect(item.appQuestionPath.startsWith('/widefit/question/')).toBe(true);
      expect(item.excerpt.length).toBeGreaterThan(0);
      for (const m of item.models) {
        expect(m.url).toContain('https://www.genrank.com/ko-kr/e/');
        expect(m.appPath.startsWith('/widefit/model/')).toBe(true);
        expect(m.tierLabel.length).toBeGreaterThan(0);
      }
    }
  });

  it('AI별 답변 목록은 그 AI가 실제로 답한 러닝화 질문 수만큼이고, 그 안의 모델을 합치면 성적표의 분모와 같다', () => {
    const report = aiReportOf(live);
    const shoeQIds = new Set(live.questions.filter((q) => (q.role ?? 'shoe') === 'shoe').map((q) => q.id));
    for (const row of report.rows) {
      const items = answerItemsOf(live, { kind: 'ai', aiId: row.aiId });
      const answeredQuestions = new Set(
        (live.answers ?? []).filter((a) => a.aiId === row.aiId && shoeQIds.has(a.questionId)).map((a) => a.questionId),
      );
      expect(items.length).toBe(answeredQuestions.size);
      expect(items.length).toBeLessThanOrEqual(live.stats?.shoeQuestionCount ?? 6);
      expect(items.every((i) => i.aiId === row.aiId)).toBe(true);
      const slugs = new Set(items.flatMap((i) => i.models.map((m) => m.slug)));
      expect(slugs.size).toBe(row.recommended);
      expect(items.flatMap((i) => i.models).filter((m) => m.wide).length).toBeGreaterThanOrEqual(row.wideConfirmed);
    }
  });

  it('모든 모델이 답변 근거의 언급 모델에 한 번 이상 나온다', () => {
    // 모든 러닝화 답변의 언급 모델 합집합 = 추천 모델 전체
    const every = new Set((live.answers ?? []).flatMap((a) => a.modelSlugs));
    expect(every.size).toBe(live.models.length);
    for (const m of live.models) expect(every.has(m.entitySlug ?? '')).toBe(true);
  });

  it('근거 등급이 확인 등급이면 wide, 없음·확인 못 함이면 wide가 아니다', () => {
    expect(isWideConfirmedTier('official')).toBe(true);
    expect(isWideConfirmedTier('retailer')).toBe(true);
    expect(isWideConfirmedTier('past_record')).toBe(true);
    expect(isWideConfirmedTier('unconfirmed')).toBe(false);
    expect(isWideConfirmedTier('none')).toBe(false);
  });

  it('answers가 없는 샘플 스냅샷은 빈 목록을 돌려준다', () => {
    expect(filterAnswers(mock, { kind: 'wide' })).toEqual([]);
    expect(answerItemsOf(mock, { kind: 'grade' })).toEqual([]);
  });
});
