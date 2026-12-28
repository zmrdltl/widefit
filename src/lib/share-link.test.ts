import { describe, expect, it } from 'vitest';
import { classifyWidth } from './grade';
import {
  buildShareQuery,
  buildShareUrl,
  cleanShareModelSlug,
  formatShareMm,
  isReadOnlyShareMode,
  MANUAL_MEASURE_NOTE,
  parseShareParams,
  roundShareMm,
  SAVED_PHOTO_MEASURE_NOTE,
  savedMeasureNote,
  SHARED_MEASURE_NOTE,
  SHARED_READONLY_MODE,
  SHARED_SAVED_MEASURE_NOTE,
  SHARED_SAVE_LABEL,
  shouldAutoSaveMeasurement,
} from './share-link';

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
      name: 'synthetic-person',
      phone: 'not-a-real-phone-0000',
    };
    const q = buildShareQuery(state)!;
    expect(q).not.toContain('data:');
    expect(q).not.toContain('photo');
    expect(q).not.toContain('synthetic-person');
    expect(q).not.toContain('0000');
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
    // 소수 첫째 자리까지 그대로 복원된다 (반올림해서 등급이 바뀌지 않는다)
    expect(parseShareParams(`?${q}`)).toEqual({
      lengthMm: 268.4,
      widthMm: 107.2,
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
    // 숫자가 아닌 값·소수 둘째 자리·음수·긴 숫자
    for (const bad of ['abc', '268.55', '268.567', '268.', '.5', '-268', '0268', '9999', '1234', '1e2', '268mm', '']) {
      expect(parseShareParams(`?len=${encodeURIComponent(bad)}&width=107&gender=m`)).toBeNull();
    }
    // 소수 첫째 자리까지는 받는다 (예: 268.4)
    expect(parseShareParams('?len=268.4&width=107&gender=m')?.lengthMm).toBe(268.4);
    expect(parseShareParams('?len=268&width=101.2&gender=m')?.widthMm).toBe(101.2);
    // 범위 밖
    expect(parseShareParams('?len=150&width=80&gender=m')).toBeNull();
    expect(parseShareParams('?len=268&width=0&gender=m')).toBeNull();
    expect(parseShareParams('?len=268&width=268&gender=m')).toBeNull();
    expect(parseShareParams('?len=340&width=107&gender=m')).toBeNull();
    expect(parseShareParams('?len=268&width=200&gender=m')).toBeNull();
  });

  it('공유 링크는 소수 첫째 자리까지 보존한다 — 235/101.2(넓음)가 101mm로 반올림돼 보통으로 바뀌지 않는다', () => {
    // 반올림하면 등급이 바뀌는 경계 사례: 235mm·101.2mm는 넓음(2E), 101mm는 보통(D)
    expect(classifyWidth(235, 101.2, 'men').grade).toBe('wide');
    expect(classifyWidth(235, 101, 'men').grade).toBe('standard');

    const q = buildShareQuery({ lengthMm: 235, widthMm: 101.2, sex: 'men' })!;
    expect(q).toBe('len=235&width=101.2&gender=m');
    const parsed = parseShareParams(`?${q}`)!;
    expect(parsed.widthMm).toBe(101.2);
    expect(parsed.lengthMm).toBe(235);
    // 파싱·직렬화 왕복에서 등급이 그대로다
    expect(classifyWidth(parsed.lengthMm, parsed.widthMm, parsed.sex).grade).toBe(
      classifyWidth(235, 101.2, 'men').grade,
    );
    // 다시 query로 만들어도 같은 값이다
    expect(buildShareQuery(parsed)).toBe(q);

    // 268/107.2도 소수 첫째 자리까지 보존된다 (이전에는 107로 깎였다)
    expect(buildShareQuery({ lengthMm: 268, widthMm: 107.2, sex: 'men' })).toBe('len=268&width=107.2&gender=m');
    // 정수로 떨어지는 값은 소수점 없이 쓴다
    expect(formatShareMm(101.0)).toBe('101');
    expect(formatShareMm(101.25)).toBe('101.3');
    expect(roundShareMm(101.24)).toBe(101.2);
  });

  it('경계 부근의 소수 발볼을 왕복해도 등급이 바뀌지 않는다 (남/여·길이별 표본)', () => {
    // 길이별 보통·넓음·아주 넓음 기준값 근처 ±0.4mm·±0.1mm를 훑어 왕복 뒤 등급이 같은지 본다.
    let checked = 0;
    for (const sex of ['men', 'women'] as const) {
      const lengths = sex === 'men' ? [235, 250, 268, 270, 290, 310] : [225, 240, 250, 260, 270];
      for (const lengthMm of lengths) {
        const base = classifyWidth(lengthMm, 100, sex).thresholds;
        for (const threshold of [base.standard, base.wide, base.extraWide]) {
          for (const delta of [-0.4, -0.1, 0.1, 0.4]) {
            const probe = Math.round((threshold + delta) * 10) / 10;
            if (!(probe > 65 && probe < 140 && probe < lengthMm)) continue;
            const before = classifyWidth(lengthMm, probe, sex).grade;
            const q = buildShareQuery({ lengthMm, widthMm: probe, sex });
            if (!q) continue;
            const back = parseShareParams(`?${q}`)!;
            expect(back.widthMm).toBe(probe);
            expect(classifyWidth(back.lengthMm, back.widthMm, back.sex).grade).toBe(before);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('공유 조회 전용 모드 — 모드 이름과 자동 저장 판정, 안내 문구가 분리돼 있다', () => {
    expect(SHARED_READONLY_MODE).toBe('shared');
    expect(isReadOnlyShareMode('shared')).toBe(true);
    for (const mode of ['idle', 'photo', 'demo', 'manual']) expect(isReadOnlyShareMode(mode)).toBe(false);
    // 공유 링크로 열면 자동 저장하지 않는다 — 명시적 저장 버튼을 눌러 manual이 될 때만 저장한다
    expect(shouldAutoSaveMeasurement('shared')).toBe(false);
    expect(shouldAutoSaveMeasurement('idle')).toBe(false);
    expect(shouldAutoSaveMeasurement('manual')).toBe(true);
    expect(shouldAutoSaveMeasurement('photo')).toBe(true);
    expect(shouldAutoSaveMeasurement('demo')).toBe(true);
    // 공유 화면 안내는 사진 추정·줄자 값을 단정하지 않는다
    expect(SHARED_MEASURE_NOTE).toBe('공유된 측정값으로 계산했어요.');
    expect(SHARED_MEASURE_NOTE).not.toContain('줄자로 직접 잰');
    expect(SHARED_SAVE_LABEL).toBe('이 결과 내 기록에 저장');
    // 저장한 기록의 출처별 안내 — 공유로 저장한 값은 '줄자로 직접 잰 값'이 아니라 공유 저장값이라고 밝힌다
    expect(SHARED_SAVED_MEASURE_NOTE).toBe('공유로 저장한 측정값으로 계산했어요.');
    expect(savedMeasureNote('shared')).toBe(SHARED_SAVED_MEASURE_NOTE);
    expect(savedMeasureNote('shared')).not.toContain('줄자로 직접 잰');
    expect(savedMeasureNote('manual')).toBe(MANUAL_MEASURE_NOTE);
    expect(savedMeasureNote('photo')).toBe(SAVED_PHOTO_MEASURE_NOTE);
    expect(savedMeasureNote('demo')).toBe(SAVED_PHOTO_MEASURE_NOTE);
    expect(savedMeasureNote(undefined)).toBe(MANUAL_MEASURE_NOTE);
  });

  it('소수 두 자리 입력 235/101.04는 101(보통)로, 235/101.2는 101.2(넓음)로 각각 일관되게 정리된다', () => {
    // 101.04 → 소수 첫째 자리 101.0 → 보통(D). 101.2는 그대로 넓음(2E)
    expect(classifyWidth(235, 101.04, 'men').grade).toBe('standard');
    expect(classifyWidth(235, 101.04, 'men').grade).toBe(classifyWidth(235, 101, 'men').grade);
    expect(buildShareQuery({ lengthMm: 235, widthMm: 101.04, sex: 'men' })).toBe('len=235&width=101&gender=m');
    expect(buildShareQuery({ lengthMm: 235, widthMm: 101.2, sex: 'men' })).toBe('len=235&width=101.2&gender=m');
    const q04 = buildShareQuery({ lengthMm: 235, widthMm: 101.04, sex: 'men' })!;
    const back04 = parseShareParams(`?${q04}`)!;
    expect(back04.widthMm).toBe(101);
    expect(classifyWidth(back04.lengthMm, back04.widthMm, back04.sex).grade).toBe('standard');
    const q2 = buildShareQuery({ lengthMm: 235, widthMm: 101.2, sex: 'men' })!;
    const back2 = parseShareParams(`?${q2}`)!;
    expect(back2.widthMm).toBe(101.2);
    expect(classifyWidth(back2.lengthMm, back2.widthMm, back2.sex).grade).toBe('wide');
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
