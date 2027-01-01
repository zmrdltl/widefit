import { describe, expect, it } from 'vitest';
import {
  brandHref,
  brandPagePath,
  brandPageUrl,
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
  widthHref,
  widthPagePath,
  widthPageUrl,
} from './url-state';

const EMPTY = { modelSlug: null, questionSlug: null, brandSlug: null, widthKey: null };

describe('url-state — 모델·질문·브랜드·발볼 등급 전용 정적 주소와 query 호환', () => {
  it('정적 경로 /model/<slug>/, /question/<slug>/, /brand/<slug>/, /width/<2e|4e>/ 에서 값을 읽는다', () => {
    expect(parseRoute('', '/widefit/model/%EC%95%84%EC%8B%9D%EC%8A%A4-%EB%85%B8%EB%B0%94%EB%B8%94%EB%9D%BC%EC%8A%A4%ED%8A%B85/')).toEqual({
      ...EMPTY,
      modelSlug: '아식스-노바블라스트5',
    });
    expect(parseRoute('', '/widefit/model/아식스-노바블라스트5')).toEqual({ ...EMPTY, modelSlug: '아식스-노바블라스트5' });
    expect(parseRoute('', '/widefit/question/sports-running-best-general/')).toEqual({
      ...EMPTY,
      questionSlug: 'sports-running-best-general',
    });
    expect(parseRoute('', '/widefit/brand/%ED%98%B8%EC%B9%B4/')).toEqual({ ...EMPTY, brandSlug: '호카' });
    expect(parseRoute('', '/widefit/brand/asics')).toEqual({ ...EMPTY, brandSlug: 'asics' });
    expect(parseRoute('', '/widefit/width/2e/')).toEqual({ ...EMPTY, widthKey: '2e' });
    expect(parseRoute('', '/widefit/width/4E/')).toEqual({ ...EMPTY, widthKey: '4e' });
    expect(parseRoute('', '/widefit/')).toEqual(EMPTY);
    expect(parseRoute('', '/')).toEqual(EMPTY);
    // 2e·4e 밖의 width 경로는 등급 랜딩이 아니다
    expect(parseRoute('', '/widefit/width/3e/')).toEqual(EMPTY);
  });

  it('기존 query 주소(?model=·?question=)도 그대로 읽는다', () => {
    expect(parseRoute('?model=%EC%95%84%EC%8B%9D%EC%8A%A4-%EB%85%B8%EB%B0%94%EB%B8%94%EB%9D%BC%EC%8A%A4%ED%8A%B85')).toEqual({
      ...EMPTY,
      modelSlug: '아식스-노바블라스트5',
    });
    expect(parseRoute('?question=fashion-shoes-best-wide-feet')).toEqual({
      ...EMPTY,
      questionSlug: 'fashion-shoes-best-wide-feet',
    });
    expect(parseRoute('')).toEqual(EMPTY);
    expect(parseRoute('?model=  ')).toEqual(EMPTY);
    // 경로가 우선한다 — 정적 경로 페이지에 query가 붙어도 경로를 따른다
    expect(parseRoute('?model=다른모델', '/widefit/model/asics-novablast-6-2/')).toEqual({
      ...EMPTY,
      modelSlug: 'asics-novablast-6-2',
    });
    // 공유 링크의 len·width·gender·model query는 경로 해석을 방해하지 않는다
    expect(parseRoute('?len=268&width=107&gender=m&model=나이키-페가수스42', '/widefit/')).toEqual({
      ...EMPTY,
      modelSlug: '나이키-페가수스42',
    });
  });

  it('사이트 루트 경로(/widefit/)와 정적 주소를 만든다', () => {
    expect(SITE_BASE_PATH).toBe('/widefit/');
    expect(homePath()).toBe('/widefit/');
    expect(modelPagePath('뉴발란스-1080-v15')).toBe('/widefit/model/%EB%89%B4%EB%B0%9C%EB%9E%80%EC%8A%A4-1080-v15/');
    expect(questionPagePath('sports-running-best-general')).toBe('/widefit/question/sports-running-best-general/');
    expect(brandPagePath('나이키')).toBe('/widefit/brand/%EB%82%98%EC%9D%B4%ED%82%A4/');
    expect(brandPagePath('asics')).toBe('/widefit/brand/asics/');
    expect(widthPagePath('2e')).toBe('/widefit/width/2e/');
    expect(modelHref('a b')).toBe('/widefit/model/a%20b/');
    expect(questionHref('q-1')).toBe('/widefit/question/q-1/');
    expect(brandHref('호카')).toBe('/widefit/brand/%ED%98%B8%EC%B9%B4/');
    expect(widthHref('4e')).toBe('/widefit/width/4e/');
    expect(modelPageUrl('https://zmrdltl.github.io/widefit/', '뉴발란스-1080-v15')).toBe(
      'https://zmrdltl.github.io/widefit/model/%EB%89%B4%EB%B0%9C%EB%9E%80%EC%8A%A4-1080-v15/',
    );
    expect(questionPageUrl('https://zmrdltl.github.io/widefit/', 'sports-running-best-general')).toBe(
      'https://zmrdltl.github.io/widefit/question/sports-running-best-general/',
    );
    expect(brandPageUrl('https://zmrdltl.github.io/widefit/', 'asics')).toBe('https://zmrdltl.github.io/widefit/brand/asics/');
    expect(widthPageUrl('https://zmrdltl.github.io/widefit/', '2e')).toBe('https://zmrdltl.github.io/widefit/width/2e/');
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
    // 브랜드·발볼 등급 페이지에서 모델을 고르면 모델 정적 주소로 바뀌고, 전체 목록으로 가면 홈으로 돌아온다
    const fromBrand = replaceRoute('https://zmrdltl.github.io/widefit/brand/%ED%98%B8%EC%B9%B4/', { modelSlug: '호카-본디-9' });
    expect(fromBrand).toBe('https://zmrdltl.github.io/widefit/model/%ED%98%B8%EC%B9%B4-%EB%B3%B8%EB%94%94-9/');
    const brandHome = replaceRoute('https://zmrdltl.github.io/widefit/brand/%ED%98%B8%EC%B9%B4/', {
      modelSlug: null,
      questionSlug: null,
      brandSlug: null,
      widthKey: null,
    });
    expect(brandHome).toBe('https://zmrdltl.github.io/widefit/');
    const fromWidth = replaceRoute('https://zmrdltl.github.io/widefit/width/2e/', { brandSlug: '호카', widthKey: null });
    expect(fromWidth).toBe('https://zmrdltl.github.io/widefit/brand/%ED%98%B8%EC%B9%B4/');
  });

  it('제목은 모델·질문 페이지에서만 바뀐다', () => {
    expect(routeTitle({ modelSlug: 'x', questionSlug: null }, 'ASICS Novablast 6', null)).toBe('ASICS Novablast 6 — 발볼 넓은 사이즈 확인 · 한치수');
    expect(routeTitle({ modelSlug: null, questionSlug: 'q' }, null, '가성비 좋은 러닝화는?')).toBe('가성비 좋은 러닝화는? — AI 답변 살펴보기 · 한치수');
    expect(routeTitle({ modelSlug: null, questionSlug: null }, null, null)).toBeNull();
  });
});

describe('공유한 신발 조건으로 상세 보기', () => {
  const origin = 'https://zmrdltl.github.io/widefit/';
  it.each(['fit/4E-265-official/?fit=2E-270', '?fit=4E-265-official'])('규격 한 개만 보존한다 %s', path => {
    const model = replaceRoute(origin+path+'&len=268&width=107&gender=m&favorite=1', { modelSlug:'shoe' });
    expect(model).toBe(origin+'model/shoe/?fit=4E-265-official');
    const question = replaceRoute(model, {modelSlug:null, questionSlug:'q1'});
    expect(question).toBe(origin+'question/q1/?fit=4E-265-official');
    expect(replaceRoute(question,{questionSlug:null})).toBe(origin+'?fit=4E-265-official');
  });
  it.each(['?fit=2E-272','?fit=2E-270&fit=4E-265','fit/4E-265-other/','?len=268&width=107'])('미지원·중복·실측을 전파하지 않는다 %s', path => {
    expect(replaceRoute(origin+path, { modelSlug:'shoe' })).toBe(origin+'model/shoe/');
  });
});
