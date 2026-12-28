import { describe, expect, it } from 'vitest';
import { buildShareQuery, buildShareUrl, cleanShareModelSlug, parseShareParams } from './share-link';

describe('share-link — 내 발 측정 결과 공유 링크', () => {
  it('숫자·성별·모델 slug만 query로 만든다 (예: len=268&width=107&gender=m&model=…)', () => {
    const q = buildShareQuery({ lengthMm: 268, widthMm: 107, sex: 'men', modelSlug: '나이키-페가수스42' });
    expect(q).toBe('len=268&width=107&gender=m&model=%EB%82%98%EC%9D%B4%ED%82%A4-%ED%8E%98%EA%B0%80%EC%88%98%EC%8A%A442');
    const params = new URLSearchParams(q!);
    expect([...params.keys()].sort()).toEqual(['gender', 'len', 'model', 'width']);
    expect(params.get('len')).toBe('268');
    expect(params.get('width')).toBe('107');
    expect(params.get('gender')).toBe('m');
    expect(params.get('model')).toBe('나이키-페가수스42');
  });

  it('여성은 gender=w, 모델이 없으면 model을 넣지 않는다', () => {
    const q = buildShareQuery({ lengthMm: 245, widthMm: 95, sex: 'women', modelSlug: null });
    expect(q).toBe('len=245&width=95&gender=w');
    expect(q).not.toContain('model=');
  });

  it('사진·이름 같은 개인정보는 공유 링크에 절대 넣지 않는다', () => {
    const state = {
      lengthMm: 268,
      widthMm: 107,
      sex: 'men' as const,
      modelSlug: '나이키-페가수스42',
      // 실수로 다른 필드가 섞여 들어와도 query에는 숫자·성별·slug만 나간다
      photo: 'data:image/png;base64,AAAA',
      name: '나니',
      phone: '+821049635929',
    };
    const q = buildShareQuery(state)!;
    expect(q).not.toContain('data:');
    expect(q).not.toContain('photo');
    expect(q).not.toContain('%EB%82%98%EB%8B%88'); // '나니' 이름
    expect(q).not.toContain('5929');
    expect([...new URLSearchParams(q).keys()].sort()).toEqual(['gender', 'len', 'model', 'width']);
  });

  it('buildShareUrl은 어느 하위 페이지에서 만들어도 사이트 첫 화면 주소에 query를 붙인다', () => {
    const url = buildShareUrl('https://zmrdltl.github.io/widefit/model/asics-novablast-6-2/', {
      lengthMm: 268,
      widthMm: 107,
      sex: 'men',
      modelSlug: 'asics-novablast-6-2',
    });
    expect(url).toBe('https://zmrdltl.github.io/widefit/?len=268&width=107&gender=m&model=asics-novablast-6-2');
    expect(buildShareUrl('not a url', { lengthMm: 268, widthMm: 107, sex: 'men' })).toBeNull();
  });

  it('안전하지 않은 측정값이면 링크를 만들지 않는다', () => {
    expect(buildShareQuery({ lengthMm: 268, widthMm: 268, sex: 'men' })).toBeNull(); // 발볼 ≥ 길이
    expect(buildShareQuery({ lengthMm: 150, widthMm: 80, sex: 'men' })).toBeNull(); // 길이 범위 밖
    expect(buildShareQuery({ lengthMm: 268, widthMm: 0, sex: 'men' })).toBeNull();
    expect(buildShareQuery({ lengthMm: Number.NaN, widthMm: 107, sex: 'men' })).toBeNull();
    expect(buildShareQuery({ lengthMm: 340, widthMm: 107, sex: 'men' })).toBeNull();
  });

  it('만든 query를 그대로 다시 읽으면 같은 측정값·성별·모델이 복원된다', () => {
    const q = buildShareQuery({ lengthMm: 268.4, widthMm: 107.2, sex: 'men', modelSlug: '나이키-페가수스42' })!;
    expect(parseShareParams(`?${q}`)).toEqual({
      lengthMm: 268,
      widthMm: 107,
      sex: 'men',
      modelSlug: '나이키-페가수스42',
    });
    expect(parseShareParams('?len=245&width=95&gender=w')).toEqual({
      lengthMm: 245,
      widthMm: 95,
      sex: 'women',
      modelSlug: null,
    });
    // men/women 표기도 받아 준다
    expect(parseShareParams('?len=268&width=107&gender=men')?.sex).toBe('men');
    expect(parseShareParams('?len=245&width=95&gender=women')?.sex).toBe('women');
  });

  it('오류 값·빠진 값·이상한 값은 null로 막아 엉뚱한 등급을 복원하지 않는다', () => {
    // 빠진 값
    expect(parseShareParams('')).toBeNull();
    expect(parseShareParams('?len=268&width=107')).toBeNull(); // gender 없음
    expect(parseShareParams('?len=268&gender=m')).toBeNull();
    // 알 수 없는 gender
    expect(parseShareParams('?len=268&width=107&gender=x')).toBeNull();
    // 숫자가 아닌 값·소수·음수·긴 숫자
    for (const bad of ['abc', '268.5', '-268', '0268', '9999', '1234', '1e2', '268mm', '']) {
      expect(parseShareParams(`?len=${encodeURIComponent(bad)}&width=107&gender=m`)).toBeNull();
    }
    // 범위 밖
    expect(parseShareParams('?len=150&width=80&gender=m')).toBeNull();
    expect(parseShareParams('?len=268&width=0&gender=m')).toBeNull();
    expect(parseShareParams('?len=268&width=268&gender=m')).toBeNull();
    expect(parseShareParams('?len=340&width=107&gender=m')).toBeNull();
    expect(parseShareParams('?len=268&width=200&gender=m')).toBeNull();
  });

  it('모델 slug는 안전한 글자(한글·영문·숫자·하이픈·밑줄·점)의 200자 이하만 받는다', () => {
    expect(cleanShareModelSlug('  나이키-페가수스42  ')).toBe('나이키-페가수스42');
    expect(cleanShareModelSlug('asics-novablast-6-2')).toBe('asics-novablast-6-2');
    expect(cleanShareModelSlug('')).toBeNull();
    expect(cleanShareModelSlug('bad slug')).toBeNull();
    expect(cleanShareModelSlug('bad\nslug')).toBeNull();
    expect(cleanShareModelSlug('a'.repeat(201))).toBeNull();
    // 태그·따옴표 같은 글자가 섞이면 slug를 버린다
    expect(cleanShareModelSlug('<script>alert(1)</script>')).toBeNull();
    expect(cleanShareModelSlug('x" onclick="y')).toBeNull();
    // 이상한 model은 무시하고 측정값만 복원한다
    expect(parseShareParams('?len=268&width=107&gender=m&model=bad%20slug')).toEqual({
      lengthMm: 268,
      widthMm: 107,
      sex: 'men',
      modelSlug: null,
    });
    expect(parseShareParams('?len=268&width=107&gender=m&model=%3Cscript%3E')?.modelSlug).toBeNull();
  });
});
