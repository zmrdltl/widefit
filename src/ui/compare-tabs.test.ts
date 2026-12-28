import { describe, expect, it } from 'vitest';
import { compareTabState, type CompareTabKey } from './compare-tabs';
import { GRADE_GLOSS_LINE, GRADE_GLOSS_TEXT } from './gloss';

describe('compareTabState — AI 6곳 비교 | 브랜드별 비교 전환 탭', () => {
  it('고른 탭만 보이고 나머지 탭은 숨긴다', () => {
    expect(compareTabState('ai')).toEqual({ ai: { selected: true, hidden: false }, brand: { selected: false, hidden: true } });
    expect(compareTabState('brand')).toEqual({ ai: { selected: false, hidden: true }, brand: { selected: true, hidden: false } });
    for (const key of ['ai', 'brand'] as CompareTabKey[]) {
      const st = compareTabState(key);
      expect([st.ai.hidden, st.brand.hidden].filter(Boolean).length).toBe(1);
      expect([st.ai.selected, st.brand.selected].filter(Boolean).length).toBe(1);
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
