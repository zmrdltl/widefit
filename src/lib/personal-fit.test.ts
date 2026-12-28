import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { classifyWidth, suggestShoeSizes, type GradeResult } from './grade';
import { partitionModelsForFoot, personalFitLine, plainGradeName } from './recommend';

const live = liveJson as unknown as Snapshot;
/** 2026-52주 기준선에서만 도는 고정 수치 회귀. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

function expectedLine(lengthMm: number, grade: GradeResult): string {
  const requestedSizeMm = suggestShoeSizes(lengthMm)[0];
  const part = partitionModelsForFoot(live.models, { sex: grade.sex, grade: grade.grade, requestedSizeMm });
  return `AI 추천 ${live.models.length}개 중 내 ${plainGradeName(grade.label)} 발에 맞는 신발 ${part.recommended.length}개`;
}

describe('personalFitLine — 매장 카드 PNG 개인화 한 줄 요약', () => {
  it('넓음(2E)·아주 넓음(4E)이면 "AI 추천 N개 중 내 <등급> 발에 맞는 신발 <M>개" 형식이고 추천 수는 필터 결과와 같다 [일반]', () => {
    const wide = classifyWidth(268, 107, 'men');
    const line = personalFitLine(live.models, { lengthMm: 268 }, wide)!;
    expect(line).toMatch(/^AI 추천 \d+개 중 내 넓음\(2E\) 발에 맞는 신발 \d+개$/);
    expect(line).toBe(expectedLine(268, wide));

    const extra = classifyWidth(270, 118, 'men');
    const line4E = personalFitLine(live.models, { lengthMm: 270 }, extra)!;
    expect(line4E).toMatch(/^AI 추천 \d+개 중 내 아주 넓음\(4E\) 발에 맞는 신발 \d+개$/);
    expect(line4E).toBe(expectedLine(270, extra));
  });

  it.skipIf(!IS_BASELINE_WEEK)('2026-52주 고정: 268/107(넓음 2E) → 13개 · 270/118(아주 넓음 4E) → 5개 · 전체 28개 [고정]', () => {
    expect(personalFitLine(live.models, { lengthMm: 268 }, classifyWidth(268, 107, 'men'))).toBe(
      'AI 추천 28개 중 내 넓음(2E) 발에 맞는 신발 13개',
    );
    expect(personalFitLine(live.models, { lengthMm: 270 }, classifyWidth(270, 118, 'men'))).toBe(
      'AI 추천 28개 중 내 아주 넓음(4E) 발에 맞는 신발 5개',
    );
  });

  it('보통·좁음은 전체를 본다고 말하고, 여성 와이드는 남성 기준 데이터뿐이라 추천을 보류한다고 말한다 [일반]', () => {
    const standard = classifyWidth(270, 104, 'men');
    expect(personalFitLine(live.models, { lengthMm: 270 }, standard)).toBe(
      `AI 추천 ${live.models.length}개 중 내 보통(D) 폭 기준으로는 전체 ${live.models.length}개를 봐요`,
    );
    const womenWide = classifyWidth(250, 95, 'women');
    expect(personalFitLine(live.models, { lengthMm: 250 }, womenWide)).toContain('추천을 보류했어요');
    expect(personalFitLine(live.models, { lengthMm: 250 }, womenWide)).toContain(`AI 추천 ${live.models.length}개 중`);
  });

  it('측정값이나 등급이 없으면 null ([일반])', () => {
    expect(personalFitLine(live.models, null, classifyWidth(268, 107, 'men'))).toBeNull();
    expect(personalFitLine(live.models, { lengthMm: 268 }, null)).toBeNull();
  });

  it('문구에 AI slop·습니다·입니다가 없다 [일반]', () => {
    for (const [l, w, sex] of [
      [268, 107, 'men'],
      [270, 118, 'men'],
      [270, 104, 'men'],
      [250, 95, 'women'],
    ] as Array<[number, number, 'men' | 'women']>) {
      const line = personalFitLine(live.models, { lengthMm: l }, classifyWidth(l, w, sex));
      expect(line).toBeTruthy();
      expect(line).not.toMatch(/습니다|입니다|합니다/);
    }
  });
});
