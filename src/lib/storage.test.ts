import { describe, expect, it } from 'vitest';
import {
  STORE_KEY,
  addCard,
  addMeasurement,
  clearStore,
  changeStore,
  compareMeasurements,
  diffSeen,
  emptyStore,
  formatSavedAt,
  readStore,
  removeCard,
  shouldReplaceSeen,
  toggleFavorite,
  withEuroRo,
  writeStore,
  type SeenSnapshot,
  type StorageLike,
  type StoreData,
} from './storage';
import { classifyWidth } from './grade';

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
    expect(text).toContain('등급이 2E · 넓음 → 4E · 아주 넓음으로 바뀌었어요');
    expect(text).not.toContain('아주 넓음로');
    // 반대 방향(받침 있는 등급으로 돌아올 때)도 '으로'
    expect(compareMeasurements(wider, base)).toContain('등급이 4E · 아주 넓음 → 2E · 넓음으로 바뀌었어요');
  });

  it("조사 '으로'/'로' — 받침 유무와 ㄹ 받침을 구분한다", () => {
    expect(withEuroRo('아주 넓음')).toBe('아주 넓음으로');
    expect(withEuroRo('2E · 넓음')).toBe('2E · 넓음으로');
    expect(withEuroRo('부산')).toBe('부산으로');
    expect(withEuroRo('서울')).toBe('서울로');
    expect(withEuroRo('2E')).toBe('2E로');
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

  it('구버전 저장값(weekStart 누락)은 legacy_missing — 2026-52로 조용히 기준선만 복구(알림 0, 측정·찜·카드 보존)하고 이어 2027-01·2027-02는 새 주 알림 ON', () => {
    const weekStarts: Record<string, string> = {
      '2026-52주': '2026-12-20',
      '2027-01주': '2027-01-03',
      '2027-02주': '2027-01-10',
    };
    const snap = (edition: string, ids: string[], wideIds: string[]): SeenSnapshot => ({
      edition,
      weekLabel: edition === '2026-52주' ? '2026년 12월 20일 주' : edition === '2027-01주' ? '2027년 1월 3일 주' : '2027년 1월 10일 주',
      weekStart: weekStarts[edition]!,
      modelIds: ids,
      wideYesIds: wideIds,
      at: '2026-12-28T00:00:00Z',
    });
    const snap52 = snap('2026-52주', ['a', 'b', 'c'], ['a']);
    const snap01 = snap('2027-01주', ['a', 'c', 'd'], ['a', 'd']);
    const snap02 = snap('2027-02주', ['b', 'c', 'd'], ['c', 'd']);

    const mem = new MemoryStorage();
    const savedMeasurement = addMeasurement(emptyStore(), measurementInput(), {
      id: 'm1',
      now: new Date('2026-12-27T10:00:00Z'),
    }).record;
    const savedCard = addCard(
      emptyStore(),
      {
        modelId: 'a',
        modelName: '모델 A',
        modelSlug: 'model-a',
        say: '"모델 A, 2E 270mm 있나요?"',
        text: '한치수 카드',
        weekLabel: '2026년 12월 20일 주',
        edition: '2026-52주',
      },
      { id: 'c1', now: new Date('2026-12-27T10:05:00Z') },
    ).card;
    // weekStart가 없던 구버전 seen 기록 + 측정 1·찜 2·카드 1
    mem.setItem(
      STORE_KEY,
      JSON.stringify({
        version: 1,
        measurements: [savedMeasurement],
        favorites: ['a', 'b'],
        cards: [savedCard],
        seen: { edition: '2026-52주', weekLabel: '2026년 12월 20일 주', modelIds: ['a'], wideYesIds: ['a'], at: '2026-12-21T00:00:00Z' },
      }),
    );

    // main.ts가 하는 일과 같은 순서: 읽기 → diffSeen → shouldReplaceSeen이면 seen만 바꿔 쓰기
    const visit = (current: SeenSnapshot) => {
      const store = readStore(mem);
      const diff = diffSeen(store.seen, current);
      if (shouldReplaceSeen(store.seen, current)) {
        writeStore({ ...store, seen: current }, mem);
      }
      return { store: readStore(mem), diff };
    };

    const before = readStore(mem);
    expect(before.seen).not.toBeNull();
    expect(before.seen?.edition).toBe('2026-52주');
    expect(before.seen?.weekStart).toBe('');

    // 1) 2026-52 유효 스냅샷 → legacy_missing. 새 주 알림·추가/삭제 목록 없이 기준선만 옮긴다
    const v52 = visit(snap52);
    expect(v52.diff.hasPrevious).toBe(true);
    expect(v52.diff.relation).toBe('legacy_missing');
    expect(v52.diff.newWeek).toBe(false);
    expect(v52.diff.added).toEqual([]);
    expect(v52.diff.removed).toEqual([]);
    expect(v52.diff.wideAdded).toEqual([]);
    expect(v52.diff.wideRemoved).toEqual([]);
    expect(v52.store.seen).toEqual(snap52);
    // 기존 기록 100% 보존
    expect(v52.store.measurements).toEqual([savedMeasurement]);
    expect(v52.store.favorites).toEqual(['a', 'b']);
    expect(v52.store.cards).toEqual([savedCard]);

    // 2) 2027-01 → 이제 정상 newer. 새 주 알림 ON + 추가·삭제 목록 복구
    const v01 = visit(snap01);
    expect(v01.diff.relation).toBe('newer');
    expect(v01.diff.newWeek).toBe(true);
    expect(v01.diff.previousWeekLabel).toBe('2026년 12월 20일 주');
    expect(v01.diff.added).toEqual(['d']);
    expect(v01.diff.removed).toEqual(['b']);
    expect(v01.diff.wideAdded).toEqual(['d']);
    expect(v01.store.seen).toEqual(snap01);
    expect(v01.store.measurements).toEqual([savedMeasurement]);
    expect(v01.store.favorites).toEqual(['a', 'b']);
    expect(v01.store.cards).toEqual([savedCard]);

    // 3) 2027-02 → 또 새 주 알림 ON
    const v02 = visit(snap02);
    expect(v02.diff.relation).toBe('newer');
    expect(v02.diff.newWeek).toBe(true);
    expect(v02.diff.previousWeekLabel).toBe('2027년 1월 3일 주');
    expect(v02.diff.added).toEqual(['b']);
    expect(v02.diff.removed).toEqual(['a']);
    expect(v02.diff.wideAdded).toEqual(['c']);
    expect(v02.diff.wideRemoved).toEqual(['a']);
    expect(v02.store.seen).toEqual(snap02);
    expect(v02.store.measurements).toEqual([savedMeasurement]);
    expect(v02.store.favorites).toEqual(['a', 'b']);
    expect(v02.store.cards).toEqual([savedCard]);
  });

  it('구버전 seen 역행 차단 — 저장 2027-02(weekStart 누락)에 2026-52·2027-01 캐시가 와도 기준선을 되돌리지 않고, 2027-03에서만 조용히 복구한다', () => {
    const snap = (edition: string, weekStart: string, weekLabel: string, ids: string[], wideIds: string[]): SeenSnapshot => ({
      edition,
      weekLabel,
      weekStart,
      modelIds: ids,
      wideYesIds: wideIds,
      at: '2027-01-11T00:00:00Z',
    });
    const snap52 = snap('2026-52주', '2026-12-20', '2026년 12월 20일 주', ['x'], ['x']);
    const snap01 = snap('2027-01주', '2026-12-27', '2026년 12월 27일 주', ['y'], ['y']);
    const snap03 = snap('2027-03주', '2027-01-10', '2027년 1월 10일 주', ['z'], ['z']);
    const snap04 = snap('2027-04주', '2027-01-17', '2027년 1월 17일 주', ['z', 'w'], ['w']);

    const mem = new MemoryStorage();
    const savedMeasurement = addMeasurement(emptyStore(), measurementInput(), {
      id: 'm1',
      now: new Date('2027-01-10T10:00:00Z'),
    }).record;
    const savedCard = addCard(
      emptyStore(),
      {
        modelId: 'a',
        modelName: '모델 A',
        modelSlug: 'model-a',
        say: '"모델 A, 2E 270mm 있나요?"',
        text: '한치수 카드',
        weekLabel: '2027년 1월 10일 주',
        edition: '2027-02주',
      },
      { id: 'c1', now: new Date('2027-01-10T10:05:00Z') },
    ).card;
    // 저장된 쪽은 2027-02주인데 weekStart만 빠져 있는 구버전 기록 + 측정 1·찜 2·카드 1
    mem.setItem(
      STORE_KEY,
      JSON.stringify({
        version: 1,
        measurements: [savedMeasurement],
        favorites: ['a', 'b'],
        cards: [savedCard],
        seen: {
          edition: '2027-02주',
          weekLabel: '2027년 1월 10일 주',
          modelIds: ['a'],
          wideYesIds: ['a'],
          at: '2027-01-11T00:00:00Z',
        },
      }),
    );
    const visit = (current: SeenSnapshot) => {
      const store = readStore(mem);
      const diff = diffSeen(store.seen, current);
      const replaced = shouldReplaceSeen(store.seen, current);
      if (replaced) writeStore({ ...store, seen: current }, mem);
      return { store: readStore(mem), diff, replaced };
    };
    const before = readStore(mem);
    expect(before.seen?.edition).toBe('2027-02주');
    expect(before.seen?.weekStart).toBe('');

    // 1) 오래된 캐시 2026-52/12-20 → older. 기준선을 과거로 되돌리지 않는다(갱신 금지)
    const v52 = visit(snap52);
    expect(v52.diff.relation).toBe('older');
    expect(v52.diff.newWeek).toBe(false);
    expect(v52.diff.added).toEqual([]);
    expect(v52.diff.removed).toEqual([]);
    expect(v52.replaced).toBe(false);
    expect(v52.store.seen).toEqual(before.seen);

    // 2) 이어 2027-01/12-27 → 저장된 2027-02보다 이전 edition이므로 여전히 older, 가짜 새 주 알림 0
    const v01 = visit(snap01);
    expect(v01.diff.relation).toBe('older');
    expect(v01.diff.newWeek).toBe(false);
    expect(v01.diff.added).toEqual([]);
    expect(v01.replaced).toBe(false);
    expect(v01.store.seen).toEqual(before.seen);

    // 3) 2027-03/01-10 → 저장된 edition보다 새로우므로 legacy_missing — 알림 없이 기준선만 조용히 복구
    const v03 = visit(snap03);
    expect(v03.diff.relation).toBe('legacy_missing');
    expect(v03.diff.newWeek).toBe(false);
    expect(v03.diff.added).toEqual([]);
    expect(v03.diff.removed).toEqual([]);
    expect(v03.replaced).toBe(true);
    expect(v03.store.seen).toEqual(snap03);
    // 기존 기록 100% 보존
    expect(v03.store.measurements).toEqual([savedMeasurement]);
    expect(v03.store.favorites).toEqual(['a', 'b']);
    expect(v03.store.cards).toEqual([savedCard]);

    // 4) 그 다음 정상 2027-04 → newer, 새 주 알림 ON
    const v04 = visit(snap04);
    expect(v04.diff.relation).toBe('newer');
    expect(v04.diff.newWeek).toBe(true);
    expect(v04.diff.added).toEqual(['w']);
    expect(v04.diff.removed).toEqual([]);
    expect(v04.store.seen).toEqual(snap04);
  });

  it('형식이 깨진 seen(weekStart가 잘못된 날짜·edition 손상)은 invalid로 남기고 덮어쓰지 않는다', () => {
    const mk2 = (edition: string, ids: string[], wideIds: string[]): SeenSnapshot => ({
      edition,
      weekLabel: '2026년 12월 20일 주',
      weekStart: '2026-12-20',
      modelIds: ids,
      wideYesIds: wideIds,
      at: '2026-12-27T00:00:00Z',
    });
    const corrupt: SeenSnapshot = { ...mk2('2026-52주', ['a'], ['a']), weekStart: '2026-02-30' };
    const current = mk2('2027-01주', ['a', 'b'], ['a']);
    const d = diffSeen(corrupt, current);
    expect(d.relation).toBe('invalid');
    expect(d.newWeek).toBe(false);
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
    expect(shouldReplaceSeen(corrupt, current)).toBe(false);

    const brokenEdition: SeenSnapshot = { ...mk2('2026-53', ['a'], ['a']), weekStart: '' };
    expect(diffSeen(brokenEdition, current).relation).toBe('invalid');
    expect(shouldReplaceSeen(brokenEdition, current)).toBe(false);
  });

  it('shouldReplaceSeen은 처음 방문과 분명히 새 주일 때만 true', () => {
    const prev = mk('2026-52주', ['a'], ['a']);
    expect(shouldReplaceSeen(null, mk('2026-52주', ['a'], ['a']))).toBe(true);
    expect(shouldReplaceSeen(prev, mk('2026-52주', ['a'], ['a']))).toBe(false);
    expect(shouldReplaceSeen(prev, mk('2026-53주', ['a', 'b'], ['a']))).toBe(true);
    expect(shouldReplaceSeen(mk('2026-53주', ['a'], ['a']), prev)).toBe(false);
    expect(shouldReplaceSeen(prev, { ...mk('2026-52주', ['a'], ['a']), weekStart: '2026-12-27' })).toBe(false);
    expect(shouldReplaceSeen(prev, { ...mk('2026-53주', ['a'], ['a']), weekStart: '2026-02-30' })).toBe(false);
    // 구버전 저장값(edition 유효, weekStart 누락)은 새 기준선으로 옮긴다
    expect(shouldReplaceSeen({ ...mk('2026-52주', ['a'], ['a']), weekStart: '' }, mk('2026-53주', ['a', 'b'], ['a']))).toBe(true);
    expect(shouldReplaceSeen({ ...mk('2026-52주', ['a'], ['a']), weekStart: '' }, mk('2026-52주', ['a'], ['a']))).toBe(true);
    // edition까지 깨진 저장값은 invalid — 옮기지 않는다
    expect(shouldReplaceSeen({ edition: '2026-53', weekLabel: '', weekStart: '', modelIds: ['a'], wideYesIds: ['a'], at: '' }, mk('2026-53주', ['a'], ['a']))).toBe(false);
  });

  it('측정 기록은 소수 첫째 자리 정밀도를 보존하고 공유 저장 출처(source: shared)를 남긴다 — revisit 재계산에서 등급이 뒤집히지 않는다', () => {
    const wide = addMeasurement(
      emptyStore(),
      measurementInput({ lengthMm: 235, widthMm: 101.2, gradeLabel: '2E · 넓음', gradeCode: '2E', source: 'shared' }),
      { id: 's1', now: new Date('2026-12-28T05:00:00Z') },
    );
    expect(wide.record.lengthMm).toBe(235);
    expect(wide.record.widthMm).toBe(101.2);
    expect(wide.record.source).toBe('shared');
    expect(classifyWidth(wide.record.lengthMm, wide.record.widthMm, wide.record.sex).grade).toBe('wide');
    expect(classifyWidth(wide.record.lengthMm, wide.record.widthMm, wide.record.sex).label).toBe('2E · 넓음');

    // 235/101.04는 101.0(보통)로 저장되고, 가까운 101.2와 서로 다른 기록으로 남는다
    const standard = addMeasurement(
      wide.data,
      measurementInput({ lengthMm: 235, widthMm: 101.04, gradeLabel: 'D · 보통', gradeCode: 'D', source: 'shared' }),
      { id: 's2', now: new Date('2026-12-28T05:01:00Z') },
    );
    expect(standard.record.widthMm).toBe(101);
    expect(standard.data.measurements.length).toBe(2);
    expect(classifyWidth(standard.record.lengthMm, standard.record.widthMm, standard.record.sex).grade).toBe('standard');

    // 저장 공간이 막히면 writeStore가 false — onSaveShared 성공 배지 차단의 근거
    const failing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    expect(writeStore(wide.data, failing)).toBe(false);
  });

  it('날짜 표기 — KST 12월 27일 18:42', () => {
    expect(formatSavedAt('2026-12-27T09:42:00.000Z')).toBe('12월 27일 18:42');
  });
});

describe('다음 방문에 쓸 폭과 사이즈', () => {
  function read(watchFit: unknown) {
    return readStore({getItem: () => JSON.stringify({version:1, watchFit, favorites:['m1']}), setItem() {}, removeItem() {}});
  }
  it.each(['2E-210','4E-350-official','2E-265-official'])('유효한 조건 %s만 복원한다', value => {
    expect(read(value).watchFit).toBe(value);
  });
  it.each(['4E-205','4E-355','2E-271','2E-270-x','2E-270?len=267','3E-250',null,{}])('지원하지 않는 값 %j은 버리고 찜은 보존한다', value => {
    const saved = read(value);
    expect(saved.watchFit).toBeUndefined();
    expect(saved.favorites).toEqual(['m1']);
  });
});

describe('저장 동작마다 최신 기록을 다시 읽는다', () => {
  it('찜과 조건을 번갈아 저장하고 조건을 해제해도 다른 기록을 그대로 둔다', () => {
    const mem = new MemoryStorage();
    changeStore(mem, s => toggleFavorite(s, 'first'));
    changeStore(mem, s => ({...s, watchFit:'4E-265-official'}));
    changeStore(mem, s => addMeasurement(s, measurementInput()).data);
    changeStore(mem, s => toggleFavorite(s, 'second'));
    expect(readStore(mem).watchFit).toBe('4E-265-official');
    changeStore(mem, s => { const next = {...s}; delete next.watchFit; return next; });
    expect(readStore(mem).watchFit).toBeUndefined();
    expect(readStore(mem).favorites.sort()).toEqual(['first','second']);
    expect(readStore(mem).measurements).toHaveLength(1);
  });
  it('쓰기 금지 상태에서 전체 삭제에 실패하면 기존 기록과 바이트를 보존한다', () => {
    const mem = new MemoryStorage();
    writeStore({...emptyStore(), watchFit:'2E-280'},mem);
    const original = mem.getItem(STORE_KEY);
    mem.setItem = () => { throw Error('blocked'); };
    expect(changeStore(mem, () => emptyStore())).toBeNull();
    expect(mem.getItem(STORE_KEY)).toBe(original);
  });
  it('읽기 오류와 손상된 기록을 빈 저장소로 덮지 않는다', () => {
    const mem = new MemoryStorage();
    mem.setItem(STORE_KEY, '{');
    expect(changeStore(mem, s => toggleFavorite(s,'m1'))).toBeNull();
    expect(mem.getItem(STORE_KEY)).toBe('{');
    let writes = 0;
    mem.getItem = () => { throw Error('blocked'); };
    mem.setItem = () => { writes++; };
    expect(changeStore(mem, s => toggleFavorite(s,'m1'))).toBeNull();
    expect(writes).toBe(0);
  });
});
