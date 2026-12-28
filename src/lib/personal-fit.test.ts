import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { classifyWidth, suggestShoeSizes, type GradeResult } from './grade';
import { partitionModelsForFoot, personalFitLine, plainGradeName, sizeRangeStatus } from './recommend';

const live = liveJson as unknown as Snapshot;
/** 2026-52주 기준선에서만 도는 고정 수치 회귀. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

function expectedLine(lengthMm: number, grade: GradeResult): string {
  const requestedSizeMm = suggestShoeSizes(lengthMm)[0];
  const part = partitionModelsForFoot(live.models, { sex: grade.sex, grade: grade.grade, requestedSizeMm });
  const gradeName = plainGradeName(grade.label);
  const candidates = part.recommended.length;
  let confirmed = 0;
  for (const m of part.recommended) {
    if (sizeRangeStatus(m.wide, requestedSizeMm, grade.grade) === 'ok') confirmed += 1;
  }
  const unconfirmed = candidates - confirmed;
  if (confirmed === 0) {
    return `AI 추천 ${live.models.length}개 중 내 ${gradeName} 발 기준 매장 확인 후보 ${candidates}개 (사이즈 범위 미확인)`;
  }
  if (unconfirmed === 0) {
    return `AI 추천 ${live.models.length}개 중 내 ${gradeName} 발 기준 사이즈 범위 확인 ${candidates}개`;
  }
  return `AI 추천 ${live.models.length}개 중 내 ${gradeName} 발 기준 후보 ${candidates}개 · 사이즈 범위 확인 ${confirmed}개, 나머지 ${unconfirmed}개는 매장에서 확인`;
}

describe('personalFitLine — 매장 카드 PNG 개인화 한 줄 요약', () => {
  it('넓음(2E)·아주 넓음(4E)이면 후보 수와 사이즈 범위 확인 수를 구분해 적고 필터 결과와 같다 [일반]', () => {
    const wide = classifyWidth(268, 107, 'men');
    const line = personalFitLine(live.models, { lengthMm: 268 }, wide)!;
    expect(line).toMatch(/^AI 추천 \d+개 중 내 넓음\(2E\) 발 기준 후보 \d+개 · 사이즈 범위 확인 \d+개, 나머지 \d+개는 매장에서 확인$/);
    expect(line).toBe(expectedLine(268, wide));

    const extra = classifyWidth(270, 118, 'men');
    const line4E = personalFitLine(live.models, { lengthMm: 270 }, extra)!;
    expect(line4E).toMatch(/^AI 추천 \d+개 중 내 아주 넓음\(4E\) 발 기준 후보 \d+개 · 사이즈 범위 확인 \d+개, 나머지 \d+개는 매장에서 확인$/);
    expect(line4E).toBe(expectedLine(270, extra));
  });

  it('사이즈 범위 확인 0개인 235mm는 "내 발에 맞는 신발" 대신 "매장 확인 후보 N개 (사이즈 범위 미확인)"으로 적는다 [일반]', () => {
    const wide = classifyWidth(235, 101.2, 'men');
    expect(wide.grade).toBe('wide');
    const line = personalFitLine(live.models, { lengthMm: 235 }, wide)!;
    expect(line).toMatch(/^AI 추천 \d+개 중 내 넓음\(2E\) 발 기준 매장 확인 후보 \d+개 \(사이즈 범위 미확인\)$/);
    expect(line).not.toContain('내 발에 맞는 신발');
    expect(line).toBe(expectedLine(235, wide));

    // 확인 범위를 넘겨 추천에서 빠지는 모델이 있어도 남은 후보가 모두 범위 미확인이면 같은 표현
    const extra320 = classifyWidth(320, 118, 'men');
    expect(personalFitLine(live.models, { lengthMm: 320 }, extra320)).toMatch(
      /^AI 추천 \d+개 중 내 아주 넓음\(4E\) 발 기준 매장 확인 후보 \d+개 \(사이즈 범위 미확인\)$/,
    );
  });

  it.skipIf(!IS_BASELINE_WEEK)('2026-52주 고정: 268/107 → 13개 중 확인 5 · 270/118 → 5개 중 확인 2 · 235/101.2 → 후보 8개 미확인 [고정]', () => {
    expect(personalFitLine(live.models, { lengthMm: 268 }, classifyWidth(268, 107, 'men'))).toBe(
      'AI 추천 28개 중 내 넓음(2E) 발 기준 후보 13개 · 사이즈 범위 확인 5개, 나머지 8개는 매장에서 확인',
    );
    expect(personalFitLine(live.models, { lengthMm: 270 }, classifyWidth(270, 118, 'men'))).toBe(
      'AI 추천 28개 중 내 아주 넓음(4E) 발 기준 후보 5개 · 사이즈 범위 확인 2개, 나머지 3개는 매장에서 확인',
    );
    expect(personalFitLine(live.models, { lengthMm: 235 }, classifyWidth(235, 101.2, 'men'))).toBe(
      'AI 추천 28개 중 내 넓음(2E) 발 기준 매장 확인 후보 8개 (사이즈 범위 미확인)',
    );
    expect(personalFitLine(live.models, { lengthMm: 320 }, classifyWidth(320, 118, 'men'))).toBe(
      'AI 추천 28개 중 내 아주 넓음(4E) 발 기준 매장 확인 후보 3개 (사이즈 범위 미확인)',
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
      [235, 101.2, 'men'],
      [268, 107, 'men'],
      [270, 118, 'men'],
      [270, 104, 'men'],
      [320, 118, 'men'],
      [250, 95, 'women'],
    ] as Array<[number, number, 'men' | 'women']>) {
      const line = personalFitLine(live.models, { lengthMm: l }, classifyWidth(l, w, sex));
      expect(line).toBeTruthy();
      expect(line).not.toMatch(/습니다|입니다|합니다/);
    }
  });
});
