import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { favoriteOptionLine } from './revisit';

const live = liveJson as unknown as Snapshot;
const bySlug = (slug: string) => live.models.find((m) => m.entitySlug === slug)!;

describe('찜한 모델 한 줄 요약 — favoriteOptionLine', () => {
  it('옵션이 없는 모델은 absenceValueOf 값만 쓰고 "발볼 넓은 사이즈" 접두를 겹치지 않는다', () => {
    const none = favoriteOptionLine(bySlug('나이키-하이브리드-rn'));
    expect(none).toBe('없음 (제조사 공식)');
    expect(none).not.toContain('발볼 넓은 사이즈');

    const blocked = favoriteOptionLine(bySlug('아디다스-아디오스-프로-4'));
    expect(blocked).toBe('확인 못 함 (링크 차단 403)');
    expect(blocked).not.toContain('발볼 넓은 사이즈');
  });

  it('옵션이 있는 모델은 "발볼 넓은 사이즈 …" 문구를 쓴다', () => {
    expect(favoriteOptionLine(bySlug('아식스-노바블라스트5'))).toBe('발볼 넓은 사이즈 2E');
    expect(favoriteOptionLine(bySlug('아식스-젤-님버스-28'))).toBe(
      '발볼 넓은 사이즈 2E · 4E · 250–295mm (2E 판매처 참고 · 4E 제조사 공식)',
    );
  });

  it('전체 28개 모델에서 "발볼 넓은 사이즈 발볼 넓은 사이즈"·빈 문구가 0건이다', () => {
    const lines = live.models.map((m) => `${m.brand} · ${favoriteOptionLine(m)}`);
    expect(lines.length).toBe(28);
    expect(lines.filter((l) => l.includes('발볼 넓은 사이즈 발볼 넓은 사이즈'))).toEqual([]);
    expect(lines.filter((l) => l.trim().endsWith('·'))).toEqual([]);
    // 옵션이 없는 모델의 줄에는 '발볼 넓은 사이즈'가 0건, 옵션이 있는 모델은 정확히 1건
    for (const m of live.models) {
      const line = favoriteOptionLine(m);
      const hasOptions = m.wide.options.some((o) => o.trim().length > 0);
      expect(line.split('발볼 넓은 사이즈').length - 1).toBe(hasOptions ? 1 : 0);
    }
  });
});
