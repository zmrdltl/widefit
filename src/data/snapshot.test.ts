import { describe, expect, it } from 'vitest';
import liveJson from './snapshot.json';
import mockJson from './snapshot.mock.json';
import type { Snapshot } from './types';

const live = liveJson as unknown as Snapshot;
const mock = mockJson as unknown as Snapshot;

describe('실측 스냅샷 (snapshot.json, LIVE)', () => {
  it('출처·측정 주·모드가 실데이터로 표시된다', () => {
    expect(live.meta.mode).toBe('LIVE');
    expect(live.meta.mockLabel).toBeNull();
    expect(live.meta.source).toBe('GenRank.com');
    expect(live.meta.weekStart).toBe('2026-12-20');
    expect(live.meta.weekLabel).toBe('2026년 12월 20일 주');
    expect(live.meta.edition).toBe('2026-52주');
    expect(live.meta.methodologyVersion).toBe('7.2');
    expect(live.meta.fetchedAt).toMatch(/^2026-12-25T/);
  });

  it('스냅샷 어디에도 비밀값·금지 문자열이 없다', () => {
    const text = JSON.stringify(live).toLowerCase();
    expect(text).not.toContain('grk_');
    expect(text).not.toContain('authorization');
  });

  it('질문 8개: 러닝화 6 · 장비 1 · 발볼 1', () => {
    expect(live.questions.length).toBe(8);
    const roles = live.questions.map((q) => q.role);
    expect(roles.filter((r) => r === 'shoe').length).toBe(6);
    expect(roles.filter((r) => r === 'gear').length).toBe(1);
    expect(roles.filter((r) => r === 'wide').length).toBe(1);
    for (const q of live.questions) {
      expect(q.url.startsWith('https://www.genrank.com/ko-kr/q/')).toBe(true);
      expect(q.slug).toBeTruthy();
    }
  });

  it('모델 목록은 AI 호명 수 내림차순이고 GenRank 브랜드 페이지로 연결된다', () => {
    expect(live.models.length).toBeGreaterThanOrEqual(20);
    let prev = Number.POSITIVE_INFINITY;
    for (const m of live.models) {
      expect(m.aiCount).toBeLessThanOrEqual(prev);
      prev = m.aiCount;
      expect(m.aiTotal).toBe(6);
      expect(m.aiCount).toBeGreaterThanOrEqual(2);
      expect(m.url.startsWith('https://www.genrank.com/ko-kr/e/')).toBe(true);
    }
  });

  it('와이드 옵션은 확인한 모델만 verified 이고 근거 URL을 갖는다', () => {
    const verified = live.models.filter((m) => m.wide.verified);
    expect(verified.length).toBeGreaterThanOrEqual(10);
    for (const m of verified) {
      expect(m.wide.sourceUrl).toMatch(/^https:\/\//);
      expect(m.wide.checkedAt).toBe('2026-12-26');
    }
    expect(verified.some((m) => m.wide.options.length > 0)).toBe(true);
    expect(verified.some((m) => m.wide.options.length === 0)).toBe(true);
    expect(live.models.some((m) => !m.wide.verified && m.wide.options.length === 0)).toBe(true);
  });

  it('2026-12-26 29개 전수 검증 결과: 검증 24 · 미확인 5, 미확인은 옵션이 비어 있다', () => {
    expect(live.models.length).toBe(29);
    const verified = live.models.filter((m) => m.wide.verified);
    const unverified = live.models.filter((m) => !m.wide.verified);
    expect(verified.length).toBe(24);
    expect(unverified.length).toBe(5);
    expect(verified.filter((m) => m.wide.options.length > 0).length).toBe(14);
    // 확인 못 함 모델은 옵션을 비워 추천 필터(fitsFoot)에 섞이지 않게 한다
    for (const m of unverified) {
      expect(m.wide.options).toEqual([]);
    }
    // 세대 미특정 시리즈·성별 미고정 모델을 미확인으로 분리했다
    expect(unverified.map((m) => m.entitySlug).sort()).toEqual(
      [
        'new-balance-480-general-model',
        'new-balance-fresh-foam-x-1080-시리즈',
        '나이키-페가수스-시리즈',
        '노스랜드-카본-마라톤화',
        '아식스-젤-님버스',
      ].sort(),
    );
  });

  it('발견 문장 통계가 답 원문 집계와 맞는다', () => {
    expect(live.stats).toBeDefined();
    const s = live.stats!;
    expect(s.shoeQuestionCount).toBe(6);
    expect(s.shoeAnswers).toBe(36);
    expect(s.shoeWideAny).toBe(28);
    expect(s.shoeWideGrade).toBe(5);
    expect(s.wideAnswers).toBe(6);
    expect(s.wideGradeMentions).toBe(6);
    expect(s.intersectionCount).toBe(8);
    expect(live.unspoken.length).toBe(6);
    expect(live.unspoken.every((f) => f.kind === 'confirmed')).toBe(true);
    expect(live.unspoken.some((f) => /발볼.*질문/.test(f.statement))).toBe(true);
    expect(live.unspoken.some((f) => f.stat === '0개')).toBe(true);
  });

  it('인용 출처 요약이 있다 (답변 48편 전부 인용)', () => {
    expect(live.citationSummary).toBeDefined();
    const c = live.citationSummary!;
    expect(c.total).toBe(313);
    expect(c.answersTotal).toBe(48);
    expect(c.answersWithCitations).toBe(48);
    expect(c.distinctDomains).toBeGreaterThan(50);
    expect(c.topDomains[0]?.domain).toBe('product.shopping.naver.com');
    expect(c.types.length).toBeGreaterThanOrEqual(5);
  });

  it('패널·출처 링크가 있다', () => {
    expect(live.panel?.map((p) => p.name)).toContain('GPT-6 Luna');
    expect(live.panel?.length).toBe(6);
    expect(live.sources.some((s) => s.url.includes('/c/products-sports-running'))).toBe(true);
    expect(live.sources.some((s) => s.url.includes('/q/fashion-shoes-best-wide-feet'))).toBe(true);
  });
});

describe('샘플 픽스처 (snapshot.mock.json, MOCK)', () => {
  it('MOCK 표기가 있어 화면이 실데이터와 구분한다', () => {
    expect(mock.meta.mode).toBe('MOCK');
    expect(mock.meta.mockLabel).toContain('샘플');
    expect(mock.unspoken.some((f) => f.kind === 'sample')).toBe(true);
    expect(mock.models.length).toBeGreaterThan(0);
  });
});
