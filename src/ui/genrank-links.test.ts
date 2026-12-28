import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { wideOptionStats } from '../../scripts/lib/page-meta.mjs';
import { aiReportOf } from './ai-report';
import { brandReportOf } from './brand-report';
import {
  aiQuestionLinks,
  brandModelLinks,
  confirmedModelLinks,
  modelQuestionLinks,
  questionCountLinks,
  questionShortLabel,
  unspokenLinks,
} from './genrank-links';

const live = liveJson as unknown as Snapshot;

describe('숫자 옆 GenRank.com 원문 링크 — 스냅샷과 같은 원천', () => {
  it('인사이트 두 수치의 질문별 링크 개수 합이 스냅샷 통계와 같다 [일반]', () => {
    const wide = questionCountLinks(live, 'wide');
    const grade = questionCountLinks(live, 'grade');
    const sum = (items: typeof wide) =>
      items.reduce((n, item) => n + Number((item.countText ?? '0/0').split('/')[0]), 0);
    expect(sum(wide)).toBe(live.stats?.shoeWideAny);
    expect(sum(grade)).toBe(live.stats?.shoeWideGrade);
    expect(wide.length).toBeGreaterThan(0);
    expect(grade.length).toBeGreaterThan(0);
    for (const item of [...wide, ...grade]) {
      expect(item.url).toContain('https://www.genrank.com/ko-kr/q/');
      expect(item.label.length).toBeGreaterThan(0);
      expect(item.countText).toMatch(/^\d+\/\d+$/);
    }
  });

  it('AI 성적표 각 줄 옆 링크는 그 AI가 답한 질문 수와 같고 모두 GenRank 질문 주소다 [일반]', () => {
    const report = aiReportOf(live);
    for (const row of report.rows) {
      const links = aiQuestionLinks(live, row.aiId);
      expect(links.length).toBeGreaterThan(0);
      for (const item of links) expect(item.url).toContain('https://www.genrank.com/ko-kr/q/');
    }
  });

  it('브랜드 각 줄 옆 링크는 그 브랜드 모델의 GenRank 모델 페이지 주소다 [일반]', () => {
    const report = brandReportOf(live);
    for (const row of report.rows) {
      const links = brandModelLinks(row.models as ReadonlyArray<{ name: string; url?: string }>);
      expect(links.length).toBe(row.total);
      for (const item of links) expect(item.url).toContain('https://www.genrank.com/ko-kr/e/');
    }
  });

  it('근거를 붙인 모델 링크 수는 발볼 넓은 사이즈 옵션이 있는 모델 수와 같다 [일반]', () => {
    const links = confirmedModelLinks(live);
    expect(links.length).toBe(wideOptionStats(live).wideYes);
    for (const item of links) expect(item.url).toContain('https://www.genrank.com/ko-kr/e/');
  });

  it('모델 행의 질문 링크는 그 모델이 언급된 질문 주소를 가리킨다 [일반]', () => {
    for (const m of live.models.slice(0, 6)) {
      const ids = m.appearances.map((a) => a.questionId);
      const links = modelQuestionLinks(live, ids);
      expect(links.length).toBe(new Set(ids).size);
      for (const item of links) expect(item.url).toContain('https://www.genrank.com/ko-kr/q/');
    }
  });

  it('03 구매 전 꼭 확인할 것 — fact마다 원문 링크가 있고 모두 GenRank 주소다 [일반]', () => {
    for (const fact of live.unspoken) {
      const links = unspokenLinks(live, fact.id);
      expect(links.length, fact.id).toBeGreaterThan(0);
      for (const item of links) {
        expect(item.url, fact.id).toMatch(/^https:\/\/www\.genrank\.com\/ko-kr\/(q|c)\//);
        expect(item.label.length).toBeGreaterThan(0);
      }
    }
  });

  it('질문 링크 글자는 짧게 줄이고 빈 이름을 만들지 않는다 [일반]', () => {
    expect(questionShortLabel('요즘 많이 신는 러닝화 추천해 줘')).toBe('요즘 많이 신는 러닝화');
    expect(questionShortLabel('러닝 입문자에게 좋은 러닝화는?')).toMatch(/^러닝 입문자에게 좋은 .*…$/);
    expect(questionShortLabel('가성비 좋은 러닝화는?').length).toBeLessThanOrEqual(14);
    for (const q of live.questions) {
      const label = questionShortLabel(q.text);
      expect(label.length).toBeGreaterThan(0);
      expect(label.length).toBeLessThanOrEqual(14);
    }
  });
});
