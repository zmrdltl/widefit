import { describe, expect, it } from 'vitest';
import { COMPARE_TAB_KEYS, compareTabState, type CompareTabKey } from './compare-tabs';
import { GRADE_GLOSS_LINE, GRADE_GLOSS_TEXT } from './gloss';

describe('compareTabState — AI 6곳 비교 | 브랜드별 비교 | 지난주 변화 전환 탭', () => {
  it('고른 탭만 보이고 나머지 탭은 숨긴다', () => {
    expect(compareTabState('ai')).toEqual({
      ai: { selected: true, hidden: false },
      brand: { selected: false, hidden: true },
      week: { selected: false, hidden: true },
    });
    expect(compareTabState('brand')).toEqual({
      ai: { selected: false, hidden: true },
      brand: { selected: true, hidden: false },
      week: { selected: false, hidden: true },
    });
    expect(compareTabState('week')).toEqual({
      ai: { selected: false, hidden: true },
      brand: { selected: false, hidden: true },
      week: { selected: true, hidden: false },
    });
    for (const key of COMPARE_TAB_KEYS) {
      const st = compareTabState(key);
      expect(COMPARE_TAB_KEYS.filter((k) => !st[k].hidden)).toEqual([key]);
      expect(COMPARE_TAB_KEYS.filter((k) => st[k].selected)).toEqual([key]);
    }
  });

  it('탭 키 3개는 AI · 브랜드 · 지난주 변화다', () => {
    expect(COMPARE_TAB_KEYS).toEqual(['ai', 'brand', 'week']);
    for (const key of COMPARE_TAB_KEYS) {
      const st = compareTabState(key as CompareTabKey);
      expect(Object.keys(st).sort()).toEqual(['ai', 'brand', 'week']);
    }
  });
});

describe('2E·4E 한 줄 풀이 상수', () => {
  it('첫 등장 자리에 붙는 풀이 문구가 정확하다', () => {
    expect(GRADE_GLOSS_TEXT).toBe('2E = 넓음 · 4E = 아주 넓음');
    expect(GRADE_GLOSS_LINE).toBe('2E = 넓음 · 4E = 아주 넓음 — 신발 회사 발볼 폭 표기예요.');
    expect(GRADE_GLOSS_LINE).not.toMatch(/습니다|입니다/);
  });
});
