import { describe, expect, it } from 'vitest';
import {
  modelHref,
  modelPageUrl,
  parseRoute,
  questionHref,
  questionPageUrl,
  replaceRoute,
  routeTitle,
} from './url-state';

describe('url-state — 모델·질문 전용 주소', () => {
  it('쿼리에서 model·question slug를 읽는다(한글 인코딩 포함)', () => {
    expect(parseRoute('?model=%EC%95%84%EC%8B%9D%EC%8A%A4-%EB%85%B8%EB%B0%94%EB%B8%94%EB%9D%BC%EC%8A%A4%ED%8A%B85')).toEqual({
      modelSlug: '아식스-노바블라스트5',
      questionSlug: null,
    });
    expect(parseRoute('?question=fashion-shoes-best-wide-feet')).toEqual({
      modelSlug: null,
      questionSlug: 'fashion-shoes-best-wide-feet',
    });
    expect(parseRoute('')).toEqual({ modelSlug: null, questionSlug: null });
    expect(parseRoute('?model=  ')).toEqual({ modelSlug: null, questionSlug: null });
  });

  it('절대·상대 주소를 만든다', () => {
    expect(modelPageUrl('https://zmrdltl.github.io/widefit/', '뉴발란스-1080-v15')).toBe(
      'https://zmrdltl.github.io/widefit/?model=%EB%89%B4%EB%B0%9C%EB%9E%80%EC%8A%A4-1080-v15',
    );
    expect(questionPageUrl('https://zmrdltl.github.io/widefit/', 'sports-running-best-general')).toBe(
      'https://zmrdltl.github.io/widefit/?question=sports-running-best-general',
    );
    expect(modelHref('a b')).toBe('?model=a%20b');
    expect(questionHref('q-1')).toBe('?question=q-1');
  });

  it('replaceRoute는 기존 query·hash를 정리해 새 주소를 돌려준다', () => {
    const next = replaceRoute('https://zmrdltl.github.io/widefit/?question=abc#cross', { modelSlug: '모델-1' });
    expect(next).toContain('model=%EB%AA%A8%EB%8D%B8-1');
    expect(next).toContain('question=abc');
    const noHash = replaceRoute(next, { modelSlug: '모델-2' }, { hash: '' });
    expect(noHash).not.toContain('#');
    const cleared = replaceRoute(next, { modelSlug: null, questionSlug: null }, { hash: 'cross' });
    expect(cleared).toBe('https://zmrdltl.github.io/widefit/#cross');
  });

  it('제목은 모델·질문 페이지에서만 바뀐다', () => {
    expect(routeTitle({ modelSlug: 'x', questionSlug: null }, 'ASICS Novablast 6', null)).toBe('ASICS Novablast 6 — 발볼 넓은 사이즈 확인 · 한치수');
    expect(routeTitle({ modelSlug: null, questionSlug: 'q' }, null, '가성비 좋은 러닝화는?')).toBe('가성비 좋은 러닝화는? — AI 답변 살펴보기 · 한치수');
    expect(routeTitle({ modelSlug: null, questionSlug: null }, null, null)).toBeNull();
  });
});
