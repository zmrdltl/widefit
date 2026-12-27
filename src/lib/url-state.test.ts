import { describe, expect, it } from 'vitest';
import {
  homePath,
  modelHref,
  modelPagePath,
  modelPageUrl,
  parseRoute,
  questionHref,
  questionPagePath,
  questionPageUrl,
  replaceRoute,
  routeTitle,
  SITE_BASE_PATH,
} from './url-state';

describe('url-state — 모델·질문 전용 정적 주소와 query 호환', () => {
  it('정적 경로 /model/<slug>/, /question/<slug>/ 에서 한글 slug를 읽는다', () => {
    expect(parseRoute('', '/widefit/model/%EC%95%84%EC%8B%9D%EC%8A%A4-%EB%85%B8%EB%B0%94%EB%B8%94%EB%9D%BC%EC%8A%A4%ED%8A%B85/')).toEqual({
      modelSlug: '아식스-노바블라스트5',
      questionSlug: null,
    });
    expect(parseRoute('', '/widefit/model/아식스-노바블라스트5')).toEqual({
      modelSlug: '아식스-노바블라스트5',
      questionSlug: null,
    });
    expect(parseRoute('', '/widefit/question/sports-running-best-general/')).toEqual({
      modelSlug: null,
      questionSlug: 'sports-running-best-general',
    });
    expect(parseRoute('', '/widefit/')).toEqual({ modelSlug: null, questionSlug: null });
    expect(parseRoute('', '/')).toEqual({ modelSlug: null, questionSlug: null });
  });

  it('기존 query 주소(?model=·?question=)도 그대로 읽는다', () => {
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
    // 경로가 우선한다 — 정적 경로 페이지에 query가 붙어도 경로를 따른다
    expect(parseRoute('?model=다른모델', '/widefit/model/asics-novablast-6-2/')).toEqual({
      modelSlug: 'asics-novablast-6-2',
      questionSlug: null,
    });
  });

  it('사이트 루트 경로(/widefit/)와 정적 주소를 만든다', () => {
    expect(SITE_BASE_PATH).toBe('/widefit/');
    expect(homePath()).toBe('/widefit/');
    expect(modelPagePath('뉴발란스-1080-v15')).toBe('/widefit/model/%EB%89%B4%EB%B0%9C%EB%9E%80%EC%8A%A4-1080-v15/');
    expect(questionPagePath('sports-running-best-general')).toBe('/widefit/question/sports-running-best-general/');
    expect(modelHref('a b')).toBe('/widefit/model/a%20b/');
    expect(questionHref('q-1')).toBe('/widefit/question/q-1/');
    expect(modelPageUrl('https://zmrdltl.github.io/widefit/', '뉴발란스-1080-v15')).toBe(
      'https://zmrdltl.github.io/widefit/model/%EB%89%B4%EB%B0%9C%EB%9E%80%EC%8A%A4-1080-v15/',
    );
    expect(questionPageUrl('https://zmrdltl.github.io/widefit/', 'sports-running-best-general')).toBe(
      'https://zmrdltl.github.io/widefit/question/sports-running-best-general/',
    );
  });

  it('replaceRoute는 정적 경로로 바꾸고 기존 query는 지운다(hash는 유지·지정 가능)', () => {
    const next = replaceRoute('https://zmrdltl.github.io/widefit/?question=abc#cross', { modelSlug: '모델-1' });
    expect(next).toBe('https://zmrdltl.github.io/widefit/model/%EB%AA%A8%EB%8D%B8-1/#cross');
    const noHash = replaceRoute(next, { modelSlug: '모델-2' }, { hash: '' });
    expect(noHash).toBe('https://zmrdltl.github.io/widefit/model/%EB%AA%A8%EB%8D%B8-2/');
    const question = replaceRoute(next, { modelSlug: null, questionSlug: 'sports-running-best-general' }, { hash: 'cross' });
    expect(question).toBe('https://zmrdltl.github.io/widefit/question/sports-running-best-general/#cross');
    const cleared = replaceRoute(next, { modelSlug: null, questionSlug: null }, { hash: 'cross' });
    expect(cleared).toBe('https://zmrdltl.github.io/widefit/#cross');
    // 예전 query 주소에서 출발해도 같은 정적 경로로 바뀐다
    const fromQuery = replaceRoute('https://zmrdltl.github.io/widefit/?model=abc', { modelSlug: null, questionSlug: null });
    expect(fromQuery).toBe('https://zmrdltl.github.io/widefit/');
  });

  it('제목은 모델·질문 페이지에서만 바뀐다', () => {
    expect(routeTitle({ modelSlug: 'x', questionSlug: null }, 'ASICS Novablast 6', null)).toBe('ASICS Novablast 6 — 발볼 넓은 사이즈 확인 · 한치수');
    expect(routeTitle({ modelSlug: null, questionSlug: 'q' }, null, '가성비 좋은 러닝화는?')).toBe('가성비 좋은 러닝화는? — AI 답변 살펴보기 · 한치수');
    expect(routeTitle({ modelSlug: null, questionSlug: null }, null, null)).toBeNull();
  });
});
