import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { favoriteChangeNote, favoriteOptionLine, measurementRowText } from './revisit';
import type { SeenDiff } from '../lib/storage';

const live = liveJson as unknown as Snapshot;
const bySlug = (slug: string) => live.models.find((m) => m.entitySlug === slug)!;
/** 2026-52주 기준선에서만 도는 고정 모델 회귀. 새 주에서는 아래 일반 불변조건만 돈다. */
const IS_BASELINE_WEEK = live.meta.edition === '2026-52주' && live.meta.weekStart === '2026-12-20';

describe('저장한 측정 한 줄 — measurementRowText', () => {
  it('소수 첫째 자리 측정값을 그대로 보여 등급과 모순되지 않는다 (235/101.2 → 101.2mm · 2E · 넓음)', () => {
    expect(
      measurementRowText({
        id: 's1',
        at: '2026-12-28T05:00:00.000Z',
        lengthMm: 235,
        widthMm: 101.2,
        sex: 'men',
        gradeLabel: '2E · 넓음',
        gradeCode: '2E',
        source: 'shared',
        weekLabel: '2026년 12월 20일 주',
        edition: '2026-52주',
      }),
    ).toBe('235mm · 101.2mm · 2E · 넓음');
    expect(
      measurementRowText({
        id: 's2',
        at: '2026-12-28T05:00:00.000Z',
        lengthMm: 235,
        widthMm: 101,
        sex: 'men',
        gradeLabel: 'D · 보통',
        gradeCode: 'D',
        source: 'shared',
        weekLabel: '2026년 12월 20일 주',
        edition: '2026-52주',
      }),
    ).toBe('235mm · 101mm · D · 보통');
  });
});

describe('찜한 모델 한 줄 요약 — favoriteOptionLine', () => {
  it('옵션이 없는 모델은 "발볼 넓은 사이즈" 접두를 겹치지 않고 빈 문구도 없다 [일반]', () => {
    for (const m of live.models.filter((mm) => !mm.wide.options.some((o) => o.trim().length > 0))) {
      const line = favoriteOptionLine(m);
      expect(line.trim().length, m.entitySlug ?? m.id).toBeGreaterThan(0);
      expect(line, m.entitySlug ?? m.id).not.toContain('발볼 넓은 사이즈');
    }
  });

  it.skipIf(!IS_BASELINE_WEEK)('2026-52주 값: 없음 (제조사 공식) · 확인 못 함 (링크 차단 403) [고정]', () => {
    const none = favoriteOptionLine(bySlug('나이키-하이브리드-rn'));
    expect(none).toBe('없음 (제조사 공식)');
    expect(none).not.toContain('발볼 넓은 사이즈');

    const blocked = favoriteOptionLine(bySlug('아디다스-아디오스-프로-4'));
    expect(blocked).toBe('확인 못 함 (링크 차단 403)');
    expect(blocked).not.toContain('발볼 넓은 사이즈');
  });

  it('옵션이 있는 모델은 "발볼 넓은 사이즈 …" 문구를 쓴다 [일반]', () => {
    for (const m of live.models.filter((mm) => mm.wide.options.some((o) => o.trim().length > 0))) {
      const line = favoriteOptionLine(m);
      expect(line.startsWith('발볼 넓은 사이즈 '), m.entitySlug ?? m.id).toBe(true);
      expect(line.split('발볼 넓은 사이즈').length - 1).toBe(1);
    }
  });

  it.skipIf(!IS_BASELINE_WEEK)('2026-52주 값: 노바블라스트5 2E · 젤 님버스 28 2E·4E [고정]', () => {
    expect(favoriteOptionLine(bySlug('아식스-노바블라스트5'))).toBe('발볼 넓은 사이즈 2E');
    expect(favoriteOptionLine(bySlug('아식스-젤-님버스-28'))).toBe(
      '발볼 넓은 사이즈 2E · 4E · 250–295mm (2E 판매처 참고 · 4E 제조사 공식)',
    );
  });

  it('전체 모델에서 "발볼 넓은 사이즈 발볼 넓은 사이즈"·빈 문구가 0건이다 [일반]', () => {
    const lines = live.models.map((m) => `${m.brand} · ${favoriteOptionLine(m)}`);
    expect(lines.length).toBe(live.models.length);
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

describe('찜한 모델 새 주 변화 알림 — favoriteChangeNote', () => {
  const base: SeenDiff = {
    hasPrevious: true,
    relation: 'newer',
    newWeek: true,
    previousWeekLabel: '2026년 12월 20일 주',
    added: ['new-1'],
    removed: ['gone-1'],
    wideAdded: ['wide-new'],
    wideRemoved: ['wide-gone'],
  };

  it('새 주가 아니면 알림을 붙이지 않고, 새 주에만 폭 확인·추천 목록 변화를 알려 준다 [일반]', () => {
    expect(favoriteChangeNote('wide-new', { ...base, newWeek: false, relation: 'same' }, true)).toBeNull();
    expect(favoriteChangeNote('wide-new', base, true)).toBe('이번 주에 발볼 넓은 사이즈가 새로 확인됐어요');
    expect(favoriteChangeNote('wide-gone', base, true)).toBe('이번 주에 발볼 넓은 사이즈 확인이 빠졌어요');
    expect(favoriteChangeNote('new-1', base, true)).toBe('이번 주에 AI 추천 목록에 새로 들어왔어요');
    expect(favoriteChangeNote('same-1', base, true)).toBeNull();
    expect(favoriteChangeNote('gone-1', base, false)).toBe('이번 주 추천 목록에서 빠졌어요');
    expect(favoriteChangeNote('gone-1', base, false)).not.toMatch(/습니다|입니다/);
  });

  it('오래된 자료를 볼 때는 새 기록에 있던 모델임을 알려 주고, 충돌·손상이면 알림을 만들지 않는다 [일반]', () => {
    const older: SeenDiff = { ...base, relation: 'older', newWeek: false, added: [], removed: [], wideAdded: [], wideRemoved: [] };
    expect(favoriteChangeNote('any', older, false)).toBe('지금 보는 자료보다 새 기록에 있던 모델이에요');
    const conflict: SeenDiff = { ...base, relation: 'conflict', newWeek: false, added: [], removed: [], wideAdded: [], wideRemoved: [] };
    expect(favoriteChangeNote('any', conflict, false)).toBeNull();
  });
});
