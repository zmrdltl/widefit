import { describe, expect, it } from 'vitest';
import {
  STORE_KEY,
  addCard,
  addMeasurement,
  clearStore,
  compareMeasurements,
  diffSeen,
  emptyStore,
  formatSavedAt,
  readStore,
  removeCard,
  shouldReplaceSeen,
  toggleFavorite,
  writeStore,
  type SeenSnapshot,
  type StorageLike,
  type StoreData,
} from './storage';

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.has(k) ? (this.map.get(k) as string) : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

function measurementInput(over: Partial<Parameters<typeof addMeasurement>[1]> = {}) {
  return {
    lengthMm: 268,
    widthMm: 107,
    sex: 'men' as const,
    gradeLabel: '2E · 넓음',
    gradeCode: '2E',
    source: 'demo' as const,
    weekLabel: '2026년 12월 20일 주',
    edition: '2026-52주',
    ...over,
  };
}

describe('storage — 이 기기(localStorage) 기록', () => {
  it('빈 저장소·잘못된 JSON·storage 없음 모두 빈 기록으로 시작한다', () => {
    const mem = new MemoryStorage();
    expect(readStore(mem)).toEqual(emptyStore());
    mem.setItem(STORE_KEY, '{not json');
    expect(readStore(mem)).toEqual(emptyStore());
    mem.setItem(STORE_KEY, JSON.stringify({ version: 1, measurements: 'x', favorites: ['a', 1, 'a'] }));
    expect(readStore(mem).favorites).toEqual(['a']);
    expect(readStore(null)).toEqual(emptyStore());
  });

  it('측정 기록을 저장하고 다시 읽으며, 최대 5개까지만 남긴다', () => {
    const mem = new MemoryStorage();
    let data: StoreData = emptyStore();
    for (let i = 0; i < 7; i++) {
      const res = addMeasurement(data, measurementInput({ lengthMm: 260 + i }), {
        id: `m${i}`,
        now: new Date(`2026-12-27T09:0${i}:00+09:00`),
      });
      data = res.data;
    }
    expect(data.measurements.length).toBe(5);
    expect(data.measurements[0]?.lengthMm).toBe(266);
    expect(data.measurements[4]?.lengthMm).toBe(262);
    expect(writeStore(data, mem)).toBe(true);
    const back = readStore(mem);
    expect(back.measurements.length).toBe(5);
    expect(back.measurements[0]?.id).toBe('m6');
    clearStore(mem);
    expect(readStore(mem).measurements).toEqual([]);
  });

  it('직전 기록과 숫자·성별이 같으면 새로 쌓지 않고 시각만 갱신한다', () => {
    let data = addMeasurement(emptyStore(), measurementInput(), { id: 'a', now: new Date('2026-12-27T10:00:00Z') }).data;
    const res = addMeasurement(data, measurementInput(), { id: 'b', now: new Date('2026-12-27T10:05:00Z') });
    expect(res.data.measurements.length).toBe(1);
    expect(res.record.id).toBe('a');
    expect(res.record.at).toBe('2026-12-27T10:05:00.000Z');
    expect(res.previous).toBeNull();
    data = res.data;
    // 다른 숫자면 새로 쌓이고 previous가 비교 기준이 된다
    const res2 = addMeasurement(data, measurementInput({ widthMm: 110 }), { id: 'c', now: new Date('2026-12-27T10:10:00Z') });
    expect(res2.data.measurements.length).toBe(2);
    expect(res2.previous?.widthMm).toBe(107);
  });

  it('지난 측정 대비 비교 문장 — 변화·같음·등급 변경', () => {
    const base = addMeasurement(emptyStore(), measurementInput(), { id: 'a' }).record;
    const wider = addMeasurement(emptyStore(), measurementInput({ widthMm: 112, gradeLabel: '4E · 아주 넓음', gradeCode: '4E' }), { id: 'b' }).record;
    const same = addMeasurement(emptyStore(), measurementInput(), { id: 'c' }).record;
    expect(compareMeasurements(null, base)).toBeNull();
    expect(compareMeasurements(base, same)).toBe('지난 측정과 같은 숫자예요(268mm · 107mm · 2E · 넓음).');
    const text = compareMeasurements(base, wider);
    expect(text).toContain('발볼 +5mm');
    expect(text).toContain('등급이 2E · 넓음 → 4E · 아주 넓음로 바뀌었어요');
  });

  it('찜 토글과 카드 저장·중복·삭제', () => {
    let data: StoreData = emptyStore();
    data = toggleFavorite(data, 'm1');
    data = toggleFavorite(data, 'm2');
    expect(data.favorites).toEqual(['m1', 'm2']);
    data = toggleFavorite(data, 'm1');
    expect(data.favorites).toEqual(['m2']);

    const card = {
      modelId: 'm1',
      modelName: 'ASICS Novablast 6',
      modelSlug: 'asics-novablast-6-2',
      say: '"ASICS Novablast 6, 2E 270mm 있나요?"',
      text: '한치수 카드',
      weekLabel: '2026년 12월 20일 주',
      edition: '2026-52주',
    };
    const first = addCard(data, card, { id: 'c1', now: new Date('2026-12-27T10:00:00Z') });
    expect(first.isNew).toBe(true);
    const again = addCard(first.data, card, { id: 'c2', now: new Date('2026-12-27T11:00:00Z') });
    expect(again.isNew).toBe(false);
    expect(again.data.cards.length).toBe(1);
    expect(again.data.cards[0]?.id).toBe('c1');
    expect(removeCard(again.data, 'c1').cards).toEqual([]);
  });
});

describe('storage — 새 주 측정 비교 (diffSeen)', () => {
  const mk = (edition: string, ids: string[], wideIds: string[]): SeenSnapshot => ({
    edition,
    weekLabel: edition === '2026-52주' ? '2026년 12월 20일 주' : '2026년 12월 27일 주',
    weekStart: edition === '2026-52주' ? '2026-12-20' : '2026-12-27',
    modelIds: ids,
    wideYesIds: wideIds,
    at: '2026-12-27T00:00:00Z',
  });

  it('첫 방문은 비교할 이전 기록이 없다', () => {
    const d = diffSeen(null, mk('2026-52주', ['a', 'b'], ['a']));
    expect(d.hasPrevious).toBe(false);
    expect(d.newWeek).toBe(false);
    expect(d.added).toEqual([]);
  });

  it('같은 주면 newWeek=false', () => {
    const d = diffSeen(mk('2026-52주', ['a', 'b'], ['a']), mk('2026-52주', ['b', 'a'], ['a']));
    expect(d.hasPrevious).toBe(true);
    expect(d.newWeek).toBe(false);
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
  });

  it('새 주에는 새로 들어온·빠진 모델과 넓은 사이즈 변화를 센다', () => {
    const d = diffSeen(mk('2026-52주', ['a', 'b', 'c'], ['a']), mk('2026-53주', ['a', 'c', 'd'], ['a', 'd']));
    expect(d.newWeek).toBe(true);
    expect(d.relation).toBe('newer');
    expect(d.previousWeekLabel).toBe('2026년 12월 20일 주');
    expect(d.added).toEqual(['d']);
    expect(d.removed).toEqual(['b']);
    expect(d.wideAdded).toEqual(['d']);
    expect(d.wideRemoved).toEqual([]);
  });

  it('지금 스냅샷이 지난 기록보다 오래된 주(older)면 새 주 알림과 추가·삭제 목록을 만들지 않는다', () => {
    const d = diffSeen(mk('2026-53주', ['a', 'b'], ['a']), mk('2026-52주', ['a', 'c'], ['c']));
    expect(d.hasPrevious).toBe(true);
    expect(d.relation).toBe('older');
    expect(d.newWeek).toBe(false);
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
    expect(d.wideAdded).toEqual([]);
    expect(d.wideRemoved).toEqual([]);
  });

  it('같은 edition에 다른 날짜·잘못된 날짜면 conflict/invalid로 신규 주를 표시하지 않는다', () => {
    const conflictCur: SeenSnapshot = { ...mk('2026-52주', ['a', 'c'], ['a']), weekStart: '2026-12-27' };
    const c = diffSeen(mk('2026-52주', ['a', 'b'], ['a']), conflictCur);
    expect(c.relation).toBe('conflict');
    expect(c.newWeek).toBe(false);
    expect(c.added).toEqual([]);
    expect(c.removed).toEqual([]);

    const badCur: SeenSnapshot = { ...mk('2026-53주', ['a', 'c'], ['a']), weekStart: '2026-02-30' };
    const i = diffSeen(mk('2026-52주', ['a', 'b'], ['a']), badCur);
    expect(i.relation).toBe('invalid');
    expect(i.newWeek).toBe(false);
    expect(i.added).toEqual([]);
    expect(i.removed).toEqual([]);
  });

  it('구버전 저장값(weekStart 누락)은 invalid로 읽고 신규 주로 추정하거나 덮어쓰지 않는다', () => {
    const mem = new MemoryStorage();
    // weekStart가 없던 구버전 seen 기록
    mem.setItem(
      STORE_KEY,
      JSON.stringify({
        version: 1,
        measurements: [],
        favorites: [],
        cards: [],
        seen: { edition: '2026-52주', weekLabel: '2026년 12월 20일 주', modelIds: ['a'], wideYesIds: ['a'], at: '2026-12-21T00:00:00Z' },
      }),
    );
    const store = readStore(mem);
    expect(store.seen).not.toBeNull();
    expect(store.seen?.weekStart).toBe('');
    const current = mk('2026-53주', ['a', 'b'], ['a', 'b']);
    const d = diffSeen(store.seen, current);
    expect(d.hasPrevious).toBe(true);
    expect(d.relation).toBe('invalid');
    expect(d.newWeek).toBe(false);
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
    // 기존 seen 보존 — 덮어쓰지 않는다
    expect(shouldReplaceSeen(store.seen, current)).toBe(false);
  });

  it('shouldReplaceSeen은 처음 방문과 분명히 새 주일 때만 true', () => {
    const prev = mk('2026-52주', ['a'], ['a']);
    expect(shouldReplaceSeen(null, mk('2026-52주', ['a'], ['a']))).toBe(true);
    expect(shouldReplaceSeen(prev, mk('2026-52주', ['a'], ['a']))).toBe(false);
    expect(shouldReplaceSeen(prev, mk('2026-53주', ['a', 'b'], ['a']))).toBe(true);
    expect(shouldReplaceSeen(mk('2026-53주', ['a'], ['a']), prev)).toBe(false);
    expect(shouldReplaceSeen(prev, { ...mk('2026-52주', ['a'], ['a']), weekStart: '2026-12-27' })).toBe(false);
    expect(shouldReplaceSeen(prev, { ...mk('2026-53주', ['a'], ['a']), weekStart: '2026-02-30' })).toBe(false);
  });

  it('날짜 표기 — KST 12월 27일 18:42', () => {
    expect(formatSavedAt('2026-12-27T09:42:00.000Z')).toBe('12월 27일 18:42');
  });
});
