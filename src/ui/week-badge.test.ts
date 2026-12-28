import { describe, expect, it } from 'vitest';
import liveJson from '../data/snapshot.json';
import type { Snapshot } from '../data/types';
import { weekBadgeText } from './week-badge';

const live = liveJson as unknown as Snapshot;

describe('weekBadgeText — 측정 주 배지 한 줄', () => {
  it('스냅샷의 측정 주를 `<edition> (<weekStart> 기준)` 형식으로 쓴다', () => {
    expect(weekBadgeText(live.meta)).toBe(`${live.meta.edition} (${live.meta.weekStart} 기준)`);
    expect(weekBadgeText({ edition: '2027-01주', weekStart: '2026-12-27' })).toBe('2027-01주 (2026-12-27 기준)');
    expect(weekBadgeText({ edition: '2026-52주', weekStart: '2026-12-20' })).toBe('2026-52주 (2026-12-20 기준)');
  });
});
